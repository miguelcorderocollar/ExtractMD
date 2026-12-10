// Turndown rules: GFM tables for data tables, plain blocks for layout tables.
// Rows and cells are rendered from Turndown's already-converted child content, so nested
// tables are converted exactly once (no re-conversion of cell HTML).

const PROSE_IN_CELL = 'p, ul, ol, dl, pre, blockquote, h1, h2, h3, h4, h5, h6, figure';
const MAX_HEADERLESS_CELL_CHARS = 400;

const infoCache = new WeakMap();

function spanOf(cell) {
  const span = parseInt(cell.getAttribute('colspan'), 10);
  return Number.isFinite(span) && span > 1 ? Math.min(span, 50) : 1;
}

function rowWidth(row) {
  let width = 0;
  for (const cell of row.cells) width += spanOf(cell);
  return width;
}

function analyse(table) {
  const layout = { isData: false };
  const role = (table.getAttribute('role') || '').toLowerCase();
  if (role === 'presentation' || role === 'none') return layout;
  if (table.querySelector('table')) return layout;

  const rows = Array.from(table.rows || []);
  if (!rows.length) return layout;
  const cols = Math.max(...rows.map(rowWidth));
  if (cols < 2) return layout;

  const firstRow = table.querySelector('tr');
  const firstCells = Array.from(firstRow.cells);
  const headerRow =
    table.tHead?.rows[0] ||
    (firstCells.length && firstCells.every((c) => c.tagName === 'TH') ? firstRow : null);

  if (!headerRow) {
    if (rows.length < 2) return layout;
    // Header-less tables holding prose blocks are page layout, not data.
    for (const cell of table.querySelectorAll('td, th')) {
      if (
        cell.querySelector(PROSE_IN_CELL) ||
        (cell.textContent || '').length > MAX_HEADERLESS_CELL_CHARS
      ) {
        return layout;
      }
    }
  }
  return { isData: true, cols, headerRow, firstRow };
}

function infoFor(node) {
  const table = node.closest('table');
  if (!table) return { isData: false };
  let info = infoCache.get(table);
  if (!info) {
    info = analyse(table);
    infoCache.set(table, info);
  }
  return info;
}

const block = (content) => `\n\n${content}\n\n`;
const cellsLine = (n) => '|' + '  |'.repeat(n);
const separator = (n) => '|' + ' --- |'.repeat(n);

function flattenCell(content) {
  return content
    .replace(/\s*\n+\s*/g, ' ')
    .replace(/\|/g, '\\|')
    .trim();
}

/** @param {import('turndown')} turndown */
export function addTableRules(turndown) {
  turndown.addRule('v2TableCell', {
    filter: ['th', 'td'],
    replacement: (content, node) => {
      const info = infoFor(node);
      if (!info.isData) return block(content);
      const text = flattenCell(content);
      return ` ${text} |` + '  |'.repeat(spanOf(node) - 1);
    },
  });

  turndown.addRule('v2TableRow', {
    filter: 'tr',
    replacement: (content, node) => {
      const info = infoFor(node);
      if (!info.isData) return content;
      const pad = '  |'.repeat(Math.max(0, info.cols - rowWidth(node)));
      let line = `|${content.replace(/\n+/g, ' ').trimEnd()}${pad}`;
      if (node === info.headerRow) {
        line += `\n${separator(info.cols)}`;
      } else if (!info.headerRow && node === info.firstRow) {
        line = `${cellsLine(info.cols)}\n${separator(info.cols)}\n${line}`;
      }
      return `\n${line}\n`;
    },
  });

  turndown.addRule('v2TableSection', {
    filter: ['thead', 'tbody', 'tfoot'],
    replacement: (content) => content,
  });

  turndown.addRule('v2TableCaption', {
    filter: 'caption',
    replacement: (content, node) => {
      const text = content.trim();
      if (!text) return '';
      return infoFor(node).isData ? `**${flattenCell(text)}**\n\n` : block(text);
    },
  });

  turndown.addRule('v2Table', {
    filter: 'table',
    replacement: (content) => block(content),
  });
}
