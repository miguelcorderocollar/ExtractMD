// Turndown rule: fenced code blocks for every <pre>, with language hints.

import { classTokens } from './dom-utils.js';

// language-x, lang-x, mw-highlight-lang-x, highlight-source-x, highlight-x, brush-x
const CLASS_LANG =
  /^(?:(?:.*-)?(?:language|lang)|highlight-source|highlight|brush)-([a-z0-9_+#.-]+)$/;
const IGNORED_LANGS = new Set(['default', 'none', 'text', 'plain', 'plaintext', 'nohighlight']);

function langFromElement(el) {
  if (!el || el.nodeType !== 1) return '';
  const data = el.getAttribute('data-lang') || el.getAttribute('data-language');
  if (data) return data.trim().toLowerCase();
  for (const token of classTokens(el)) {
    const match = token.match(CLASS_LANG);
    if (match) return match[1];
  }
  return '';
}

/** Look for a language on the <pre>, its <code> child, and two levels of wrappers. */
export function detectLanguage(pre) {
  const probes = [
    pre,
    pre.firstElementChild?.tagName === 'CODE' ? pre.firstElementChild : null,
    pre.parentElement,
    pre.parentElement?.parentElement,
  ];
  for (const probe of probes) {
    const lang = langFromElement(probe);
    if (lang && !IGNORED_LANGS.has(lang)) return lang;
  }
  return '';
}

function fenceFor(code) {
  const runs = code.match(/`{3,}/g) || [];
  const longest = runs.reduce((max, run) => Math.max(max, run.length), 2);
  return '`'.repeat(longest + 1);
}

/**
 * @param {import('turndown')} turndown
 * @param {{ preserveCodeBlocks: boolean }} options
 */
export function addCodeRules(turndown, options) {
  turndown.addRule('v2FencedCode', {
    filter: 'pre',
    replacement: (_content, node) => {
      const code = (node.textContent || '').replace(/\n$/, '');
      if (!code.trim()) return '';
      const lang = options.preserveCodeBlocks ? detectLanguage(node) : '';
      const fence = fenceFor(code);
      return `\n\n${fence}${lang}\n${code}\n${fence}\n\n`;
    },
  });
}
