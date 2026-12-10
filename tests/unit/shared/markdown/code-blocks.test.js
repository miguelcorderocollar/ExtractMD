import { describe, it, expect } from 'vitest';
import { htmlToMarkdown } from '../../../../extension/shared/markdown/index.js';
import { makeDoc } from './helpers.js';

function convert(bodyHtml, options) {
  const doc = makeDoc(bodyHtml);
  return htmlToMarkdown(doc.body, options);
}

describe('markdown v2: code blocks', () => {
  it('fences a bare <pre> without a <code> child and does not escape REPL prompts', () => {
    const md = convert(
      '<pre>&gt;&gt;&gt; import sprockets\n&gt;&gt;&gt; sprockets.spin(3)\n3</pre>'
    );
    expect(md).toContain('```\n>>> import sprockets\n>>> sprockets.spin(3)\n3\n```');
    expect(md).not.toContain('\\>');
  });

  it('keeps highlighted span markup as plain code text', () => {
    const md = convert(
      '<pre><span class="k">def</span> <span class="nf">spin</span>(n):\n    <span class="k">return</span> n</pre>'
    );
    expect(md).toContain('```\ndef spin(n):\n    return n\n```');
  });

  it.each([
    ['<pre><code class="language-javascript">const a = 1;</code></pre>', 'javascript'],
    ['<pre class="lang-ruby"><code>puts 1</code></pre>', 'ruby'],
    ['<div class="highlight highlight-source-python"><pre>print(1)</pre></div>', 'python'],
    ['<pre data-lang="go">fmt.Println(1)</pre>', 'go'],
    ['<div class="mw-highlight mw-highlight-lang-rust"><pre>fn main() {}</pre></div>', 'rust'],
    ['<pre><code data-language="rust">let x = 1;</code></pre>', 'rust'],
    [
      '<div class="highlight-python3 notranslate"><div class="highlight"><pre>x = 1</pre></div></div>',
      'python3',
    ],
  ])('detects the language for %s', (html, lang) => {
    expect(convert(html)).toMatch(new RegExp('```' + lang + '\\n'));
  });

  it('ignores placeholder language names', () => {
    const md = convert('<div class="highlight-default"><pre>plain words</pre></div>');
    expect(md).toContain('```\nplain words\n```');
  });

  it('uses a longer fence when the code itself contains backtick fences', () => {
    const md = convert('<pre>```\nnested\n```</pre>');
    expect(md).toContain('````\n```\nnested\n```\n````');
  });

  it('omits language hints when preserveCodeBlocks is off but still fences', () => {
    const md = convert('<pre><code class="language-javascript">const a = 1;</code></pre>', {
      preserveCodeBlocks: false,
    });
    expect(md).toContain('```\nconst a = 1;\n```');
  });

  it('keeps inline code as backticks', () => {
    expect(convert('<p>Call <code>spin()</code> twice.</p>')).toBe('Call `spin()` twice.');
  });
});

describe('markdown v2: lists', () => {
  it('uses compact list markers and indents nested lists by marker width', () => {
    const md = convert(`
      <ul><li>Gears<ul><li>Spur</li><li>Helical</li></ul></li><li>Belts</li></ul>
      <ol start="3"><li>Third</li><li>Fourth<ol><li>Inner</li></ol></li></ol>`);
    expect(md).toBe('- Gears\n  - Spur\n  - Helical\n- Belts\n\n3. Third\n4. Fourth\n   1. Inner');
  });
});
