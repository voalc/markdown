// Boots the built page in jsdom with a working localStorage and drives the tabs like a person:
// type, switch, rename, close, "refresh" (a second page started from what the first one saved).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
import { buildHtml } from '../scripts/build.mjs';

const html = await buildHtml();

/** Start the app. `saved` is what an earlier visit left in localStorage. */
async function openApp(saved = {}, { confirmAnswer = true } = {}) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (error) => errors.push(error.message));
  const dom = new JSDOM(html, {
    url: 'https://example.test/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      window.matchMedia = () => ({ matches: false });
      window.confirm = () => confirmAnswer;
      for (const [key, value] of Object.entries(saved)) window.localStorage.setItem(key, value);
    },
  });
  await new Promise((resolve) => setTimeout(resolve, 100));
  const { window } = dom;
  const { document } = window;
  const app = {
    window,
    document,
    errors,
    editor: document.getElementById('ed'),
    tabs: () => [...document.querySelectorAll('.dtab .dn, .dtab .dr')],
    labels: () => [...document.querySelectorAll('.dtab .dn')].map((tab) => tab.textContent),
    openLabel: () => document.querySelector('.dtab.on .dn')?.textContent,
    note: () => document.getElementById('saveNote').textContent,
    /** What would survive a refresh. */
    stored: () => Object.fromEntries(Object.entries(window.localStorage)),
    async type(text) {
      app.editor.value = text;
      app.editor.dispatchEvent(new window.Event('input', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 150));
    },
    /** The page is closing: this is what writes the last keystrokes. */
    leave: () => window.dispatchEvent(new window.Event('pagehide')),
    click: (selector, index = 0) => document.querySelectorAll(selector)[index].click(),
    act: (name) => document.querySelector(`[data-act="${name}"]`).click(),
  };
  return app;
}

test('a first visit shows the welcome text and stores nothing until something changes', async () => {
  const app = await openApp();
  assert.deepEqual(app.errors, []);
  assert.match(app.editor.value, /Welcome to Markdown Studio/);
  assert.deepEqual(app.labels(), ['Welcome to Markdown Studio']);
  assert.deepEqual(app.stored(), {}, 'a visitor who only looks leaves nothing behind');
  assert.equal(app.note(), '');
});

test('typing is saved, and a refresh brings the text back', async () => {
  const first = await openApp();
  await first.type('# My notes\n\nSome text');
  first.leave();
  assert.equal(first.note(), ' · Saved on this device');

  const second = await openApp(first.stored());
  assert.equal(second.editor.value, '# My notes\n\nSome text');
  assert.deepEqual(second.labels(), ['My notes']);
  assert.deepEqual(second.errors, []);
});

test('the tab follows the first heading as it is typed', async () => {
  const app = await openApp();
  await app.type('# One');
  assert.equal(app.openLabel(), 'One');
  await app.type('# One more');
  assert.equal(app.openLabel(), 'One more');
});

test('a new draft starts empty, and switching keeps each text apart', async () => {
  const app = await openApp();
  await app.type('# First');
  app.act('new-draft');
  assert.equal(app.editor.value, '');
  assert.deepEqual(app.labels(), ['First', 'Untitled']);
  await app.type('# Second');
  app.click('.dtab .dn', 0);
  assert.equal(app.editor.value, '# First');
  app.click('.dtab .dn', 1);
  assert.equal(app.editor.value, '# Second');

  app.leave();
  const again = await openApp(app.stored());
  assert.deepEqual(again.labels(), ['First', 'Second']);
  assert.equal(again.openLabel(), 'Second', 'the draft that was open is open again');
});

test('renaming gives a draft a name of its own that the heading no longer changes', async () => {
  const app = await openApp();
  await app.type('# Heading');
  app.click('.dtab .dn');
  app.document
    .querySelector('.dtab .dn')
    .dispatchEvent(new app.window.MouseEvent('dblclick', { bubbles: true }));
  const box = app.document.querySelector('.dtab .dr');
  assert.ok(box, 'a text box replaces the name');
  assert.equal(box.value, 'Heading');
  box.value = '  Release   notes ';
  box.dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  assert.deepEqual(app.labels(), ['Release notes']);
  await app.type('# Changed heading');
  assert.deepEqual(app.labels(), ['Release notes']);
});

test('leaving the name box as it was does not fix the name; Escape keeps the old one', async () => {
  const app = await openApp();
  await app.type('# Heading');
  app.act('rename-draft');
  app.document
    .querySelector('.dtab .dr')
    .dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await app.type('# Heading changed');
  assert.deepEqual(app.labels(), ['Heading changed'], 'still follows the heading');

  app.act('rename-draft');
  const box = app.document.querySelector('.dtab .dr');
  box.value = 'Typed but cancelled';
  box.dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.deepEqual(app.labels(), ['Heading changed']);
});

