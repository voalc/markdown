import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';
import { blocksToHtml } from '../src/js/compilers/html.js';
import { toMd } from '../src/js/compilers/markdown.js';
import { toPlain } from '../src/js/compilers/plain.js';
import { toSlack } from '../src/js/compilers/slack.js';
import { readFileSync } from 'node:fs';
import { WELCOME } from '../src/js/sample.js';
import { KITCHEN_SINK } from '../src/js/kitchen-sink.js';
import { compileExtensions, parseWith } from '../src/js/extensions/host.js';
import { highlight } from '../src/js/extensions/highlight.js';
import { frontMatter } from '../src/js/extensions/front-matter.js';

/** Every node type (`t`) found anywhere in an AST. */
function nodeTypes(value, found = new Set()) {
  if (Array.isArray(value)) value.forEach((child) => nodeTypes(child, found));
  else if (value && typeof value === 'object') {
    if (value.t) found.add(value.t);
    Object.values(value).forEach((child) => nodeTypes(child, found));
  }
  return found;
}

// The node types listed in docs/ast.md. Add a type there and here, and the kitchen sink must show it.
const BLOCK_TYPES = [
  'doc',
  'p',
  'h',
  'hr',
  'code',
  'quote',
  'alert',
  'details',
  'table',
  'list',
  'item',
  'htmlblock',
  'def',
];
const INLINE_TYPES = [
  'text',
  'br',
  'code',
  'strong',
  'em',
  'del',
  'sup',
  'sub',
  'spoiler',
  'link',
  'img',
  'auto',
  'el',
  'htext',
  'comment',
];

test('the kitchen sink uses every block and inline node type', () => {
  const found = nodeTypes(parse(KITCHEN_SINK));
  for (const type of [...BLOCK_TYPES, ...INLINE_TYPES]) {
    assert.ok(found.has(type), `kitchen sink has no "${type}" node`);
  }
});

test('the kitchen sink uses the node types of the bundled extensions', () => {
  const host = compileExtensions([highlight(), frontMatter()]);
  const source = `---\ntitle: Test\n---\n\n${KITCHEN_SINK}`;
  const found = nodeTypes(parseWith(host, source, parse));
  for (const type of ['highlight', 'frontmatter']) assert.ok(found.has(type), type);
});

test('the kitchen sink covers all six heading levels and all five alerts', () => {
  const ast = parse(KITCHEN_SINK).c;
  const levels = new Set(ast.filter((n) => n.t === 'h').map((n) => n.n));
  assert.deepEqual([...levels].sort(), [1, 2, 3, 4, 5, 6]);
  const kinds = new Set(ast.filter((n) => n.t === 'alert').map((n) => n.k));
  assert.deepEqual([...kinds].sort(), ['caution', 'important', 'note', 'tip', 'warning']);
});

test('the kitchen sink shows separate lists: bullets, numbers from 1 and from 5, and tasks', () => {
  const lists = parse(KITCHEN_SINK).c.filter((n) => n.t === 'list');
  assert.ok(
    lists.some((l) => l.ordered && l.start === 5),
    'a list that starts at 5'
  );
  assert.ok(
    lists.some((l) => l.ordered && l.start === 1),
    'a list that starts at 1'
  );
  assert.ok(
    lists.some((l) => !l.ordered && l.c.every((i) => i.task !== null)),
    'task list'
  );
  assert.ok(
    lists.some((l) => l.loose),
    'a loose list'
  );
  assert.ok(lists.length >= 7, 'lists are not merged into one');
});

test('every output format handles the kitchen sink', () => {
  const ast = parse(KITCHEN_SINK);
  for (const dialect of ['gfm', 'reddit', 'discord', 'cm']) {
    assert.ok(toMd(ast, dialect, { strict: false }).length > 1000, dialect);
  }
  assert.ok(toSlack(ast).length > 1000, 'slack');
  assert.ok(toPlain(ast).length > 1000);
  assert.ok(blocksToHtml(ast, {}).length > 1000);
});

test('Slack output has no raw < or >, except as link markup and quote markers', () => {
  // Slack reads < as the start of a link or mention, so text must carry it as &lt;. The kitchen
  // sink has raw <script> tags, "a < b" in code and escaped > characters to try this on.
  const output = toSlack(parse(KITCHEN_SINK));
  const withoutLinks = output.replace(/<[a-z][a-z0-9+.-]*:[^<>]*>/g, '');
  const withoutQuoteMarkers = withoutLinks.replace(/^(?:> ?)+/gm, '');
  assert.deepEqual(withoutQuoteMarkers.match(/.{0,20}[<>].{0,20}/g), null);
});

// The big HTML test document (test/fixtures): sections 1-17 plus "Newly suggested HTML Test Cases".
const HTML_SINK = readFileSync(new URL('./fixtures/gfm-kitchen-sink.md', import.meta.url), 'utf8');

test('the kitchen sinks cannot run script: unsafe links and tags are neutralised', () => {
  for (const [name, source] of [
    ['bundled sample', KITCHEN_SINK],
    ['HTML test document', HTML_SINK],
  ]) {
    for (const options of [{ lines: true }, { nomm: 1 }, { inline: true }]) {
      const html = blocksToHtml(parse(source), options);
      assert.ok(!/<script/i.test(html), `${name}: no script tag`);
      assert.ok(
        !/<(iframe|style|embed|object)/i.test(html),
        `${name}: no iframe, style, embed or object`
      );
      assert.ok(!/javascript:/i.test(html), `${name}: no javascript: address`);
      assert.ok(!/ on\w+=/i.test(html), `${name}: no event handler attributes`);
    }
  }
});

test('the welcome text is short, uses ## (the page <h1> is the brand) and has no test content', () => {
  const ast = parse(WELCOME).c;
  assert.equal(ast[0].t, 'h');
  assert.equal(ast[0].n, 2);
  assert.ok(!ast.some((n) => n.t === 'h' && n.n === 1), 'no second h1 on the page');
  assert.ok(WELCOME.length < 1000, 'keep the first-visit text short');
  assert.ok(!/kitchen|butler|lorem/i.test(WELCOME));
});

test('the kitchen sink is not part of the first-visit text', () => {
  assert.notEqual(WELCOME, KITCHEN_SINK);
});
