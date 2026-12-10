// ExtractMD Markdown v2 engine: content-root selection, boilerplate stripping and
// Turndown rules for code, tables, links and images. Never mutates the source document.

import TurndownService from 'turndown';
import { pickContentRoot } from './content-root.js';
import { stripNoise } from './noise.js';
import { addCodeRules } from './rules-code.js';
import { addTableRules } from './rules-tables.js';
import { addInlineRules } from './rules-inline.js';
import { addListRules } from './rules-lists.js';

export { pickContentRoot } from './content-root.js';
export { stripNoise } from './noise.js';

const DEFAULT_OPTIONS = {
  includeImages: true,
  includeLinks: true,
  stripNav: true,
  contentMode: 'auto',
  customSelector: '',
  preserveCodeBlocks: true,
};

/** Map stored universal settings to engine options. */
export function toMarkdownOptions(settings = {}) {
  const pick = (key, fallback) => (settings[key] === undefined ? fallback : settings[key]);
  return {
    includeImages: pick('universalIncludeImages', true),
    includeLinks: pick('universalIncludeLinks', true),
    stripNav: pick('universalStripNav', true),
    contentMode: pick('universalContentMode', 'auto'),
    customSelector: pick('universalCustomSelector', ''),
    preserveCodeBlocks: pick('universalPreserveCodeBlocks', true),
  };
}

/** Create a Turndown instance with the v2 rules. */
export function createMarkdownConverter(options = {}) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const turndown = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
    strongDelimiter: '**',
    linkStyle: 'inlined',
  });
  addCodeRules(turndown, opts);
  addTableRules(turndown);
  addInlineRules(turndown, opts);
  addListRules(turndown);
  return turndown;
}

function tidy(markdown) {
  return markdown
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Convert an element to Markdown without selecting a root or stripping boilerplate.
 * The element is not modified (Turndown converts a clone).
 */
export function htmlToMarkdown(element, options = {}) {
  return tidy(createMarkdownConverter(options).turndown(element));
}

/**
 * Noise-stripping level per mode. `auto`/`main` use every heuristic; `full` and
 * `selector` respect the user's explicit choice and only drop structural chrome
 * (nav/header/footer/aside/dialog, landmark roles) when Strip Navigation is on.
 */
function stripLevel(opts) {
  const userChosen = opts.contentMode === 'full' || opts.contentMode === 'selector';
  return { structural: opts.stripNav, heuristics: opts.stripNav && !userChosen };
}

/**
 * Extract page Markdown from a document.
 * @param {Document} doc - live document; it is cloned, never mutated
 * @param {object} [options] - see DEFAULT_OPTIONS / toMarkdownOptions
 * @returns {{ markdown: string, root: Element }} root is the live element that was chosen
 */
export function extractMarkdown(doc, options = {}) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const root = pickContentRoot(doc, opts.contentMode, opts.customSelector);
  const clone = stripNoise(root.cloneNode(true), stripLevel(opts));
  // Turndown clones node input before converting. The clone above is private, so let
  // Turndown reuse it instead of copying a large tree twice.
  clone.cloneNode = function reuseClone() {
    return this;
  };
  return { markdown: htmlToMarkdown(clone, opts), root };
}
