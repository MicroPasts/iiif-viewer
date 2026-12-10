export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getPlainText(htmlOrText) {
  if (!htmlOrText) return '';
  const template = document.createElement('template');
  template.innerHTML = String(htmlOrText);
  return template.content.textContent || '';
}

const TAGS = {
  aggressive: new Set(['P', 'BR']),
  medium: new Set([
    'A', 'B', 'STRONG', 'I', 'EM', 'U', 'P', 'BR', 'SPAN', 'UL', 'OL', 'LI', 'SUB', 'SUP',
  ]),
  relaxed: new Set([
    'A', 'ABBR', 'B', 'STRONG', 'I', 'EM', 'U', 'P', 'BR', 'SPAN', 'DIV', 'SECTION',
    'UL', 'OL', 'LI', 'DL', 'DT', 'DD', 'SUB', 'SUP', 'SMALL', 'MARK', 'CODE', 'PRE',
    'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HR', 'IMG', 'FIGURE', 'FIGCAPTION',
    'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD', 'CAPTION',
  ]),
};

const GLOBAL_ATTRIBUTES = new Set(['title', 'lang', 'dir']);
const ATTRIBUTES = {
  A: new Set(['href']),
  IMG: new Set(['src', 'alt', 'width', 'height', 'loading', 'referrerpolicy']),
  ABBR: new Set(['title']),
  OL: new Set(['start', 'reversed', 'type']),
  LI: new Set(['value']),
  TH: new Set(['colspan', 'rowspan', 'scope']),
  TD: new Set(['colspan', 'rowspan']),
};

function safeUrl(value, isImage = false) {
  const url = value.trim();
  if (/^(?:https?:|mailto:|\/|#)/i.test(url)) return !isImage || !/^mailto:/i.test(url);
  if (isImage && /^data:image\/(?:png|gif|jpe?g|webp);base64,[a-z0-9+/=\s]+$/i.test(url)) return true;
  return false;
}

export function sanitizeHtml(dirty, policy = 'medium', { paintedStyles = false } = {}) {
  if (!dirty) return '';
  if (!Object.hasOwn(TAGS, policy)) {
    throw new TypeError(`sanitize policy must be aggressive, medium, or relaxed; received ${String(policy)}.`);
  }

  const template = document.createElement('template');
  template.innerHTML = String(dirty);

  const walk = (node) => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        if (!TAGS[policy].has(child.tagName)) {
          walk(child);
          child.replaceWith(...child.childNodes);
          continue;
        }

        for (const attr of Array.from(child.attributes)) {
          const name = attr.name.toLowerCase();
          const allowed = GLOBAL_ATTRIBUTES.has(name) || ATTRIBUTES[child.tagName]?.has(name) ||
            (paintedStyles && name === 'style' &&
              /^(?:(?:font-size|line-height|padding|padding-top|padding-right|padding-bottom|padding-left|color|background-color|font-family|font-weight|font-style|text-align)\s*:\s*[^;{}@]+;?\s*)+$/i.test(attr.value) &&
              !/url\s*\(|expression\s*\(|javascript\s*:|var\s*\(/i.test(attr.value));
          if (!allowed) {
            child.removeAttribute(attr.name);
            continue;
          }
          if ((name === 'href' || name === 'src') && !safeUrl(attr.value, name === 'src')) {
            child.removeAttribute(attr.name);
          }
        }

        if (child.tagName === 'A' && child.hasAttribute('href')) {
          child.setAttribute('target', '_blank');
          child.setAttribute('rel', 'noopener noreferrer');
          child.className = 'text-cyan-700 dark:text-cyan-400 hover:underline';
        }
        if (child.tagName === 'IMG') {
          child.loading = 'lazy';
          child.referrerPolicy = 'no-referrer';
          if (!child.hasAttribute('alt')) child.alt = '';
          child.classList.add('iiif-rich-image');
        }

        walk(child);
      }
    }
  };

  walk(template.content);
  return template.innerHTML;
}

export function sanitizeAnnotationCss(css) {
  const safe = [];
  for (const rule of String(css).matchAll(/\.([a-zA-Z_][\w-]*)\s*\{([^}]*)\}/g)) {
    const declarations = rule[2].split(';').map((entry) => entry.trim()).filter(Boolean)
      .filter((entry) => /^(?:color|background-color|border-color|border-width|border-style|opacity|font-weight|font-style|text-decoration)\s*:/i.test(entry))
      .filter((entry) => !/@|url\s*\(|expression\s*\(|-moz-binding/i.test(entry));
    if (declarations.length) {
      const declarationString = declarations.join(';');
      safe.push(`.iiif-theme .${rule[1]}{${declarationString}}`);
      const border = declarations.find((entry) => /^border-color\s*:/i.test(entry));
      const color = declarations.find((entry) => /^color\s*:/i.test(entry));
      const flagColor = border || color?.replace(/^color/i, 'background-color');
      if (flagColor) safe.push(`.iiif-theme .iiif-annotation-flag.${rule[1]}{${flagColor.replace('border-color', 'background-color')}}`);
    }
  }
  return safe.join('\n');
}