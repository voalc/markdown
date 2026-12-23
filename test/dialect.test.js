import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { convert, convertAll, analyze, declarativeExtension } from '../api/index.js';

const sample = JSON.parse(
  readFileSync(new URL('../examples/extension-sample/extension.json', import.meta.url), 'utf8')
);
const options = { extensions: [declarativeExtension(sample)] };
const write = (source, to) => convert(source, to, options).trimEnd();

test('a rule chooses what each flavor writes', () => {
  assert.equal(write('++ty++', 'gfm'), '<ins>ty</ins>');
  assert.equal(write('++ty++', 'cm'), '<ins>ty</ins>');
  assert.equal(write('++ty++', 'reddit'), '*ty*');
  assert.equal(write('++ty++', 'discord'), 'ty');
  assert.equal(write(':::note\na\n:::', 'gfm'), '> a');
});

test('flavors that cannot show a rule are reported, the others are not', () => {
  const { flavors } = analyze('++ty++', options);
  assert.equal(flavors.gfm.length, 0);
  assert.equal(flavors.reddit[0].level, 'adapted');
  assert.equal(flavors.discord[0].level, 'lost');
});

test('a dialect writes built-in syntax its own way', () => {
  const source = '**b** _i_ ~~s~~ [l](https://a.io) ++u++';
  assert.equal(write(source, 'bbcode'), '[b]b[/b] [i]i[/i] [s]s[/s] [url=https://a.io]l[/url] u');
  assert.equal(write('> **q**', 'bbcode'), '[quote][b]q[/b][/quote]');
  assert.ok(!write('[x](javascript:alert(1))', 'bbcode').includes('javascript'));
  assert.equal(convertAll('**b**', ['bbcode'], options).bbcode.trimEnd(), '[b]b[/b]');
  assert.throws(() => convert('a', 'bbcode'), { code: 'UNKNOWN_FORMAT' });
});

test('a manifest cannot write HTML or links through its markers', () => {
  const bad = (as) => ({
    format: 1,
    name: 'x',
    inline: [{ name: 'a', open: '++', close: '++', tag: 'ins', as }],
  });
  for (const as of [
    { gfm: { open: '<script>', close: '' } },
    { gfm: { open: '[', close: '](data:x)' } },
    { discord: 'tag' },
    { nowhere: 'text' },
  ])
    assert.throws(() => declarativeExtension(bad(as)), { code: 'INVALID_EXTENSION' });
});
