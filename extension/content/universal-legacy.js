// Legacy (v1) universal HTML-to-Markdown conversion, kept behind the
// `universalMarkdownEngine: 'legacy'` setting as a fallback for the v2 engine.

import TurndownService from 'turndown';

/**
 * Create and configure the legacy Turndown service instance
 */
export function createTurndownService(settings) {
  const turndown = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
    strongDelimiter: '**',
    linkStyle: 'inlined',
  });

  // Always remove these non-content elements
  turndown.remove([
    'script',
    'style',
    'noscript',
    'svg',
    'iframe',
    'object',
    'embed',
    'form',
    'input',
    'button',
    'select',
    'textarea',
  ]);

  // Remove images if setting is disabled
  if (!settings.universalIncludeImages) {
    turndown.remove(['img', 'picture', 'figure']);
  } else {
    turndown.addRule('removeEmbeddedDataImages', {
      filter: (node) => {
        return node.nodeName === 'IMG' && /^data:image\//i.test(node.getAttribute('src') || '');
      },
      replacement: () => '',
    });
  }

  // Remove links if setting is disabled (keep text content)
  if (!settings.universalIncludeLinks) {
    turndown.addRule('removeLinks', {
      filter: 'a',
      replacement: (content) => content,
    });
  }

  // Remove navigation elements if setting is enabled
  if (settings.universalStripNav) {
    turndown.remove(['nav', 'header', 'footer', 'aside']);
  }

  return turndown;
}

/**
 * Legacy content finder: first matching landmark, else the body
 */
export function findLegacyContent(doc, mode, customSelector) {
  if (mode === 'selector' && customSelector) {
    return doc.querySelector(customSelector) || doc.body;
  }
  if (mode === 'main') {
    return doc.querySelector('main') || doc.body;
  }
  if (mode === 'full') {
    return doc.body;
  }
  return (
    doc.querySelector('main') ||
    doc.querySelector('[role="main"]') ||
    doc.querySelector('article') ||
    doc.body
  );
}

/**
 * Legacy extraction: returns the same shape as the v2 engine's extractMarkdown()
 * @returns {{ markdown: string, root: Element }}
 */
export function extractLegacyMarkdown(doc, settings) {
  const root = findLegacyContent(
    doc,
    settings.universalContentMode,
    settings.universalCustomSelector
  );
  const markdown = createTurndownService(settings)
    .turndown(root.innerHTML)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { markdown, root };
}
