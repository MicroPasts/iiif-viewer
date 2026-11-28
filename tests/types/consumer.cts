import { IIIFViewer } from '@micropasts/iiif-viewer';
import type { IIIFViewerOptions } from '@micropasts/iiif-viewer';

const options: IIIFViewerOptions = { theme: 'light', themeVars: { '--iiif-accent': '#fff' } };
const viewer = new IIIFViewer('#viewer', options);
viewer.setLanguage('en');
// @ts-expect-error canvas index must be numeric
viewer.goToCanvas('0');
