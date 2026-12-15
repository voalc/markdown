// Boots the built page in jsdom with share links in the address, and uses "Copy share link".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
import { buildHtml } from '../scripts/build.mjs';
import {
  decodeShare,
  encodeShare,
  parseShareHash,
  LONG_SHARE_URL_LENGTH,
} from '../src/js/utils/share-link.js';

const html = await buildHtml();
const BASE = 'https://example.test/app?x=1';
const pause = () => new Promise((resolve) => setTimeout(resolve, 150));

async function openApp(hash = '', saved = {}) {
  const errors = [];
  const copied = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (error) => errors.push(error.message));
  const { window } = new JSDOM(html, {
    url: BASE + hash,
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      window.matchMedia = () => ({ matches: false });
      // jsdom lacks these; every supported browser has them.
      Object.assign(window, {
        TextEncoder,
        TextDecoder,
        Blob,
        Response,
        CompressionStream,
        DecompressionStream,
      });
      window.navigator.clipboard = { writeText: async (text) => copied.push(text) };
      for (const [key, value] of Object.entries(saved)) window.localStorage.setItem(key, value);
    },
  });
  await pause();
  const { document } = window;
  return {
    window,
    errors,
    copied,
    editor: document.getElementById('ed'),
    preview: document.getElementById('pv'),
    labels: () => [...document.querySelectorAll('.dtab .dn')].map((tab) => tab.textContent),
    toast: () => document.getElementById('toast').textContent,
    asking: () => document.getElementById('mShare').classList.contains('on'),
    accept: () => document.getElementById('shOk').click(),
    decline: () => document.getElementById('shNo').click(),
    scrim: () => document.getElementById('scrim').click(),
    escape: () => window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' })),
    async share() {
      document.querySelector('[data-act="share-link"]').click();
      await pause();
    },
    stored() {
      window.dispatchEvent(new window.Event('pagehide'));
      return Object.fromEntries(Object.entries(window.localStorage));
    },
  };
}

const link = async (text, compress) => `#pre=${await encodeShare(text, { compress })}`;

for (const compress of [true, false]) {
  test(`a ${compress ? 'compressed' : 'plain'} share link asks first, then opens in a new draft`, async () => {
    const text = '# Hello\n\n' + 'shared café 🎉 '.repeat(20);
    const app = await openApp(await link(text, compress));
    assert.deepEqual(app.errors, []);
    assert.ok(app.asking());
    assert.match(app.window.document.getElementById('mShare').textContent, /of 309 characters/);
    assert.match(app.editor.value, /Welcome to Markdown Studio/, 'nothing opens before the answer');
    assert.ok(app.preview.querySelector('h2'), 'the page is drawn behind the question');
    assert.deepEqual(app.labels(), ['Welcome to Markdown Studio']);

    app.accept();
    await pause();
    assert.ok(!app.asking());
    assert.equal(app.editor.value, text);
    assert.equal(app.preview.querySelector('h1').textContent, 'Hello');
    assert.deepEqual(app.labels(), ['Welcome to Markdown Studio', 'Shared document']);
    assert.equal(app.window.location.href, BASE);
    assert.deepEqual(app.errors, []);
  });
}

test('every way of saying no leaves the drafts alone and clears the link', async () => {
  const hash = await link('# Not wanted');
  for (const no of ['decline', 'scrim', 'escape']) {
    const app = await openApp(hash);
    assert.ok(app.asking(), no);
    app[no]();
    await pause();
    assert.ok(!app.asking(), no);
    assert.deepEqual(app.labels(), ['Welcome to Markdown Studio'], no);
    assert.match(app.editor.value, /Welcome to Markdown Studio/, no);
    assert.equal(app.window.location.href, BASE, no);
    assert.deepEqual(app.errors, [], no);
  }
});

test('the link stays in the address until it is answered', async () => {
  const hash = await link('# Later');
  const app = await openApp(hash);
  assert.equal(app.window.location.hash, hash);
  assert.ok(app.asking());
});

