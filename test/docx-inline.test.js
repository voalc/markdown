import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';
import { compileExtensions, parseWith } from '../src/js/extensions/host.js';
import { highlight } from '../src/js/extensions/highlight.js';
import { declarativeExtension } from '../src/js/extensions/declarative.js';
import { toDocx } from '../src/js/compilers/docx/docx.js';
import { openDocx, all, val, textOf } from './docx-helpers.js';

const compile = (source, extensions) => {
  const ast = extensions ? parseWith(compileExtensions(extensions), source, parse) : parse(source);
  return openDocx(toDocx(ast)).body;
};
/** The runs as [text, names of the run properties]. */
const runs = (source, extensions) =>
  all(compile(source, extensions), 'w:r').map((r) => [
    textOf(r),
    all(r, 'w:rPr')[0] ? [...all(r, 'w:rPr')[0].children].map((el) => el.tagName.slice(2)) : [],
  ]);
const runWith = (source, text, extensions) => {
  const found = runs(source, extensions).find((r) => r[0] === text);
  assert.ok(found, `no run "${text}" in ${source}`);
  return found[1];
};

test('emphasis, strikethrough and their combinations', () => {
  assert.deepEqual(runWith('**a**', 'a'), ['b', 'bCs']);
  assert.deepEqual(runWith('*a*', 'a'), ['i', 'iCs']);
  assert.deepEqual(runWith('***a***', 'a'), ['b', 'bCs', 'i', 'iCs']);
  assert.deepEqual(runWith('~~a~~', 'a'), ['strike']);
});

test('spaces around formatted words are kept', () => {
  assert.equal(textOf(compile('a **bold** word')), 'a bold word');
});

test('white space collapses as in the preview, but not in code', () => {
  assert.equal(textOf(compile('one\ntwo   three')), 'one two three');
  assert.equal(textOf(compile('a <b> b </b> c')), 'a b c');
  assert.equal(textOf(compile('one  \ntwo')), 'one\ntwo');
  assert.equal(textOf(compile('x `a  b` y')), 'x a  b y');
});

test('inline code, superscript, subscript and spoilers', () => {
  assert.deepEqual(runWith('`a`', 'a'), ['rStyle']);
  assert.deepEqual(runWith('x^2', '2'), ['vertAlign']);
  assert.deepEqual(runWith('H<sub>2</sub>O', '2'), ['vertAlign']);
  assert.deepEqual(runWith('a >!hidden!< b', 'hidden'), ['shd']);
  assert.deepEqual(runWith('a ||hidden|| b', 'hidden'), ['shd']);
});

test('HTML tags become formatting', () => {
  assert.deepEqual(runWith('<mark>a</mark>', 'a'), ['highlight']);
  assert.deepEqual(runWith('<u>a</u>', 'a'), ['u']);
  assert.deepEqual(runWith('<ins>a</ins>', 'a'), ['u']);
  assert.deepEqual(runWith('<kbd>a</kbd>', 'a'), ['rStyle']);
  assert.deepEqual(runWith('<b><i>a</i></b>', 'a'), ['b', 'bCs', 'i', 'iCs']);
  assert.equal(val(compile('<mark>a</mark>'), 'w:highlight'), 'yellow');
  assert.equal(textOf(compile('a<br>b')), 'a\nb');
});

test('==highlight== needs its extension', () => {
  assert.deepEqual(runWith('==a==', 'a', [highlight()]), ['highlight']);
  assert.equal(textOf(compile('==a==')), '==a==');
});

test('JSON extension rules keep the look of their tag', () => {
  const inserts = declarativeExtension({
    format: 1,
    name: 'inserts',
    inline: [{ name: 'ins', open: '++', close: '++', tag: 'ins' }],
    blocks: [{ name: 'note', marker: 'note', tag: 'blockquote' }],
  });
  assert.deepEqual(runWith('++a++', 'a', [inserts]), ['u']);
  const body = compile(':::note\nquoted\n:::', [inserts]);
  assert.equal(all(body, 'w:tbl').length, 1);
  const item = compile('- :::note\n  quoted\n  :::', [inserts]);
  assert.equal(all(item, 'w:numPr').length, 1);
});

test('unsafe HTML is left out as in the preview', () => {
  assert.equal(textOf(compile('a <script>alert(1)</script> b')), 'a b');
  assert.equal(textOf(compile('<iframe>words</iframe>')), 'words');
  assert.equal(textOf(compile('<div>\n<style>p{}</style>\nkept\n</div>')), 'kept');
});

test('links, images and autolinks keep their words; nothing external is referenced', () => {
  const source = '[text](https://x.test) ![cat](https://x.test/c.png) r/test <me@x.test>';
  const { parts } = openDocx(toDocx(parse(source)));
  assert.equal(
    textOf(parts.get('word/document.xml').documentElement),
    'text [Image: cat] r/test me@x.test'
  );
  assert.doesNotMatch(
    parts.get('word/_rels/document.xml.rels').documentElement.outerHTML,
    /External/
  );
});
