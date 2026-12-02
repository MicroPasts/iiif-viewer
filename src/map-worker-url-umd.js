import emittedWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

const scriptUrl = document.currentScript?.src || window.location.href;

export default new URL(emittedWorkerUrl, scriptUrl).href;
