/** Command-line arguments and the help text. */
import { parseArgs } from 'node:util';
import { formats } from '../index.js';

/** A mistake in how the command was called: shown as one line, without a stack trace. */
export class CliError extends Error {}

const FLAGS = {
  output: { type: 'string', short: 'o' },
  strict: { type: 'boolean' },
  tables: { type: 'string' },
  warnings: { type: 'boolean' },
  extension: { type: 'string', multiple: true },
  split: { type: 'boolean' },
  limit: { type: 'string' },
  number: { type: 'boolean' },
  help: { type: 'boolean' },
  version: { type: 'boolean' },
};

/** The text of --help. The format list comes from the library, so it cannot go stale. */
export function helpText() {
  const list = formats().map(({ id, label }) => `  ${id.padEnd(10)}${label}`);
  return `Usage: markdown-studio <format> [file.md] [options]

Convert Markdown to one format. Without a file, or with "-", the text is read from stdin.

Formats:
${list.join('\n')}

Options:
  -o, --output <file>  write to a file instead of stdout
  --strict             old Reddit: indent code blocks by 4 spaces (reddit only)
  --tables <style>     grid (default) or list, for discord, slack, whatsapp, telegram
  --extension <x>      load slack-input, discord-input, jira-input, slack-blocks, highlight,
                       front-matter or a .json manifest
  --split              discord, slack or telegram: print the parts as a JSON array
  --limit <n>          characters per part (with --split)
  --number             start each part with (1/3) (with --split)
  --warnings           print what is adapted, lost or filtered out to stderr
  --help               show this help
  --version            show the version
`;
}

/** Read the flags and positionals; unknown flags and missing values are a CliError. */
function split(argv) {
  try {
    return parseArgs({ args: argv, options: FLAGS, allowPositionals: true });
  } catch (error) {
    // Node adds a long hint after the first sentence.
    throw new CliError(error.message.split(/\. |\n/)[0]);
  }
}

/** Called before any input is read, so a typo never leaves the command waiting on stdin. */
export function checkFormat(format, extensions) {
  const ids = [
    ...formats().map(({ id }) => id),
    ...extensions.flatMap((extension) => (extension.dialects ?? []).map(({ name }) => name)),
  ];
  if (!ids.includes(format)) {
    throw new CliError(`unknown format "${format}" (use ${ids.join(', ')})`);
  }
}

/**
 * @param {string[]} argv the arguments after the command name
 * @returns {{help?: boolean, version?: boolean, format?: string, file?: string,
 *   output?: string, strict?: boolean, tables?: string, warnings?: boolean}} `file` and `output` are
 *   undefined for stdin and stdout
 * @throws {CliError}
 */
export function readOptions(argv) {
  const { values, positionals } = split(argv);
  if (values.help || values.version) return values;

  const [format, file, ...extra] = positionals;
  if (format === undefined) throw new CliError('no format given (see --help)');
  if (extra.length > 0) throw new CliError('only one input file can be given');

  if (!values.split && (values.limit !== undefined || values.number)) {
    throw new CliError('--limit and --number need --split');
  }

  const named = (path) => (path === '-' ? undefined : path);
  return { ...values, format, file: named(file), output: named(values.output) };
}
