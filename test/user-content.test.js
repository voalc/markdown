// The website draws documents with `userContent`, so their HTML cannot interfere with the app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';
import { blocksToHtml } from '../src/js/compilers/html.js';
import { isolate } from '../src/js/compilers/user-content.js';

const site = (source) => blocksToHtml(parse(source), { userContent: true });

test('ids, names and what points at them get a prefix', () => {
  const html = site(
    '<img name="getElementById" id="pv" src="a.png">\n\n<label for="u">U</label> <a href="#top">t</a> [m](#x)'
  );
  assert.match(html, /name="user-content-getElementById" id="user-content-pv"/);
  assert.match(html, /for="user-content-u"/);
  assert.match(html, /href="#user-content-top"/);
  assert.match(html, /href="#user-content-x"/);
  assert.deepEqual(isolate('aria-labelledby', 'a b'), [
    'aria-labelledby',
    'user-content-a user-content-b',
  ]);
});

test('popovers are held back, because they are drawn above the whole page', () => {
  const html = site('<div popover id="p">x</div>\n\n<button popovertarget="p">o</button>');
  assert.ok(!/ popover(target)?[=> ]/.test(html), html);
});

test('copied, exported and API HTML keeps the ids as written', () => {
  assert.match(blocksToHtml(parse('<div id="main">x</div>'), {}), /id="main"/);
});
