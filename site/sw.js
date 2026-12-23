/**
 * Markdown Studio service worker: makes the app and the guides work with no connection.
 *
 * scripts/pwa.mjs fills in the two @@ tokens below at build time, so this file is plain
 * JavaScript that runs as it is (nothing here is bundled). Paths are relative to this file,
 * so the app works at a domain root or under a sub-path such as user.github.io/markdown/.
 *
 * How it behaves:
 *   - install:  downloads every page of the site into a cache named after this build.
 *   - fetch:    answers from that cache first, so the app opens instantly and offline.
 *               Anything that is not cached (sitemap.xml, a typo in the address) goes to the
 *               network as usual.
 *   - update:   a new build changes this file (the version), so the browser installs it,
 *               then activate deletes the old cache. Open tabs keep working; the next page
 *               load shows the new version.
 *   - Mermaid:  its library is not part of the app (see src/js/ui/mermaid.js). The first
 *               diagram fetches it from the CDN and it is kept for next time, so diagrams
 *               also work offline once you have drawn one.
 */
const VERSION = '@@VERSION@@';
const PRECACHE = JSON.parse('@@PRECACHE@@');

const CACHE_PREFIX = 'markdown-studio-';
const PAGES = CACHE_PREFIX + VERSION;
// Kept across versions: the Mermaid library is big and does not change with the app.
const LIBRARIES = CACHE_PREFIX + 'libraries';
const MERMAID_URL = 'https://cdn.jsdelivr.net/npm/mermaid@';

const here = (path) => new URL(path, self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PAGES);
      // cache: 'reload' skips the browser's HTTP cache, so a new build is never stored
      // together with stale files from the old one.
      await cache.addAll(PRECACHE.map((path) => new Request(here(path), { cache: 'reload' })));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== PAGES && name !== LIBRARIES)
          .map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })()
  );
});

/** A page of the site: cached copy first, network second, the app itself as a last resort. */
async function fromSite(request) {
  const cache = await caches.open(PAGES);
  // ignoreSearch: "/?utm_source=x" and "/" are the same page.
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  try {
    return await fetch(request);
  } catch (error) {
    if (request.mode === 'navigate') {
      const app = await cache.match(here('./'));
      if (app) return app;
    }
    throw error;
  }
}

/** The Mermaid library: cached copy first; otherwise fetch it and keep it for next time. */
async function fromLibraries(request) {
  const cache = await caches.open(LIBRARIES);
  const cached = await cache.match(request);
  // Older builds saved an "opaque" copy, which cannot pass the integrity check: fetch it again.
  if (cached && !(request.mode === 'cors' && cached.type === 'opaque')) return cached;
  const response = await fetch(request);
  // A page from an older build still asks with a plain <script> tag, which gets an opaque copy.
  if (response.ok || response.type === 'opaque') await cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin === self.location.origin) {
    event.respondWith(fromSite(request));
  } else if (request.url.startsWith(MERMAID_URL)) {
    event.respondWith(fromLibraries(request));
  }
});
