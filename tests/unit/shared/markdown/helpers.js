import { JSDOM } from 'jsdom';

export const PAGE_URL = 'https://docs.example.test/guide/widgets/setup.html';

/**
 * Build a standalone document for a fictional page.
 * @param {string} bodyHtml - HTML placed inside <body>
 * @param {string} [url] - page URL used to resolve relative links
 */
export function makeDoc(bodyHtml, url = PAGE_URL) {
  return new JSDOM(
    `<!DOCTYPE html><html><head><title>Fernhill Widgets</title></head><body>${bodyHtml}</body></html>`,
    {
      url,
    }
  ).window.document;
}

/** Long synthetic paragraph text so content-root heuristics see real volume. */
export function prose(label, sentences = 12) {
  return Array.from(
    { length: sentences },
    (_, i) =>
      `${label} sentence ${i + 1} explains how the Fernhill widget calibrates its sprockets.`
  ).join(' ');
}

export function countOccurrences(haystack, needle) {
  return haystack.split(needle).length - 1;
}
