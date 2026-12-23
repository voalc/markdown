// Entities decode the same in every output, and the common ones need no browser (this runs in Node).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeEntity } from '../src/js/utils/entities.js';
import { parse } from '../src/js/parser/block.js';
import { md } from './helpers.js';

const COMMON_ENTITIES = [
  ['&amp;', '&'],
  ['&copy;', '©'],
  ['&reg;', '®'],
  ['&trade;', '™'],
  ['&hellip;', '…'],
  ['&mdash;', '—'],
  ['&laquo;', '«'],
  ['&sect;', '§'],
  ['&frac12;', '½'],
  ['&plusmn;', '±'],
  ['&divide;', '÷'],
  ['&dagger;', '†'],
  ['&hearts;', '♥'],
  ['&spades;', '♠'],
  ['&larr;', '←'],
  ['&hArr;', '⇔'],
  ['&ne;', '≠'],
  ['&le;', '≤'],
  ['&infin;', '∞'],
  ['&sum;', '∑'],
  ['&radic;', '√'],
  ['&alpha;', 'α'],
  ['&pi;', 'π'],
  ['&Omega;', 'Ω'],
  ['&#8364;', '€'],
  ['&#x1F600;', '\u{1F600}'],
];

test('common named and numeric entities decode without a browser', () => {
  for (const [entity, character] of COMMON_ENTITIES) {
    assert.equal(decodeEntity(entity), character, entity);
  }
});

test('entities become the same character in Reddit and CommonMark; GFM keeps them as typed', () => {
  for (const dialect of ['reddit', 'cm']) {
    assert.equal(md('&alpha; &le; &frac12; &rArr; &hearts;', dialect), 'α ≤ ½ ⇒ ♥\n');
  }
  assert.equal(md('&alpha; &le;', 'gfm'), '&alpha; &le;\n');
});

test('unknown or invalid entities stay as typed', () => {
  assert.equal(decodeEntity('&notarealentity;'), '&notarealentity;');
  assert.equal(decodeEntity('&#0;'), '&#0;');
  assert.equal(decodeEntity('&#xD800;'), '&#xD800;');
  assert.equal(md('a &notarealentity; b', 'gfm'), 'a &notarealentity; b\n');
});

// Regression: the table used to be a plain object, so these names found properties inherited from
// Object and the parser crashed with "decoded.replace is not a function" while the user typed.
test('names that exist on Object.prototype are not entities and do not crash', () => {
  for (const name of ['constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
    const entity = `&${name};`;
    assert.equal(decodeEntity(entity), entity);
    assert.doesNotThrow(() => parse(`a ${entity} b`));
    assert.equal(md(`a ${entity} b`, 'gfm'), `a ${entity} b\n`);
  }
});
