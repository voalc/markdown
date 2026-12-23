/**
 * Build: bundle src/ into ONE minified, dependency-free dist/index.html, then add the
 * website files around it (guides, sitemap.xml, robots.txt, images; see scripts/site.mjs).
 *
 *   npm run build
 *
 * What it does (about 70 lines, read it top to bottom):
 *   1. esbuild bundles src/js/main.js  -> one minified IIFE script
 *   2. esbuild bundles src/styles/main.css (follows @import) -> one minified stylesheet
 *   3. src/index.html is lightly minified, then the <!-- build:css --> and
 *      <!-- build:js --> blocks are replaced with the inlined <style> / <script>.
 *
 *   4. The guide pages, sitemap and robots.txt are written next to it, and everything in
 *      site/public/ (such as the share image, the web app manifest and its icons) is copied
 *      across. They are separate files, so the app itself does not grow.
 *   5. sw.js, the service worker that keeps the app and guides available offline, is made
 *      from site/sw.js (see scripts/pwa.mjs).
 *
 * The result works offline from a double-click (the only network request ever made is
 * the optional Mermaid library, fetched lazily when a diagram is used). When it is served
 * over https, the service worker also makes the hosted app installable and offline-capable.
 */
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, rm, cp } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { SITE_URL, ORG } from './site.config.mjs';
import { buildSite } from './site.mjs';
import { buildServiceWorker } from './pwa.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(root, ...p);

async function bundle(entry, options) {
  const result = await build({
    entryPoints: [at(entry)],
    bundle: true,
    minify: true,
    write: false,
    ...options,
  });
  return result.outputFiles[0].text;
}

/** Remove HTML comments (except <!--! ... --> license notes) and indentation. */
function minifyHtml(html) {
  return html
    .replace(/<!--(?!!)[\s\S]*?-->/g, '')
    .replace(/^[ \t]+/gm, '')
    .replace(/\n{2,}/g, '\n');
}

/** Build and return the single-file HTML as a string. */
export async function buildHtml() {
  const pkg = JSON.parse(await readFile(at('package.json'), 'utf8'));
  const banner = `/*! Markdown Studio v${pkg.version} | MIT | ${pkg.homepage} */`;
  const [js, css, template] = await Promise.all([
    bundle('src/js/main.js', {
      format: 'iife',
      target: ['es2020'],
      legalComments: 'none',
      // Only the real build registers the service worker; the dev server does not (see src/js/pwa.js).
      define: { __PWA__: 'true' },
      banner: { js: banner },
    }),
    bundle('src/styles/main.css', { target: ['chrome90', 'safari14', 'firefox90'] }),
    readFile(at('src/index.html'), 'utf8'),
  ]);
  const safeJs = js.replace(/<\/script/gi, '<\\/script');
  // Swap the build blocks for tokens FIRST: minifyHtml strips comments, including the markers.
  const page = minifyHtml(
    template
      .replace(/<!-- build:css -->[\s\S]*?<!-- endbuild -->/, '@@CSS@@')
      .replace(/<!-- build:js -->[\s\S]*?<!-- endbuild -->/, '@@JS@@')
  )
    .replaceAll('@@SITE_URL@@', SITE_URL)
    .replaceAll('@@ORG@@', ORG); // before the bundles go in, so only the template is touched
  return page
    .replace('@@CSS@@', () => `<style>${css}</style>`)
    .replace('@@JS@@', () => `<script>${safeJs}</script>`);
}

// Run only when executed directly (`node scripts/build.mjs`), not when imported by tests.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [html, siteFiles] = await Promise.all([buildHtml(), buildSite()]);
  await rm(at('dist'), { recursive: true, force: true }); // no stale files from older builds
  await mkdir(at('dist'), { recursive: true });
  await writeFile(at('dist/index.html'), html);
  for (const [file, content] of siteFiles) {
    await mkdir(path.dirname(at('dist', file)), { recursive: true });
    await writeFile(at('dist', file), content);
  }
  await cp(at('site/public'), at('dist'), { recursive: true });
  const worker = await buildServiceWorker(html, siteFiles);
  await writeFile(at('dist', worker.file), worker.contents);
  console.log(`dist/index.html  ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB`);
  console.log(`dist/            + ${siteFiles.size} site files and the files from site/public/`);
  console.log(
    `dist/sw.js       offline version ${worker.version}, ${worker.precache.length} files cached`
  );
}
