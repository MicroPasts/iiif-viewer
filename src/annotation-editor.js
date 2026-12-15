import OpenSeadragon from 'openseadragon';
import { imageToViewerPoint, viewerToImagePoint } from './image-coordinates.js';
import { escapeHtml } from './sanitize.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const W3C_ANNO_CONTEXT = 'http://www.w3.org/ns/anno.jsonld';
const MEDIA_FRAGS_SPEC = 'http://www.w3.org/TR/media-frags/';
const ANNOTATION_TOOLS = ['rectangle', 'polygon', 'point'];

export const IIIF_VIEWER_ANNOTATION_CREATE_EVENT = 'iiif-viewer:annotation-create';
export const IIIF_VIEWER_ANNOTATION_UPDATE_EVENT = 'iiif-viewer:annotation-update';
export const IIIF_VIEWER_ANNOTATION_DELETE_EVENT = 'iiif-viewer:annotation-delete';
export const IIIF_VIEWER_ANNOTATION_SELECT_EVENT = 'iiif-viewer:annotation-select';

function generateAnnotationId(canvasId = '') {
  const uuid = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return canvasId ? `${canvasId.replace(/#.*$/, '')}/annotation/${uuid}` : `urn:uuid:${uuid}`;
}

function roundCoord(value) {
  return Math.round(Number(value) * 100) / 100;
}

export function configureAnnotate(option) {
  if (!option) return null;
  if (option === true) {
    return {
      tools: [...ANNOTATION_TOOLS],
      defaultMotivation: 'commenting',
      annotations: [],
      readOnly: false,
      onCreate: null,
      onUpdate: null,
      onDelete: null,
      onSelect: null,
    };
  }
  if (typeof option !== 'object' || Array.isArray(option)) {
    throw new TypeError('annotate must be a boolean or an options object.');
  }
  const tools = option.tools === undefined ? [...ANNOTATION_TOOLS] : option.tools;
  if (!Array.isArray(tools) || !tools.length ||
      tools.some((tool) => !ANNOTATION_TOOLS.includes(tool)) ||
      new Set(tools).size !== tools.length) {
    throw new TypeError(`annotate.tools must be a non-empty array of unique values from: ${ANNOTATION_TOOLS.join(', ')}.`);
  }
  if (option.annotations !== undefined && !Array.isArray(option.annotations)) {
    throw new TypeError('annotate.annotations must be an array of W3C Web Annotations.');
  }
  return {
    tools: [...tools],
    defaultMotivation: typeof option.defaultMotivation === 'string' && option.defaultMotivation.trim()
      ? option.defaultMotivation.trim()
      : 'commenting',
    annotations: option.annotations ? [...option.annotations] : [],
    readOnly: Boolean(option.readOnly),
    onCreate: typeof option.onCreate === 'function' ? option.onCreate : null,
    onUpdate: typeof option.onUpdate === 'function' ? option.onUpdate : null,
    onDelete: typeof option.onDelete === 'function' ? option.onDelete : null,
    onSelect: typeof option.onSelect === 'function' ? option.onSelect : null,
  };
}

function buildSelector(shape) {
  if (!shape || typeof shape !== 'object') {
    throw new TypeError('Annotation shape is required.');
  }
  if (shape.type === 'rectangle') {
    const x = roundCoord(shape.x);
    const y = roundCoord(shape.y);
    const width = roundCoord(shape.width);
    const height = roundCoord(shape.height);
    if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) {
      throw new TypeError('Rectangle shape requires finite x, y and positive width, height.');
    }
    return {
      type: 'FragmentSelector',
      conformsTo: MEDIA_FRAGS_SPEC,
      value: `xywh=pixel:${x},${y},${width},${height}`,
    };
  }
  if (shape.type === 'polygon') {
    if (!Array.isArray(shape.points) || shape.points.length < 3) {
      throw new TypeError('Polygon shape requires at least 3 points.');
    }
    const coords = shape.points.map((pt) => {
      const x = roundCoord(pt.x);
      const y = roundCoord(pt.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        throw new TypeError('Polygon points must have finite x and y coordinates.');
      }
      return `${x},${y}`;
    }).join(' ');
    return {
      type: 'SvgSelector',
      value: `<svg><polygon points="${coords}"></polygon></svg>`,
    };
  }
  if (shape.type === 'point') {
    const x = roundCoord(shape.x);
    const y = roundCoord(shape.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new TypeError('Point shape requires finite x and y coordinates.');
    }
    return {
      type: 'PointSelector',
      x,
      y,
    };
  }
  throw new TypeError(`Unsupported annotation shape type: ${shape.type}`);
}

