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
  assert.match(md('| a | b |\n|---|---|\n| 1 | 2 |', 'gfm'), /\| --- \| --- \|/);
  assert.equal(md('```js\nlet a\n```', 'gfm'), '```js\nlet a\n```\n');
});

test('Reddit: spoilers and superscripts use Reddit syntax', () => {
  assert.equal(md('>!a!<', 'reddit'), '>!a!<\n');
  assert.equal(md('x<sup>2</sup>', 'reddit'), 'x^(2)\n');
});

test('Reddit: details block becomes a spoiler', () => {
  const src = '<details>\n<summary>S</summary>\n\nbody\n\n</details>';
  assert.equal(md(src, 'reddit'), '>!body!<\n');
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

test('entities are decoded in every output', () => {
  for (const t of ['gfm', 'reddit', 'cm']) assert.equal(md('A&#x20;B &copy;', t), 'A B \u00a9\n');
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

test('HTML: mermaid fences get a placeholder only when asked', () => {
  const ast = parse('```mermaid\ngraph TD\n```');
  assert.match(blocksToHtml(ast, {}), /class="mmd"/);
  assert.ok(!blocksToHtml(ast, { nomm: 1 }).includes('class="mmd"'));
  assert.ok(!blocksToHtml(ast, { inline: true }).includes('class="mmd"'));
});
