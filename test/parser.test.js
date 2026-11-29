import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';

test('code is never parsed as spoiler, superscript or bold', () => {
  const inline = parse('`>!x!< ^y **z**`')[0];
  assert.equal(inline.c.length, 1);
  assert.equal(inline.c[0].t, 'code');

  const fenced = parse('```\n>!x!< ^y **z**\n```')[0];
  assert.deepEqual([fenced.t, fenced.v], ['code', '>!x!< ^y **z**']);

  const indented = parse('    >!x!< ^y')[0];
  assert.equal(indented.t, 'code');
});

test('headings, rules and paragraphs', () => {
  const ast = parse('# Title\n\ntext\n\n---');
  assert.deepEqual(
    ast.map((n) => n.t),
    ['h', 'p', 'hr']
  );
  assert.equal(ast[0].n, 1);
});

test('"#hashtag" is not a heading', () => {
  assert.equal(parse('#hashtag')[0].t, 'p');
});

test('nested lists and task items', () => {
  const list = parse('- a\n  - b\n- [x] c\n- [ ] d')[0];
  assert.equal(list.t, 'list');
  assert.equal(list.items.length, 3);
  assert.equal(list.items[0].c[1].t, 'list');
  assert.deepEqual([list.items[1].task, list.items[2].task], [true, false]);
});

test('tables keep column alignment', () => {
  const table = parse('| a | b | c | d |\n|:--|:-:|--:|---|\n| 1 | 2 | 3 | 4 |')[0];
  assert.equal(table.t, 'table');
  assert.deepEqual(table.al, ['left', 'center', 'right', null]);
  assert.equal(table.rows.length, 1);
});

test('GitHub alerts become alert nodes, plain quotes stay quotes', () => {
  assert.equal(parse('> [!WARNING]\n> careful')[0].t, 'alert');
  assert.equal(parse('> just a quote')[0].t, 'quote');
});

test('<details> blocks keep summary and body', () => {
  const d = parse('<details>\n<summary>More</summary>\n\nbody\n\n</details>')[0];
  assert.equal(d.t, 'details');
  assert.equal(d.c[0].t, 'p');
});

test('Reddit spoiler at line start is a paragraph, not a quote', () => {
  assert.equal(parse('>!secret!<')[0].t, 'p');
});

test('inline: spoilers, superscripts, escapes and entities', () => {
  const kinds = (s) => parse(s)[0].c.map((n) => n.t);
  assert.deepEqual(kinds('a >!b!< c'), ['text', 'spoiler', 'text']);
  assert.deepEqual(kinds('x^2 and ^(a b)'), ['text', 'sup', 'text', 'sup']);
  const esc = parse('\\*not italic\\*')[0].c;
  assert.ok(esc.every((n) => n.t === 'text'));
  assert.equal(
    parse('A&#x20;B')[0]
      .c.map((n) => n.v)
      .join(''),
    'A B'
  );
});

test('autolinks: r/ and u/ links, but never inside an existing URL', () => {
  const nodes = parse('see r/rust, u/spez and https://reddit.com/r/rust')[0].c;
  assert.deepEqual(
    nodes.filter((n) => n.t === 'auto').map((n) => n.kind),
    ['r', 'u', 'url']
  );
});
