// Builds the single file and boots it in jsdom: catches broken imports, missing element ids
// and wiring mistakes that unit tests on pure modules cannot see.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
import { buildHtml } from '../scripts/build.mjs';

/**
 * Build the single file and boot it. Whatever the page copies to the clipboard is pushed onto
 * `copied`, because jsdom has no clipboard of its own.
 */
async function bootApp() {
  const html = await buildHtml();
  assert.ok(!html.includes('build:'), 'build markers must be replaced');
  const errors = [];
  const copied = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => errors.push(e.message));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(w) {
      w.matchMedia = () => ({ matches: false });
      Object.defineProperty(w.navigator, 'clipboard', {
        value: { writeText: async (text) => copied.push(text) },
        configurable: true,
      });
    },
  });
  await new Promise((r) => setTimeout(r, 100));
  return { d: dom.window.document, errors, copied };
}

test('the built page boots, renders the welcome text and has no script errors', async () => {
  const { d, errors } = await bootApp();
  assert.deepEqual(errors, []);
  assert.ok(d.querySelector('#pv h2'), 'preview shows the welcome heading');
  // Search engines that run scripts read the rendered preview, so test material must not be in it.
  assert.ok(
    !d.getElementById('pv').textContent.includes('Kitchen sink'),
    'no kitchen sink on load'
  );
  assert.ok(d.querySelectorAll('#tb button').length >= 15, 'toolbar is built');
  assert.equal(d.querySelectorAll('.chip').length, 11, 'output format chips are built');
  assert.match(d.getElementById('cnt').textContent, /chars/);
  assert.ok(d.getElementById('tgBar').hidden, 'table bar exists and starts hidden');
  assert.equal(d.querySelectorAll('#tgBar button').length, 5, 'table bar has its five buttons');
  // The welcome text has one GitHub alert: GitHub shows it as it is, Reddit and CommonMark adapt it.
  const badge = (selector) => d.querySelector(selector + ' .cn');
  assert.ok(
    badge('.chip[data-fmt=gfm]').hidden,
    'GitHub has nothing to report for the welcome text'
  );
  assert.equal(badge('.chip[data-fmt=reddit]').textContent, '1', 'Reddit counts the alert');
  assert.equal(badge('.chip[data-fmt=cm]').textContent, '1', 'CommonMark counts the alert');
  assert.equal(badge('[data-act=copy-reddit]').textContent, '1', 'the Copy menu counts it too');
  assert.ok(
    !badge('.chip[data-fmt=reddit]').classList.contains('lost'),
    'an alert is only adapted'
  );
  assert.ok(d.getElementById('compat').hidden, 'the note strip starts hidden, in Preview');
});

