/**
 * Build the library: bundle api/index.js and everything it imports into small,
 * dependency-free ES modules in api/dist/, minified.
 * The command-line tool, api/cli/, becomes api/dist/cli.mjs, which imports that module.
 *
 *   npm run build:api
 *
 * buildApi() and buildCli() return the text (like buildHtml() does) so tests can load it without
 * writing to api/dist/.
 */
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, rm, copyFile, chmod } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(root, ...p);

/**
 * Bundle the library: the main import as one file, and small entry points that share code in chunks.
 * Returns a Map of file name -> text.
 */
export async function buildApi() {
  const pkg = JSON.parse(await readFile(at('api/package.json'), 'utf8'));
  const shared = {
    bundle: true,
    minify: true,
    write: false,
    outdir: at('api/dist'),
    outExtension: { '.js': '.mjs' },
    format: 'esm',
    platform: 'neutral',
    target: ['es2022'],
    legalComments: 'none',
  };
  // The main file stays self-contained: people may have copied it on its own.
  const main = await build({
    ...shared,
    entryPoints: [{ in: at('api/index.js'), out: 'markdown-studio' }],
    keepNames: true, // function and class names stay what they were before minifying
  });
  const small = await build({
    ...shared,
    entryPoints: ENTRIES.map((name) => ({ in: at(`api/lite/${name}.js`), out: name })),
    splitting: true,
    chunkNames: 'chunk-[hash]',
  });
  // Added afterwards, and only here: chunk names must not change with the version number.
  const banner = `/*! ${pkg.name} v${pkg.version} | MIT | ${pkg.homepage} */\n`;
  return new Map(
    [...main.outputFiles, ...small.outputFiles].map(({ path: file, text }) => {
      const name = path.basename(file);
      return [name, name === 'markdown-studio.mjs' ? banner + text : text];
    })
  );
}

const ENTRIES = ['parse', 'html', 'markdown', 'chat'];

/** Point the command's import of api/index.js at the built library instead of bundling it again. */
const useBuiltLibrary = {
  name: 'use-built-library',
  setup({ onResolve }) {
    onResolve({ filter: /^\.\.\/index\.js$/ }, () => ({
      path: './markdown-studio.mjs',
      external: true,
    }));
  },
};

/**
 * Bundle the command-line tool and return the file's text. It has no version banner: the shebang
 * must come first, and release-api.mjs only ignores a version on the first line.
 */
export async function buildCli() {
  const result = await build({
    entryPoints: [at('api/cli/main.js')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    target: ['node20'],
    minify: true,
    legalComments: 'none',
    plugins: [useBuiltLibrary],
  });
  return result.outputFiles[0].text;
}

// Run only when executed directly (`node scripts/build-api.mjs`), not when imported by tests.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = await buildApi();
  await rm(at('api/dist'), { recursive: true, force: true });
  await mkdir(at('api/dist'), { recursive: true });
  for (const [name, code] of files) await writeFile(at('api/dist', name), code);
  await writeFile(at('api/dist/cli.mjs'), await buildCli());
  await chmod(at('api/dist/cli.mjs'), 0o755);
  await copyFile(at('LICENSE'), at('api/dist/LICENSE'));
  const bytes = [...files.values()].reduce((sum, code) => sum + Buffer.byteLength(code), 0);
  console.log(`api/dist: ${files.size} library files, ${(bytes / 1024).toFixed(1)} KB`);
  console.log('api/dist/cli.mjs');
}
