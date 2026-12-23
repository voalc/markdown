import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';
import { blocksToHtml } from '../src/js/compilers/html.js';
import { buildScrollMap, mapPosition } from '../src/js/utils/scroll-map.js';

/** The blocks of a parsed document: parse() returns a `doc` node, and these tests read its children. */
const blocks = (source) => parse(source).c;

const lines = (blocks) => blocks.map((block) => block.line);

test('blocks record the source line they start on', () => {
  assert.deepEqual(lines(blocks('# A\n\ntext\nmore\n\n```\ncode\n```\n---')), [0, 2, 5, 8]);
  assert.deepEqual(lines(blocks('a\r\n\r\nb')), [0, 2]);
});

test('nested blocks count lines from the top of the document', () => {
  const [, quote, alert, list] = blocks(
    'x\n\n> a\n>\n> b\n\n> [!NOTE]\n> c\n\n- one\n\n  two\n- three\n  - four'
  );
  assert.deepEqual(lines(quote.c), [2, 4]);
  assert.deepEqual(lines(alert.c), [7]);
  assert.deepEqual(lines(list.c), [9, 12]);
  assert.deepEqual(lines(list.c[0].c), [9, 11]);
  assert.equal(list.c[1].c[1].c[0].line, 13);
});

test('<details> children keep their lines, also with tags spread over lines', () => {
  const [, details] = blocks('x\n\n<details>\n<summary>\nMore\n</summary>\n\nbody\n\n</details>');
  assert.deepEqual(lines(details.c), [7]);
});

test('the preview marks elements with data-line, other HTML output does not', () => {
  const ast = blocks(
    '# A\n\n- b\n\n| c |\n|---|\n| d |\n\n> e\n\n```mermaid\nA-->B\n```\n\n    f\n\n---'
  );
  const preview = blocksToHtml(ast, { lines: true });
  const marked = [...preview.matchAll(/<(\w+)[^>]*? data-line="(\d+)"/g)].map((m) => m[1] + m[2]);
  assert.deepEqual(marked, [
    'h10',
    'ul2',
    'li2',
    'table4',
    'tr6',
    'blockquote8',
    'p8',
    'div10',
    'pre14',
    'hr16',
  ]);
  for (const options of [{}, { inline: true }, { nomm: 1 }]) {
    assert.ok(!blocksToHtml(ast, options).includes('data-line'));
  }
});

test('scroll maps interpolate both ways and meet at both ends', () => {
  const map = buildScrollMap(
    [
      [100, 300],
      [200, 400],
    ],
    400,
    1000
  );
  assert.equal(mapPosition(map, 0), 0);
  assert.equal(mapPosition(map, 50), 150);
  assert.equal(mapPosition(map, 150), 350);
  assert.equal(mapPosition(map, 350, 1), 150);
  assert.equal(mapPosition(map, 400), 1000);
  assert.equal(mapPosition(map, 999), 1000);
});

test('scroll maps drop points that go backwards or lie past the end', () => {
  const map = buildScrollMap(
    [
      [50, 80],
      [40, 90],
      [60, 70],
      [500, 100],
    ],
    100,
    200
  );
  assert.deepEqual(map, [
    [0, 0],
    [50, 80],
    [100, 200],
  ]);
  assert.equal(mapPosition(buildScrollMap([], 100, 0), 60), 0);
});
