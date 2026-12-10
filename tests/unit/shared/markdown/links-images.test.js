import { describe, it, expect } from 'vitest';
import { htmlToMarkdown } from '../../../../extension/shared/markdown/index.js';
import { makeDoc } from './helpers.js';

function convert(bodyHtml, options) {
  return htmlToMarkdown(makeDoc(bodyHtml).body, options);
}

describe('markdown v2: links', () => {
  it('makes root-relative, path-relative and protocol-relative links absolute', () => {
    const md = convert(`
      <p><a href="/guide/install">Install</a>
      <a href="../faq.html">FAQ</a>
      <a href="//cdn.example.test/files/manual.pdf">Manual</a></p>`);
    expect(md).toContain('[Install](https://docs.example.test/guide/install)');
    expect(md).toContain('[FAQ](https://docs.example.test/guide/faq.html)');
    expect(md).toContain('[Manual](https://cdn.example.test/files/manual.pdf)');
    expect(md).not.toMatch(/\]\((\/|\.\.?\/)/);
  });

  it('leaves anchors and special schemes untouched', () => {
    const md = convert(`
      <p><a href="#calibration">Calibration</a>
      <a href="mailto:help@example.test">Email</a>
      <a href="tel:+15550100">Call</a>
      <a href="javascript:void(0)">Toggle</a></p>`);
    expect(md).toContain('[Calibration](#calibration)');
    expect(md).toContain('[Email](mailto:help@example.test)');
    expect(md).toContain('[Call](tel:+15550100)');
    expect(md).toContain('[Toggle](javascript:void\\(0\\))');
  });

  it('drops title attributes from links and images', () => {
    const md = convert(
      '<p><a href="/a" title="Tooltip text">Alpha</a> <img src="/i.png" alt="Diagram" title="More tooltip"></p>'
    );
    expect(md).not.toContain('Tooltip');
    expect(md).toContain('[Alpha](https://docs.example.test/a)');
    expect(md).toContain('![Diagram](https://docs.example.test/i.png)');
  });

  it('keeps only link text when includeLinks is off', () => {
    const md = convert('<p>Read <a href="/x">the manual</a> first.</p>', { includeLinks: false });
    expect(md).toBe('Read the manual first.');
  });

  it('drops links without visible content', () => {
    const md = convert('<p>Title<a href="/icon"><span></span></a> end</p>');
    expect(md).toBe('Title end');
  });

  it('honours a <base href> when resolving', () => {
    const doc = makeDoc('<p><a href="notes.html">Notes</a></p>');
    const base = doc.createElement('base');
    base.setAttribute('href', 'https://mirror.example.test/v2/');
    doc.head.appendChild(base);
    expect(htmlToMarkdown(doc.body)).toBe('[Notes](https://mirror.example.test/v2/notes.html)');
  });
});

describe('markdown v2: link and image noise', () => {
  it('drops pilcrow permalink anchors next to headings', () => {
    const md = convert('<h2 id="setup">Setup<a class="headerlink" href="#setup">¶</a></h2>');
    expect(md).toBe('## Setup');
  });

  it('drops permalink anchors identified by class or symbol', () => {
    const md = convert(`
      <h3 id="a"><a class="anchor" href="#a" aria-hidden="false">#</a>Alpha</h3>
      <h3 id="b">Beta <a href="#b">§</a></h3>`);
    expect(md).toBe('### Alpha\n\n### Beta');
  });

  it('drops "Skip to content" style links', () => {
    const md = convert(`
      <a href="#main">Skip to content</a>
      <a href="#main">Jump to main content</a>
      <p>Body text</p>`);
    expect(md).toBe('Body text');
  });

  it('drops inline data: images', () => {
    const md = convert(
      `<p>Chart: <img alt="Inline chart" src="data:image/png;base64,${'A'.repeat(64)}"></p>`
    );
    expect(md).toBe('Chart:');
  });

  it('uses data-src when src is a lazy-load placeholder', () => {
    const md = convert(
      '<img alt="Gearbox" src="data:image/gif;base64,R0lGOD" data-src="/img/gearbox.jpg">'
    );
    expect(md).toBe('![Gearbox](https://docs.example.test/img/gearbox.jpg)');
  });

  it('removes images and image-only figures when includeImages is off', () => {
    const md = convert(
      `<p>Before</p>
       <figure><img src="/a.png" alt="A"><figcaption>Figure caption</figcaption></figure>
       <figure class="highlight"><pre><code class="language-ruby">puts 1</code></pre></figure>
       <p>After <img src="/b.png" alt="B"></p>`,
      { includeImages: false }
    );
    expect(md).not.toContain('![');
    expect(md).not.toContain('Figure caption');
    expect(md).toContain('```ruby\nputs 1\n```');
    expect(md).toContain('After');
  });
});
