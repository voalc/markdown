import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  convert,
  convertParts,
  analyze,
  slackBlocks,
  declarativeExtension,
  ConversionError,
} from '../api/index.js';

const list = (markdown, to, options) => convert(markdown, to, { tables: 'list', ...options });
const CHATS = ['discord', 'slack', 'whatsapp', 'telegram'];

const PLANS =
  '| Plan | Price | Note |\n| --- | --- | --- |\n| Free | 0 | |\n| Pro | $5 | **new** |';

test('list style titles each row and names the other cells', () => {
  assert.equal(list(PLANS, 'discord'), '**Free**\nPrice: 0\n\n**Pro**\nPrice: $5\nNote: **new**\n');
  assert.equal(list(PLANS, 'slack'), '*Free*\nPrice: 0\n\n*Pro*\nPrice: $5\nNote: *new*\n');
  assert.equal(list(PLANS, 'whatsapp'), '*Free*\nPrice: 0\n\n*Pro*\nPrice: $5\nNote: *new*\n');
  assert.equal(list(PLANS, 'telegram'), '*Free*\nPrice: 0\n\n*Pro*\nPrice: $5\nNote: *new*\n');
});

test('grid stays the default, and the other formats ignore the option', () => {
  for (const to of CHATS) {
    assert.equal(convert(PLANS, to), convert(PLANS, to, { tables: 'grid' }));
    assert.match(convert(PLANS, to), /```/);
  }
  for (const to of ['gfm', 'reddit', 'jira', 'cm', 'txt', 'html'])
    assert.equal(list(PLANS, to), convert(PLANS, to), to);
});

test('empty titles, headers, cells and rows leave nothing behind', () => {
  const table = '| A |  | C |\n| --- | --- | --- |\n|  | x | y |\n|  |  |  |\n| t |  |  |';
  assert.equal(list(table, 'slack'), 'x\nC: y\n\n*t*\n');
});

test('a one-column table is its header over a list', () => {
  const table = '| Fruit |\n| --- |\n| Fig |\n|  |\n| Date |';
  assert.equal(list(table, 'discord'), '**Fruit**\n- Fig\n- Date\n');
  assert.equal(list(table, 'slack'), '*Fruit*\n• Fig\n• Date\n');
  assert.equal(list(table, 'telegram'), '*Fruit*\n• Fig\n• Date\n');
});

test('a table with no rows keeps its column names', () => {
  assert.equal(list('| A | B |\n| --- | --- |', 'slack'), '*A*\n*B*\n');
});

test('a wide table keeps every column', () => {
  const names = Array.from({ length: 30 }, (_, i) => `h${i}`);
  const row = (cells) => `| ${cells.join(' | ')} |`;
  const table = [row(names), row(names.map(() => '---')), row(names.map((n) => 'v' + n))].join(
    '\n'
  );
  for (const to of CHATS) {
    const lines = list(table, to).trimEnd().split('\n');
    assert.equal(lines.length, 30, to);
    assert.match(lines.at(-1), /^h29: vh29$/, to);
  }
});

test('pipes and special characters are escaped for each format', () => {
  const table = '| K | V.1 |\n| --- | --- |\n| a\\|b | 1 < 2 & (x_y)! |';
  assert.equal(list(table, 'slack'), '*a|b*\nV.1: 1 &lt; 2 &amp; (x_y)!\n');
  assert.equal(list(table, 'telegram'), '*a\\|b*\nV\\.1: 1 < 2 & \\(x\\_y\\)\\!\n');
  assert.equal(list(table, 'whatsapp'), '*a|b*\nV.1: 1 < 2 & (x_y)!\n');
});

test('links and code stay usable in cells', () => {
  const table = '| Name | Link |\n| --- | --- |\n| `a_b` | [docs](https://x.y/a_(1)) |';
  assert.equal(list(table, 'slack'), '*`a_b`*\nLink: <https://x.y/a_(1)|docs>\n');
  assert.equal(list(table, 'telegram'), '*`a_b`*\nLink: [docs](https://x.y/a_(1\\))\n');
});

test('a bold title cell is not marked bold twice', () => {
  const table = '| A | B |\n| --- | --- |\n| **x** and *y* | 1 |';
  assert.equal(list(table, 'discord').split('\n')[0], '**x and *y***');
  assert.equal(list(table, 'slack').split('\n')[0], '*x and _y_*');
});

test('Discord: a header cannot turn its line into a heading, list or quote', () => {
  const table =
    '| A | # of users | - low | 1. rank |\n| --- | --- | --- | --- |\n| t | 2 | 3 | 4 |';
  assert.equal(list(table, 'discord'), '**t**\n\\# of users: 2\n\\- low: 3\n1\\. rank: 4\n');
});

test('tables inside quotes and lists follow the choice', () => {
  const table = '> | A | B |\n> | --- | --- |\n> | x | 1 |';
  assert.equal(list(table, 'slack'), '> *x*\n> B: 1\n');
  assert.equal(list(table, 'telegram'), '>*x*\n>B: 1\n');
});

test('extension dialects follow the choice, Block Kit included', () => {
  const output = list(PLANS, 'slack-blocks', { extensions: [slackBlocks()] });
  const [block] = JSON.parse(output).blocks;
  assert.equal(block.text.text, list(PLANS, 'slack').trimEnd());
});

test('split parts keep a row together', () => {
  const rows = Array.from({ length: 12 }, (_, i) => `| item ${i} | ${'x'.repeat(30)} |`);
  const table = ['| Name | Value |', '| --- | --- |', ...rows].join('\n');
  const parts = convertParts(table, 'discord', { tables: 'list', limit: 200 });
  assert.ok(parts.length > 1);
  for (const part of parts) {
    assert.ok(part.length <= 200);
    for (const item of part.split('\n\n')) assert.match(item, /^\*\*item \d+\*\*\nValue: x+$/);
  }
});

test('analyze describes the list, and a wrong style is refused', () => {
  const { flavors } = analyze(PLANS, { tables: 'list' });
  for (const to of CHATS) assert.match(flavors[to][0].fallback, /Becomes a list/, to);
  assert.match(flavors.cm[0].fallback, /grid/);
  const refused = (error) => error instanceof ConversionError && error.code === 'INVALID_INPUT';
  assert.throws(() => convert(PLANS, 'slack', { tables: 'rows' }), refused);
  assert.throws(() => analyze(PLANS, { tables: 'rows' }), refused);
});

test('a dialect based on Telegram or WhatsApp writes that format, tables included', () => {
  const styles = { del: { open: '~', close: '~' } };
  for (const base of ['telegram', 'whatsapp']) {
    const extensions = [
      declarativeExtension({ format: 1, name: 'x', dialects: [{ name: 'bot', base, styles }] }),
    ];
    const text = '~~**a.b** (x)!~~\n\n' + PLANS;
    for (const tables of ['grid', 'list']) {
      const options = { extensions, tables };
      assert.equal(convert(text, 'bot', options), convert(text, base, { tables }), base + tables);
    }
  }
});
