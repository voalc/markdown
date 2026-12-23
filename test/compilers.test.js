import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';
import { blocksToHtml } from '../src/js/compilers/html.js';
import { toPlain } from '../src/js/compilers/plain.js';
import { md } from './helpers.js';

test('GFM: spoiler -> <details>, superscript -> <sup>', () => {
  assert.equal(md('>!hi!<', 'gfm'), '<details><summary>Spoiler</summary>\n\nhi\n\n</details>\n');
  assert.equal(md('^(a b) and ^c', 'gfm'), '<sup>a b</sup> and <sup>c</sup>\n');
});

test('GFM keeps task lists, alerts, tables and fenced code', () => {
  assert.equal(md('- [x] a\n- [ ] b', 'gfm'), '- [x] a\n- [ ] b\n');
  assert.equal(md('> [!NOTE]\n> hi', 'gfm'), '> [!NOTE]\n> hi\n');
  // GFM keeps the delimiter row as written; the other dialects write their own.
  assert.equal(md('| a | b |\n|---|---|\n| 1 | 2 |', 'gfm'), '| a | b |\n|---|---|\n| 1 | 2 |\n');
  assert.match(md('| a | b |\n|---|---|\n| 1 | 2 |', 'reddit'), /\| --- \| --- \|/);
  assert.equal(md('```js\nlet a\n```', 'gfm'), '```js\nlet a\n```\n');
});

test('Reddit: spoilers and superscripts use Reddit syntax', () => {
  assert.equal(md('>!a!<', 'reddit'), '>!a!<\n');
  assert.equal(md('x<sup>2</sup>', 'reddit'), 'x^(2)\n');
});

test('Reddit: details block becomes a spoiler', () => {
  const src = '<details>\n<summary>S</summary>\n\nbody\n\n</details>';
  assert.equal(md(src, 'reddit'), '**S**\n\n>!body!<\n');
});

test('Reddit strict mode indents code by 4 spaces and drops the language', () => {
  assert.equal(md('```js\nlet a\n```', 'reddit', { strict: true }), '    let a\n');
  assert.equal(md('```js\nlet a\n```', 'reddit', { strict: false }), '```js\nlet a\n```\n');
});

test('Reddit: blank line before lists and quotes, task lists become checkmarks', () => {
  assert.equal(md('text\n- a\n- b', 'reddit'), 'text\n\n- a\n- b\n');
  assert.equal(md('- [x] a\n- [ ] b', 'reddit'), '- ☑ a\n- ☐ b\n');
});

test('Reddit: raw HTML is stripped but its text is kept', () => {
  assert.equal(md('a <b>bold</b> b', 'reddit'), 'a bold b\n');
});

test('Reddit: nested lists use 4-space indent', () => {
  assert.equal(md('- a\n  - b', 'reddit'), '- a\n    - b\n');
});

test('CommonMark downgrades non-standard syntax', () => {
  assert.equal(md('~~x~~', 'cm'), 'x\n');
  assert.equal(md('^(up)', 'cm'), 'up\n');
  assert.equal(md('>!a!<', 'cm'), '**Spoiler:** a\n');
  assert.ok(md('| a | b |\n|---|---|\n| 1 | 2 |', 'cm').startsWith('```'));
});

test('r/ and u/ links: bare on Reddit, real links elsewhere', () => {
  assert.equal(md('r/rust', 'reddit'), 'r/rust\n');
  assert.equal(md('r/rust', 'gfm'), '[r/rust](https://www.reddit.com/r/rust)\n');
});

test('entities are decoded in every output, except GFM, which writes them as typed', () => {
  for (const t of ['reddit', 'cm']) assert.equal(md('A&#x20;B &copy;', t), 'A B \u00a9\n');
  assert.equal(md('A&#x20;B &copy;', 'gfm'), 'A&#x20;B &copy;\n');
});

test('escaped characters survive a round trip', () => {
  assert.equal(md('\\*literal\\*', 'gfm'), '\\*literal\\*\n');
});

test('plain text: no formatting, links keep their URL, tables become tabs', () => {
  const ast = parse(
    '# T\n\n**b** [l](https://a.b) &amp; &lt;tag&gt;\n\n| a | b |\n|---|---|\n| 1 | 2 |'
  );
  assert.equal(toPlain(ast), 'T\n\nb l (https://a.b) & <tag>\n\na\tb\n1\t2\n');
});

test('HTML: escapes text, blocks javascript: URLs and script tags', () => {
  assert.equal(blocksToHtml(parse('# Hi'), {}), '<h1>Hi</h1>');
  assert.match(blocksToHtml(parse('[x](javascript:alert(1))'), {}), /href="#"/);
  assert.ok(!blocksToHtml(parse('<script>alert(1)</script>'), {}).includes('<script'));
});

/**
 * Read every href/src value the way a browser would: decode the attribute's entities once,
 * then apply the URL parser's clean-up (drop leading C0 controls and spaces, and tabs and
 * line breaks anywhere). What is left is the scheme the browser would act on.
 */
const browserUrls = (html) =>
  [...html.matchAll(/(?:href|src)="([^"]*)"/g)].map(([, value]) =>
    value
      .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, n) =>
        String.fromCodePoint(n[0].toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : +n)
      )
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/^[\x00-\x20]+/, '')
      .replace(/[\t\n\r]/g, '')
  );

