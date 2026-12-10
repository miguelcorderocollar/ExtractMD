// Small DOM helpers shared by the Markdown v2 engine.

const NON_TEXT_SELECTOR = 'script, style, noscript, template';
const UNRESOLVED_SCHEME = /^(?:javascript|mailto|tel|sms|data|blob|about):/i;

function compactLength(text) {
  return text ? text.replace(/\s+/g, '').length : 0;
}

/**
 * Visible-ish text length of an element: non-whitespace characters of textContent,
 * minus inline script/style payloads. Ignoring whitespace keeps deeply indented
 * menus from outweighing the real content.
 */
export function textLength(el) {
  if (!el) return 0;
  let len = compactLength(el.textContent);
  for (const skip of el.querySelectorAll(NON_TEXT_SELECTOR)) {
    len -= compactLength(skip.textContent);
  }
  return len;
}

/** Lower-cased whitespace-separated class tokens of an element. */
export function classTokens(el) {
  const cls = typeof el.className === 'string' ? el.className : el.getAttribute('class') || '';
  return cls ? cls.toLowerCase().split(/\s+/).filter(Boolean) : [];
}

/**
 * Resolve a URL against the node's document base. Anchors and non-navigational
 * schemes (mailto:, tel:, javascript:, ...) are returned unchanged.
 */
export function resolveUrl(url, node) {
  const value = (url || '').trim();
  if (!value || value.startsWith('#') || UNRESOLVED_SCHEME.test(value)) return value;
  const base = node?.ownerDocument?.baseURI;
  try {
    return base ? new URL(value, base).href : value;
  } catch {
    return value;
  }
}

/** Escape characters that would break a Markdown link/image destination. */
export function escapeDestination(url) {
  return url.replace(/([()])/g, '\\$1').replace(/ /g, '%20');
}
