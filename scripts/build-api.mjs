/**
 * Build the library: bundle api/index.js and everything it imports into ONE readable,
 * dependency-free ES module, api/dist/markdown-studio.mjs, ready to publish or copy anywhere.
 *
 *   npm run build:api
 *
 * It is not minified, so a stack trace or a quick read of the file still makes sense.
 * buildApi() returns the text (like buildHtml() does) so tests can load it without writing files.
 */
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, rm, copyFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(root, ...p);

/** Bundle the library and return the file's text. */
export async function buildApi() {
  const pkg = JSON.parse(await readFile(at('api/package.json'), 'utf8'));
  const result = await build({
    entryPoints: [at('api/index.js')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
    target: ['es2022'],
    legalComments: 'none',
    banner: { js: `/*! ${pkg.name} v${pkg.version} | MIT | ${pkg.homepage} */` },
  });
  return result.outputFiles[0].text;
}

// Run only when executed directly (`node scripts/build-api.mjs`), not when imported by tests.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const code = await buildApi();
  await rm(at('api/dist'), { recursive: true, force: true });
  await mkdir(at('api/dist'), { recursive: true });
  await writeFile(at('api/dist/markdown-studio.mjs'), code);
  await copyFile(at('LICENSE'), at('api/dist/LICENSE'));
  console.log(`api/dist/markdown-studio.mjs  ${(Buffer.byteLength(code) / 1024).toFixed(1)} KB`);
}
