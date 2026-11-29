/**
 * Build: bundle src/ into ONE minified, dependency-free dist/index.html.
 *
 *   npm run build
 *
 * What it does (about 60 lines, read it top to bottom):
 *   1. esbuild bundles src/js/main.js  -> one minified IIFE script
 *   2. esbuild bundles src/styles/main.css (follows @import) -> one minified stylesheet
 *   3. src/index.html is lightly minified, then the <!-- build:css --> and
 *      <!-- build:js --> blocks are replaced with the inlined <style> / <script>.
 *
 * The result works offline from a double-click (the only network request ever made is
 * the optional Mermaid library, fetched lazily when a diagram is used).
 */
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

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
  );
  return page
    .replace('@@CSS@@', () => `<style>${css}</style>`)
    .replace('@@JS@@', () => `<script>${safeJs}</script>`);
}

// Run only when executed directly (`node scripts/build.mjs`), not when imported by tests.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const html = await buildHtml();
  await mkdir(at('dist'), { recursive: true });
  await writeFile(at('dist/index.html'), html);
  console.log(`dist/index.html  ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB`);
}
