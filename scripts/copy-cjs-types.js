import { copyFile } from 'node:fs/promises';

await copyFile(new URL('../dist/iiif-viewer.d.ts', import.meta.url),
  new URL('../dist/iiif-viewer.d.cts', import.meta.url));
await copyFile(new URL('../declarations/style.d.ts', import.meta.url),
  new URL('../dist/style.d.ts', import.meta.url));
