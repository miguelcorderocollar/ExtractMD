import { describe, it, expect } from 'vitest';
import {
  extractMarkdown,
  pickContentRoot,
  toMarkdownOptions,
} from '../../../../extension/shared/markdown/index.js';
import { makeDoc, prose } from './helpers.js';

const SITE_CHROME = `
  <a href="#content">Skip to content</a>
  <header><div class="logo">Fernhill</div><nav><a href="/">Home</a><a href="/shop">Shop</a></nav></header>
  <div class="cookie-banner">We use cookies. Accept all?</div>
  <aside><p>Sidebar promo for gift cards.</p></aside>
  <footer>Footer legal text 2026</footer>`;

describe('markdown v2: content root selection', () => {
  it('picks <main> when it holds the bulk of the text', () => {
    const doc = makeDoc(`${SITE_CHROME}<main><h1>Guide</h1><p>${prose('Main')}</p></main>`);
    expect(pickContentRoot(doc).tagName).toBe('MAIN');
  });

  it('chooses the larger candidate instead of the first match', () => {
    const doc = makeDoc(`
      <article class="teaser"><p>${prose('Teaser', 3)}</p></article>
      <article class="story"><p>${prose('Story', 30)}</p></article>`);
    expect(pickContentRoot(doc).className).toBe('story');
  });

  it('falls back to <body> when the candidate is only a small widget', () => {
    const doc = makeDoc(`
      <main><p>Tiny hero.</p></main>
      <div class="page"><p>${prose('Body', 20)}</p></div>`);
    expect(pickContentRoot(doc).tagName).toBe('BODY');
  });

  it('ignores inline script text when measuring', () => {
    const doc = makeDoc(`
      <main><p>${prose('Main', 6)}</p></main>
      <script>window.__STATE__ = "${'x'.repeat(20000)}";</script>`);
    expect(pickContentRoot(doc).tagName).toBe('MAIN');
  });

  it('ignores indentation whitespace from large menus when measuring', () => {
    const menu = Array.from(
      { length: 200 },
      (_, i) => `<li>${' '.repeat(80)}<a href="/m${i}">M${i}</a></li>`
    );
    const doc = makeDoc(
      `<div class="mega">${menu.join('')}</div><main><p>${prose('Main', 8)}</p></main>`
    );
    expect(pickContentRoot(doc).tagName).toBe('MAIN');
  });

  it('honours main, full and selector modes', () => {
    const doc = makeDoc(`
      <main><p>${prose('Main', 2)}</p></main>
      <div id="notes"><p>${prose('Notes', 20)}</p></div>`);
    expect(pickContentRoot(doc, 'main').tagName).toBe('MAIN');
    expect(pickContentRoot(doc, 'full').tagName).toBe('BODY');
    expect(pickContentRoot(doc, 'selector', '#notes').id).toBe('notes');
    expect(pickContentRoot(doc, 'selector', '#missing').tagName).toBe('BODY');
    expect(pickContentRoot(doc, 'selector', '###bad[').tagName).toBe('BODY');
  });
});

describe('markdown v2: boilerplate stripping', () => {
  it('strips site chrome, cookie banners and skip links in auto mode', () => {
    const doc = makeDoc(
      `${SITE_CHROME}<div id="content"><h1>Guide</h1><p>${prose('Main')}</p></div>`
    );
    const { markdown } = extractMarkdown(doc);
    expect(markdown).toContain('# Guide');
    for (const noise of ['Skip to content', 'Shop', 'cookies', 'gift cards', 'Footer legal']) {
      expect(markdown).not.toContain(noise);
    }
  });

  it('strips ARIA landmark roles, dialogs and ads by whole class/id token', () => {
    const doc = makeDoc(`
      <div role="navigation">Role nav links</div>
      <div role="banner">Role banner</div>
      <div role="complementary">Role aside</div>
      <div role="contentinfo">Role footer</div>
      <dialog open>Newsletter dialog</dialog>
      <div id="ads">Buy sprockets now</div>
      <div class="post-share share">Share this</div>
      <div class="shared-notes">Shared notes stay</div>
      <div class="navigation-tips-panel">Navigation tips stay</div>
      <div class="popover" role="tooltip">Vote tooltip text</div>
      <p>${prose('Main')}</p>`);
    const { markdown } = extractMarkdown(doc);
    for (const noise of [
      'Role nav',
      'Role banner',
      'Role aside',
      'Role footer',
      'Newsletter',
      'Buy sprockets',
      'Share this',
      'Vote tooltip',
    ]) {
      expect(markdown).not.toContain(noise);
    }
    expect(markdown).toContain('Shared notes stay');
    expect(markdown).toContain('Navigation tips stay');
  });

  it('drops hidden, aria-hidden and display:none elements', () => {
    const doc = makeDoc(`
      <main>
        <p>${prose('Main')}</p>
        <div hidden>Hidden attribute text</div>
        <div aria-hidden="true">Aria hidden text</div>
        <div style="display: none">Display none text</div>
        <div style="visibility:hidden">Invisible text</div>
      </main>`);
    const { markdown } = extractMarkdown(doc);
    expect(markdown).not.toMatch(/Hidden attribute|Aria hidden|Display none|Invisible text/);
  });

  it('never removes a noise-looking wrapper that holds most of the text', () => {
    const doc = makeDoc(`<div class="menu"><h1>Recipes</h1><p>${prose('Recipe', 20)}</p></div>`);
    const { markdown } = extractMarkdown(doc);
    expect(markdown).toContain('# Recipes');
    expect(markdown).toContain('Recipe sentence 20');
  });

  it('keeps a page-wide <form> wrapper but removes small forms and controls', () => {
    const doc = makeDoc(`
      <form><label>Find a branch</label><input name="q"></form>
      <form id="aspnetForm" action="/page.aspx">
        <button>Search site</button>
        <h1>Annual report</h1>
        <p>${prose('Report', 20)}</p>
      </form>`);
    const { markdown } = extractMarkdown(doc);
    expect(markdown).toContain('# Annual report');
    expect(markdown).toContain('Report sentence 20');
    expect(markdown).not.toContain('Search site');
    expect(markdown).not.toContain('Find a branch');
  });

  it('keeps an article <header> that carries the title', () => {
    const doc = makeDoc(`
      <header class="site"><nav>Top nav</nav></header>
      <article><header><h1>Spring update</h1><p>By Rowan Example</p></header><p>${prose('Post')}</p></article>`);
    const { markdown } = extractMarkdown(doc);
    expect(markdown).toContain('# Spring update');
    expect(markdown).not.toContain('Top nav');
  });

  it('drops language switcher lists built from hreflang links', () => {
    const langs = ['de', 'fr', 'es', 'it']
      .map((l) => `<li><a href="https://${l}.example.test/" hreflang="${l}">Lang ${l}</a></li>`)
      .join('');
    const doc = makeDoc(`
      <main><header><h1>Spring update</h1><ul class="langs">${langs}</ul></header>
      <p>${prose('Post')}</p>
      <ul><li><a href="/a">See also alpha</a></li><li><a href="/b">See also beta</a></li><li><a href="/c">See also gamma</a></li></ul></main>`);
    const { markdown } = extractMarkdown(doc);
    expect(markdown).toContain('# Spring update');
    expect(markdown).not.toContain('Lang de');
    expect(markdown).toContain('See also gamma');
  });

  it('keeps structural chrome when stripNav is off', () => {
    const doc = makeDoc(`${SITE_CHROME}<main><p>${prose('Main')}</p></main>`, undefined);
    const { markdown } = extractMarkdown(doc, { contentMode: 'full', stripNav: false });
    expect(markdown).toContain('[Shop]');
    expect(markdown).toContain('Footer legal text');
    expect(markdown).not.toContain('Skip to content');
  });
});