export function createW3CAnnotation({
  id,
  canvasId,
  shape,
  text = '',
  tags = [],
  motivation = 'commenting',
  created,
  modified,
}) {
  if (!canvasId || typeof canvasId !== 'string') {
    throw new TypeError('W3C annotation requires a canvasId string.');
  }
  const now = new Date().toISOString();
  const body = [];
  const trimmedText = typeof text === 'string' ? text.trim() : '';
  if (trimmedText) {
    body.push({
      type: 'TextualBody',
      value: trimmedText,
      format: 'text/plain',
      purpose: motivation,
    });
  }
  const normalizedTags = (Array.isArray(tags) ? tags : [])
    .map((tag) => String(tag || '').trim())
    .filter(Boolean);
  for (const tag of normalizedTags) {
    body.push({
      type: 'TextualBody',
      value: tag,
      purpose: 'tagging',
    });
  }

  return {
    '@context': W3C_ANNO_CONTEXT,
    id: id || generateAnnotationId(canvasId),
    type: 'Annotation',
    motivation,
    created: created || now,
    modified: modified || now,
    body,
    target: {
      type: 'SpecificResource',
      source: canvasId,
      selector: buildSelector(shape),
    },
  };
}

function parseSvgPoints(raw) {
  const nums = String(raw || '').match(/-?\d+(?:\.\d+)?/g);
  if (!nums || nums.length < 6) return null;
  const points = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    points.push({ x: Number(nums[i]), y: Number(nums[i + 1]) });
  }
  return points.length >= 3 ? points : null;
}

