// Builds the single file and boots it in jsdom: catches broken imports, missing element ids
// and wiring mistakes that unit tests on pure modules cannot see.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
import { buildHtml } from '../scripts/build.mjs';

test('the built page boots, renders the welcome text and has no script errors', async () => {
  const html = await buildHtml();
  assert.ok(!html.includes('build:'), 'build markers must be replaced');
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => errors.push(e.message));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(w) {
      w.matchMedia = () => ({ matches: false });
    },
  });
  await new Promise((r) => setTimeout(r, 100));
  const d = dom.window.document;
  assert.deepEqual(errors, []);
  assert.ok(d.querySelector('#pv h2'), 'preview shows the welcome heading');
  // Search engines that run scripts read the rendered preview, so test material must not be in it.
  assert.ok(
    !d.getElementById('pv').textContent.includes('Kitchen sink'),
    'no kitchen sink on load'
  );
  assert.ok(d.querySelectorAll('#tb button').length >= 15, 'toolbar is built');
  assert.equal(d.querySelectorAll('.chip').length, 6, 'output format chips are built');
  assert.match(d.getElementById('cnt').textContent, /chars/);
  assert.ok(d.getElementById('tgBar').hidden, 'table bar exists and starts hidden');
  assert.equal(d.querySelectorAll('#tgBar button').length, 5, 'table bar has its five buttons');
});
