// Turndown rules for links and images: absolute URLs, no titles, and no noise
// (permalink anchors, skip links, inline data: images).

import { classTokens, escapeDestination, resolveUrl } from './dom-utils.js';

const PERMALINK_CLASSES = new Set([
  'headerlink',
  'anchor',
  'anchorjs-link',
  'anchor-link',
  'header-anchor',
  'heading-link',
  'hash-link',
  'permalink',
]);
const PERMALINK_TEXT = /^(?:|¶|#|§|🔗|¤|link)$/i;
const SKIP_LINK_TEXT =
  /^(?:skip|jump)\s+(?:to\s+)?(?:the\s+)?(?:main\s+)?(?:content|navigation|search|main)$/i;
const LAZY_SRC_ATTRS = ['data-src', 'data-lazy-src', 'data-original', 'data-srcset', 'srcset'];

function isPermalink(node, text) {
  const href = node.getAttribute('href') || '';
  if (!href.startsWith('#')) return false;
  if (PERMALINK_TEXT.test(text)) return true;
  return text.length <= 3 && classTokens(node).some((t) => PERMALINK_CLASSES.has(t));
}

function isSkipLink(node, text) {
  return (
    SKIP_LINK_TEXT.test(text) ||
    classTokens(node).some((t) => t === 'skip-link' || t === 'skip-to-content')
  );
}

function isDataUrl(src) {
  return /^data:/i.test(src || '');
}

/** Real image URL, looking past lazy-load placeholders. */
export function imageSource(img) {
  const src = (img.getAttribute('src') || '').trim();
  if (src && !isDataUrl(src)) return src;
  for (const attr of LAZY_SRC_ATTRS) {
    const value = (img.getAttribute(attr) || '').trim();
    const first = value.split(',')[0].trim().split(/\s+/)[0];
    if (first && !isDataUrl(first)) return first;
  }
  return '';
}

/**
 * @param {import('turndown')} turndown
 * @param {{ includeLinks: boolean, includeImages: boolean }} options
 */
export function addInlineRules(turndown, options) {
  turndown.addRule('v2Link', {
    filter: (node) => node.nodeName === 'A' && node.getAttribute('href') !== null,
    replacement: (content, node) => {
      const text = (node.textContent || '').trim();
      if (isPermalink(node, text) || isSkipLink(node, text)) return '';
      if (!content.trim()) return '';
      if (!options.includeLinks) return content;
      const href = resolveUrl(node.getAttribute('href'), node);
      if (!href) return content;
      return `[${content}](${escapeDestination(href)})`;
    },
  });

  turndown.addRule('v2Image', {
    filter: 'img',
    replacement: (_content, node) => {
      if (!options.includeImages) return '';
      const src = imageSource(node);
      if (!src) return '';
      const alt = (node.getAttribute('alt') || '').replace(/\s*\n+\s*/g, ' ').trim();
      return `![${alt}](${escapeDestination(resolveUrl(src, node))})`;
    },
  });

  if (!options.includeImages) {
    turndown.addRule('v2ImageFigure', {
      filter: (node) =>
        node.nodeName === 'FIGURE' &&
        !!node.querySelector('img, picture') &&
        !node.querySelector('pre, table'),
      replacement: () => '',
    });
  }
}
