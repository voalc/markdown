/**
 * Registers the service worker (site/sw.js, built into dist/sw.js) so the hosted app can be
 * installed and used offline. It does nothing, quietly, in every case where it cannot help:
 *   - the dev server: a worker there would serve stale files after every edit, so the build
 *     switches this on (see __PWA__ in scripts/build.mjs) and `npm run dev` never does;
 *   - a double-clicked dist/index.html (file://): already offline, and browsers refuse workers there;
 *   - a browser without service workers, or plain http on a real host (they need https).
 * The worker is a bonus: if registering fails, the app works exactly as before.
 *
 * @param {object} [env] real browser values by default; tests pass their own
 * @returns {boolean} whether registration was started
 */
export function registerServiceWorker(env = {}) {
  const {
    enabled = typeof __PWA__ !== 'undefined' && __PWA__,
    nav = globalThis.navigator,
    loc = globalThis.location,
    whenLoaded = (start) => globalThis.addEventListener('load', start),
  } = env;
  if (!enabled || !nav || !loc || !('serviceWorker' in nav)) return false;
  const secure = loc.protocol === 'https:' || loc.hostname === 'localhost';
  if (!secure) return false;
  // After the page has loaded, so registering never competes with showing the editor.
  // 'sw.js' is relative to the page, so it also works when the app lives in a sub-folder.
  whenLoaded(() => nav.serviceWorker.register('sw.js').catch(() => {}));
  return true;
}
