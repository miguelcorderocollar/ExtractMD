// Turndown rule: compact list items ("- item" / "1. item") instead of Turndown's
// padded "-   item" markers. Nested content is indented by the marker width, which
// keeps CommonMark nesting valid while saving tokens.

/** @param {import('turndown')} turndown */
export function addListRules(turndown) {
  turndown.addRule('v2ListItem', {
    filter: 'li',
    replacement: (content, node, options) => {
      let prefix = `${options.bulletListMarker} `;
      const parent = node.parentNode;
      if (parent && parent.nodeName === 'OL') {
        const start = parseInt(parent.getAttribute('start'), 10);
        const index = Array.prototype.indexOf.call(parent.children, node);
        prefix = `${(Number.isFinite(start) ? start : 1) + index}. `;
      }
      const isParagraph = /\n$/.test(content);
      const body = content.replace(/^\n+/, '').replace(/\n+$/, '') + (isParagraph ? '\n' : '');
      const indented = body.replace(/\n/gm, `\n${' '.repeat(prefix.length)}`);
      return prefix + indented + (node.nextSibling ? '\n' : '');
    },
  });
}
