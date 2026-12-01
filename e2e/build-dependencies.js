export async function installBuildDependencies(page) {
  await page.addScriptTag({ url: '/node_modules/openseadragon/build/openseadragon/openseadragon.min.js' });
  await page.route('**/e2e/openseadragon-module.js', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: 'export default window.OpenSeadragon;',
  }));
  await page.addScriptTag({ type: 'importmap', content: JSON.stringify({
    imports: {
      openseadragon: '/e2e/openseadragon-module.js',
      three: '/node_modules/three/build/three.module.js',
      'three/examples/jsm/': '/node_modules/three/examples/jsm/',
      'maplibre-gl': '/node_modules/maplibre-gl/dist/maplibre-gl.mjs',
      '@allmaps/maplibre': '/node_modules/.vite/deps/@allmaps_maplibre.js',
    },
  }) });
}

export async function installUmdBuildDependencies(page) {
  await page.addScriptTag({ url: '/node_modules/openseadragon/build/openseadragon/openseadragon.min.js' });
  await page.addScriptTag({
    type: 'module',
    content: "import * as maplibregl from '/node_modules/maplibre-gl/dist/maplibre-gl.mjs'; window.maplibregl = maplibregl;",
  });
  await page.waitForFunction(() => Boolean(window.OpenSeadragon && window.maplibregl));
}