test('HTML: script URLs hidden by tabs, line breaks or control characters are blocked', () => {
  const sources = [
    '[a](<java\tscript:alert(1)>)',
    '[a](<java\nscript:alert(1)>)',
    '[a](<java\rscript:alert(1)>)',
    '[a](\u0001javascript:alert(1))',
    '[a](\u0000javascript:alert(1))',
    '[a](\u001fjavascript:alert(1))',
    '[a](<vb\tscript:msgbox(1)>)',
    '[a](\u0001vbscript:msgbox(1))',
    '[a](<JaVa\tScRiPt:alert(1)>)',
    '![a](<java\tscript:alert(1)>)',
    '[a](<da\tta:text/html,x>)',
  ];
  for (const src of sources) {
    const html = blocksToHtml(parse(src), {});
    assert.match(html, /(?:href|src)="#"/, JSON.stringify(src));
    for (const url of browserUrls(html))
      assert.doesNotMatch(url, /^(javascript|vbscript|data):/i, JSON.stringify(src));
  }
});

test('HTML: entity-encoded script URLs stay inert text', () => {
  const sources = [
    '[a](&#106;avascript:alert(1))',
    '[a](&#x6A;avascript:alert(1))',
    '[a](java&#9;script:alert(1))',
    '[a](java&#x0A;script:alert(1))',
    '[a](javascript&colon;alert(1))',
    '[a](&#1;javascript:alert(1))',
  ];
  for (const src of sources)
    for (const url of browserUrls(blocksToHtml(parse(src), {})))
      assert.doesNotMatch(url, /^(javascript|vbscript|data):/i, JSON.stringify(src));
});

test('HTML: ordinary link and image addresses are left alone', () => {
  const kept = [
    'https://a.b/c?d=1&e=2#f',
    'http://a.b',
    'mailto:x@y.z',
    'tel:+911234',
    './rel/page.md',
    '/abs',
    '#top',
    'javascript-guide.html',
  ];
  for (const url of kept)
    assert.equal(
      blocksToHtml(parse(`[a](${url})`), {}),
      `<p><a href="${url.replace(/&/g, '&amp;')}">a</a></p>`
    );
  assert.match(blocksToHtml(parse('![a](data:image/png;base64,AAAA)'), {}), /src="data:image\/png/);
});

test('HTML: mermaid fences get a placeholder only when asked', () => {
  const ast = parse('```mermaid\ngraph TD\n```');
  assert.match(blocksToHtml(ast, {}), /class="mmd"/);
  assert.ok(!blocksToHtml(ast, { nomm: 1 }).includes('class="mmd"'));
  assert.ok(!blocksToHtml(ast, { inline: true }).includes('class="mmd"'));
});

test('Discord: spoilers use ||, strikethrough and bold are kept', () => {
  assert.equal(md('a >!hi!< b', 'discord'), 'a ||hi|| b\n');
  assert.equal(md('**b** *i* ~~s~~', 'discord'), '**b** *i* ~~s~~\n');
});

test("A Discord ||spoiler|| in the text is written in each flavor's own spoiler syntax", () => {
  assert.equal(md('a ||hi|| b', 'discord'), 'a ||hi|| b\n');
  assert.equal(md('a ||hi|| b', 'reddit'), 'a >!hi!< b\n');
  assert.equal(md('a ||hi|| b', 'gfm'), 'a <details><summary>Spoiler</summary>hi</details> b\n');
  assert.equal(md('a ||hi|| b', 'cm'), 'a **Spoiler:** hi b\n');
  assert.ok(blocksToHtml(parse('||hi||'), { nomm: 1 }).includes('class="spoiler"'));
});

test('A Setext heading is written as an ATX heading in every flavor', () => {
  for (const dialect of ['gfm', 'reddit', 'discord', 'cm']) {
    assert.equal(md('Title\n=====\n\nSub\n---', dialect), '# Title\n\n## Sub\n');
  }
});

test('Discord: headings stop at level 3', () => {
  assert.equal(
    md('# A\n\n### C\n\n#### D\n\n###### F', 'discord'),
    '# A\n\n### C\n\n### D\n\n### F\n'
  );
});

test('Discord: no link titles, images become a bare address, HTML and sub/superscript are plain', () => {
  assert.equal(md('[x](https://a.b "T")', 'discord'), '[x](https://a.b)\n');
  assert.equal(md('![alt](https://a.b/i.png)', 'discord'), 'https://a.b/i.png\n');
  assert.equal(md('a <b>bold</b> b', 'discord'), 'a bold b\n');
  assert.equal(md('x^2 and H<sub>2</sub>O', 'discord'), 'x2 and H2O\n');
});

test('Discord: a table becomes an aligned grid in a code block', () => {
  assert.equal(
    md('| a | b |\n|---|---|\n| 1 | 2 |', 'discord'),
    '```\na   | b\n----|----\n1   | 2\n```\n'
  );
});

test('Discord: a details block becomes one spoiler per paragraph', () => {
  const src = '<details>\n<summary>S</summary>\n\nbody\n\n</details>';
  assert.equal(md(src, 'discord'), '**S**\n\n||body||\n');
});

test('Discord: alerts become labelled quotes, task boxes become characters, dividers become a line', () => {
  assert.equal(md('> [!NOTE]\n> hi', 'discord'), '> **Note**\n>\n> hi\n');
  assert.equal(md('- [x] a\n- [ ] b', 'discord'), '- ☑ a\n- ☐ b\n');
  assert.equal(md('a\n\n---\n\nb', 'discord'), 'a\n\n────────────\n\nb\n');
});

test('Discord: a hard line break is a plain newline, code keeps its language', () => {
  assert.equal(md('a\\\nb', 'discord'), 'a\nb\n');
  assert.equal(md('a\\\nb', 'gfm'), 'a  \nb\n', 'the other dialects still use two spaces');
  assert.equal(md('```js\nlet a\n```', 'discord'), '```js\nlet a\n```\n');
});
