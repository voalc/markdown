// The markers the rich-text editor's HTML carries (compilers/html-editor.js). Turning them back
// into Markdown needs a DOM and is tested in html-to-md.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';
import { blocksToHtml } from '../src/js/compilers/html.js';

const editor = (source) => blocksToHtml(parse(source), { nomm: 1, editor: true });

test('HTML elements are marked, Markdown ones are not', () => {
  const html = editor('**a** <b>b</b>');
  assert.match(html, /<strong>a<\/strong>/);
  assert.match(html, /<b data-md-html>b<\/b>/);
});

test('hidden things are carried as inert text, never as markup', () => {
  const html = editor(
    '<script>alert(1)</script>\n\n<!-- note -->\n\n<b onclick="x()">y</b>\n\n[z](javascript:q)'
  );
  const markup = html.replace(/ data-md-[a-z]+="[^"]*"/g, '');
  assert.ok(!/<script|<!--| onclick=|javascript:/i.test(markup), html);
  assert.match(html, /<template data-md-raw="&#60;script&#62;alert\(1\)/);
  assert.match(html, /data-md-unsafe=" onclick=&#34;x\(\)&#34;"/);
  assert.match(html, /href="#" data-md-url="javascript:q"/);
});

test('without the editor option there are no markers', () => {
  const source = '<div class="x">\n<!-- c -->\n</div>\n\n[a]: https://x.y';
  assert.ok(!/data-md|<template/.test(blocksToHtml(parse(source), {})));
});
