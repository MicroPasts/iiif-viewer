export async function readTranscriptText(response, format = '') {
  const charset = (value) => value.match(/;\s*charset\s*=\s*(?:"([^"]+)"|'([^']+)'|([^;\s]+))/i)
    ?.slice(1).find(Boolean);
  const encoding = charset(response.headers.get('content-type') || '') || charset(format);
  const bytes = await response.arrayBuffer();
  if (encoding) return new TextDecoder(encoding, { fatal: true }).decode(bytes);

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    // Legacy text files may contain Windows-1252 punctuation without declaring a charset.
    return new TextDecoder('windows-1252', { fatal: true }).decode(bytes);
  }
}
