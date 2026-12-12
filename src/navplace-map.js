import { Map, NavigationControl, Popup, LngLatBounds, setWorkerUrl } from 'maplibre-gl';
import mapStyles from 'maplibre-gl/dist/maplibre-gl.css?inline';
import workerUrl from '#map-worker-url';
import { escapeHtml } from './sanitize.js';

const DEFAULT_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

// Vite emits a separate worker for the demo and inlines it in library builds.
setWorkerUrl(workerUrl);

function collectCoords(geometry, out) {
  if (!geometry) return;
  const { type, coordinates, geometries } = geometry;
  if (type === 'GeometryCollection' && Array.isArray(geometries)) {
    geometries.forEach((g) => collectCoords(g, out));
    return;
  }
  if (!Array.isArray(coordinates)) return;

  if (typeof coordinates[0] === 'number' && typeof coordinates[1] === 'number') {
    out.push([coordinates[0], coordinates[1]]);
    return;
  }
  coordinates.forEach((c) => collectCoords({ type: 'Point', coordinates: c }, out));
}

export class NavPlaceMap {
  constructor(container, {
    featureCollection,
    mapStyle = DEFAULT_STYLE,
    baseMaps = [],
    raster = null,
    georeferences = [],
    fullSize = false,
    onSelectCanvas = null,
    onSelectFeature = null,
    onInitialFeature = null,
  } = {}) {
    this.container = container;
    this.featureCollection = featureCollection;
    this.mapStyle = mapStyle || DEFAULT_STYLE;
    this.baseMaps = Array.isArray(baseMaps) ? baseMaps : [];
    this.onSelectCanvas = onSelectCanvas;
    this.onSelectFeature = onSelectFeature;
    this.onInitialFeature = onInitialFeature;
    this.raster = raster;
    this.georeferences = georeferences;
    this.fullSize = Boolean(fullSize);
    this.rasterVisible = false;
    this.rasterOpacity = raster?.opacity ?? 0.7;
    this.warpedMapLayer = null;
    this.georeferenceGeneration = 0;
    this.geoListenersBound = false;

    this.map = null;
    this.popup = null;
    this.resizeObserver = null;
    this.destroyed = false;
    this.mapReady = false;
    this.pseudoFullscreen = false;
    this.onFullscreenChange = () => this.updateFullscreen();
    this.onKeyDown = (event) => {
      if (event.key === 'Escape' && this.pseudoFullscreen) this.exitPseudoFullscreen();
    };

    this.mount();
  }

