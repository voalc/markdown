import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTsv, toTsv } from '../src/js/utils/tsv.js';
import { tsvToMd } from '../src/js/importers/tsv-to-md.js';

test('parseTsv splits cells on tabs and rows on line breaks', () => {
  assert.deepEqual(parseTsv('a\tb\nc\td'), [
    ['a', 'b'],
    ['c', 'd'],
  ]);
});

test('parseTsv ignores the line break Excel adds after the last row and accepts CRLF', () => {
  assert.deepEqual(parseTsv('a\tb\r\nc\td\r\n'), [
    ['a', 'b'],
    ['c', 'd'],
  ]);
  assert.deepEqual(parseTsv('42\r\n'), [['42']]);
  assert.deepEqual(parseTsv(''), []);
});

test('parseTsv keeps empty cells, including a trailing one', () => {
  assert.deepEqual(parseTsv('a\t\tc\n1\t2\t'), [
    ['a', '', 'c'],
    ['1', '2', ''],
  ]);
});

test('parseTsv reads quoted cells with tabs, line breaks and doubled quotes', () => {
  assert.deepEqual(parseTsv('"a\tb"\t"line1\nline2"\n"say ""hi"""\tx'), [
    ['a\tb', 'line1\nline2'],
    ['say "hi"', 'x'],
  ]);
});

test('a quote in the middle of a cell is just a character', () => {
  assert.deepEqual(parseTsv('5" pipe\tb'), [['5" pipe', 'b']]);
});

test('toTsv quotes only the cells that need it, and round-trips through parseTsv', () => {
  const rows = [
    ['plain', 'has\ttab'],
    ['two\nlines', 'say "hi"'],
    ['', 'end'],
  ];
  assert.equal(toTsv([['a', 'b']]), 'a\tb');
  assert.equal(toTsv([['has\ttab']]), '"has\ttab"');
  assert.deepEqual(parseTsv(toTsv(rows)), rows);
});

test('tsvToMd turns a rectangular block into a table', () => {
  assert.equal(
    tsvToMd('Name\tQty\nApple\t3\nPear\t'),
    '| Name | Qty |\n| --- | --- |\n| Apple | 3 |\n| Pear |  |'
  );
});

test('tsvToMd escapes Markdown characters and flattens line breaks in cells', () => {
  assert.equal(
    tsvToMd('A\tB\n"x|y"\t*bold*\n"one\ntwo"\t_u_'),
    '| A | B |\n| --- | --- |\n| x\\|y | \\*bold\\* |\n| one two | \\_u\\_ |'
  );
});

test('tsvToMd leaves ordinary text alone', () => {
  assert.equal(tsvToMd('just a sentence'), null);
  assert.equal(tsvToMd('one\ttwo'), null, 'a single row is not a table');
  assert.equal(tsvToMd('a\tb\nc'), null, 'ragged rows are not a table');
  assert.equal(tsvToMd('\tindented\n\tcode'), null, 'indented code has no header');
  assert.equal(tsvToMd(''), null);
});
