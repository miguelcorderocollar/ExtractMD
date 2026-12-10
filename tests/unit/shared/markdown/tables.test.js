import { describe, it, expect } from 'vitest';
import { htmlToMarkdown } from '../../../../extension/shared/markdown/index.js';
import { makeDoc, countOccurrences } from './helpers.js';

function convert(bodyHtml, options) {
  return htmlToMarkdown(makeDoc(bodyHtml).body, options);
}

describe('markdown v2: tables', () => {
  it('renders a data table with a header as a GFM table', () => {
    const md = convert(`
      <table>
        <thead><tr><th>Widget</th><th>Teeth</th></tr></thead>
        <tbody>
          <tr><td>Alder</td><td>12</td></tr>
          <tr><td>Birch</td><td>18</td></tr>
        </tbody>
      </table>`);
    expect(md).toBe('| Widget | Teeth |\n| --- | --- |\n| Alder | 12 |\n| Birch | 18 |');
  });

  it('treats a first row of <th> cells as the header without <thead>', () => {
    const md = convert(
      '<table><tr><th>Key</th><th>Value</th></tr><tr><td>mode</td><td>fast</td></tr></table>'
    );
    expect(md).toBe('| Key | Value |\n| --- | --- |\n| mode | fast |');
  });

  it('keeps inline links, code and emphasis inside cells, flattened to one line', () => {
    const md = convert(`
      <table>
        <tr><th>Option</th><th>Notes</th></tr>
        <tr>
          <td><code>--spin</code></td>
          <td>See <a href="/guide/spin">the spin guide</a>.<br>Use <em>carefully</em>
          on old units.</td>
        </tr>
      </table>`);
    expect(md).toContain(
      '| `--spin` | See [the spin guide](https://docs.example.test/guide/spin). Use *carefully* on old units. |'
    );
  });

  it('escapes pipes inside cells', () => {
    const md = convert(
      '<table><tr><th>Expr</th><th>Means</th></tr><tr><td>a|b</td><td>either</td></tr></table>'
    );
    expect(md).toContain('| a\\|b | either |');
  });

  it('adds an empty header row for a simple header-less data table', () => {
    const md = convert(
      '<table><tr><td>north</td><td>4</td></tr><tr><td>south</td><td>7</td></tr></table>'
    );
    expect(md).toBe('|  |  |\n| --- | --- |\n| north | 4 |\n| south | 7 |');
  });

  it('pads rows and spans so every row has the same column count', () => {
    const md = convert(`
      <table>
        <tr><th>A</th><th>B</th><th>C</th></tr>
        <tr><td colspan="2">wide</td><td>c1</td></tr>
        <tr><td>only</td></tr>
      </table>`);
    const lines = md.split('\n');
    expect(lines[2]).toBe('| wide |  | c1 |');
    expect(lines[3]).toBe('| only |  |  |');
  });

  it('renders the caption as a bold line above the table', () => {
    const md = convert(
      '<table><caption>Sprocket sizes</caption><tr><th>Size</th><th>mm</th></tr><tr><td>S</td><td>3</td></tr></table>'
    );
    expect(md).toMatch(/^\*\*Sprocket sizes\*\*\n\n\| Size \| mm \|/);
  });

  it('unwraps role=presentation tables into paragraphs', () => {
    const md = convert(
      '<table role="presentation"><tr><td><p>Left column text.</p></td><td><p>Right column text.</p></td></tr></table>'
    );
    expect(md).toBe('Left column text.\n\nRight column text.');
  });

  it('unwraps single-column tables', () => {
    const md = convert(
      '<table><tr><td>First block</td></tr><tr><td>Second block</td></tr></table>'
    );
    expect(md).toBe('First block\n\nSecond block');
  });

  it('unwraps header-less tables whose cells hold prose blocks', () => {
    const md = convert(`
      <table><tr>
        <td><h2>Welcome</h2><p>Intro paragraph.</p></td>
        <td><ul><li>one</li><li>two</li></ul></td>
      </tr></table>`);
    expect(md).not.toContain('| --- |');
    expect(md).toContain('## Welcome');
    expect(md).toContain('- one');
  });

  it('does not duplicate content of nested layout tables (regression)', () => {
    const md = convert(`
      <table>
        <tr>
          <td>
            <table>
              <tr><td><p>Deeply nested lighthouse note.</p></td></tr>
              <tr><td>
                <table>
                  <tr><th>Lamp</th><th>Watts</th></tr>
                  <tr><td>Beacon</td><td>40</td></tr>
                </table>
              </td></tr>
            </table>
          </td>
          <td><p>Sibling harbour note.</p></td>
        </tr>
      </table>`);
    expect(countOccurrences(md, 'Deeply nested lighthouse note.')).toBe(1);
    expect(countOccurrences(md, 'Sibling harbour note.')).toBe(1);
    expect(countOccurrences(md, 'Beacon')).toBe(1);
    expect(md).toContain('| Lamp | Watts |\n| --- | --- |\n| Beacon | 40 |');
  });
});
