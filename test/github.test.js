// The `github` format: GFM without what github.com's sanitizer removes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert, convertDetailed, frontMatter, highlight, rawHtml } from '../api/index.js';

const github = (source, options) => convert(source, 'github', options);

test('style and class are removed, and GFM keeps them', () => {
  const source = 'A <span style="color:red" class="x" title="t">b</span>.';
  assert.equal(github(source), 'A <span title="t">b</span>.\n');
  assert.equal(convert(source, 'gfm'), source + '\n');
});

test('tags GitHub does not keep are removed, their text stays', () => {
  const source = '<form action="/x">\n    <label>Name</label>\n\n</form>';
  assert.equal(github(source), 'Name\n');
  assert.equal(
    github('A <font color="red">red</font> <button>go</button> <u>u</u>'),
    'A red go u\n'
  );
});

test('what GitHub keeps comes back as written', () => {
  const source = [
    '<p align="center">\n  <img src="a.png" width="200">\n</p>',
    '<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="d.png">\n  <img alt="x" src="l.png">\n</picture>',
    '<a name="top" id="top"></a>',
    '<details open>\n<summary>S</summary>\n\nText <kbd>K</kbd> <sub>2</sub>\n\n</details>',
    '> [!NOTE]\n> Note.',
    '- [x] done',
    'A[^1] [mail](mailto:a@b.co) [rel](../x.md) <!-- c -->',
    '```html\n<form style="a">\n```',
    '[^1]: Note.',
  ].join('\n\n');
  assert.equal(github(source), source + '\n');
});

test('addresses with a scheme GitHub does not allow are removed', () => {
  assert.equal(github('[call](tel:123) ![p](data:image/png;base64,AA==)'), 'call \n');
  assert.equal(github('<a href="ftp://x">f</a>'), '<a>f</a>\n');
});

test('folds and tables inside them are filtered too', () => {
  const source =
    '<details class="c">\n<summary>S</summary>\n\n| a |\n|---|\n| <span style="x" onclick="y()">c</span> |\n\n</details>';
  const output = github(source);
  assert.ok(output.startsWith('<details>\n') && output.includes('| <span>c</span> |'), output);
  assert.ok(convert(source, 'gfm').includes('<span style="x">c</span>'));
});

test('each removal is a warning, for github only', () => {
  const source = '<form>\n<p style="a">x</p>\n</form>\n\n[c](tel:1)';
  const { warnings } = convertDetailed(source, 'github');
  assert.deepEqual(
    warnings.map(({ tag, attr }) => [tag, attr]),
    [
      ['form', undefined],
      ['p', 'style'],
      ['a', 'href'],
    ]
  );
  assert.deepEqual(convertDetailed(source, 'gfm').warnings, []);
});

test('extensions write for github as for GFM; rawHtml keeps everything', () => {
  const extensions = [highlight(), frontMatter()];
  const source = '---\na: 1\n---\n\n==hi==';
  assert.equal(github(source, { extensions }), convert(source, 'gfm', { extensions }));
  const unsafe = '<form style="a"><script>x()</script></form>';
  assert.equal(github(unsafe, { extensions: [rawHtml()] }), unsafe + '\n');
});
