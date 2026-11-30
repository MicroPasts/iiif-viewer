const source = document.getElementById('architecture-mermaid');
const diagram = document.getElementById('architecture-diagram');
const status = document.getElementById('architecture-status');
const details = document.getElementById('architecture-source');

try {
  const { default: mermaid } = await import('https://cdn.jsdelivr.net/npm/mermaid@11.12.2/dist/mermaid.esm.min.mjs');
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default' });
  const { svg } = await mermaid.render('iiif-architecture', source.textContent);
  diagram.innerHTML = svg;
  diagram.hidden = false;
  details.open = false;
  status.textContent = '';
} catch (error) {
  console.error('Unable to render the architecture diagram:', error);
  status.textContent = 'Unable to render the diagram. The Mermaid source is available below.';
}
