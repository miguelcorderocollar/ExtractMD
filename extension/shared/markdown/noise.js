// Boilerplate stripping for the Markdown v2 engine. Operates on a detached clone only.

import { classTokens } from './dom-utils.js';

/** Elements that never carry readable content. */
const ALWAYS_REMOVE = [
  'script',
  'style',
  'noscript',
  'template',
  'svg',
  'iframe',
  'object',
  'embed',
  'canvas',
  'audio',
  'video',
  'link',
  'meta',
  'input',
  'button',
  'select',
  'textarea',
].join(',');

const STRUCTURAL_TAGS = new Set(['NAV', 'HEADER', 'FOOTER', 'ASIDE', 'DIALOG']);
const STRUCTURAL_ROLES = new Set([
  'navigation',
  'banner',
  'contentinfo',
  'complementary',
  'dialog',
  'alertdialog',
]);
const HEURISTIC_ROLES = new Set(['search', 'menubar', 'menu', 'tooltip']);

// Matched against whole class tokens and whole ids, never substrings.
const NOISE_TOKENS = new Set([
  'header',
  'footer',
  'nav',
  'navbar',
  'navigation',
  'menu',
  'menubar',
  'sidebar',
  'breadcrumb',
  'breadcrumbs',
  'toc',
  'table-of-contents',
  'skip-link',
  'skip-to-content',
  'cookie',
  'cookies',
  'cookie-banner',
  'cookie-consent',
  'cookie-notice',
  'consent',
  'gdpr',
  'onetrust-consent-sdk',
  'onetrust-banner-sdk',
  'modal',
  'popup',
  'overlay',
  'ad',
  'ads',
  'advert',
  'advertisement',
  'adsbygoogle',
  'sponsored',
  'social',
  'social-links',
  'social-share',
  'share',
  'sharing',
  'share-buttons',
  'newsletter',
  'related-posts',
]);

/** A wrapper holding more than this share of the root text is never removed. */
const KEEP_SHARE = 0.5;
/** A <form> holding at least this share of the root text is a page-wide wrapper. */
const PAGE_FORM_SHARE = 0.4;

function isHidden(el) {
  const hidden = el.getAttribute('hidden');
  if (hidden !== null && hidden !== 'until-found') return true;
  if (el.getAttribute('aria-hidden') === 'true') {
    // Keep aria-hidden images with alt text (e.g. math fallbacks); drop the rest.
    return !(el.tagName === 'IMG' && el.getAttribute('alt'));
  }
  const style = el.getAttribute('style');
  if (!style) return false;
  const compact = style.replace(/\s+/g, '').toLowerCase();
  return compact.includes('display:none') || compact.includes('visibility:hidden');
}

function isStructuralNoise(el) {
  if (STRUCTURAL_TAGS.has(el.tagName)) return true;
  const role = el.getAttribute('role');
  return role !== null && STRUCTURAL_ROLES.has(role.toLowerCase());
}

function isHeuristicNoise(el) {
  const role = el.getAttribute('role');
  if (role && HEURISTIC_ROLES.has(role.toLowerCase())) return true;
  if (el.id && NOISE_TOKENS.has(el.id.toLowerCase())) return true;
  for (const token of classTokens(el)) {
    if (NOISE_TOKENS.has(token)) return true;
  }
  const label = el.getAttribute('aria-label');
  return !!label && /cookie|consent/i.test(label);
}

/** Lists of links that mostly point at translations (hreflang) are language pickers. */
function isLanguageSwitcher(el) {
  if (el.tagName !== 'UL' && el.tagName !== 'OL') return false;
  const first = el.querySelector('a');
  if (!first || !first.hasAttribute('hreflang')) return false;
  const links = el.querySelectorAll('a').length;
  return links >= 3 && el.querySelectorAll('a[hreflang]').length >= links * 0.8;
}

/** Article headers carry the title; keep them even though they look like chrome. */
function isTitleHeader(el) {
  return !!el.querySelector('h1') && !!el.parentElement?.closest('article, main, [role="main"]');
}

/**
 * @param {Element} el
 * @param {{ structural: boolean, heuristics: boolean, rootLen: number }} ctx
 * @returns {boolean} whether the element (and its subtree) should be removed
 */
function shouldRemove(el, ctx) {
  if (el.tagName === 'FORM') {
    return (el.textContent || '').length < ctx.rootLen * PAGE_FORM_SHARE;
  }
  // Fast path: most elements carry no attributes, so only their tag can make them noise.
  const noise = el.hasAttributes()
    ? isHidden(el) ||
      (ctx.structural && isStructuralNoise(el)) ||
      (ctx.heuristics && isHeuristicNoise(el))
    : ctx.structural && STRUCTURAL_TAGS.has(el.tagName);
  if (!noise && !(ctx.heuristics && isLanguageSwitcher(el))) return false;
  if ((el.textContent || '').length > ctx.rootLen * KEEP_SHARE) return false;
  return !isTitleHeader(el);
}

/** Next element in document order inside `root`, optionally skipping `el`'s subtree. */
function nextElement(el, root, skipChildren) {
  if (!skipChildren && el.firstElementChild) return el.firstElementChild;
  let cur = el;
  while (cur && cur !== root) {
    if (cur.nextElementSibling) return cur.nextElementSibling;
    cur = cur.parentElement;
  }
  return null;
}

/**
 * Remove boilerplate from a detached clone in place.
 * @param {Element} root - detached clone; never removed itself
 * @param {{ structural?: boolean, heuristics?: boolean }} [opts]
 *   structural: drop nav/header/footer/aside/dialog and landmark roles
 *   heuristics: drop class/id-token matches (cookie banners, ads, share widgets, ...)
 */
export function stripNoise(root, { structural = true, heuristics = true } = {}) {
  for (const el of root.querySelectorAll(ALWAYS_REMOVE)) el.remove();

  const ctx = { structural, heuristics, rootLen: (root.textContent || '').length };
  let el = root.firstElementChild;
  while (el) {
    if (shouldRemove(el, ctx)) {
      const next = nextElement(el, root, true);
      el.remove();
      el = next;
    } else {
      el = nextElement(el, root, false);
    }
  }
  return root;
}
