// Offline support: the manifest, the icons, the service worker the build makes, and how that
// worker behaves. The worker runs here against small fakes of the browser's cache and fetch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { buildHtml } from '../scripts/build.mjs';
import { buildSite } from '../scripts/site.mjs';
import { buildServiceWorker } from '../scripts/pwa.mjs';
import { registerServiceWorker } from '../src/js/pwa.js';

const publicFile = (name) => readFile(new URL(`../site/public/${name}`, import.meta.url));
const manifest = JSON.parse(await publicFile('manifest.webmanifest'));
const appHtml = await buildHtml();
const siteFiles = await buildSite();
const built = await buildServiceWorker(appHtml, siteFiles);

// ---------- manifest and icons ----------

test('the manifest has what browsers need to offer "Install"', () => {
  assert.ok(manifest.name && manifest.short_name);
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.start_url && manifest.scope);
  const icon = (size, purpose) =>
    manifest.icons.find((i) => i.sizes === size && i.purpose === purpose && i.type === 'image/png');
  assert.ok(icon('192x192', 'any'), '192px icon');
  assert.ok(icon('512x512', 'any'), '512px icon');
  assert.ok(icon('512x512', 'maskable'), 'maskable icon, so Android can crop it to its own shape');
});

test('the manifest uses relative paths only, so a fork or a sub-folder works unchanged', () => {
  const paths = [
    manifest.id,
    manifest.start_url,
    manifest.scope,
    ...manifest.icons.map((i) => i.src),
  ];
  for (const value of paths)
    assert.doesNotMatch(value, /^(\/|[a-z]+:)/, `${value} must be relative`);
});

test('the manifest colours match the theme-color of the page', () => {
  assert.match(
    appHtml,
    new RegExp(`content="${manifest.theme_color}" media="\\(prefers-color-scheme: light\\)"`)
  );
});

test('every icon is a PNG of exactly the size the manifest claims', async () => {
  const files = [
    ...manifest.icons.map((i) => [i.src, i.sizes]),
    ['icons/apple-touch-icon.png', '180x180'],
  ];
  for (const [src, sizes] of files) {
    const png = await publicFile(src);
    assert.equal(png.subarray(1, 4).toString(), 'PNG', src);
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes, src);
  }
});

