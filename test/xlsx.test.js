import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';
import { toXlsx } from '../src/js/compilers/xlsx/xlsx.js';

/** The archive is stored uncompressed, so its XML can be read as text. */
const read = (md) => new TextDecoder().decode(toXlsx(parse(md), { title: 'notes' }));
const names = (xml) => [...xml.matchAll(/<sheet name="([^"]*)"/g)].map((m) => m[1]);

test('each top heading gets a tab with a legal, unique name', () => {
  const md = `intro\n\n# A/B: [x]?\n\n## ${'n'.repeat(40)}\n\n## History\n\n# Same\n\n# same`;
  assert.deepEqual(names(read(md)), [
    'notes',
    'A B x',
    'n'.repeat(31),
    'History (2)',
    'Same',
    'same (2)',
  ]);
  assert.deepEqual(names(read('')), ['notes']);
});

test('tables become cells; formulas and leading zeros stay text', () => {
  const xml = read('| a | b | c |\n|---|---|---|\n| 42 | 007 | =1+1 |');
  assert.match(xml, /<c r="A2"><v>42<\/v>/);
  assert.match(xml, /<c r="B2" t="inlineStr">.*?007/);
  assert.match(xml, /<c r="C2" t="inlineStr">.*?=1\+1/);
  assert.ok(!xml.includes('<f>'));
});