test('the Copy menu copies Discord and Slack text, the same as their Output chips show', async () => {
  const { d, errors, copied } = await bootApp();
  for (const flavor of ['discord', 'slack']) {
    assert.ok(d.querySelector(`.chip[data-fmt=${flavor}]`), `a ${flavor} output chip exists`);
    d.querySelector(`[data-act=copy-${flavor}]`).click();
  }
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(errors, []);
  assert.equal(copied.length, 2, 'both menu items copied something');
  const [discord, slackText] = copied;
  // The welcome text has headings: Discord keeps them, Slack turns each into a bold line.
  assert.match(discord, /^## /m, 'Discord keeps # headings');
  assert.doesNotMatch(slackText, /^#/m, 'Slack has no # headings');
  assert.match(slackText, /^\*.+\*$/m, 'Slack headings are bold lines');

  // The Output tab shows exactly what Copy puts on the clipboard.
  d.querySelector('.chip[data-fmt=slack]').click();
  d.querySelector('[data-p=output]').click();
  assert.equal(d.getElementById('raw').textContent, slackText);
});

test('Export opens, and an extension switched on in the dialog changes the preview', async () => {
  const { d, errors } = await bootApp();
  d.querySelector('[data-act=export]').click();
  assert.ok(d.getElementById('mExport').classList.contains('on'), 'the Export dialog opens');
  const editor = d.getElementById('ed');
  editor.value = '==hi==';
  d.querySelector('[data-act=extensions]').click();
  d.querySelector('[data-ext=highlight]').click();
  assert.equal(d.querySelector('#pv mark')?.textContent, 'hi');
  assert.deepEqual(errors, []);
});

test('the Mermaid library is loaded with an integrity hash', async () => {
  const { d } = await bootApp();
  const editor = d.getElementById('ed');
  editor.value = '```mermaid\ngraph TD; A-->B\n```';
  editor.dispatchEvent(new d.defaultView.Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 600));
  const script = d.querySelector('script[src*="mermaid@"]');
  assert.match(script.integrity || script.getAttribute('integrity') || '', /^sha384-/);
  assert.equal(script.crossOrigin, 'anonymous');
});

test('Save as DOCX downloads a Word file', async () => {
  const { d, errors } = await bootApp();
  const w = d.defaultView;
  const saved = [];
  w.TextEncoder = TextEncoder; // jsdom lacks the one every browser has
  w.URL.createObjectURL = (blob) => (saved.push(blob), 'blob:test');
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = () => {};
  d.querySelector('[data-act=export]').click();
  d.getElementById('exDocx').click();
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(errors, []);
  assert.equal(saved.length, 1);
  assert.match(saved[0].type, /wordprocessingml/);
  assert.ok(saved[0].size > 1000);
  assert.match(d.getElementById('toast').textContent, /^Saved .+\.docx$/);
});

test('the preview imitates the format whose chip is chosen', async () => {
  const { d, errors, copied } = await bootApp();
  const choose = (format) => d.querySelector(`.chip[data-fmt=${format}]`).click();
  d.querySelector('.seg [data-p=preview]').click();
  choose('slack');
  assert.ok(d.querySelector('#pv .chat'), 'Slack shows the message as chat text');
  assert.equal(d.querySelector('#pv h1'), null, 'Slack has no headings');
  d.querySelector('[data-act=copy-cur]').click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.match(copied.at(-1), /^\*/m, 'Copy takes the Slack text, not rich text');
  choose('gfm');
  assert.equal(d.querySelector('#pv .chat'), null, 'GitHub shows the full preview again');
  assert.ok(d.querySelector('#pv h1, #pv h2'), 'with its headings');
  assert.deepEqual(errors, []);
});

test('Preview warns about the length limit too, and keeps the preview on screen', async () => {
  const { d, errors } = await bootApp();
  const editor = d.getElementById('ed');
  editor.value = 'word '.repeat(500); // 2,499 characters, over Discord's 2,000
  d.querySelector('.seg [data-p=preview]').click();
  d.querySelector('.chip[data-fmt=discord]').click();
  const line = d.getElementById('lim');
  assert.equal(line.hidden, false);
  assert.equal(line.dataset.level, 'over');
  assert.match(line.textContent, /^Too long for one Discord message/);
  assert.equal(line.querySelector('button'), null, 'splitting stays in the Output tab');
  assert.equal(d.getElementById('pv').hidden, false);

  // Parts chosen in Output must not take the place of the preview.
  d.querySelector('[data-p=output]').click();
  line.querySelector('button').click();
  d.querySelector('.seg [data-p=preview]').click();
  assert.equal(d.getElementById('pv').hidden, false);
  assert.equal(d.getElementById('parts').hidden, true);
  assert.equal(d.getElementById('raw').hidden, true);

  d.querySelector('.chip[data-fmt=gfm]').click();
  assert.equal(line.hidden, true, 'GitHub has no limit here');
  assert.deepEqual(errors, []);
});

test('Slack Block Kit shows its block count in Preview and Output', async () => {
  const { d, errors } = await bootApp();
  const editor = d.getElementById('ed');
  d.querySelector('[data-act=extensions]').click();
  d.querySelector('[data-ext=slackBlocks]').click();
  const line = d.getElementById('lim');
  for (const [text, level, message] of [
    ['one\n\ntwo', 'ok', /^2 \/ 50 blocks/],
    ['word\n\n'.repeat(51), 'over', /^Too long for Slack Block Kit: 51 items, limit 50/],
  ]) {
    editor.value = text;
    for (const view of ['preview', 'output']) {
      d.querySelector(`.seg [data-p=${view}]`).click();
      d.querySelector('.chip[data-fmt=slack-blocks]').click();
      assert.equal(line.hidden, false, view);
      assert.equal(line.dataset.level, level, view);
      assert.match(line.textContent, message, view);
      assert.equal(line.querySelector('button'), null, 'JSON cannot be split as text');
    }
  }
  assert.deepEqual(errors, []);
});
