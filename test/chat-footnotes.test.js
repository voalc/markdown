import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { convert } from '../api/index.js';
import { parse } from '../src/js/parser/block.js';
import { blocksToHtml } from '../src/js/compilers/html.js';
import { htmlToMd } from '../src/js/importers/html-to-md.js';

const note = 'A[^x] and[^x] B[^none].\n\n[^x]: The *note*.\n\n    More.\n';

test('footnotes survive GitHub output and become numbers elsewhere', () => {
  const gfm = convert(note, 'gfm');
  assert.equal(convert(gfm, 'gfm'), gfm, 'a second pass changes nothing');
  assert.match(gfm, /A\[\^x\] and\[\^x\] B\[\^none\]\.\n\n\[\^x\]: The \*note\*\.\n\n {4}More\./);
  assert.match(convert(note, 'txt'), /A\[1\] and\[1\] B\[\^none\]\.[\s\S]*1\. The note\./);
  const html = convert(note, 'html');
  assert.match(html, /<sup><a href="#fn-1">1<\/a><\/sup>/);
  assert.match(html, /<li id="fn-1">/);
  assert.ok(!html.includes('href="The"'), 'a note is never read as a link address');
});

test('WhatsApp and Telegram write their own markers and escapes', () => {
  const md = '# Hi!\n\n**b** *i* ~~s~~ ||x|| [a.b](https://e.com/(1)) `c\\d`\n\n1. one\n';
  assert.equal(
    convert(md, 'whatsapp'),
    '*Hi!*\n\n*b* _i_ ~s~ *Spoiler:* x a.b (https://e.com/(1)) `c\\d`\n\n1. one\n'
  );
  assert.equal(
    convert(md, 'telegram'),
    '*Hi\\!*\n\n*b* _i_ ~s~ ||x|| [a\\.b](https://e.com/(1\\)) `c\\\\d`\n\n1\\. one\n'
  );
});

test('footnotes come back unchanged from the rich editor', () => {
  globalThis.DOMParser = new JSDOM('').window.DOMParser;
  const md = 'A[^x] here.\n\n[^x]: The *note*.\n\n    Second.';
  assert.equal(htmlToMd(blocksToHtml(parse(md), { editor: true }), true), md);
});
