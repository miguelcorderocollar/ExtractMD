// Content root selection for the Markdown v2 engine.

import { textLength } from './dom-utils.js';

// Ordered by trust: an earlier group wins as soon as one of its elements qualifies.
const CANDIDATE_GROUPS = [
  ['main', '[role="main"]'],
  ['article', '[itemprop="articleBody"]'],
  ['#content', '#main', '#main-content', '#mw-content-text', '.markdown-body'],
  ['.content', '.post', '.entry-content', '.article-body', '.post-content'],
];

const MIN_ROOT_CHARS = 200;
const MIN_ROOT_SHARE = 0.25;

function querySafe(doc, selector) {
  try {
    return doc.querySelector(selector);
  } catch {
    return null;
  }
}

/**
 * Find the largest qualifying candidate, preferring earlier (more semantic) groups.
 * A candidate must hold a meaningful share of the page; otherwise it is a widget.
 */
function pickByTextVolume(doc) {
  const body = doc.body;
  const bodyLen = textLength(body);
  const minLen = Math.max(MIN_ROOT_CHARS, bodyLen * MIN_ROOT_SHARE);

  for (const group of CANDIDATE_GROUPS) {
    let best = null;
    let bestLen = 0;
    for (const el of doc.querySelectorAll(group.join(','))) {
      if (el === body) continue;
      const len = textLength(el);
      if (len >= minLen && len > bestLen) {
        best = el;
        bestLen = len;
      }
    }
    if (best) return best;
  }
  return body;
}

/**
 * Choose the element to convert.
 * @param {Document} doc
 * @param {'auto'|'main'|'full'|'selector'} [mode]
 * @param {string} [customSelector]
 * @returns {Element}
 */
export function pickContentRoot(doc, mode = 'auto', customSelector = '') {
  const body = doc.body || doc.documentElement;
  if (mode === 'full') return body;
  if (mode === 'selector') {
    return (customSelector && querySafe(doc, customSelector)) || body;
  }
  if (mode === 'main') return doc.querySelector('main') || body;
  return doc.body ? pickByTextVolume(doc) : body;
}
