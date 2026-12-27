#!/usr/bin/env node
/**
 * The markdown-studio command. It only moves text in and out: every conversion is done by the
 * library's public API. Extensions are data or built in, and unsafe HTML cannot be switched on.
 *
 * `npm run build:api` bundles this folder to api/dist/cli.mjs, which imports the built library
 * next to it instead of carrying a second copy of the converter.
 */
import { readFile } from 'node:fs/promises';
import { convertDetailed, convertParts } from '../index.js';
import { checkFormat, helpText, readOptions } from './options.js';
import { loadExtension } from './extensions.js';
import { readSource, writeResult } from './files.js';
import { noteLines } from './notes.js';

/** Read at run time, so the built file does not change when only the version does. */
async function version() {
  // The same relative path from api/cli/ and from api/dist/.
  const manifest = await readFile(new URL('../package.json', import.meta.url), 'utf8');
  return JSON.parse(manifest).version;
}

async function run(argv) {
  const options = readOptions(argv);
  if (options.help) return writeResult(undefined, helpText());
  if (options.version) return writeResult(undefined, `${await version()}\n`);

  const extensions = await Promise.all((options.extension ?? []).map(loadExtension));
  checkFormat(options.format, extensions);
  const markdown = await readSource(options.file);
  const { output, warnings } = convertDetailed(markdown, options.format, {
    strict: options.strict,
    tables: options.tables,
    extensions,
  });
  if (options.warnings) {
    for (const line of noteLines(markdown, options.format, warnings, {
      tables: options.tables,
      extensions,
    })) {
      process.stderr.write(`markdown-studio: ${line}\n`);
    }
  }
  // Only now, so a failed conversion never creates or empties the -o file.
  const result = options.split
    ? JSON.stringify(
        convertParts(markdown, options.format, {
          extensions,
          tables: options.tables,
          number: options.number,
          limit: options.limit === undefined ? undefined : Number(options.limit),
        }),
        null,
        2
      ) + '\n'
    : output;
  await writeResult(options.output, result);
}

// A reader that stops early (`markdown-studio gfm big.md | head`) is not an error.
process.stdout.on('error', (error) => {
  if (error.code !== 'EPIPE') throw error;
  process.exit(0);
});

try {
  await run(process.argv.slice(2));
} catch (error) {
  process.stderr.write(`markdown-studio: ${error.message}\n`);
  // Not process.exit(): that can cut off output still on its way to a pipe.
  process.exitCode = 1;
}
