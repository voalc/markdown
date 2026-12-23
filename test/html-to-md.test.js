import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

// html-to-md uses the browser's DOMParser; jsdom provides one for Node.
globalThis.DOMParser = new JSDOM('').window.DOMParser;
const { htmlToMd } = await import('../src/js/importers/html-to-md.js');
const { parse } = await import('../src/js/parser/block.js');
const { blocksToHtml } = await import('../src/js/compilers/html.js');

/** Markdown -> editor HTML -> Markdown, as after an edit in the rich-text editor. */
const roundTrip = (markdown) =>
  htmlToMd(blocksToHtml(parse(markdown), { nomm: 1, editor: true }), true);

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
    htmlToMd('<h2>Hi</h2><p>a <a href="https://markdown.voalc.com">link</a></p>'),
    '## Hi\n\na [link](https://markdown.voalc.com)'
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

test('one cell copied from a spreadsheet pastes as plain text, not a 1x1 table', () => {
  const excelCell =
    '<html><body><!--StartFragment--><table><tr><td class="xl65" align="right">42</td></tr></table><!--EndFragment--></body></html>';
  assert.equal(htmlToMd(excelCell), null);
  // Editor content is converted as-is, so a real one-column table survives a round trip.
  assert.equal(htmlToMd('<table><tr><th>A</th></tr></table>', true), '| A |\n| --- |');
});

test('a range copied from Excel becomes a table, with pipes escaped', () => {
  const excelRange =
    '<html><body><!--StartFragment--><table>' +
    '<tr><td>Item</td><td align="right">Price</td></tr>' +
    '<tr><td>a|b</td><td align="right">3.5</td></tr>' +
    '</table><!--EndFragment--></body></html>';
  assert.equal(htmlToMd(excelRange), '| Item | Price |\n| --- | --- |\n| a\\|b | 3.5 |');
});

test('the editor keeps HTML elements and attributes that Markdown cannot express', () => {
  for (const source of [
    'a <span style="color:red" data-x="1">**bold** text</span> z',
    'press <kbd>Ctrl</kbd>, <mark>marked</mark><br>next',
    '<div align="center">\n  <p>Centered</p>\n  <hr>\n</div>',
    '<div class="x">\n\n**Markdown** inside\n\n</div>',
    '<table align="center">\n  <tbody>\n    <tr>\n      <td colspan="2">1</td>\n    </tr>\n  </tbody>\n</table>',
    '<details open class="a">\n<summary>S</summary>\n\nbody\n\n</details>',
    '<video controls>\n  <source src="v.mp4" type="video/mp4">\n</video>',
  ]) {
    assert.equal(roundTrip(source), source, source);
  }
});

test('the editor gives back what it hides: comments, definitions and unsafe HTML', () => {
  for (const source of [
    'a\n\n<!--\n- not a list\n-->\n\nb',
    'text <!-- inline --> text',
    'x\n\n[unused]: https://x.y "T"',
    '<script>alert(1)</script>',
    'a <b onclick="go()">b</b>',
    '<img src="x" onerror="boom()">',
    '[z](javascript:q)',
  ]) {
    assert.equal(roundTrip(source), source, source);
  }
});

test('the editor keeps table alignment', () => {
  const source = '| a | b |\n| :--- | ---: |\n| 1 | 2 |';
  assert.equal(roundTrip(source), source);
});

test('link and image titles survive', () => {
  const source = '[a](https://x.y "T") ![b](https://x.y/b.png "U")';
  assert.equal(roundTrip(source), source);
});

test('the editor gives back ids, names, anchors and popovers as written', () => {
  for (const source of [
    '<div id="main" popover>\n  <a name="user-content-x" href="#main">t</a>\n</div>',
    '[go](#part)',
  ]) {
    const html = blocksToHtml(parse(source), { nomm: 1, editor: true, userContent: true });
    assert.equal(htmlToMd(html, true), source);
  }
});

test('pasted HTML is still flattened, even with editor markers in it', () => {
  const pasted = '<p><b data-md-html>bold</b> <span data-md-html style="color:red">red</span></p>';
  assert.equal(htmlToMd(pasted), '**bold** red');
});
