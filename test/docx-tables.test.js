import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';
import { toDocx } from '../src/js/compilers/docx/docx.js';
import { TEXT_WIDTH } from '../src/js/compilers/docx/package.js';
import { openDocx, all, val, textOf } from './docx-helpers.js';

const open = (source) => openDocx(toDocx(parse(source)));
const rows = (table) => all(table, 'w:tr').map((row) => all(row, 'w:tc').map(textOf));
const widths = (table) => all(table, 'w:gridCol').map((el) => Number(el.getAttribute('w:w')));

test('a Markdown table has a grid, a repeating header and column alignment', () => {
  const { body } = open('| a | b | c |\n|:--|:-:|--:|\n| 1 | **2** | 3 |');
  const [table] = all(body, 'w:tbl');
  assert.deepEqual(rows(table), [
    ['a', 'b', 'c'],
    ['1', '2', '3'],
  ]);
  assert.equal(widths(table).length, 3);
  assert.equal(all(table, 'w:tblHeader').length, 1);
  assert.deepEqual(
    all(all(table, 'w:tr')[1], 'w:jc').map((el) => el.getAttribute('w:val')),
    ['left', 'center', 'right']
  );
  assert.equal(all(all(table, 'w:tr')[0], 'w:b').length, 3);
});

test('a wide table is fitted to the page, long columns getting more room', () => {
  const long = 'word '.repeat(60);
  const [table] = all(open(`| id | text |\n|-|-|\n| 1 | ${long}|`).body, 'w:tbl');
  const [id, text] = widths(table);
  assert.ok(id + text <= TEXT_WIDTH);
  assert.ok(text > id * 3);
});

test('a table inside a quote and a list fits the space it has', () => {
  const { body } = open('> - item\n>\n>   |a|b|\n>   |-|-|\n>   |1|2|');
  const [box, table] = all(body, 'w:tbl');
  assert.ok(widths(table).reduce((a, b) => a + b) < widths(box)[0]);
  for (const cell of all(body, 'w:tc')) assert.equal(cell.lastElementChild.tagName, 'w:p');
});

test('HTML tables: caption, spans and alignment', () => {
  const source =
    '<table align="center">\n<caption>Cap</caption>\n' +
    '<tr><th colspan="2">top</th></tr>\n' +
    '<tr><td rowspan="2">tall</td><td align="right">x</td></tr>\n<tr><td>y</td></tr>\n</table>';
  const { body } = open(source);
  const [table] = all(body, 'w:tbl');
  assert.equal(textOf(all(body, 'w:p')[0]), 'Cap');
  assert.deepEqual(rows(table), [['top'], ['tall', 'x'], ['', 'y']]);
  assert.equal(val(table, 'w:gridSpan'), '2');
  const merges = all(table, 'w:vMerge').map((el) => el.getAttribute('w:val') ?? 'continue');
  assert.deepEqual(merges, ['restart', 'continue']);
  assert.equal(val(all(table, 'w:tblPr')[0], 'w:jc'), 'center');
  assert.equal(all(table, 'w:tblHeader').length, 1);
});

test('rows and cells without closing tags are still told apart', () => {
  const [table] = all(open('<table>\n<tr><td>a<td>b\n<tr><td>c<td>d\n</table>').body, 'w:tbl');
  assert.deepEqual(rows(table), [
    ['a', 'b'],
    ['c', 'd'],
  ]);
});

test('more columns than Word allows keeps the words without a table', () => {
  const line = (cell) => `|${`${cell}|`.repeat(70)}`;
  const { body } = open(`${line('h')}\n${line('-')}\n${line('v')}`);
  assert.equal(all(body, 'w:tbl').length, 0);
  assert.equal(all(body, 'w:p').length, 140);
});

test('a list in a cell gets room for its indent and words', () => {
  const [table] = all(
    open('<table>\n<tr><td><ul><li>item</li></ul></td><td>b</td></tr>\n</table>').body,
    'w:tbl'
  );
  assert.ok(widths(table)[0] > 720 + 4 * 100);
});

test('a table with Markdown between its tags draws no empty grid', () => {
  const { body } = open('<table>\n<tr>\n<td>\n\n**bold**\n\n</td>\n</tr>\n</table>');
  assert.equal(all(body, 'w:tbl').length, 0);
  assert.equal(textOf(body), 'bold');
});
