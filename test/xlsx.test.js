import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';
import { toXlsx } from '../src/js/compilers/xlsx/xlsx.js';

/** The archive is stored uncompressed, so its XML can be read as text. */
const read = (md) => new TextDecoder().decode(toXlsx(parse(md)));
const names = (xml) => [...xml.matchAll(/<sheet name="([^"]*)"/g)].map((m) => m[1]);
const table = '| a |\n|---|\n| 1 |\n';

test('one tab per table, named after the heading above it; text is left out', () => {
  const xml = read(
    `${table}\n# A/B\n\nsome words\n\n${table}\n${table}\n> ${table.trim().replace(/\n/g, '\n> ')}`
  );
  assert.deepEqual(names(xml), ['Table 1', 'A B', 'A B (2)', 'A B (3)']);
  assert.ok(!xml.includes('some words'));
});

test('tab names are legal and a document without tables gives no file', () => {
  assert.deepEqual(names(read(`# ${'n'.repeat(40)}\n\n${table}`)), ['n'.repeat(31)]);
  assert.deepEqual(names(read(`# History\n\n${table}`)), ['History (2)']);
  assert.equal(toXlsx(parse('# Title\n\ntext')), null);
});

test('formulas and leading zeros stay text', () => {
  const xml = read('| a | b | c |\n|---|---|---|\n| 42 | 007 | =1+1 |');
  assert.match(xml, /<c r="A2"><v>42<\/v>/);
  assert.match(xml, /<c r="B2" t="inlineStr">.*?007/);
  assert.match(xml, /<c r="C2" t="inlineStr">.*?=1\+1/);
  assert.ok(!xml.includes('<f>'));
});

test('HTML tables get tabs too, with merged cells kept in their columns', () => {
  const xml = read(
    '<h2>Prices</h2>\n<table>\n<tr><th colspan="2">Item</th></tr>\n' +
      '<tr><td rowspan="2"><b>Tea</b> &amp; co</td><td>5</td></tr>\n<tr><td>6</td></tr>\n</table>'
  );
  assert.deepEqual(names(xml), ['Prices']);
  assert.match(xml, /<mergeCell ref="A1:B1"\/><mergeCell ref="A2:A3"\/>/);
  assert.match(xml, /<c r="A2" t="inlineStr">.*?Tea &amp; co</);
  assert.match(xml, /<c r="B3"><v>6<\/v>/);
});

test('HTML tables are found inside wrappers, and unsafe content stays out', () => {
  const xml = read('> <div>\n> <table><tr><td>a<script>bad()</script></td></tr></table>\n> </div>');
  assert.deepEqual(names(xml), ['Table 1']);
  assert.ok(!xml.includes('bad()'));
});
