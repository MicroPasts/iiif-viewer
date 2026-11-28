import { IIIFViewer } from './index.js';

const root = new URL('./examples/', window.location.href);
const manifestUrl = new URL('auth-demo-manifest', root).href;
const probeUrl = new URL('auth-demo-probe', root).href;
const accessUrl = new URL('auth-access.html', root).href;
const tokenUrl = new URL('auth-token.html', root).href;
const nativeFetch = window.fetch.bind(window);
const probe = {
  id: probeUrl, type: 'AuthProbeService2', service: [{
    id: accessUrl, type: 'AuthAccessService2', profile: 'active',
    label: { en: ['Sign in to the demonstration collection'] },
    service: [{ id: tokenUrl, type: 'AuthAccessTokenService2' }],
  }],
};
let authorized = false;

window.fetch = async (input, options) => {
  const url = new URL(input instanceof Request ? input.url : input, window.location.href).href;
  if (url === probeUrl) {
    authorized = new Headers(options?.headers).get('Authorization') === 'Bearer demo-token';
    return Response.json({
      type: 'AuthProbeResult2', status: authorized ? 200 : 401,
      heading: { en: ['Demonstration access'] },
      note: { en: ['Sign in to view the sample manifest.'] },
    });
  }
  if (url === manifestUrl) {
    if (!authorized) return Response.json({ service: [probe] }, { status: 401 });
    return nativeFetch(new URL('caryatid-manifest.json', root), options);
  }
  return nativeFetch(input, options);
};

const status = document.getElementById('status');
const mount = () => new IIIFViewer('#viewer', {
  manifestUrl,
  showUrlInput: false,
  theme: 'light',
  onAuthChange: ({ status: state, error }) => {
    status.textContent = error ? `Access error: ${error.message}` : `Access status: ${state}.`;
  },
});
let viewer = mount();
document.getElementById('reset').addEventListener('click', () => {
  viewer.destroy();
  authorized = false;
  localStorage.removeItem('iiif-auth-demo-approved');
  viewer = mount();
});
