import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

// html-to-md uses the browser's DOMParser; jsdom provides one for Node.
globalThis.DOMParser = new JSDOM('').window.DOMParser;
const { htmlToMd } = await import('../src/js/importers/html-to-md.js');

test('nested and adjacent bold runs do not leave stray asterisks', () => {
  const html =
    '<div><span style="font-weight:700"><span style="font-weight:700">✓</span></span>' +
    '<span style="font-weight:700">Works</span><span style="font-weight:400">Self-hosted</span></div>';
  const out = htmlToMd(html);
  assert.ok(!out.includes('****'));
  assert.match(out, /\*\*Works\*\* Self-hosted/);
});

test('headings, lists, links and tables', () => {
  assert.equal(
    htmlToMd('<h2>Hi</h2><p>a <a href="https://x.y">link</a></p>'),
    '## Hi\n\na [link](https://x.y)'
  );
  assert.equal(htmlToMd('<ul><li>one<ul><li>two</li></ul></li></ul>'), '- one\n  - two');
  assert.equal(
    htmlToMd('<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>'),
    '| A | B |\n| --- | --- |\n| 1 | 2 |'
  );
});

test('plain text without formatting returns null (so normal paste is used)', () => {
  assert.equal(htmlToMd('<span>just text</span>'), null);
});

test('our own preview HTML round-trips (spoiler, alert, task list, code)', () => {
  const html =
    '<p>a <span class="spoiler">s</span></p>' +
    '<div class="alert"><p>Warning</p><p>careful</p></div>' +
    '<ul><li style="list-style:none"><input type="checkbox" checked> done</li></ul>' +
    '<pre><code class="language-js">let a</code></pre>';
  assert.equal(
    htmlToMd(html, true),
    'a >!s!<\n\n> [!WARNING]\n> careful\n\n- [x] done\n\n```js\nlet a\n```'
  );
});

test('markdown characters in pasted text are escaped, not interpreted', () => {
  assert.equal(htmlToMd('<p>2 * 3 = 6 <b>ok</b></p>'), '2 \\* 3 = 6 **ok**');
});
