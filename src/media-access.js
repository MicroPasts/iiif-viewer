export async function inspectMediaAccess(prompt, item, retry) {
  let replacement = null;
  const restricted = await prompt.inspect({ service: item.media.authServices }, {
    retry,
    onResult: (result) => {
      const candidates = result.status === 302 ? [result.location] :
        Array.isArray(result.substitute) ? result.substitute : [result.substitute];
      const resource = candidates.find((candidate) => {
        const type = candidate?.type?.toLowerCase();
        return !type || type === item.media.type;
      });
      const url = typeof resource === 'string' ? resource : resource?.id || resource?.['@id'] || null;
      replacement = url ? { url, format: resource?.format || '' } : null;
      if (result.status === 302 && !replacement) throw new Error('The authorization redirect does not contain compatible media.');
    },
  });
  return { restricted, replacement };
}

export async function inspectMediaFailure(prompt, item, retry) {
  const auth = extractAuthServices({ service: item.media.authServices });
  if (!auth.some((entry) => entry.version === 1 && !entry.probe)) return;
  await prompt.inspect({ service: item.media.authServices }, { status: 401, retry });
}
import { extractAuthServices } from './auth-service.js';
