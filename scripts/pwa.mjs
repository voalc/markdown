/**
 * Offline support: turns site/sw.js into the real service worker for one build.
 *
 * The service worker is the same plain file for everyone; the build only fills in
 *   - the list of pages to keep offline (the app, every guide, the manifest and its icons), and
 *   - a version made from the CONTENT of those files, so the browser installs an update
 *     exactly when something changed, and never when nothing did.
 *
 * buildServiceWorker() takes and returns data (like buildSite() does) so tests can inspect it;
 * scripts/build.mjs writes the result to dist/sw.js.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(root, ...p);

/** Files under site/public/ that the offline app needs: the manifest and its PNG icons. The share image is for link previews only, and the icon SVGs are just the editable source. */
async function publicFilesToCache() {
  const found = [];
  async function walk(dir) {
    for (const entry of await readdir(at('site/public', dir), { withFileTypes: true })) {
      const rel = path.posix.join(dir, entry.name);
      if (entry.isDirectory()) await walk(rel);
      else if (rel === 'manifest.webmanifest' || /^icons\/.*\.png$/.test(rel)) found.push(rel);
    }
  }
  await walk('');
  return found.sort();
}

/** "guide/xyz/index.html" -> "guide/xyz/": the address a visitor really opens. */
const addressOf = (file) => file.replace(/index\.html$/, '');

/**
 * @param {string} appHtml the built dist/index.html
 * @param {Map<string, string>} siteFiles the guide pages etc. from buildSite()
 * @returns {Promise<{file: string, contents: string}>} dist/sw.js
 */
export async function buildServiceWorker(appHtml, siteFiles) {
  const template = await readFile(at('site/sw.js'), 'utf8');
  const assets = await publicFilesToCache();
  const pages = [...siteFiles.keys()].filter((file) => file.endsWith('.html'));
  // "./" is the app. Every other entry is a path relative to sw.js.
  const precache = ['./', ...pages.map(addressOf), ...assets];

  const hash = createHash('sha256').update(template).update(appHtml);
  for (const file of pages) hash.update(file).update(siteFiles.get(file));
  for (const file of assets) hash.update(file).update(await readFile(at('site/public', file)));
  const version = hash.digest('hex').slice(0, 12);

  const values = { VERSION: version, PRECACHE: JSON.stringify(precache) };
  // A function replacement keeps "$" in values literal, like the other build steps.
  const contents = template.replace(/@@(\w+)@@/g, (token, key) =>
    key in values ? values[key] : token
  );
  return { file: 'sw.js', contents, version, precache };
}