test('existing drafts are kept, and a refresh does not ask again', async () => {
  const first = await openApp(await link('one'));
  first.accept();
  await pause();
  const second = await openApp(await link('two'), first.stored());
  second.accept();
  await pause();
  assert.deepEqual(second.labels().slice(1), ['Shared document', 'Shared document (2)']);
  const refreshed = await openApp('', second.stored());
  assert.ok(!refreshed.asking());
  assert.equal(refreshed.labels().length, 3);
  assert.equal(refreshed.editor.value, 'two');
});

test('a bad or oversize link shows a message, asks nothing, adds nothing and is cleared', async () => {
  for (const [payload, message] of [
    ['', /damaged/],
    ['qabc', /damaged/],
    ['z!!!', /damaged/],
    ['u' + 'A'.repeat(300_000), /too large/],
  ]) {
    const app = await openApp(`#pre=${payload}`);
    assert.deepEqual(app.errors, []);
    assert.ok(!app.asking());
    assert.match(app.toast(), message);
    assert.equal(app.labels().length, 1);
    assert.equal(app.window.location.href, BASE);
    assert.ok(app.preview.querySelector('h2'), 'the app still renders');
  }
});

test('at the draft limit, saying yes is refused with a message and no draft changes', async () => {
  const full = await openApp();
  for (let i = 1; i < 30; i++) {
    full.window.document.querySelector('[data-act="new-draft"]').click();
    full.editor.value = `draft ${i}`;
    full.editor.dispatchEvent(new full.window.Event('input', { bubbles: true }));
  }
  await pause();
  const saved = full.stored();
  const app = await openApp(await link('extra'), saved);
  app.accept();
  await pause();
  assert.match(app.toast(), /Too many drafts/);
  assert.equal(app.labels().length, 30);
  assert.equal(app.editor.value, 'draft 29');
  assert.equal(app.window.location.href, BASE);
});

test('an ordinary fragment is left alone', async () => {
  const app = await openApp('#section');
  assert.ok(!app.asking());
  assert.equal(app.window.location.hash, '#section');
  assert.equal(app.labels().length, 1);
});

test('Copy share link copies an address that decodes to the document, with no warning', async () => {
  const app = await openApp('#section');
  await app.share();
  const url = new URL(app.copied[0]);
  assert.equal(url.href.split('#')[0], BASE);
  assert.ok(app.copied[0].length <= LONG_SHARE_URL_LENGTH);
  const result = await decodeShare(parseShareHash(url.hash));
  assert.deepEqual(result, { ok: true, text: app.editor.value });
  assert.match(app.toast(), /^Copied share link$/);
});

test('a link over 2,000 characters is still copied, with a warning to check platform limits', async () => {
  const app = await openApp();
  const text = Array.from({ length: 400 }, (_, i) => `line ${(i * 7919) % 10007} ${i ** 3}`).join(
    '\n'
  );
  app.editor.value = text;
  await app.share();
  assert.equal(app.copied.length, 1, 'copied, not blocked');
  assert.ok(app.copied[0].length > LONG_SHARE_URL_LENGTH);
  assert.match(app.toast(), /Copied, but this link is [\d,]+ characters long/);
  assert.match(app.toast(), /check each platform's limit/);
  assert.deepEqual(await decodeShare(parseShareHash(new URL(app.copied[0]).hash)), {
    ok: true,
    text,
  });
});

test('a document past the 200 KB reading limit is refused, since no link could open it', async () => {
  const app = await openApp();
  app.editor.value = 'x'.repeat(205_000);
  await app.share();
  assert.match(app.toast(), /Too large to share/);
  assert.deepEqual(app.copied, []);
});

test('a shared document cannot hang the app: a decompression bomb is refused', async () => {
  const { deflateRawSync } = await import('node:zlib');
  const bomb = 'z' + deflateRawSync(Buffer.alloc(50 * 1024 * 1024)).toString('base64url');
  const app = await openApp(`#pre=${bomb}`);
  // Slow machines (or Node 20 under a busy test run) may need longer than the usual pause.
  for (let i = 0; i < 40 && !/too large/.test(app.toast()); i++) await pause();
  assert.ok(!app.asking());
  assert.match(app.toast(), /too large/);
  assert.equal(app.labels().length, 1);
});