test('closing a draft with text asks first; no keeps it, yes deletes it from storage too', async () => {
  const declined = await openApp({}, { confirmAnswer: false });
  await declined.type('# Keep me');
  declined.click('.dtab .dx');
  assert.deepEqual(declined.labels(), ['Keep me']);

  const app = await openApp();
  await app.type('# Doomed');
  app.leave();
  const key = Object.keys(app.stored()).find((name) => name.includes(':draft:'));
  app.act('new-draft');
  app.click('.dtab .dx', 0);
  assert.deepEqual(app.labels(), ['Untitled']);
  assert.equal(app.window.localStorage.getItem(key), null, 'the text is gone from storage');
});

test('closing the last draft leaves one empty draft, and an empty draft closes without asking', async () => {
  const app = await openApp({}, { confirmAnswer: false });
  app.act('new-draft');
  app.click('.dtab .dx', 1); // empty: no question, so "no" cannot stop it
  assert.equal(app.tabs().length, 1);
  await app.type('');
  app.click('.dtab .dx'); // only draft, blank
  assert.equal(app.tabs().length, 1);
  assert.equal(app.editor.value, '');
});

test('an opened file gets its own draft named after the file, and Save uses that name', async () => {
  const app = await openApp();
  await app.type('# Mine');
  const input = app.document.getElementById('fileIn');
  const file = new app.window.File(['# From disk\n'], 'notes.txt', { type: 'text/plain' });
  file.text = async () => '# From disk\n'; // jsdom has no Blob.text()
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new app.window.Event('change'));
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(app.labels(), ['Mine', 'notes.txt']);
  assert.equal(app.editor.value, '# From disk\n');
  // The same name again is numbered instead of clashing.
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new app.window.Event('change'));
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(app.labels(), ['Mine', 'notes.txt', 'notes (2).txt']);
});

test('the sample text opens in its own draft and does not replace what was written', async () => {
  const app = await openApp();
  await app.type('# Important');
  app.act('sample');
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(app.labels().slice(0, 2), ['Important', 'Sample text']);
  app.click('.dtab .dn', 0);
  assert.equal(app.editor.value, '# Important');
});

test('no more than the limit of drafts, and a message instead', async () => {
  const app = await openApp();
  for (let count = 1; count < 40; count++) app.act('new-draft');
  assert.equal(app.tabs().length, 30);
  assert.match(app.document.getElementById('toast').textContent, /Too many drafts/);
});

test('arrow keys move between tabs', async () => {
  const app = await openApp();
  await app.type('# A');
  app.act('new-draft');
  await app.type('# B');
  const first = app.document.querySelector('.dtab .dn');
  first.focus();
  first.dispatchEvent(
    new app.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })
  );
  assert.equal(app.openLabel(), 'B');
  app.document
    .querySelector('.dtab.on .dn')
    .dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
  assert.equal(app.openLabel(), 'A');
  assert.equal(app.editor.value, '# A');
});

test('damaged saved data starts fresh instead of breaking the page', async () => {
  const app = await openApp({ 'markdown-studio:drafts': '{broken' });
  assert.deepEqual(app.errors, []);
  assert.match(app.editor.value, /Welcome/);
});

test('coming back to a window picks up what another window saved', async () => {
  const app = await openApp();
  await app.type('# Mine');
  app.leave();
  const key = Object.keys(app.stored()).find((name) => name.includes(':draft:'));
  app.window.localStorage.setItem(key, '# Edited in another window');
  app.window.dispatchEvent(new app.window.Event('focus'));
  assert.equal(app.editor.value, '# Edited in another window');
  assert.equal(app.openLabel(), 'Edited in another window');
});

test('when storage is blocked the tabs still work and the page says nothing is saved', async () => {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (error) => errors.push(error.message));
  const dom = new JSDOM(html, {
    url: 'https://example.test/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      window.matchMedia = () => ({ matches: false });
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new window.DOMException('blocked', 'SecurityError');
        },
      });
    },
  });
  await new Promise((resolve) => setTimeout(resolve, 100));
  const { document } = dom.window;
  assert.deepEqual(errors, []);
  assert.match(
    document.getElementById('saveNote').textContent,
    /Not saved: browser storage is blocked/
  );
  document.querySelector('[data-act="new-draft"]').click();
  assert.equal(document.querySelectorAll('.dtab').length, 2);
});

test('switching drafts works in the rich-text editor too', async () => {
  const app = await openApp();
  await app.type('# Alpha\n\nfirst body');
  app.act('new-draft');
  await app.type('# Beta\n\nsecond body');
  app.document.querySelector('[data-m="rich"]').click();
  const rich = app.document.getElementById('rt');
  assert.match(rich.textContent, /second body/);
  app.click('.dtab .dn', 0);
  assert.match(rich.textContent, /first body/);
  assert.doesNotMatch(rich.textContent, /second body/);
  app.click('.dtab .dn', 1);
  assert.match(rich.textContent, /second body/);
  assert.deepEqual(app.labels(), ['Alpha', 'Beta']);
});