function parseSelector(selector) {
  if (!selector) return null;
  if (Array.isArray(selector)) {
    for (const item of selector) {
      const parsed = parseSelector(item);
      if (parsed) return parsed;
    }
    return null;
  }
  if (typeof selector !== 'object') return null;

  if (selector.type === 'PointSelector' && Number.isFinite(Number(selector.x)) && Number.isFinite(Number(selector.y))) {
    return { type: 'point', x: Number(selector.x), y: Number(selector.y) };
  }

  if (selector.type === 'FragmentSelector' && typeof selector.value === 'string') {
    const match = selector.value.match(/xywh=(?:pixel:)?(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i);
    if (match) {
      const x = Number(match[1]);
      const y = Number(match[2]);
      const width = Number(match[3]);
      const height = Number(match[4]);
      if (width === 0 && height === 0) return { type: 'point', x, y };
      if (width > 0 && height > 0) return { type: 'rectangle', x, y, width, height };
    }
  }

  if (selector.type === 'SvgSelector' && typeof selector.value === 'string') {
    const svg = selector.value;
    const polyMatch = svg.match(/<polygon[^>]*\bpoints=["']([^"']+)["']/i);
    if (polyMatch) {
      const points = parseSvgPoints(polyMatch[1]);
      if (points) return { type: 'polygon', points };
    }
    const rectMatch = svg.match(/<rect[^>]*>/i);
    if (rectMatch) {
      const tag = rectMatch[0];
      const getAttr = (name) => {
        const m = tag.match(new RegExp(`\\b${name}=["'](-?\\d+(?:\\.\\d+)?)["']`, 'i'));
        return m ? Number(m[1]) : NaN;
      };
      const x = getAttr('x');
      const y = getAttr('y');
      const width = getAttr('width');
      const height = getAttr('height');
      if ([x, y, width, height].every(Number.isFinite) && width > 0 && height > 0) {
        return { type: 'rectangle', x, y, width, height };
      }
    }
    const circleMatch = svg.match(/<circle[^>]*>/i);
    if (circleMatch) {
      const tag = circleMatch[0];
      const cx = tag.match(/\bcx=["'](-?\d+(?:\.\d+)?)["']/i);
      const cy = tag.match(/\bcy=["'](-?\d+(?:\.\d+)?)["']/i);
      if (cx && cy) {
        return { type: 'point', x: Number(cx[1]), y: Number(cy[1]) };
      }
    }
  }

  return null;
}

export function parseW3CAnnotation(annotation) {
  if (!annotation || typeof annotation !== 'object') return null;
  const target = Array.isArray(annotation.target) ? annotation.target[0] : annotation.target;
  let canvasId = '';
  let shape = null;

  if (typeof target === 'string') {
    const [base, hash] = target.split('#');
    canvasId = base;
    if (hash) shape = parseSelector({ type: 'FragmentSelector', value: hash });
  } else if (target && typeof target === 'object') {
    canvasId = typeof target.source === 'string'
      ? target.source.split('#')[0]
      : (target.source?.id || target.id || '').split('#')[0];
    shape = parseSelector(target.selector);
    if (!shape && typeof target.source === 'string' && target.source.includes('#')) {
      shape = parseSelector({ type: 'FragmentSelector', value: target.source.split('#')[1] });
    }
  }

  if (!canvasId || !shape) return null;

  const bodies = Array.isArray(annotation.body)
    ? annotation.body
    : annotation.body ? [annotation.body] : [];
  const comments = [];
  const tags = [];
  for (const item of bodies) {
    if (typeof item === 'string') {
      if (item.trim()) comments.push(item.trim());
    } else if (item && typeof item === 'object' && typeof item.value === 'string') {
      if (item.purpose === 'tagging') {
        if (item.value.trim()) tags.push(item.value.trim());
      } else if (item.value.trim()) {
        comments.push(item.value.trim());
      }
    }
  }

  const motivation = Array.isArray(annotation.motivation)
    ? annotation.motivation[0] || 'commenting'
    : annotation.motivation || 'commenting';

  const id = annotation.id || generateAnnotationId(canvasId);
  const w3c = createW3CAnnotation({
    id,
    canvasId,
    shape,
    text: comments.join('\n'),
    tags,
    motivation,
    created: annotation.created,
    modified: annotation.modified,
  });

  return {
    id: w3c.id,
    canvasId,
    shape,
    text: comments.join('\n'),
    tags,
    motivation,
    w3c,
  };
}

export function createW3CAnnotationPage(annotations, { id, partOf } = {}) {
  const page = {
    '@context': W3C_ANNO_CONTEXT,
    type: 'AnnotationPage',
    items: annotations.map((item) => structuredClone(item)),
  };
  if (id) page.id = id;
  if (partOf) page.partOf = partOf;
  return page;
}

export class AnnotationEditor {
  constructor(wrapper, osd, options, { container = null, t = (key) => key } = {}) {
    this.wrapper = wrapper;
    this.osd = osd;
    this.options = options;
    this.container = container;
    this.t = t;
    this.panel = wrapper.querySelector('[data-el="annotation-panel"]');
    this.toggleButton = wrapper.querySelector('[data-action="toggle-annotate"]');
    this.stage = wrapper.querySelector('[data-el="primary-pane"]');
    this.canvasId = null;
    this.base = null;
    this.open = false;
    this.activeTool = null;
    this.selectedId = null;
    this.draft = null;
    this.records = new Map();

    this.svg = document.createElementNS(SVG_NS, 'svg');
    this.svg.setAttribute('data-el', 'annotation-drawing');
    this.svg.setAttribute('class', 'iiif-annotation-drawing');
    this.svg.setAttribute('aria-label', this.t('annotate.canvasLayer'));
    this.stage.append(this.svg);

    this.onViewportChange = () => this.renderOverlay();
    this.onImageOpen = () => {
      this.base = this.osd?.world?.getItemAt?.(0) || null;
      this.renderOverlay();
    };
    ['open', 'animation', 'animation-finish', 'resize', 'rotate', 'flip', 'update-viewport'].forEach((event) => {
      this.osd?.addHandler?.(event, event === 'open' ? this.onImageOpen : this.onViewportChange);
    });

    this.onPointerDown = (event) => this.handlePointerDown(event);
    this.onPointerMove = (event) => this.handlePointerMove(event);
    this.onPointerUp = (event) => this.handlePointerUp(event);
    this.onDoubleClick = (event) => this.handleDoubleClick(event);
    this.onKeyDown = (event) => this.handleKeyDown(event);

    this.svg.addEventListener('pointerdown', this.onPointerDown);
    this.svg.addEventListener('pointermove', this.onPointerMove);
    this.svg.addEventListener('pointerup', this.onPointerUp);
    this.svg.addEventListener('dblclick', this.onDoubleClick);
    this.wrapper.addEventListener('keydown', this.onKeyDown);

    this.panel.addEventListener('click', (event) => this.handlePanelClick(event));
    this.panel.addEventListener('submit', (event) => this.handlePanelSubmit(event));

    for (const initial of options.annotations || []) {
      const parsed = parseW3CAnnotation(initial);
      if (parsed) this.records.set(parsed.id, parsed);
    }

    this.renderPanel();
  }

  setTranslator(t) {
    this.t = t;
    this.svg.setAttribute('aria-label', this.t('annotate.canvasLayer'));
    this.renderPanel();
  }

  setCanvas(canvas) {
    this.cancelDrawing();
    this.selectedId = null;
    this.canvasId = canvas?.kind === 'canvas' ? canvas.id : null;
    this.base = this.osd?.world?.getItemAt?.(0) || null;
    if (this.toggleButton) {
      this.toggleButton.hidden = !this.canvasId;
      if (!this.canvasId) this.setOpen(false);
    }
    this.renderPanel();
    this.renderOverlay();
  }

  setOpen(open) {
    this.open = Boolean(open) && Boolean(this.canvasId);
    if (this.panel) this.panel.hidden = !this.open;
    if (this.toggleButton) this.toggleButton.setAttribute('aria-expanded', String(this.open));
    if (!this.open) this.cancelDrawing();
    this.renderPanel();
    this.renderOverlay();
  }

  toggle() {
    this.setOpen(!this.open);
  }

  setTool(tool) {
    if (tool !== null && !this.options.tools.includes(tool)) {
      throw new TypeError(`Annotation tool must be null or one of: ${this.options.tools.join(', ')}.`);
    }
    if (this.options.readOnly && tool !== null) return;
    this.cancelDrawing();
    this.activeTool = tool;
    this.svg.classList.toggle('is-drawing', Boolean(tool));
    this.renderPanel();
    this.renderOverlay();
  }

  cancelDrawing() {
    this.draft = null;
    this.activeTool = null;
    this.svg.classList.remove('is-drawing');
    this.renderPanel();
    this.renderOverlay();
  }

  emit(callbackName, eventName, detail) {
    this.options[callbackName]?.(detail);
    if (this.container && typeof CustomEvent !== 'undefined') {
      this.container.dispatchEvent(new CustomEvent(eventName, {
        detail,
        bubbles: true,
        composed: true,
      }));
    }
  }

  getImagePoint(event) {
    this.base = this.osd?.world?.getItemAt?.(0) || this.base;
    if (!this.base) return null;
    const bounds = this.svg.getBoundingClientRect();
    const pixel = new OpenSeadragon.Point(event.clientX - bounds.left, event.clientY - bounds.top);
    const point = viewerToImagePoint(this.osd, this.base, pixel);
    const size = this.base.getContentSize();
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y) ||
        point.x < 0 || point.y < 0 || point.x > size.x || point.y > size.y) {
      return null;
    }
    return { x: roundCoord(point.x), y: roundCoord(point.y) };
  }

  handlePointerDown(event) {
    if (!this.activeTool) {
      const targetEl = event.target?.closest?.('[data-annotation-id]');
      if (targetEl) {
        event.stopPropagation();
        this.selectAnnotation(targetEl.getAttribute('data-annotation-id'));
      }
      return;
    }
    if (event.button !== 0 || !this.canvasId) return;
    const point = this.getImagePoint(event);
    if (!point) return;
    event.preventDefault();
    event.stopPropagation();

    if (this.activeTool === 'point') {
      this.commitShape({ type: 'point', x: point.x, y: point.y });
      return;
    }
    if (this.activeTool === 'rectangle') {
      this.draft = { type: 'rectangle', start: point, current: point };
      this.renderOverlay();
      return;
    }
    if (this.activeTool === 'polygon') {
      if (!this.draft || this.draft.type !== 'polygon') {
        this.draft = { type: 'polygon', points: [point], cursor: point };
      } else {
        const first = this.draft.points[0];
        if (this.draft.points.length >= 3 && Math.hypot(point.x - first.x, point.y - first.y) <= 12) {
          this.finishPolygon();
          return;
        }
        this.draft.points.push(point);
      }
      this.renderPanel();
      this.renderOverlay();
    }
  }

  handlePointerMove(event) {
    if (!this.draft) return;
    const point = this.getImagePoint(event);
    if (!point) return;
    if (this.draft.type === 'rectangle') {
      this.draft.current = point;
      this.renderOverlay();
    } else if (this.draft.type === 'polygon') {
      this.draft.cursor = point;
      this.renderOverlay();
    }
  }

  handlePointerUp(event) {
    if (!this.draft || this.draft.type !== 'rectangle') return;
    const end = this.getImagePoint(event) || this.draft.current;
    const x = Math.min(this.draft.start.x, end.x);
    const y = Math.min(this.draft.start.y, end.y);
    const width = roundCoord(Math.abs(end.x - this.draft.start.x));
    const height = roundCoord(Math.abs(end.y - this.draft.start.y));
    this.draft = null;
    if (width >= 2 && height >= 2) {
      this.commitShape({ type: 'rectangle', x, y, width, height });
    } else {
      this.renderOverlay();
    }
  }

  handleDoubleClick(event) {
    if (this.draft?.type === 'polygon' && this.draft.points.length >= 3) {
      event.preventDefault();
      event.stopPropagation();
      this.finishPolygon();
    }
  }

  handleKeyDown(event) {
    if (event.key === 'Escape' && (this.activeTool || this.draft)) {
      event.preventDefault();
      this.cancelDrawing();
    } else if (event.key === 'Enter' && this.draft?.type === 'polygon' && this.draft.points.length >= 3) {
      event.preventDefault();
      this.finishPolygon();
    }
  }

  finishPolygon() {
    if (this.draft?.type !== 'polygon' || this.draft.points.length < 3) return;
    const points = [...this.draft.points];
    this.draft = null;
    this.commitShape({ type: 'polygon', points });
  }

  commitShape(shape) {
    const w3c = createW3CAnnotation({
      canvasId: this.canvasId,
      shape,
      text: '',
      tags: [],
      motivation: this.options.defaultMotivation,
    });
    const record = parseW3CAnnotation(w3c);
    this.records.set(record.id, record);
    this.activeTool = null;
    this.svg.classList.remove('is-drawing');
    this.selectedId = record.id;
    this.emit('onCreate', IIIF_VIEWER_ANNOTATION_CREATE_EVENT, structuredClone(record.w3c));
    this.emit('onSelect', IIIF_VIEWER_ANNOTATION_SELECT_EVENT, structuredClone(record.w3c));
    this.renderPanel();
    this.renderOverlay();
  }

  selectAnnotation(id) {
    const record = id ? this.records.get(id) || null : null;
    this.selectedId = record ? record.id : null;
    this.emit('onSelect', IIIF_VIEWER_ANNOTATION_SELECT_EVENT, record ? structuredClone(record.w3c) : null);
    this.renderPanel();
    this.renderOverlay();
  }

  addAnnotation(w3cAnnotation) {
    const record = parseW3CAnnotation(w3cAnnotation);
    if (!record) {
      throw new TypeError('Invalid W3C Web Annotation: requires a target canvasId and rectangle, polygon, or point selector.');
    }
    this.records.set(record.id, record);
    this.renderPanel();
    this.renderOverlay();
    return structuredClone(record.w3c);
  }

  updateAnnotation(id, updates = {}) {
    const existing = this.records.get(id);
    if (!existing) return null;
    const nextShape = updates.shape || existing.shape;
    const nextText = updates.text !== undefined ? updates.text : existing.text;
    const nextTags = updates.tags !== undefined ? updates.tags : existing.tags;
    const nextMotivation = updates.motivation || existing.motivation;
    const w3c = createW3CAnnotation({
      id: existing.id,
      canvasId: updates.canvasId || existing.canvasId,
      shape: nextShape,
      text: nextText,
      tags: nextTags,
      motivation: nextMotivation,
      created: existing.w3c.created,
      modified: new Date().toISOString(),
    });
    const updated = parseW3CAnnotation(w3c);
    this.records.set(updated.id, updated);
    this.emit('onUpdate', IIIF_VIEWER_ANNOTATION_UPDATE_EVENT, structuredClone(updated.w3c));
    this.renderPanel();
    this.renderOverlay();
    return structuredClone(updated.w3c);
  }

  deleteAnnotation(id) {
    const existing = this.records.get(id);
    if (!existing) return false;
    this.records.delete(id);
    if (this.selectedId === id) this.selectedId = null;
    this.emit('onDelete', IIIF_VIEWER_ANNOTATION_DELETE_EVENT, structuredClone(existing.w3c));
    this.renderPanel();
    this.renderOverlay();
    return true;
  }

  clearAnnotations(canvasId = null) {
    if (canvasId) {
      for (const [id, record] of this.records.entries()) {
        if (record.canvasId === canvasId) {
          this.records.delete(id);
          if (this.selectedId === id) this.selectedId = null;
        }
      }
    } else {
      this.records.clear();
      this.selectedId = null;
    }
    this.renderPanel();
    this.renderOverlay();
  }

  getAnnotations({ canvasId = null } = {}) {
    const list = [];
    for (const record of this.records.values()) {
      if (!canvasId || record.canvasId === canvasId) {
        list.push(structuredClone(record.w3c));
      }
    }
    return list;
  }

  getAnnotationPage(canvasId = null) {
    const targetCanvas = canvasId ?? this.canvasId;
    return createW3CAnnotationPage(this.getAnnotations({ canvasId: targetCanvas }));
  }

  handlePanelClick(event) {
    const toolBtn = event.target.closest('[data-annotate-tool]');
    if (toolBtn) {
      const tool = toolBtn.dataset.annotateTool;
      this.setTool(this.activeTool === tool ? null : tool);
      return;
    }
    if (event.target.closest('[data-annotate-action="finish-polygon"]')) {
      this.finishPolygon();
      return;
    }
    if (event.target.closest('[data-annotate-action="cancel"]')) {
      this.cancelDrawing();
      return;
    }
    if (event.target.closest('[data-annotate-action="close"]')) {
      this.setOpen(false);
      return;
    }
    if (event.target.closest('[data-annotate-action="export-w3c"]')) {
      const json = JSON.stringify(this.getAnnotationPage(this.canvasId), null, 2);
      const status = this.panel.querySelector('[data-annotate-status]');
      navigator.clipboard?.writeText(json).then(() => {
        if (status) status.textContent = this.t('annotate.copied');
      }).catch(() => {});
      return;
    }
    const selectBtn = event.target.closest('[data-annotate-select]');
    if (selectBtn) {
      this.selectAnnotation(selectBtn.dataset.annotateSelect);
      return;
    }
    const deleteBtn = event.target.closest('[data-annotate-delete]');
    if (deleteBtn) {
      this.deleteAnnotation(deleteBtn.dataset.annotateDelete);
    }
  }

  handlePanelSubmit(event) {
    if (!event.target.matches('[data-annotate-form]')) return;
    event.preventDefault();
    if (!this.selectedId) return;
    const text = this.panel.querySelector('[data-annotate-text]')?.value || '';
    const tagsRaw = this.panel.querySelector('[data-annotate-tags]')?.value || '';
    const tags = tagsRaw.split(',').map((s) => s.trim()).filter(Boolean);
    this.updateAnnotation(this.selectedId, { text, tags });
  }

  renderPanel() {
    if (!this.panel) return;
    const t = this.t;
    const canvasRecords = [...this.records.values()].filter((r) => r.canvasId === this.canvasId);
    const selected = this.selectedId ? this.records.get(this.selectedId) : null;
    const toolButtons = this.options.readOnly ? '' : this.options.tools.map((tool) => {
      const pressed = this.activeTool === tool;
      return `<button type="button" data-annotate-tool="${tool}" aria-pressed="${String(pressed)}" class="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 aria-pressed:bg-purple-600 aria-pressed:text-white aria-pressed:border-purple-600 transition">${escapeHtml(t(`annotate.tool.${tool}`))}</button>`;
    }).join('');

    const drawingControls = this.draft?.type === 'polygon' && this.draft.points.length >= 3
      ? `<button type="button" data-annotate-action="finish-polygon" class="px-2 py-1 text-xs rounded bg-purple-600 text-white">${escapeHtml(t('annotate.finishPolygon'))}</button>`
      : '';
    const cancelBtn = this.activeTool || this.draft
      ? `<button type="button" data-annotate-action="cancel" class="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700">${escapeHtml(t('annotate.cancel'))}</button>`
      : '';

    const statusText = this.activeTool === 'rectangle'
      ? t('annotate.hint.rectangle')
      : this.activeTool === 'polygon'
        ? t('annotate.hint.polygon')
        : this.activeTool === 'point'
          ? t('annotate.hint.point')
          : '';

    const editorForm = selected && !this.options.readOnly
      ? `<form data-annotate-form class="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
          <label class="block space-y-1">
            <span class="text-[11px] font-medium">${escapeHtml(t('annotate.commentLabel'))}</span>
            <textarea data-annotate-text rows="2" class="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">${escapeHtml(selected.text)}</textarea>
          </label>
          <label class="block space-y-1">
            <span class="text-[11px] font-medium">${escapeHtml(t('annotate.tagsLabel'))}</span>
            <input type="text" data-annotate-tags value="${escapeHtml(selected.tags.join(', '))}" placeholder="tag1, tag2" class="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <div class="flex items-center gap-2">
            <button type="submit" class="px-2.5 py-1 text-xs rounded bg-purple-600 text-white">${escapeHtml(t('annotate.save'))}</button>
            <button type="button" data-annotate-delete="${escapeHtml(selected.id)}" class="px-2.5 py-1 text-xs rounded border border-red-400 text-red-700 dark:text-red-300">${escapeHtml(t('annotate.delete'))}</button>
          </div>
        </form>`
      : '';

    const listHtml = canvasRecords.length
      ? `<ul class="space-y-1 max-h-40 overflow-y-auto pt-2 border-t border-slate-200 dark:border-slate-700">
          ${canvasRecords.map((rec) => `
            <li class="flex items-center justify-between gap-1 text-xs">
              <button type="button" data-annotate-select="${escapeHtml(rec.id)}" aria-current="${String(rec.id === this.selectedId)}" class="flex-1 text-left truncate px-1.5 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 ${rec.id === this.selectedId ? 'bg-purple-500/15 font-semibold' : ''}">
                <span class="font-mono text-[10px] uppercase opacity-75">[${escapeHtml(rec.shape.type)}]</span> ${escapeHtml(rec.text || t('annotate.untitled'))}
              </button>
              ${this.options.readOnly ? '' : `<button type="button" data-annotate-delete="${escapeHtml(rec.id)}" aria-label="${escapeHtml(t('annotate.delete'))}" class="px-1.5 py-0.5 text-[11px] text-red-600 dark:text-red-400">&times;</button>`}
            </li>
          `).join('')}
        </ul>`
      : `<p class="text-[11px] text-slate-500 dark:text-slate-400 italic">${escapeHtml(t('annotate.empty'))}</p>`;

    this.panel.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <span class="font-semibold text-xs">${escapeHtml(t('annotate.title'))}</span>
        <div class="flex items-center gap-1.5">
          ${canvasRecords.length ? `<button type="button" data-annotate-action="export-w3c" class="text-[11px] text-purple-600 dark:text-purple-400 hover:underline">${escapeHtml(t('annotate.exportW3c'))}</button>` : ''}
          <button type="button" data-annotate-action="close" aria-label="${escapeHtml(t('annotate.close'))}" class="px-1 text-xs">&times;</button>
        </div>
      </div>
      ${toolButtons ? `<div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="${escapeHtml(t('annotate.toolsLabel'))}">${toolButtons}${drawingControls}${cancelBtn}</div>` : ''}
      <p data-annotate-status role="status" class="text-[11px] text-slate-600 dark:text-slate-300 min-h-[1rem]">${escapeHtml(statusText)}</p>
      ${editorForm}
      ${listHtml}
    `;
  }

  toScreenPoint(pt) {
    return imageToViewerPoint(this.osd, this.base, new OpenSeadragon.Point(pt.x, pt.y));
  }

  renderOverlay() {
    this.svg.replaceChildren();
    this.base = this.osd?.world?.getItemAt?.(0) || this.base;
    if (!this.base || !this.canvasId) return;

    for (const record of this.records.values()) {
      if (record.canvasId !== this.canvasId) continue;
      const isSelected = record.id === this.selectedId;
      const shape = record.shape;
      if (shape.type === 'rectangle') {
        const corners = [
          { x: shape.x, y: shape.y },
          { x: shape.x + shape.width, y: shape.y },
          { x: shape.x + shape.width, y: shape.y + shape.height },
          { x: shape.x, y: shape.y + shape.height },
        ].map((pt) => this.toScreenPoint(pt));
        const poly = document.createElementNS(SVG_NS, 'polygon');
        poly.setAttribute('points', corners.map((p) => `${p.x},${p.y}`).join(' '));
        poly.setAttribute('class', `iiif-annotation-shape${isSelected ? ' is-selected' : ''}`);
        poly.setAttribute('data-annotation-id', record.id);
        this.svg.append(poly);
      } else if (shape.type === 'polygon') {
        const pts = shape.points.map((pt) => this.toScreenPoint(pt));
        const poly = document.createElementNS(SVG_NS, 'polygon');
        poly.setAttribute('points', pts.map((p) => `${p.x},${p.y}`).join(' '));
        poly.setAttribute('class', `iiif-annotation-shape${isSelected ? ' is-selected' : ''}`);
        poly.setAttribute('data-annotation-id', record.id);
        this.svg.append(poly);
      } else if (shape.type === 'point') {
        const pt = this.toScreenPoint(shape);
        const circle = document.createElementNS(SVG_NS, 'circle');
        circle.setAttribute('cx', pt.x);
        circle.setAttribute('cy', pt.y);
        circle.setAttribute('r', isSelected ? '7' : '5');
        circle.setAttribute('class', `iiif-annotation-point${isSelected ? ' is-selected' : ''}`);
        circle.setAttribute('data-annotation-id', record.id);
        this.svg.append(circle);
      }
    }

    if (this.draft?.type === 'rectangle') {
      const { start, current } = this.draft;
      const corners = [
        { x: start.x, y: start.y },
        { x: current.x, y: start.y },
        { x: current.x, y: current.y },
        { x: start.x, y: current.y },
      ].map((pt) => this.toScreenPoint(pt));
      const poly = document.createElementNS(SVG_NS, 'polygon');
      poly.setAttribute('points', corners.map((p) => `${p.x},${p.y}`).join(' '));
      poly.setAttribute('class', 'iiif-annotation-draft');
      this.svg.append(poly);
    } else if (this.draft?.type === 'polygon') {
      const pts = [...this.draft.points, ...(this.draft.cursor ? [this.draft.cursor] : [])]
        .map((pt) => this.toScreenPoint(pt));
      if (pts.length > 1) {
        const polyline = document.createElementNS(SVG_NS, 'polyline');
        polyline.setAttribute('points', pts.map((p) => `${p.x},${p.y}`).join(' '));
        polyline.setAttribute('class', 'iiif-annotation-draft');
        this.svg.append(polyline);
      }
      for (const pt of this.draft.points.map((p) => this.toScreenPoint(p))) {
        const dot = document.createElementNS(SVG_NS, 'circle');
        dot.setAttribute('cx', pt.x);
        dot.setAttribute('cy', pt.y);
        dot.setAttribute('r', '4');
        dot.setAttribute('class', 'iiif-annotation-vertex');
        this.svg.append(dot);
      }
    }
  }

  destroy() {
    ['open', 'animation', 'animation-finish', 'resize', 'rotate', 'flip', 'update-viewport'].forEach((event) => {
      this.osd?.removeHandler?.(event, event === 'open' ? this.onImageOpen : this.onViewportChange);
    });
    this.svg.removeEventListener('pointerdown', this.onPointerDown);
    this.svg.removeEventListener('pointermove', this.onPointerMove);
    this.svg.removeEventListener('pointerup', this.onPointerUp);
    this.svg.removeEventListener('dblclick', this.onDoubleClick);
    this.wrapper.removeEventListener('keydown', this.onKeyDown);
    this.svg.remove();
    this.records.clear();
  }
}