  mount() {
    this.container.innerHTML = `<div data-el="maplibre-host" class="w-full h-full"></div>`;
    const style = document.createElement('style');
    style.textContent = mapStyles;
    this.container.prepend(style);
    const host = this.container.querySelector('[data-el="maplibre-host"]');

    this.map = new Map({
      container: host,
      style: this.mapStyle,
      center: [0, 20],
      zoom: 1.5,
      maxPitch: 0,
      attributionControl: true,
    });

    this.map.addControl(new NavigationControl({ showCompass: true }), 'top-right');
    this.host = host;
    this.controls = document.createElement('div');
    this.controls.className = 'iiif-map-controls';
    this.controls.innerHTML = `<div class="maplibregl-ctrl maplibregl-ctrl-group">
        <button type="button" data-map-fullscreen class="maplibregl-ctrl-fullscreen" aria-pressed="false" aria-label="Fullscreen map" title="Fullscreen map"><span class="maplibregl-ctrl-icon" aria-hidden="true"></span></button>
      </div>
      <label data-map-raster-control hidden><input type="checkbox" data-map-raster> <span data-map-raster-label>Show raster overlay</span></label>
      <label data-map-opacity-control hidden>Overlay opacity: <span data-map-opacity-value></span>
        <input type="range" data-map-opacity min="0" max="1" step="any" aria-label="Overlay opacity">
      </label>
      <label data-map-base-control hidden>Basemap <select data-map-base aria-label="Choose basemap"></select></label>
      <div data-map-error role="alert"></div>`;
    host.append(this.controls);
    this.rasterAttribution = document.createElement('div');
    this.rasterAttribution.className = 'iiif-map-raster-attribution';
    host.append(this.rasterAttribution);
    this.fullscreenButton = this.controls.querySelector('[data-map-fullscreen]');
    this.rasterControl = this.controls.querySelector('[data-map-raster-control]');
    this.rasterInput = this.controls.querySelector('[data-map-raster]');
    this.rasterLabel = this.controls.querySelector('[data-map-raster-label]');
    this.opacityControl = this.controls.querySelector('[data-map-opacity-control]');
    this.opacityInput = this.controls.querySelector('[data-map-opacity]');
    this.opacityValue = this.controls.querySelector('[data-map-opacity-value]');
    this.baseControl = this.controls.querySelector('[data-map-base-control]');
    this.baseSelect = this.controls.querySelector('[data-map-base]');
    this.error = this.controls.querySelector('[data-map-error]');
    this.fullscreenButton.addEventListener('click', () => this.toggleFullscreen());
    this.baseSelect.addEventListener('change', () => {
      const selected = this.baseMaps[Number(this.baseSelect.value)];
      if (selected) this.setBaseMap(selected.style);
    });
    this.baseMaps.forEach((baseMap, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = baseMap.label;
      this.baseSelect.append(option);
    });
    this.baseControl.hidden = this.baseMaps.length < 2;
    this.rasterInput.addEventListener('change', () => {
      this.rasterVisible = this.rasterInput.checked;
      this.updateRasterControl();
      if (this.map?.getLayer('iiif-raster')) {
        this.map.setLayoutProperty('iiif-raster', 'visibility', this.rasterVisible ? 'visible' : 'none');
      }
      if (this.warpedMapLayer?.renderer) this.warpedMapLayer.setLayerOptions({ visible: this.rasterVisible });
    });
    this.opacityInput.addEventListener('input', () => {
      this.rasterOpacity = Number(this.opacityInput.value);
      this.updateRasterControl();
      if (this.map?.getLayer('iiif-raster')) {
        this.map.setPaintProperty('iiif-raster', 'raster-opacity', this.rasterOpacity);
      }
      if (this.warpedMapLayer?.renderer) this.warpedMapLayer.setOpacity(this.rasterOpacity);
    });
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    document.addEventListener('keydown', this.onKeyDown);
    this.updateRasterControl();

    const initializeLayers = () => {
      if (this.destroyed) return;
      this.mapReady = true;
      this.addRaster();
      this.addGeoJsonLayers();
      this.addGeoreferenceOverlays();
      this.fitToFeatures();
      if (this.map.once && this.map.queryRenderedFeatures) {
        this.map.once('idle', () => {
          this.host.dataset.gcpRenderedCount = String(
            this.map.queryRenderedFeatures(undefined, { layers: ['navplace-points'] }).length
          );
          if (!this.initialFeatureSelected) {
            this.initialFeatureSelected = true;
            const feature = this.featureCollection?.features?.find((entry) =>
              entry.properties?._scope === 'annotation');
            if (feature) this.onInitialFeature?.(feature);
          }
        });
      }
    };
    this.map.on('load', initializeLayers);
    this.map.on('style.load', initializeLayers);
    this.map.once?.('idle', initializeLayers);
    this.map.on('error', (event) => {
      if (event.sourceId === 'iiif-raster') {
        this.error.textContent = 'Could not load the raster overlay. Check the image URL and CORS permissions.';
        console.error('Could not load the map raster overlay:', event.error);
      }
    });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
  }

  addGeoJsonLayers() {
    if (!this.map) return;

    if (this.map.getSource('navplace')) {
      this.map.getSource('navplace').setData(this.featureCollection);
      return;
    }
    if (!this.featureCollection?.features?.length) return;

    this.map.addSource('navplace', {
      type: 'geojson',
      data: this.featureCollection,
    });

    this.map.addLayer({
      id: 'navplace-polygons',
      type: 'fill',
      source: 'navplace',
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: {
        'fill-color': '#9333ea',
        'fill-opacity': 0.22,
      },
    });

    this.map.addLayer({
      id: 'navplace-lines',
      type: 'line',
      source: 'navplace',
      filter: ['in', ['geometry-type'], ['literal', ['LineString', 'MultiLineString', 'Polygon']]],
      paint: {
        'line-color': '#a855f7',
        'line-width': 2.5,
      },
    });

    this.map.addLayer({
      id: 'navplace-points',
      type: 'circle',
      source: 'navplace',
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-radius': 10,
        'circle-color': '#9333ea',
        'circle-stroke-width': 3,
        'circle-stroke-color': '#ffffff',
      },
    });

