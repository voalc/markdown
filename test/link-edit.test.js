// Editing an existing link in the rich-text editor. jsdom has no execCommand, so we stub it and
// check that the right commands are issued; real browsers do the DOM work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

test('link under the caret can be edited and removed', async () => {
  const html = await readFile(new URL('../src/index.html', import.meta.url), 'utf8');
  const { window } = new JSDOM(html);
  const calls = [];
  window.document.execCommand = (...args) => calls.push(args) && true;
  window.matchMedia = () => ({ matches: false });
  Object.assign(globalThis, {
    window,
    document: window.document,
    DOMParser: window.DOMParser,
    location: { hash: '' },
    matchMedia: window.matchMedia,
    addEventListener: window.addEventListener.bind(window),
    getSelection: window.getSelection.bind(window),
    innerWidth: 1000,
    innerHeight: 800,
  });
  await import('../src/js/main.js');
  const { setMode, richLink } = await import('../src/js/ui/rich-editor.js');
  const $ = (id) => window.document.getElementById(id);

  $('ed').value = 'see [docs](https://old.example) now';
  setMode('rich');
  const a = window.document.querySelector('#rt a');
  const select = (node, offset) => {
    window.getSelection().collapse(node, offset);
    window.document.dispatchEvent(new window.Event('selectionchange'));
  };

  select(a.firstChild, 2);
  assert.equal($('lkPop').hidden, false, 'link bar shows when the caret is in a link');
  assert.equal($('lkPopUrl').textContent, 'https://old.example');

  select(a.previousSibling, 1);
  assert.equal($('lkPop').hidden, true, 'link bar hides when the caret leaves the link');

  select(a.firstChild, 2);
  richLink();
  assert.equal($('lkTitle').textContent, 'Edit link');
  assert.equal($('lkUrl').value, 'https://old.example');
  assert.equal($('lkRm').hidden, false);

  $('lkUrl').value = 'new.example';
  $('lkOk').click();
  assert.deepEqual(calls.at(-1), ['createLink', false, 'https://new.example']);

  const before = calls.length;
  for (const url of ['java\tscript:alert(1)', '\u0001javascript:alert(1)', 'da\tta:text/html,x']) {
    select(a.firstChild, 2);
    richLink();
    $('lkUrl').value = url;
    $('lkOk').click();
  }
  assert.equal(calls.length, before, 'disguised script addresses never become links');

  select(a.firstChild, 2);
  richLink();
  $('lkRm').click();
  assert.deepEqual(calls.at(-1), ['unlink']);

  window.getSelection().collapse(a.previousSibling, 1);
  richLink();
  assert.equal($('lkTitle').textContent, 'Insert link', 'outside a link the dialog inserts');
  assert.equal($('lkRm').hidden, true);
});
