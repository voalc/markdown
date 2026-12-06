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

test('Setext headings: === is level 1, --- is level 2, and a wrapped title becomes one line', () => {
  const [one, two, wrapped] = parse('Title\n=====\n\nSub\n---\n\nLong\ntitle\n--');
  assert.deepEqual([one.t, one.n], ['h', 1]);
  assert.deepEqual([two.t, two.n], ['h', 2]);
  assert.equal(wrapped.c.map((n) => n.v).join(''), 'Long title');
});

test('Setext: a heading right after an ATX heading, inside a quote, and the line it starts on', () => {
  const ast = parse('# One\nTwo\n---');
  assert.deepEqual(
    ast.map((n) => [n.t, n.n, n.line]),
    [
      ['h', 1, 0],
      ['h', 2, 1],
    ]
  );
  assert.equal(parse('> Quoted\n> ---')[0].c[0].t, 'h');
});

test('Setext: a rule after a blank line, a list or a code block is still a divider', () => {
  assert.deepEqual(
    parse('text\n\n---').map((n) => n.t),
    ['p', 'hr']
  );
  assert.deepEqual(
    parse('- item\n---').map((n) => n.t),
    ['list', 'hr']
  );
  assert.deepEqual(
    parse('    code\n---').map((n) => n.t),
    ['code', 'hr']
  );
  // *** and ___ are never underlines, and a list item still ends the paragraph above it.
  assert.deepEqual(
    parse('text\n***').map((n) => n.t),
    ['p', 'hr']
  );
  assert.deepEqual(
    parse('text\n- item').map((n) => n.t),
    ['p', 'list']
  );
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

test('inline: a Discord ||spoiler|| is the same node as a Reddit one', () => {
  const kinds = (s) => parse(s)[0].c.map((n) => n.t);
  assert.deepEqual(kinds('a ||b|| c'), ['text', 'spoiler', 'text']);
  assert.deepEqual(kinds('||a **b**||'), ['spoiler']);
});

test('inline: || that is not a spoiler stays text (spaces inside, code, escapes)', () => {
  const kinds = (s) => parse(s)[0].c.map((n) => n.t);
  assert.deepEqual(kinds('a || b || c'), ['text']);
  assert.deepEqual(kinds('`||x||`'), ['code']);
  assert.ok(kinds('\\|\\|x\\|\\|').every((kind) => kind === 'text'));
  assert.deepEqual(kinds('||open only'), ['text']);
});

test('autolinks: r/ and u/ links, but never inside an existing URL', () => {
  const nodes = parse('see r/rust, u/spez and https://reddit.com/r/rust')[0].c;
  assert.deepEqual(
    nodes.filter((n) => n.t === 'auto').map((n) => n.kind),
    ['r', 'u', 'url']
  );
});

test('two trailing spaces make a hard break; one space or none do not', () => {
  assert.deepEqual(parse('a  \nb')[0].c, [
    { t: 'text', v: 'a' },
    { t: 'br' },
    { t: 'text', v: 'b' },
  ]);
  assert.deepEqual(parse('a \nb')[0].c, [{ t: 'text', v: 'a\nb' }]);
  assert.deepEqual(
    parse('a      \nb')[0].c.map((n) => n.t),
    ['text', 'br', 'text']
  );
  assert.deepEqual(parse('a\nb')[0].c, [{ t: 'text', v: 'a\nb' }]);
});

test('a long paragraph of short lines is parsed in linear time', () => {
  const started = performance.now();
  const text = 'word\n'.repeat(100_000);
  assert.equal(parse(text)[0].t, 'p');
  // Quadratic trailing-space handling took about 15 seconds here; linear takes milliseconds.
  assert.ok(performance.now() - started < 3000, 'parsing 100,000 lines took too long');
});
