// The dev server serves src/ as native ES modules (no bundler). This test boots src/js/main.js
// the same way, so circular imports or a missing export fail here and not in a contributor's browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

test('src/js/main.js boots as native ES modules', async () => {
  const html = await readFile(new URL('../src/index.html', import.meta.url), 'utf8');
  const { window } = new JSDOM(html, { url: 'https://example.test/' });
  window.matchMedia = () => ({ matches: false });
  Object.assign(globalThis, {
    window,
    document: window.document,
    DOMParser: window.DOMParser,
    location: window.location,
    history: window.history,
    matchMedia: window.matchMedia,
    addEventListener: window.addEventListener.bind(window),
  });
  await import('../src/js/main.js');
  await new Promise((r) => setTimeout(r, 150));
  assert.ok(window.document.querySelector('#pv h2'), 'preview shows the welcome heading');
  // One chip per output format: count them from the list the app builds them from.
  const { FM } = await import('../src/js/ui/toolbar.js');
  assert.equal(window.document.querySelectorAll('.chip').length, FM.length);
});