describe('markdown v2: user-chosen modes', () => {
  const page = `
    <nav>Primary nav</nav>
    <div id="notes"><nav>Notes nav</nav><div class="share">Share widget kept</div><p>${prose('Notes', 3)}</p></div>
    <main><p>${prose('Main', 20)}</p></main>`;

  it('selector mode converts the chosen element and skips class/id heuristics', () => {
    const { markdown } = extractMarkdown(makeDoc(page), {
      contentMode: 'selector',
      customSelector: '#notes',
    });
    expect(markdown).toContain('Notes sentence 1');
    expect(markdown).toContain('Share widget kept');
    expect(markdown).not.toContain('Notes nav');
    expect(markdown).not.toContain('Main sentence');
  });

  it('full mode keeps the whole body and only strips structural chrome when stripNav is on', () => {
    const { markdown } = extractMarkdown(makeDoc(page), { contentMode: 'full' });
    expect(markdown).toContain('Notes sentence 1');
    expect(markdown).toContain('Main sentence 20');
    expect(markdown).toContain('Share widget kept');
    expect(markdown).not.toContain('Primary nav');
  });
});

describe('markdown v2: safety', () => {
  it('does not mutate the source document', () => {
    const doc = makeDoc(`${SITE_CHROME}
      <main><h2 id="x">Part<a class="headerlink" href="#x">¶</a></h2>
      <p><a href="/rel" title="t">rel</a><img src="/i.png" title="t"></p>
      <table><tr><td>a</td><td>b</td></tr></table><p>${prose('Main')}</p></main>`);
    const before = doc.documentElement.outerHTML;
    extractMarkdown(doc);
    expect(doc.documentElement.outerHTML).toBe(before);
  });

  it('returns the chosen root so callers can apply text fallbacks', () => {
    const doc = makeDoc(`<main><p>${prose('Main')}</p></main>`);
    const { root, markdown } = extractMarkdown(doc);
    expect(root.tagName).toBe('MAIN');
    expect(markdown.startsWith('Main sentence 1')).toBe(true);
  });

  it('collapses blank lines and trailing spaces', () => {
    const doc = makeDoc('<main><p>One</p><div><br><br><br></div><p>Two   </p></main>');
    expect(extractMarkdown(doc).markdown).toBe('One\n\nTwo');
  });
});

describe('toMarkdownOptions', () => {
  it('maps universal settings to engine options with safe defaults', () => {
    expect(
      toMarkdownOptions({
        universalIncludeImages: false,
        universalIncludeLinks: true,
        universalStripNav: false,
        universalContentMode: 'selector',
        universalCustomSelector: '.post',
        universalPreserveCodeBlocks: false,
      })
    ).toEqual({
      includeImages: false,
      includeLinks: true,
      stripNav: false,
      contentMode: 'selector',
      customSelector: '.post',
      preserveCodeBlocks: false,
    });
    expect(toMarkdownOptions({})).toEqual({
      includeImages: true,
      includeLinks: true,
      stripNav: true,
      contentMode: 'auto',
      customSelector: '',
      preserveCodeBlocks: true,
    });
  });
});
