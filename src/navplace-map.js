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
    raster = null,
    onSelectCanvas = null,
    onSelectFeature = null,
  } = {}) {
    this.container = container;
    this.featureCollection = featureCollection;
    this.mapStyle = mapStyle || DEFAULT_STYLE;
    this.onSelectCanvas = onSelectCanvas;
    this.onSelectFeature = onSelectFeature;
    this.raster = raster;
    this.rasterVisible = false;
    this.rasterOpacity = raster?.opacity ?? 0.7;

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
      attributionControl: true,
    });

    this.map.addControl(new NavigationControl({ showCompass: true }), 'top-right');
    this.host = host;
    this.controls = document.createElement('div');
    this.controls.className = 'iiif-map-controls';
    this.controls.innerHTML = `<div class="maplibregl-ctrl maplibregl-ctrl-group">
        <button type="button" data-map-fullscreen class="maplibregl-ctrl-fullscreen" aria-pressed="false" aria-label="Fullscreen map" title="Fullscreen map"><span class="maplibregl-ctrl-icon" aria-hidden="true"></span></button>
      </div>
      <label data-map-raster-control hidden><input type="checkbox" data-map-raster> Show raster overlay</label>
      <label data-map-opacity-control hidden>Overlay opacity: <span data-map-opacity-value></span>
        <input type="range" data-map-opacity min="0" max="1" step="any" aria-label="Overlay opacity">
      </label>
      <div data-map-error role="alert"></div>`;
    host.append(this.controls);
    this.rasterAttribution = document.createElement('div');
    this.rasterAttribution.className = 'iiif-map-raster-attribution';
    host.append(this.rasterAttribution);
    this.fullscreenButton = this.controls.querySelector('[data-map-fullscreen]');
    this.rasterControl = this.controls.querySelector('[data-map-raster-control]');
    this.rasterInput = this.controls.querySelector('[data-map-raster]');
    this.opacityControl = this.controls.querySelector('[data-map-opacity-control]');
    this.opacityInput = this.controls.querySelector('[data-map-opacity]');
    this.opacityValue = this.controls.querySelector('[data-map-opacity-value]');
    this.error = this.controls.querySelector('[data-map-error]');
    this.fullscreenButton.addEventListener('click', () => this.toggleFullscreen());
    this.rasterInput.addEventListener('change', () => {
      this.rasterVisible = this.rasterInput.checked;
      this.updateRasterControl();
      if (this.map?.getLayer('iiif-raster')) {
        this.map.setLayoutProperty('iiif-raster', 'visibility', this.rasterVisible ? 'visible' : 'none');
      }
    });
    this.opacityInput.addEventListener('input', () => {
      this.rasterOpacity = Number(this.opacityInput.value);
      this.updateRasterControl();
      if (this.map?.getLayer('iiif-raster')) {
        this.map.setPaintProperty('iiif-raster', 'raster-opacity', this.rasterOpacity);
      }
    });
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    document.addEventListener('keydown', this.onKeyDown);
    this.updateRasterControl();

    this.map.on('load', () => {
      if (this.destroyed) return;
      this.mapReady = true;
      this.addRaster();
      this.addGeoJsonLayers();
      this.fitToFeatures();
    });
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
        'circle-radius': 7,
        'circle-color': '#9333ea',
        'circle-stroke-width': 2.5,
        'circle-stroke-color': '#ffffff',
      },
    });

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
    this.rasterControl.hidden = !this.raster;
    this.rasterInput.checked = this.rasterVisible;
    this.opacityControl.hidden = !this.raster || !this.rasterVisible || !(this.pseudoFullscreen || this.isNativeFullscreen());
    this.opacityInput.value = String(this.rasterOpacity);
    const percent = `${Number((this.rasterOpacity * 100).toFixed(2))}%`;
    this.opacityValue.textContent = percent;
    this.opacityInput.setAttribute('aria-valuetext', percent);
    this.rasterAttribution.textContent = this.raster?.attribution || '';
    this.rasterAttribution.hidden = !this.rasterVisible || !this.raster?.attribution;
  }

  addRaster() {
    if (!this.map || !this.raster) return;
    this.map.addSource('iiif-raster', { type: 'image', url: this.raster.url, coordinates: this.raster.coordinates });
    this.map.addLayer({ id: 'iiif-raster', type: 'raster', source: 'iiif-raster',
      layout: { visibility: this.rasterVisible ? 'visible' : 'none' },
      paint: { 'raster-opacity': this.rasterOpacity } },
    this.map.getLayer('navplace-polygons') ? 'navplace-polygons' : undefined);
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
    this.map?.remove();
    this.map = null;
    this.container.innerHTML = '';
  }
}