test('the app page links the manifest and the iOS icon, and both exist', async () => {
  const doc = new JSDOM(appHtml).window.document;
  for (const rel of ['manifest', 'apple-touch-icon']) {
    const href = doc.querySelector(`link[rel="${rel}"]`)?.getAttribute('href');
    assert.ok(href, `link rel=${rel}`);
    assert.doesNotMatch(href, /^\//, 'relative, like the manifest');
    await publicFile(href); // throws if the file is missing
  }
});

// ---------- the service worker the build makes ----------

test('the build fills in the worker: no placeholder is left, and it parses', () => {
  assert.doesNotMatch(built.contents, /@@[A-Z_]+@@/);
  assert.match(built.version, /^[0-9a-f]{12}$/);
  assert.doesNotThrow(() => new vm.Script(built.contents));
});

test('the worker caches the app, every guide, the manifest and the icons, but not the share image', () => {
  assert.ok(built.precache.includes('./'), 'the app');
  assert.ok(built.precache.includes('guide/'), 'the guide index');
  for (const [file] of siteFiles) {
    if (file.endsWith('.html'))
      assert.ok(built.precache.includes(file.replace(/index\.html$/, '')), file);
  }
  assert.ok(built.precache.includes('manifest.webmanifest'));
  for (const icon of manifest.icons) assert.ok(built.precache.includes(icon.src), icon.src);
  assert.ok(!built.precache.some((path) => path.includes('og-image')), 'only link previews use it');
  assert.ok(!built.precache.includes('sw.js'), 'a worker never caches itself');
});

test('the version changes when the app or a guide changes, and only then', async () => {
  const same = await buildServiceWorker(appHtml, siteFiles);
  assert.equal(same.version, built.version, 'identical build, identical version');
  const newApp = await buildServiceWorker(appHtml + '<!-- edit -->', siteFiles);
  assert.notEqual(newApp.version, built.version);
  const edited = new Map(siteFiles).set(
    'guide/index.html',
    siteFiles.get('guide/index.html') + ' '
  );
  assert.notEqual((await buildServiceWorker(appHtml, edited)).version, built.version);
});

test('the built app registers the worker, and the dev setup (native modules) does not', () => {
  assert.match(appHtml, /serviceWorker/);
  assert.equal(
    registerServiceWorker(),
    false,
    'defaults: __PWA__ is not defined outside the build'
  );
});

// ---------- how the worker behaves ----------

const SCOPE = 'https://example.test/app/';

/** Run the built sw.js against a fake cache, fake network and fake worker scope. */
function startWorker() {
  const handlers = {};
  const stores = new Map(); // cache name -> Map(url -> response)
  const network = new Map(); // url -> body; a url that is not here fails like "offline"
  const requests = []; // every Request the worker made while installing
  const state = { online: true, fetched: [] };

  class FakeRequest {
    constructor(url, init = {}) {
      Object.assign(this, { url: String(url), method: 'GET', mode: 'cors', ...init });
    }
  }
  const respond = (url, body) => ({
    url,
    body,
    ok: true,
    type: 'basic',
    clone() {
      return this;
    },
  });
  const fakeFetch = async (request) => {
    const url = request.url ?? String(request);
    state.fetched.push(url);
    if (!state.online || !network.has(url)) throw new TypeError('offline');
    return respond(url, network.get(url));
  };
  const strip = (url, ignoreSearch) => (ignoreSearch ? url.split('?')[0] : url);
  const fakeCache = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return {
      async addAll(list) {
        for (const request of list) {
          requests.push(request);
          store.set(request.url, await fakeFetch(request));
        }
      },
      async put(request, response) {
        store.set(request.url, response);
      },
      async match(request, options = {}) {
        // Like the real Cache.match: a Request or a plain URL string.
        const wanted = strip(
          typeof request === 'string' ? request : request.url,
          options.ignoreSearch
        );
        for (const [url, response] of store)
          if (strip(url, options.ignoreSearch) === wanted) return response;
        return undefined;
      },
    };
  };
  const sandbox = {
    URL,
    Request: FakeRequest,
    fetch: fakeFetch,
    caches: {
      open: async (name) => fakeCache(name),
      keys: async () => [...stores.keys()],
      delete: async (name) => stores.delete(name),
    },
    self: {
      registration: { scope: SCOPE },
      location: { origin: new URL(SCOPE).origin },
      addEventListener: (type, handler) => (handlers[type] = handler),
      skipWaiting: async () => (state.skipped = true),
      clients: { claim: async () => (state.claimed = true) },
    },
  };
  vm.runInNewContext(built.contents, sandbox);

  /** Dispatch an event; resolves with what the worker passed to waitUntil / respondWith. */
  const dispatch = async (type, extra = {}) => {
    let pending;
    const event = { ...extra, waitUntil: (p) => (pending = p), respondWith: (p) => (pending = p) };
    handlers[type](event);
    return { handled: pending !== undefined, result: await pending };
  };
  const cacheName = `markdown-studio-${built.version}`;
  const page = (path) => SCOPE + path;
  for (const path of built.precache)
    network.set(page(path === './' ? '' : path), `body of ${path}`);
  return { dispatch, stores, network, state, requests, cacheName, page, FakeRequest };
}

test('install downloads every page into a cache named after the build, bypassing the HTTP cache', async () => {
  const w = startWorker();
  await w.dispatch('install');
  const cached = w.stores.get(w.cacheName);
  assert.equal(cached.size, built.precache.length);
  assert.ok(cached.has(w.page('')) && cached.has(w.page('guide/')));
  assert.ok(
    w.requests.every((r) => r.cache === 'reload'),
    'a new build never mixes in old files'
  );
  assert.equal(w.state.skipped, true);
});

test('offline, a visited or precached page opens from the cache', async () => {
  const w = startWorker();
  await w.dispatch('install');
  w.state.online = false;
  const app = await w.dispatch('fetch', {
    request: new w.FakeRequest(w.page(''), { mode: 'navigate' }),
  });
  assert.equal(app.result.body, 'body of ./');
  const guide = await w.dispatch('fetch', {
    request: new w.FakeRequest(w.page('guide/'), { mode: 'navigate' }),
  });
  assert.equal(guide.result.body, 'body of guide/');
  const tagged = await w.dispatch('fetch', {
    request: new w.FakeRequest(w.page('?utm_source=x'), { mode: 'navigate' }),
  });
  assert.equal(tagged.result.body, 'body of ./', 'a query string does not break offline use');
});

test('offline, an unknown address falls back to the app instead of the browser error page', async () => {
  const w = startWorker();
  await w.dispatch('install');
  w.state.online = false;
  const lost = await w.dispatch('fetch', {
    request: new w.FakeRequest(w.page('nowhere/'), { mode: 'navigate' }),
  });
  assert.equal(lost.result.body, 'body of ./');
  await assert.rejects(
    w.dispatch('fetch', { request: new w.FakeRequest(w.page('data.json')) }),
    TypeError,
    'only page loads get the fallback'
  );
});

