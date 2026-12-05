import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import {
  gridOf,
  positionOf,
  rangeBetween,
  rowRange,
  columnRange,
  tableRange,
  textRows,
  rangeToHtml,
  rangeSize,
  fillRange,
  pasteValues,
} from '../src/js/ui/table-cells.js';

const makeTable = () => {
  const { document } = new JSDOM(
    '<table><thead><tr><th>A</th><th>B</th><th>C</th></tr></thead>' +
      '<tbody><tr><td>1</td><td>2</td><td>3</td></tr><tr><td>4</td><td>5</td><td>6</td></tr></tbody></table>'
  ).window;
  return document.querySelector('table');
};

test('positions run across the header and body rows', () => {
  const table = makeTable();
  assert.deepEqual(positionOf(gridOf(table)[2][1]), { row: 2, column: 1 });
});

test('ranges for a cell block, a row, a column and the whole table', () => {
  const table = makeTable();
  assert.deepEqual(rangeBetween({ row: 2, column: 2 }, { row: 1, column: 0 }), {
    top: 1,
    bottom: 2,
    left: 0,
    right: 2,
  });
  assert.deepEqual(rowRange(table, 1), { top: 1, bottom: 1, left: 0, right: 2 });
  assert.deepEqual(columnRange(table, 2), { top: 0, bottom: 2, left: 2, right: 2 });
  assert.deepEqual(rangeSize(tableRange(table)), { rows: 3, columns: 3 });
});

test('textRows reads the values of a range', () => {
  const table = makeTable();
  assert.deepEqual(textRows(table, columnRange(table, 1)), [['B'], ['2'], ['5']]);
  assert.deepEqual(textRows(table, rangeBetween({ row: 1, column: 0 }, { row: 2, column: 1 })), [
    ['1', '2'],
    ['4', '5'],
  ]);
});

test('rangeToHtml builds a bordered table with bold headers and keeps inline formatting', () => {
  const table = makeTable();
  gridOf(table)[1][0].innerHTML = '<b>1</b>';
  const html = rangeToHtml(table, rowRange(table, 0));
  assert.match(html, /^<table[^>]*><tr><th style="[^"]*font-weight:bold;">A<\/th>/);
  assert.match(rangeToHtml(table, rowRange(table, 1)), /<td style="[^"]*"><b>1<\/b><\/td>/);
});

test('fillRange sets every cell, and an empty string clears them', () => {
  const table = makeTable();
  fillRange(table, columnRange(table, 0), '');
  assert.deepEqual(textRows(table, columnRange(table, 0)), [[''], [''], ['']]);
  fillRange(table, rowRange(table, 2), 'x');
  assert.deepEqual(textRows(table, rowRange(table, 2)), [['x', 'x', 'x']]);
});

test('pasteValues overwrites in place when the values fit', () => {
  const table = makeTable();
  const written = pasteValues(table, 1, 1, [['a', 'b']]);
  assert.deepEqual(written, { top: 1, left: 1, bottom: 1, right: 2 });
  assert.deepEqual(textRows(table, rowRange(table, 1)), [['1', 'a', 'b']]);
});

test('pasteValues grows the table to the right and downward, keeping header cells as <th>', () => {
  const table = makeTable();
  const written = pasteValues(table, 2, 2, [
    ['x', 'y'],
    ['z', 'w'],
  ]);
  assert.deepEqual(written, { top: 2, left: 2, bottom: 3, right: 3 });
  assert.deepEqual(rangeSize(tableRange(table)), { rows: 4, columns: 4 });
  assert.equal(table.rows[0].cells[3].tagName, 'TH');
  assert.equal(table.rows[3].cells[0].tagName, 'TD');
  assert.deepEqual(textRows(table, tableRange(table))[3], ['', '', 'z', 'w']);
});

test('pasteValues pads short rows with empty cells', () => {
  const table = makeTable();
  pasteValues(table, 1, 0, [['a', 'b'], ['c']]);
  assert.deepEqual(textRows(table, rowRange(table, 2)).at(0).slice(0, 2), ['c', '']);
});
