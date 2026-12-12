import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'node:path';

const ALLMAPS_WORKER_SOURCE_MAP = /\/\/# sourceMappingURL=[A-Za-z0-9_.-]+\.js\.map/g;

function stripAllmapsWorkerSourceMaps() {
  return {
    name: 'strip-allmaps-worker-source-maps',
    enforce: 'pre',
    transform(code, id) {
      const normalizedId = id.replaceAll('\\', '/');
      const isAllmapsWorker = normalizedId.includes('/@allmaps/render/dist/workers/') &&
        normalizedId.endsWith('.js');
      const isOptimizedAllmaps = normalizedId.includes('/node_modules/.vite/deps/@allmaps_maplibre.js');
      const isAllmapsTile = normalizedId.includes('/@allmaps/render/dist/tilecache/FetchableTile.js');
      if (!isAllmapsWorker && !isOptimizedAllmaps && !isAllmapsTile) return null;
      const cleaned = code
        .replace(ALLMAPS_WORKER_SOURCE_MAP, '')
        .replace(/preferredFormats:\s*\["webp",\s*"jpg"\]/g, 'preferredFormats: ["jpg"]');
      return cleaned === code ? null : { code: cleaned, map: null };
    },
  };
}

function ignoreUpstreamZodAnnotationWarnings(warning, warn) {
  const id = warning.id || '';
  if (warning.code === 'INVALID_ANNOTATION' &&
      /node_modules[\\/]zod[\\/]v4[\\/]core[\\/](regexes|util)\.js$/.test(id)) return;
  warn(warning);
}

export default defineConfig(({ mode }) => {
  if (mode === 'docs') {
    return {
      base: './',
      plugins: [tailwindcss(), stripAllmapsWorkerSourceMaps()],
      resolve: {
        alias: { '#map-worker-url': resolve(__dirname, 'src/map-worker-url-docs.js') },
      },
      build: {
        outDir: 'docs',
        emptyOutDir: true,
        chunkSizeWarningLimit: 800,
        rollupOptions: {
          onwarn: ignoreUpstreamZodAnnotationWarnings,
          input: {
            index: resolve(__dirname, 'index.html'),
            beta: resolve(__dirname, 'beta.html'),
            examples: resolve(__dirname, 'examples.html'),
            'shadow-demo': resolve(__dirname, 'shadow-demo.html'),
            'auth-demo': resolve(__dirname, 'auth-demo.html'),
          },
          output: {
            manualChunks: {
              three: ['three'],
              openseadragon: ['openseadragon'],
            },
          },
        },
      },
    };
  }

  const umd = mode === 'library-umd';
  const external = (id) => {
    if (id.includes('?')) return false;
    if (umd) return /^(openseadragon|maplibre-gl)(\/|$)/.test(id);
    return /^(openseadragon|three|maplibre-gl)(\/|$)/.test(id) || id.startsWith('@allmaps/');
  };

  return {
    base: './',
    plugins: [tailwindcss(), stripAllmapsWorkerSourceMaps()],
    resolve: {
      alias: { '#map-worker-url': resolve(
        __dirname,
        umd ? 'src/map-worker-url-umd.js' : 'src/map-worker-url.js'
      ) },
    },
    server: {
      proxy: {
        '/images': {
          target: 'http://localhost:8000',
          changeOrigin: true,
        },
        '/finds': {
          target: 'http://localhost:8000',
          changeOrigin: true,
        },
      },
    },
    build: {
      copyPublicDir: false,
      emptyOutDir: !umd,
      chunkSizeWarningLimit: 1000,
      lib: {
        entry: resolve(__dirname, 'src/index.js'),
        name: 'IIIFViewer',
        fileName: 'iiif-viewer',
        formats: [umd ? 'umd' : 'es'],
      },
      cssCodeSplit: false,
      rollupOptions: {
        onwarn: ignoreUpstreamZodAnnotationWarnings,
        external,
        output: {
          assetFileNames: (assetInfo) =>
            assetInfo.names.some((name) => name.endsWith('.css'))
              ? '[name][extname]'
              : 'assets/[name]-[hash][extname]',
          globals: umd ? {
            'maplibre-gl': 'maplibregl',
            openseadragon: 'OpenSeadragon',
          } : undefined,
        },
      },
    },
  };
});