// The "Paste as plain text / Markdown" toolbar button.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
import { buildHtml } from '../scripts/build.mjs';

test('Paste as plain text inserts the clipboard text unchanged', async () => {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (error) => errors.push(error.message));
  const text = 'a\tb\n<b>**x**</b>';
  const { window } = new JSDOM(await buildHtml(), {
    url: 'https://example.test/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(w) {
      w.matchMedia = () => ({ matches: false });
      w.navigator.clipboard = { readText: async () => text };
    },
  });
  const { document } = window;
  document.execCommand = () => false; // jsdom has none, so the fallback inserts
  const editor = document.getElementById('ed');
  editor.value = '';
  document.querySelector('[data-f="paste-plain"]').click();
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(editor.value, text);
  assert.deepEqual(errors, []);
});
