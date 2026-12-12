import OpenSeadragon from 'openseadragon';
import { preserveSecureTileUrls } from './iiif-tile-source.js';
import { sanitizeHtml } from './sanitize.js';

const DEFAULT_FILTERS = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  sepia: 0,
  blur: 0,
  opacity: 100,
  gamma: 1,
  sharpen: 0,
  invert: false,
  grayscale: false,
};
let nextSvgFilterId = 0;

export class OsdController {
  constructor(element, { onAnnotationClick = null, onTransformChange = null } = {}) {
    this.element = element;
    this.onAnnotationClick = onAnnotationClick;
    this.onTransformChange = onTransformChange;
    this.overlays = [];
    this.paintedAnnotations = [];
    this.pendingAnnotationHandler = null;
    this.pendingAnnotations = [];
    this.pendingFocus = null;
    this.imageGeneration = 0;
    this.awaitingImage = false;
    this.initialFitPending = false;
    this.geographicRegion = null;
    this.structureRegion = null;
    this.showAnnotations = true;
    this.transform = { rotation: 0, flipHorizontal: false, flipVertical: false };
    this.filters = { ...DEFAULT_FILTERS };

    this.osd = OpenSeadragon({
      element: this.element,
      showNavigationControl: false,
      crossOriginPolicy: 'Anonymous',
      animationTime: 0.4,
      blendTime: 0.1,
      maxZoomPixelRatio: 2.5,
      visibilityRatio: 1,
      homeFillsViewer: false,
      minZoomImageRatio: 0.75,
      constrainDuringPan: true,
    });
    this.osd.canvas.setAttribute('role', 'group');
    this.osd.canvas.setAttribute('aria-label', 'Image viewer. Use arrow keys to pan and plus or minus to zoom.');
    this.resizeObserver = typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => this.resize())
      : null;
    this.resizeObserver?.observe(this.element);
    this.svgFilterId = `iiif-image-filter-${++nextSvgFilterId}`;
    this.svgFilter = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svgFilter.setAttribute('width', '0');
    this.svgFilter.setAttribute('height', '0');
    this.svgFilter.setAttribute('aria-hidden', 'true');
    this.svgFilter.style.position = 'absolute';
    this.svgFilter.innerHTML = `<filter id="${this.svgFilterId}" color-interpolation-filters="sRGB">
      <feComponentTransfer in="SourceGraphic" result="gamma">
        <feFuncR type="gamma" amplitude="1" exponent="1" offset="0"/>
        <feFuncG type="gamma" amplitude="1" exponent="1" offset="0"/>
        <feFuncB type="gamma" amplitude="1" exponent="1" offset="0"/>
      </feComponentTransfer>
      <feConvolveMatrix in="gamma" order="3" kernelMatrix="0 0 0 0 1 0 0 0 0" preserveAlpha="true"/>
    </filter>`;
    this.element.prepend(this.svgFilter);
    this.onRotate = ({ degrees }) => {
      if (this.applyingTransform) return;
      const { flipHorizontal, flipVertical } = this.transform;
      const angle = flipHorizontal !== flipVertical ? -degrees : degrees;
      this.transform.rotation = ((angle - (flipVertical ? 180 : 0)) % 360 + 360) % 360;
      this.onTransformChange?.(this.transform);
    };
    this.onFlip = () => {
      if (this.applyingTransform) return;
      const quarterTurns = this.transform.rotation / 90;
      const axis = Number.isInteger(quarterTurns) && quarterTurns % 2 ? 'flipVertical' : 'flipHorizontal';
      this.transform[axis] = !this.transform[axis];
      if (!Number.isInteger(quarterTurns)) this.transform.rotation = (360 - this.transform.rotation) % 360;
      this.onTransformChange?.(this.transform);
    };
    this.osd.addHandler('rotate', this.onRotate);
    this.osd.addHandler('flip', this.onFlip);
  }

  open(tileSource, annotations = [], focusAnnotation = null, access = null) {
    this.clearAnnotations();
    this.element.removeAttribute('data-paged-spread');
    const generation = this.imageGeneration;
    this.paintedAnnotations = annotations.filter((annotation) => annotation.painted);
    this.pendingAnnotations = annotations.filter((a) =>
      (Array.isArray(a.xywh) && a.xywh.length === 4) || Array.isArray(a.polygon));
    this.pendingFocus = focusAnnotation;
    this.awaitingImage = true;
    this.initialFitPending = !focusAnnotation;
    const handler = () => {
      if (this.pendingAnnotationHandler !== handler) return;
      this.cancelPendingAnnotationHandler();
      this.awaitingImage = false;
      const annotations = this.pendingAnnotations;
      this.pendingAnnotations = [];
      const focus = this.pendingFocus;
      this.pendingFocus = null;
      preserveSecureTileUrls(this.osd.world.getItemAt(0), tileSource);
      this.renderAnnotationOverlays(annotations);
      this.renderStructureRegion();
      this.renderGeographicRegion();
      if (focus && this.imageGeneration === generation) this.focusAnnotation(focus);
      else if (this.imageGeneration === generation) {
        this.resize();
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (!this.initialFitPending || this.imageGeneration !== generation) return;
          this.resize();
          this.osd.viewport?.goHome(true);
          this.osd.viewport?.zoomBy(0.9, true);
          this.osd.forceRedraw?.();
          this.initialFitPending = false;
        }));
      }
    };
    this.pendingAnnotationHandler = handler;
    this.osd.addHandler('open', handler);
    const requiresCrossOrigin = typeof tileSource === 'string' || tileSource?.type !== 'image';
    this.osd.open(access ? {
      tileSource,
      crossOriginPolicy: access.protectedResource ? 'use-credentials' : 'Anonymous',
      ajaxWithCredentials: Boolean(access.protectedResource),
      loadTilesWithAjax: Boolean(access.bearer),
      ajaxHeaders: access.bearer ? { Authorization: `Bearer ${access.bearer}` } : {},
    } : requiresCrossOrigin ? tileSource : { tileSource, crossOriginPolicy: false });
  }

  addCompositeLayers(layers, canvasSize, resolveUrl) {
    const base = this.osd.world.getItemAt(0);
    if (!base || !canvasSize?.width || !canvasSize?.height) return;
    layers.filter((layer) => layer.position?.xywh).forEach(async (layer) => {
      const tileSource = layer.infoJsonUrl ? resolveUrl(layer.infoJsonUrl, 'image')
        : layer.staticUrl ? { type: 'image', url: resolveUrl(layer.staticUrl, 'image') } : null;
      if (!tileSource) return;
      this.osd.addTiledImage({
        tileSource,
        success: ({ item }) => {
          const baseSize = base.getContentSize();
          const [x, y, width, height] = layer.position.xywh;
          const rect = base.imageToViewportRectangle(
            x * baseSize.x / canvasSize.width,
            y * baseSize.y / canvasSize.height,
            width * baseSize.x / canvasSize.width,
            height * baseSize.y / canvasSize.height,
          );
          item.setPosition(rect.getTopLeft(), true);
          item.setWidth(rect.width, true);
        },
      });
    });
  }

  openContinuous(entries, { viewingDirection = 'left-to-right', activeIndex = 0, pagedSpread = false } = {}) {
    const validEntries = entries.filter((entry) => entry?.source);
    if (!validEntries.length) return;
    this.clearAnnotations();
    if (pagedSpread) this.element.dataset.pagedSpread = String(validEntries.length);
    else this.element.removeAttribute('data-paged-spread');
    const generation = this.imageGeneration;
    const first = validEntries[0];
    const horizontal = viewingDirection === 'left-to-right' || viewingDirection === 'right-to-left';
    const reverse = viewingDirection === 'right-to-left' || viewingDirection === 'bottom-to-top';
    const baseWidth = Number(first.canvasWidth) || 1;
    const rectangles = [];
    let cursor = 0;

    validEntries.forEach((entry) => {
      const width = (Number(entry.canvasWidth) || baseWidth) / baseWidth;
      const height = (Number(entry.canvasHeight) || first.canvasHeight || 1) / baseWidth;
      if (horizontal) {
        const x = reverse ? -(cursor + width) : cursor;
        rectangles.push({ x, y: 0, width, height });
        cursor += width;
      } else {
        const y = reverse ? -(cursor + height) : cursor;
        rectangles.push({ x: 0, y, width, height });
        cursor += height;
      }
    });

    let remaining = validEntries.length;
    const finishItem = () => {
      remaining -= 1;
      if (remaining !== 0 || generation !== this.imageGeneration) return;
      if (activeIndex > 0 && rectangles[activeIndex]) {
        const rect = rectangles[activeIndex];
        this.osd.viewport?.fitBounds(new OpenSeadragon.Rect(
          rect.x, rect.y, rect.width, rect.height
        ), false);
      } else {
        this.osd.viewport?.fitBounds(this.osd.world.getHomeBounds(), true);
      }
    };
    const toOpenOptions = (entry) => entry.access ? {
      tileSource: entry.source,
      crossOriginPolicy: entry.access.protectedResource ? 'use-credentials' : 'Anonymous',
      ajaxWithCredentials: Boolean(entry.access.protectedResource),
      loadTilesWithAjax: Boolean(entry.access.bearer),
      ajaxHeaders: entry.access.bearer ? { Authorization: `Bearer ${entry.access.bearer}` } : {},
    } : typeof entry.source === 'string' || entry.source?.type !== 'image'
      ? entry.source
      : { tileSource: entry.source, crossOriginPolicy: false };

    const handler = () => {
      this.cancelPendingAnnotationHandler();
      preserveSecureTileUrls(this.osd.world.getItemAt(0), first.source);
      const base = this.osd.world.getItemAt(0);
      if (base) {
        base.setPosition?.(new OpenSeadragon.Point(rectangles[0].x, rectangles[0].y), true);
        base.setWidth?.(rectangles[0].width, true);
      }
      finishItem();
      validEntries.slice(1).forEach((entry, offset) => {
        this.osd.addTiledImage({
          tileSource: toOpenOptions(entry),
          success: ({ item }) => {
            if (generation !== this.imageGeneration) {
              if (this.osd.world.getIndexOfItem(item) !== -1) this.osd.world.removeItem(item);
              return;
            }
            const rectangle = rectangles[offset + 1];
            preserveSecureTileUrls(item, entry.source);
            item.setPosition(new OpenSeadragon.Point(rectangle.x, rectangle.y), true);
            item.setWidth(rectangle.width, true);
            finishItem();
          },
          error: finishItem,
        });
      });
    };
    this.pendingAnnotationHandler = handler;
    this.osd.addHandler('open', handler);
    this.osd.open(toOpenOptions(first));
  }

  setStructureRegion(xywh = null, canvasSize = null) {
    this.structureRegion = Array.isArray(xywh) && xywh.length === 4
      ? { xywh: [...xywh], canvasSize: canvasSize && Number(canvasSize.width) && Number(canvasSize.height)
          ? { width: Number(canvasSize.width), height: Number(canvasSize.height) } : null }
      : null;
    if (!this.awaitingImage) this.renderStructureRegion();
  }

  renderStructureRegion() {
    this.overlays
      .filter(({ element }) => element.dataset.activeRegion === 'true')
      .forEach(({ element }) => {
        try { this.osd.removeOverlay(element); } catch {}
      });
    this.overlays = this.overlays.filter(({ element }) => element.dataset.activeRegion !== 'true');
    if (!this.structureRegion) return;
    const tiledImage = this.osd.world.getItemAt(0);
    if (!tiledImage) return;
    const rect = this.annotationRectangle(
      this.structureRegion.xywh,
      this.structureRegion.canvasSize,
      tiledImage,
    );
    const element = document.createElement('div');
    element.className = 'iiif-anno-overlay is-active';
    element.dataset.activeRegion = 'true';
    element.setAttribute('aria-hidden', 'true');
    element.style.border = '3px solid #f59e0b';
    element.style.background = 'rgba(245, 158, 11, 0.22)';
    element.style.boxShadow = '0 0 0 2px rgba(245, 158, 11, 0.35)';
    this.osd.addOverlay({ element, location: rect });
    this.overlays.push({ element, anno: { xywh: this.structureRegion.xywh, highlight: true }, rect });
  }

  clearAnnotations() {
    this.imageGeneration += 1;
    this.cancelPendingAnnotationHandler();
    this.pendingAnnotations = [];
    this.pendingFocus = null;
    this.awaitingImage = false;
    this.paintedAnnotations = [];
    this.geographicRegion = null;
    this.clearOverlays();
  }

  cancelPendingAnnotationHandler() {
    if (!this.pendingAnnotationHandler) return;
    this.osd.removeHandler('open', this.pendingAnnotationHandler);
    this.pendingAnnotationHandler = null;
  }

  setGeographicRegion(region = null) {
    this.geographicRegion = region?.xywh?.length === 4
      ? {
          xywh: [...region.xywh],
          canvasSize: region.canvasSize?.width && region.canvasSize?.height
            ? { width: region.canvasSize.width, height: region.canvasSize.height }
            : null,
        }
      : null;
    this.renderGeographicRegion();
  }

  renderGeographicRegion() {
    this.overlays
      .filter(({ element }) => element.dataset.geographicRegion === 'true')
      .forEach(({ element }) => {
        try { this.osd.removeOverlay(element); } catch {}
      });
    this.overlays = this.overlays.filter(({ element }) => element.dataset.geographicRegion !== 'true');
    if (!this.geographicRegion || this.awaitingImage) return;
    const tiledImage = this.osd.world.getItemAt(0);
    if (!tiledImage) return;
    const rect = this.annotationRectangle(
      this.geographicRegion.xywh,
      this.geographicRegion.canvasSize,
      tiledImage,
    );
    const element = document.createElement('div');
    element.className = 'iiif-anno-overlay iiif-geographic-region is-active';
    element.dataset.geographicRegion = 'true';
    element.setAttribute('aria-hidden', 'true');
    element.style.pointerEvents = 'none';
    element.style.zIndex = '90';
    element.style.border = '3px solid #22c55e';
    element.style.background = 'rgba(34, 197, 94, 0.12)';
    element.style.boxShadow = '0 0 0 2px rgba(34, 197, 94, 0.30)';
    this.osd.addOverlay({ element, location: rect });
    this.overlays.push({
      element,
      anno: { xywh: this.geographicRegion.xywh, geographicRegion: true },
      rect,
    });
  }

  renderAnnotationOverlays(annotations) {
    const renderedAnnotations = [
      ...this.paintedAnnotations,
      ...(annotations || []).filter((annotation) => !annotation.painted),
    ];
    if (this.awaitingImage) {
      this.pendingAnnotations = renderedAnnotations;
      return;
    }
    this.clearOverlays();
    const tiledImage = this.osd.world.getItemAt(0);
    if (!tiledImage) return;

    renderedAnnotations.forEach((anno, idx) => {
      if (anno.painted && anno.type === 'text' && anno.xywh) {
        this.renderPaintedText(anno, idx);
        return;
      }
      if (anno.painted) return;
      if (anno.polygon) {
        this.renderPolygonOverlay(anno, idx);
        return;
      }

      const rect = this.annotationRectangle(anno.xywh, anno.canvasSize, tiledImage);

      const el = document.createElement('div');
      el.className = 'iiif-anno-overlay';
      if (anno.layerOverlay) {
        el.dataset.activeLayerAnnotation = 'true';
        el.style.zIndex = '100';
      }
      if (anno.highlight) el.classList.add('is-active');
      if (anno.highlight) {
        el.setAttribute('data-active-region', 'true');
        el.style.border = '3px solid #f59e0b';
        el.style.background = 'rgba(245, 158, 11, 0.22)';
        el.style.boxShadow = '0 0 0 2px rgba(245, 158, 11, 0.35)';
      }
      if (anno.point) el.classList.add('iiif-anno-point');
      if (anno.targetStyleClass) el.classList.add(anno.targetStyleClass);
      if (anno.bodyStyleClass) {
        el.classList.add(anno.bodyStyleClass);
        el.style.background = 'transparent';
      }
      el.dataset.annoIndex = String(idx);
      el.title = anno.text.replace(/<[^>]+>/g, '').slice(0, 140);
      el.setAttribute('aria-hidden', 'true');
      if (!this.showAnnotations && !anno.highlight) {
        el.classList.add('hidden');
        el.style.visibility = 'hidden';
      }

      const followAnnotation = (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (!anno.linkTarget) this.focusAnnotation(anno);
        this.onAnnotationClick?.(anno, idx);
      };
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      el.addEventListener('click', followAnnotation);

      this.osd.addOverlay({ element: el, location: rect });
      this.overlays.push({ element: el, anno, rect });
    });
  }

  renderPaintedText(painted, idx) {
    const tiledImage = this.osd.world.getItemAt(0);
    if (!tiledImage || !Array.isArray(painted.xywh)) return;
    const [, , width, height] = painted.xywh;
    const rect = this.annotationRectangle(painted.xywh, painted.canvasSize, tiledImage);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('iiif-painted-text');
    svg.dataset.annoIndex = String(idx);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const foreignObject = document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject');
    foreignObject.setAttribute('width', String(width));
    foreignObject.setAttribute('height', String(height));
    const content = document.createElement('div');
    content.className = 'iiif-painted-text-content';
    content.innerHTML = sanitizeHtml(painted.value, 'relaxed', { paintedStyles: true });
    content.lang = painted.language || '';
    foreignObject.append(content);
    svg.append(foreignObject);
    this.osd.addOverlay({ element: svg, location: rect });
    this.overlays.push({ element: svg, anno: painted, rect });
  }

  renderPolygonOverlay(anno, idx) {
    const tiledImage = this.osd.world.getItemAt(0);
    if (!tiledImage || !anno.polygon?.length) return;
    const points = anno.polygon.map(([x, y]) => {
      const [scaledX, scaledY] = this.scaleCanvasCoordinates(x, y, anno.canvasSize, tiledImage);
      return tiledImage.imageToViewportCoordinates(scaledX, scaledY);
    });
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const maxX = Math.max(...xs);
    const maxY = Math.max(...ys);
    const rect = new OpenSeadragon.Rect(minX, minY, maxX - minX, maxY - minY);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('iiif-anno-polygon');
    if (anno.layerOverlay) svg.dataset.activeLayerAnnotation = 'true';
    if (anno.layerOverlay) svg.style.zIndex = '100';
    svg.dataset.annoIndex = String(idx);
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    polygon.setAttribute('points', points.map((point) =>
      `${(point.x - minX) / (maxX - minX) * 100},${(point.y - minY) / (maxY - minY) * 100}`
    ).join(' '));
    svg.append(polygon);
    if (!this.showAnnotations) svg.classList.add('hidden');
    svg.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.onAnnotationClick?.(anno, idx);
    });
    this.osd.addOverlay({ element: svg, location: rect });
    this.overlays.push({ element: svg, anno, rect });
  }

  focusAnnotation(anno) {
    if (!anno?.xywh && !anno?.polygon) return;
    if (this.awaitingImage) {
      this.pendingFocus = anno;
      return;
    }
    const tiledImage = this.osd.world.getItemAt(0);
    if (!tiledImage) return;

    let rect;
    if (Array.isArray(anno.polygon) && anno.polygon.length) {
      const size = tiledImage.getContentSize();
      const scaleX = anno.canvasSize ? size.x / anno.canvasSize.width : 1;
      const scaleY = anno.canvasSize ? size.y / anno.canvasSize.height : 1;
      const points = anno.polygon.map(([x, y]) =>
        tiledImage.imageToViewportCoordinates(x * scaleX, y * scaleY));
      const xs = points.map((point) => point.x);
      const ys = points.map((point) => point.y);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      rect = new OpenSeadragon.Rect(
        minX,
        minY,
        Math.max(...xs) - minX,
        Math.max(...ys) - minY,
      );
    } else {
      let [x, y, w, h] = anno.xywh;
      if (anno.canvasSize) {
        const size = tiledImage.getContentSize();
        const scaleX = size.x / anno.canvasSize.width;
        const scaleY = size.y / anno.canvasSize.height;
        [x, y, w, h] = [x * scaleX, y * scaleY, w * scaleX, h * scaleY];
      }
      rect = tiledImage.imageToViewportRectangle(x, y, w, h);
    }
    if (anno.exactView) {
      this.syncViewportSize();
      this.osd.viewport.fitBounds(rect.rotate(-this.osd.viewport.getRotation()), true);
      return;
    }

    // Add slight breathing room around the target region
    const padded = new OpenSeadragon.Rect(
      rect.x - rect.width * 0.25,
      rect.y - rect.height * 0.25,
      rect.width * 1.5,
      rect.height * 1.5
    );
    this.osd.viewport.fitBounds(padded, false);

    this.overlays.forEach(({ element, anno: item }) => {
      element.classList.toggle('is-active', item === anno);
    });
  }

  scaleCanvasCoordinates(x, y, canvasSize, tiledImage) {
    if (!canvasSize?.width || !canvasSize?.height) return [x, y];
    const size = tiledImage.getContentSize();
    return [x * size.x / canvasSize.width, y * size.y / canvasSize.height];
  }

  annotationRectangle(xywh, canvasSize, tiledImage) {
    const [x, y, width, height] = xywh;
    if (!canvasSize?.width || !canvasSize?.height) {
      return tiledImage.imageToViewportRectangle(x, y, width, height);
    }
    const [scaledX, scaledY] = this.scaleCanvasCoordinates(x, y, canvasSize, tiledImage);
    const [scaledRight, scaledBottom] = this.scaleCanvasCoordinates(
      x + width, y + height, canvasSize, tiledImage);
    return tiledImage.imageToViewportRectangle(
      scaledX, scaledY, scaledRight - scaledX, scaledBottom - scaledY);
  }

  getViewRegion() {
    if (this.awaitingImage) throw new Error('Wait for the image to finish loading before sharing.');
    const item = this.osd.world.getItemAt(0);
    if (!item) throw new Error('No image is available to share.');
    this.syncViewportSize();
    const rect = item.viewportToImageRectangle(this.osd.viewport.getBoundsNoRotate(true), true);
    const region = [rect.x, rect.y, rect.width, rect.height];
    if (region.some((value) => !Number.isFinite(value)) || rect.width <= 0 || rect.height <= 0) {
      throw new Error('The current image region cannot be shared.');
    }
    return region;
  }

  syncViewportSize() {
    const viewport = this.osd.viewport;
    const size = viewport.getContainerSize();
    if (this.element.clientWidth > 0 && this.element.clientHeight > 0 &&
        (size.x !== this.element.clientWidth || size.y !== this.element.clientHeight)) {
      viewport.resize();
    }
  }

  setAnnotationsVisible(visible) {
    this.showAnnotations = Boolean(visible);
    this.overlays.forEach(({ element, anno }) => {
      if (anno?.painted) return;
      element.classList.toggle('hidden', !this.showAnnotations);
      element.style.visibility = this.showAnnotations ? '' : 'hidden';
    });
  }

  clearOverlays() {
    this.overlays.forEach(({ element }) => {
      try {
        this.osd.removeOverlay(element);
      } catch {
        // Ignore if world already cleared
      }
    });
    this.overlays = [];
  }

  zoomBy(factor) {
    this.osd.viewport?.zoomBy(factor);
  }

  panBy(x, y) {
    const viewport = this.osd.viewport;
    if (!viewport) return;
    const bounds = viewport.getBounds(true);
    viewport.panBy(new OpenSeadragon.Point(x * bounds.width * 0.2, y * bounds.height * 0.2));
    viewport.applyConstraints();
  }

  goHome() {
    this.osd.viewport?.goHome();
  }

  rotateBy(deg = 90) {
    this.transform.rotation = ((this.transform.rotation + deg) % 360 + 360) % 360;
    this.applyTransform();
  }

  toggleFlip(axis) {
    const key = axis === 'horizontal' ? 'flipHorizontal' : 'flipVertical';
    this.transform[key] = !this.transform[key];
    this.applyTransform();
  }

  resetTransform() {
    this.transform = { rotation: 0, flipHorizontal: false, flipVertical: false };
    this.applyTransform();
  }

  applyTransform() {
    const { rotation, flipHorizontal, flipVertical } = this.transform;
    const flipped = flipHorizontal !== flipVertical;
    const angle = (rotation + (flipVertical ? 180 : 0)) % 360;
    this.applyingTransform = true;
    try {
      this.osd.viewport.setFlip(flipped);
      this.osd.viewport.setRotation((flipped ? 360 - angle : angle) % 360, true);
    } finally {
      this.applyingTransform = false;
    }
    this.onTransformChange?.(this.transform);
  }

  setFilter(patch) {
    Object.assign(this.filters, patch);
    this.applyFilters();
  }

  resetFilters() {
    this.filters = { ...DEFAULT_FILTERS };
    this.applyFilters();
  }

  applyFilters() {
    const canvas = this.osd.canvas;
    if (!canvas) return;
    const {
      brightness, contrast, saturation, hue, sepia, blur, opacity, gamma, sharpen,
      invert, grayscale,
    } = this.filters;
    for (const fn of this.svgFilter.querySelectorAll('feFuncR, feFuncG, feFuncB')) {
      fn.setAttribute('exponent', String(gamma));
    }
    const amount = Math.max(0, Math.min(100, sharpen)) / 100;
    const edge = -amount;
    const center = 1 + 4 * amount;
    this.svgFilter.querySelector('feConvolveMatrix')?.setAttribute(
      'kernelMatrix',
      `0 ${edge} 0 ${edge} ${center} ${edge} 0 ${edge} 0`
    );
    canvas.style.filter = [
      `brightness(${brightness}%)`,
      `contrast(${contrast}%)`,
      `saturate(${saturation}%)`,
      `hue-rotate(${hue}deg)`,
      `sepia(${sepia}%)`,
      invert ? 'invert(1)' : '',
      grayscale ? 'grayscale(1)' : '',
      `opacity(${opacity}%)`,
      `blur(${blur}px)`,
      gamma === 1 && sharpen === 0 ? '' : `url(#${this.svgFilterId})`,
    ]
      .filter(Boolean)
      .join(' ');
  }

  resize() {
    this.osd.viewport?.resize();
    this.osd.viewport?.applyConstraints();
    this.osd.forceRedraw?.();
  }

  destroy() {
    this.clearAnnotations();
    this.osd.removeHandler('rotate', this.onRotate);
    this.osd.removeHandler('flip', this.onFlip);
    this.osd?.destroy();
    this.resizeObserver?.disconnect();
    this.svgFilter?.remove();
  }
}