test('online, anything that is not cached goes to the network', async () => {
  const w = startWorker();
  await w.dispatch('install');
  w.network.set(w.page('sitemap.xml'), '<urlset/>');
  const got = await w.dispatch('fetch', { request: new w.FakeRequest(w.page('sitemap.xml')) });
  assert.equal(got.result.body, '<urlset/>');
});

test('the worker leaves alone what is not its business: POST requests and other sites', async () => {
  const w = startWorker();
  await w.dispatch('install');
  const post = await w.dispatch('fetch', {
    request: new w.FakeRequest(w.page(''), { method: 'POST' }),
  });
  assert.equal(post.handled, false);
  const other = await w.dispatch('fetch', {
    request: new w.FakeRequest('https://ads.example/x.js'),
  });
  assert.equal(other.handled, false);
});

test('the Mermaid library is kept after the first use, so diagrams work offline too', async () => {
  const w = startWorker();
  await w.dispatch('install');
  const url = 'https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js';
  w.network.set(url, 'mermaid code');
  const first = await w.dispatch('fetch', { request: new w.FakeRequest(url) });
  assert.equal(first.result.body, 'mermaid code');
  w.state.online = false;
  const again = await w.dispatch('fetch', { request: new w.FakeRequest(url) });
  assert.equal(again.result.body, 'mermaid code');
});

test('activate removes caches of older builds, but keeps the Mermaid cache and other apps', async () => {
  const w = startWorker();
  await w.dispatch('install');
  for (const name of [
    'markdown-studio-0123456789ab',
    'markdown-studio-libraries',
    'someone-elses-cache',
  ]) {
    w.stores.set(name, new Map());
  }
  await w.dispatch('activate');
  assert.deepEqual(
    [...w.stores.keys()].sort(),
    [w.cacheName, 'markdown-studio-libraries', 'someone-elses-cache'].sort()
  );
  assert.equal(w.state.claimed, true);
});

// ---------- registering from the page ----------

function fakeRegistration(overrides = {}) {
  const calls = [];
  const nav = { serviceWorker: { register: (file) => (calls.push(file), Promise.resolve()) } };
  const start = {
    enabled: true,
    nav,
    loc: { protocol: 'https:', hostname: 'example.test' },
    whenLoaded: (fn) => fn(),
  };
  return { calls, result: registerServiceWorker({ ...start, ...overrides }) };
}

test('registering: https pages and localhost register "sw.js" next to the page', () => {
  assert.deepEqual(fakeRegistration().calls, ['sw.js']);
  const local = fakeRegistration({ loc: { protocol: 'http:', hostname: 'localhost' } });
  assert.deepEqual(local.calls, ['sw.js']);
});

test('registering: waits for the page to load', () => {
  let start;
  const { calls } = fakeRegistration({ whenLoaded: (fn) => (start = fn) });
  assert.equal(calls.length, 0, 'not before load');
  start();
  assert.equal(calls.length, 1);
});

test('registering is skipped where it cannot work: file://, plain http, old browsers, dev mode', () => {
  assert.equal(fakeRegistration({ loc: { protocol: 'file:', hostname: '' } }).result, false);
  assert.equal(
    fakeRegistration({ loc: { protocol: 'http:', hostname: 'example.test' } }).result,
    false
  );
  assert.equal(fakeRegistration({ nav: {} }).result, false);
  assert.equal(fakeRegistration({ nav: undefined }).result, false);
  assert.equal(fakeRegistration({ enabled: false }).result, false);
});

test('a failed registration is swallowed: the app must work without the worker', async () => {
  const nav = { serviceWorker: { register: () => Promise.reject(new Error('blocked')) } };
  assert.equal(
    registerServiceWorker({
      enabled: true,
      nav,
      loc: { protocol: 'https:', hostname: 'example.test' },
      whenLoaded: (fn) => fn(),
    }),
    true
  );
  await new Promise((resolve) => setImmediate(resolve)); // an unhandled rejection would fail the run
});

test('an opaque Mermaid copy from an older build is fetched again for the integrity check', async () => {
  const w = startWorker();
  await w.dispatch('install');
  const url = 'https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js';
  w.network.set(url, 'old copy');
  await w.dispatch('fetch', { request: new w.FakeRequest(url) });
  for (const saved of w.stores.get('markdown-studio-libraries').values()) saved.type = 'opaque';
  w.network.set(url, 'checked copy');
  const got = await w.dispatch('fetch', { request: new w.FakeRequest(url, { mode: 'cors' }) });
  assert.equal(got.result.body, 'checked copy');
});