    if (this.geoListenersBound) return;
    this.geoListenersBound = true;
    ['navplace-points', 'navplace-lines', 'navplace-polygons'].forEach((layerId) => {
      this.map.on('click', layerId, (e) => {
        const rendered = e.features?.[0];
        const feat = rendered?.properties?._scope === 'annotation'
          ? this.featureCollection.features.find((feature) => feature.properties?._scope === 'annotation' &&
              feature.properties?._geoKey === rendered.properties._geoKey)
          : rendered;
        if (!feat) return;
        const props = feat.properties || {};
        const title = props._title || 'Location';
        const cIdx =
          props._canvasIndex !== null &&
          props._canvasIndex !== undefined &&
          props._canvasIndex !== ''
            ? Number(props._canvasIndex)
            : null;

        this.popup?.remove();
        this.popup = new Popup({ closeButton: true, maxWidth: '240px' })
          .setLngLat(e.lngLat)
          .setHTML(
            `<div class="text-xs text-slate-900 space-y-1">
              <div class="font-semibold">${escapeHtml(title)}</div>
              ${
                cIdx !== null && !Number.isNaN(cIdx)
                  ? `<button type="button" data-map-goto-canvas="${cIdx}" class="text-[11px] font-medium text-purple-700 underline">Jump to Canvas ${cIdx + 1} &rarr;</button>`
                  : ''
              }
            </div>`
          )
          .addTo(this.map);

        const popupEl = this.popup.getElement();
        popupEl?.addEventListener('click', (ev) => {
          const btn = ev.target.closest('[data-map-goto-canvas]');
          if (btn && typeof this.onSelectCanvas === 'function') {
            if (feat.properties?._scope === 'annotation') this.onSelectCanvas(Number(btn.dataset.mapGotoCanvas), feat);
            else this.onSelectCanvas(Number(btn.dataset.mapGotoCanvas));
          }
        });

        this.onSelectFeature?.(feat, { canvasIndex: cIdx });
      });

      this.map.on('mouseenter', layerId, () => {
        if (this.map) this.map.getCanvas().style.cursor = 'pointer';
      });
      this.map.on('mouseleave', layerId, () => {
        if (this.map) this.map.getCanvas().style.cursor = '';
      });
    });
  }


  focusFeature(feature) {
    if (!this.map || !feature?.geometry) return;
    const coords = [];
    collectCoords(feature.geometry, coords);
    if (!coords.length) return;

    if (coords.length === 1) {
      this.map.flyTo({ center: coords[0], zoom: 12, duration: 500 });
    } else {
      const bounds = coords.reduce(
        (b, c) => b.extend(c),
        new LngLatBounds(coords[0], coords[0])
      );
      this.map.fitBounds(bounds, { padding: 48, maxZoom: 14, duration: 500 });
    }

    const title = feature.properties?._title || 'Location';
    this.popup?.remove();
    this.popup = new Popup({ closeButton: true, maxWidth: '240px' })
      .setLngLat(coords[0])
      .setHTML(`<div class="text-xs text-slate-900 font-semibold">${escapeHtml(title)}</div>`)
      .addTo(this.map);
  }

  panBy(x, y) {
    this.map?.panBy([x * 100, y * 100], { duration: 0 });
  }

  setData(featureCollection) {
    if (JSON.stringify(this.featureCollection) === JSON.stringify(featureCollection)) return;
    this.featureCollection = featureCollection;
    if (!this.map) return;
    if (this.mapReady) {
      this.addGeoJsonLayers();
      this.fitToFeatures();
    } else {
      this.map.once('load', () => {
        if (!this.destroyed) {
          this.addGeoJsonLayers();
          this.fitToFeatures();
        }
      });
    }
  }

  fitToFeatures() {
    if (!this.map) return;
    const coords = [];
    (this.featureCollection?.features || []).forEach((f) => collectCoords(f.geometry, coords));
    if (!coords.length && this.raster) coords.push(...this.raster.coordinates);
    const warpedBounds = this.warpedMapLayer?.getBounds?.();
    if (warpedBounds) this.map.fitBounds(warpedBounds, { padding: 48, maxZoom: 14, duration: 500 });
    if (!coords.length) return;

    if (coords.length === 1) {
      this.map.flyTo({ center: coords[0], zoom: 11, duration: 500 });
      return;
    }

    const bounds = coords.reduce(
      (b, c) => b.extend(c),
      new LngLatBounds(coords[0], coords[0])
    );
    this.map.fitBounds(bounds, { padding: 48, maxZoom: 14, duration: 500 });
  }

  resize() {
    this.map?.resize();
  }

  updateRasterControl() {
    const hasGeoreferences = this.georeferences.length > 0;
    const hasOverlay = Boolean(this.raster) || hasGeoreferences;
    const showControls = hasOverlay && (this.fullSize || this.pseudoFullscreen || this.isNativeFullscreen());
    if (!showControls && hasOverlay) {
      this.rasterVisible = true;
      this.rasterOpacity = 1;
      this.applyRasterState();
    }
    this.rasterControl.hidden = !showControls;
    this.baseControl.hidden = !showControls || this.baseMaps.length < 2;
    this.rasterLabel.textContent = hasGeoreferences
      ? `Show georeferenced overlay${hasGeoreferences && this.georeferences.length > 1 ? 's' : ''}`
      : 'Show raster overlay';
    this.rasterInput.checked = this.rasterVisible;
    this.opacityControl.hidden = !showControls || !this.rasterVisible;
    this.opacityInput.value = String(this.rasterOpacity);
    const percent = `${Number((this.rasterOpacity * 100).toFixed(2))}%`;
    this.opacityValue.textContent = percent;
    this.opacityInput.setAttribute('aria-valuetext', percent);
    this.rasterAttribution.textContent = this.raster?.attribution || (hasGeoreferences ? 'Warped with Allmaps' : '');
    this.rasterAttribution.hidden = !this.rasterVisible || (!this.raster?.attribution && !hasGeoreferences);
  }

  applyRasterState() {
    if (this.map?.getLayer('iiif-raster')) {
      this.map.setLayoutProperty('iiif-raster', 'visibility', this.rasterVisible ? 'visible' : 'none');
      this.map.setPaintProperty('iiif-raster', 'raster-opacity', this.rasterOpacity);
    }
    if (this.warpedMapLayer?.renderer) {
      this.warpedMapLayer.setLayerOptions({ visible: this.rasterVisible });
      this.warpedMapLayer.setOpacity(this.rasterOpacity);
    }
  }

  addRaster() {
    if (!this.map || !this.raster) return;
    this.map.addSource('iiif-raster', { type: 'image', url: this.raster.url, coordinates: this.raster.coordinates });
    this.map.addLayer({ id: 'iiif-raster', type: 'raster', source: 'iiif-raster',
      layout: { visibility: this.rasterVisible ? 'visible' : 'none' },
      paint: { 'raster-opacity': this.rasterOpacity } },
    this.map.getLayer('navplace-polygons') ? 'navplace-polygons' : undefined);
  }

  async addGeoreferenceOverlays() {
    if (!this.map || !this.mapReady || !this.georeferences.length) return;
    const generation = ++this.georeferenceGeneration;
    try {
      const { WarpedMapLayer } = await import('@allmaps/maplibre');
      if (generation !== this.georeferenceGeneration || this.destroyed) return;
      if (this.warpedMapLayer) {
        if (this.map.getLayer(this.warpedMapLayer.id)) this.map.removeLayer(this.warpedMapLayer.id);
        this.warpedMapLayer = null;
      }

      const layer = new WarpedMapLayer({ layerId: 'iiif-georeference', opacity: this.rasterOpacity });
      this.map.addLayer(layer, this.map.getLayer('navplace-polygons') ? 'navplace-polygons' : undefined);
      this.warpedMapLayer = layer;
      if (!layer.renderer) throw new Error('Warped map renderer was not attached to MapLibre.');
      if (generation !== this.georeferenceGeneration || this.destroyed) return;
      this.error.textContent = '';
      for (const overlay of this.georeferences) {
        const results = layer.addGeoreferenceAnnotation(overlay.annotation, undefined, { failureMode: 'best-effort' });
        const failure = results.find((result) => result.ok === false);
        if (failure) {
          this.error.textContent = `Could not render ${overlay.title || 'a georeferenced image'}: ${failure.error.message}`;
        }
      }
      layer.setLayerOptions({ visible: this.rasterVisible });
      layer.setOpacity(this.rasterOpacity);
      this.host.dataset.warpedMapCount = String(layer.getMapIds().length);
      this.host.dataset.warpedMapVisible = String(this.rasterVisible);
      this.addGeoJsonLayers();
      for (const layerId of ['navplace-polygons', 'navplace-lines', 'navplace-points']) {
        if (this.map.getLayer(layerId)) this.map.moveLayer(layerId);
      }
      this.map.triggerRepaint();
      this.map.once('idle', () => this.map?.triggerRepaint());
      const bounds = layer.getBounds();
      if (bounds) this.map.fitBounds(bounds, { padding: 48, maxZoom: 14, duration: 500 });
    } catch (error) {
      this.error.textContent = `Could not initialize the georeferenced overlay: ${error.message}`;
      console.error('Could not initialize georeferenced overlays:', error);
    }
  }

  setBaseMap(style) {
    if (!this.map || !style) return;
    this.error.textContent = '';
    this.mapReady = false;
    this.georeferenceGeneration += 1;
    const generation = this.georeferenceGeneration;
    this.warpedMapLayer = null;
    this.map.setStyle(style, { diff: false });
    this.map.once('style.load', () => {
      if (this.destroyed || generation !== this.georeferenceGeneration) return;
      this.mapReady = true;
      this.addRaster();
      this.addGeoJsonLayers();
      this.addGeoreferenceOverlays().then(() => this.applyRasterState());
    });
  }

  setRaster(raster) {
    if (JSON.stringify(this.raster) === JSON.stringify(raster)) return;
    this.raster = raster;
    this.rasterVisible = false;
    this.rasterOpacity = raster?.opacity ?? 0.7;
    this.error.textContent = '';
    this.updateRasterControl();
    if (!this.mapReady) return;
    if (this.map.getLayer('iiif-raster')) this.map.removeLayer('iiif-raster');
    if (this.map.getSource('iiif-raster')) this.map.removeSource('iiif-raster');
    this.addRaster();
    if (!this.featureCollection?.features?.length) this.fitToFeatures();
  }

  setGeoreferenceOverlays(georeferences) {
    const next = Array.isArray(georeferences) ? georeferences : [];
    if (JSON.stringify(this.georeferences) === JSON.stringify(next)) return;
    this.georeferences = next;
    this.rasterVisible = false;
    this.error.textContent = '';
    this.updateRasterControl();
    if (!this.mapReady) return;
    this.georeferenceGeneration += 1;
    if (this.warpedMapLayer) {
      if (this.map.getLayer(this.warpedMapLayer.id)) this.map.removeLayer(this.warpedMapLayer.id);
      this.warpedMapLayer = null;
    }
    this.addGeoreferenceOverlays();
  }

  isNativeFullscreen() {
    return this.host.getRootNode().fullscreenElement === this.host || document.fullscreenElement === this.host;
  }

  updateFullscreen() {
    if (this.destroyed) return;
    const active = this.pseudoFullscreen || this.isNativeFullscreen();
    const label = active ? 'Exit fullscreen map' : 'Fullscreen map';
    this.fullscreenButton.setAttribute('aria-pressed', String(active));
    this.fullscreenButton.setAttribute('aria-label', label);
    this.fullscreenButton.title = label;
    this.fullscreenButton.classList.toggle('maplibregl-ctrl-fullscreen', !active);
    this.fullscreenButton.classList.toggle('maplibregl-ctrl-shrink', active);
    const opacityFocused = this.opacityInput === this.host.getRootNode().activeElement;
    this.updateRasterControl();
    if (!active && opacityFocused) this.fullscreenButton.focus();
    this.resize();
  }

  async toggleFullscreen() {
    if (this.pseudoFullscreen) {
      this.exitPseudoFullscreen();
    } else if (this.isNativeFullscreen()) {
      try {
        await document.exitFullscreen();
      } catch (error) {
        this.error.textContent = `Unable to exit fullscreen: ${error.message}`;
      }
    } else if (this.host.requestFullscreen && document.fullscreenEnabled) {
      try {
        await this.host.requestFullscreen();
        if (this.destroyed && this.isNativeFullscreen()) await document.exitFullscreen();
      } catch (error) {
        if (!this.destroyed) {
          this.error.textContent = `Fullscreen unavailable; using expanded map: ${error.message}`;
          this.enterPseudoFullscreen();
        }
      }
    } else {
      this.enterPseudoFullscreen();
    }
  }

  enterPseudoFullscreen() {
    this.pseudoFullscreen = true;
    this.host.classList.add('iiif-map-expanded');
    this.updateFullscreen();
  }

  exitPseudoFullscreen() {
    this.pseudoFullscreen = false;
    this.host.classList.remove('iiif-map-expanded');
    this.updateFullscreen();
  }

  destroy() {
    this.destroyed = true;
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    document.removeEventListener('keydown', this.onKeyDown);
    if (this.isNativeFullscreen() && document.exitFullscreen) {
      document.exitFullscreen().catch((error) => console.error('Unable to exit map fullscreen:', error));
    }
    this.host.classList.remove('iiif-map-expanded');
    this.resizeObserver?.disconnect();
    this.popup?.remove();
    this.georeferenceGeneration += 1;
    if (this.warpedMapLayer && this.map?.getLayer(this.warpedMapLayer.id)) {
      this.map.removeLayer(this.warpedMapLayer.id);
    }
    this.map?.remove();
    this.map = null;
    this.container.innerHTML = '';
  }
}