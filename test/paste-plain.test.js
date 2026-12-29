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

test('A "Read ..." extension leaves only plain paste', async () => {
  const { window } = new JSDOM(await buildHtml(), {
    url: 'https://example.test/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(w) {
      w.matchMedia = () => ({ matches: false });
    },
  });
  const { document } = window;
  const button = document.querySelector('[data-f="paste"]');
  const pasteIsHandled = () => {
    const event = new window.Event('paste', { cancelable: true });
    event.clipboardData = { getData: (type) => (type === 'text/html' ? '<b>x</b>' : 'x') };
    document.execCommand = () => true;
    document.getElementById('ed').dispatchEvent(event);
    return event.defaultPrevented;
  };
  document.querySelector('[data-act="extensions"]').click();
  const toggle = document.querySelector('[data-ext="slackInput"]');
  toggle.click();
  assert.equal(button.hidden, true);
  assert.equal(pasteIsHandled(), false); // the browser pastes the plain text itself
  toggle.click();
  assert.equal(button.hidden, false);
  assert.equal(pasteIsHandled(), true);
});

test('Turning on a "Read ..." extension turns the other one off', async () => {
  const { window } = new JSDOM(await buildHtml(), {
    url: 'https://example.test/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(w) {
      w.matchMedia = () => ({ matches: false });
      w.localStorage.setItem('ms-extensions', '{"slackInput":true,"jiraInput":true}');
    },
  });
  const { document } = window;
  await new Promise((resolve) => setTimeout(resolve, 50));
  document.querySelector('[data-act="extensions"]').click();
  const box = (id) => document.querySelector(`[data-ext="${id}"]`);
  const on = () => ['slackInput', 'discordInput', 'jiraInput'].filter((id) => box(id).checked);
  assert.deepEqual(on(), ['slackInput'], 'two saved by an earlier version: one is kept');
  box('discordInput').click();
  assert.deepEqual(on(), ['discordInput']);
  assert.deepEqual(JSON.parse(window.localStorage.getItem('ms-extensions')), {
    discordInput: true,
  });
});
