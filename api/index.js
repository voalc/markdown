/**
 * Markdown Studio as a library: convert Markdown between the flavors the editor supports.
 *
 *   import { convert } from '@voalc/markdown-studio';
 *   convert('**bold** >!spoiler!<', 'discord');   // '**bold** ||spoiler||\n'
 *
 * This file is a thin, validated front door to the same parser and compilers the editor uses
 * (parse once, write many; see docs/architecture.md), so the two never drift apart. Everything
 * here is a plain function with no DOM, no network and no state: safe to call from a server,
 * a build script, a worker or a test. `npm run build:api` bundles it to one dependency-free file.
 *
 * It does not include the editor's HTML importer (pasted HTML -> Markdown), which needs a DOM.
 */

import { parse as parse$ } from '../src/js/parser/block.js';
import { toMd } from '../src/js/compilers/markdown.js';
import { toSlack } from '../src/js/compilers/slack.js';
import { toJira } from '../src/js/compilers/jira.js';
import { toWhatsApp } from '../src/js/compilers/whatsapp.js';
import { toTelegram } from '../src/js/compilers/telegram.js';
import { toPlain } from '../src/js/compilers/plain.js';
import { blocksToHtml } from '../src/js/compilers/html.js';
import { toHtmlDocument } from '../src/js/compilers/document.js';
import { analyzeCompatibility, FLAVORS } from '../src/js/compilers/compatibility.js';
import { collectWarnings } from '../src/js/compilers/warnings.js';
import { forGitHub } from '../src/js/compilers/github.js';
import { THEMES } from '../src/js/compilers/themes.js';
import { stripByteOrderMark, documentTitle } from '../src/js/utils/file-names.js';
import { ConversionError } from '../src/js/extensions/errors.js';
import { compileExtensions, parseWith, lower, keptWarnings } from '../src/js/extensions/host.js';
import { splitMessage } from '../src/js/utils/split-message.js';

export { ConversionError };
export { slackBlocks } from '../src/js/extensions/slack-blocks.js';
export { frontMatter } from '../src/js/extensions/front-matter.js';
export { declarativeExtension } from '../src/js/extensions/declarative.js';
export { highlight } from '../src/js/extensions/highlight.js';
export { slackInput } from '../src/js/extensions/slack-input.js';
export { discordInput } from '../src/js/extensions/discord-input.js';
export { jiraInput } from '../src/js/extensions/jira-input.js';
export { rawHtml, RAW_HTML_WARNING } from '../src/js/extensions/raw-html.js';

/** @typedef {{code: 'tag-stripped'|'attr-stripped'|'unsafe-kept', tag: string, attr?: string, line: number, message: string}} Warning */

/** Longest input accepted by default, in characters. Override with the `maxLength` option. */
export const DEFAULT_MAX_LENGTH = 200_000;

/**
 * Every output format: its key, a label, and the compiler. `options` are the ones passed to
 * convert(); each compiler reads only the ones it understands.
 */
const OUTPUTS = {
  gfm: { label: 'GitHub Flavored Markdown', run: (ast, o) => toMd(ast, 'gfm', o) },
  github: { label: 'GitHub (as github.com shows it)', run: (ast, o) => toMd(ast, 'github', o) },
  reddit: { label: 'Reddit Markdown', run: (ast, o) => toMd(ast, 'reddit', o) },
  discord: { label: 'Discord', run: (ast, o) => toMd(ast, 'discord', o) },
  slack: { label: 'Slack mrkdwn', run: (ast, o) => toSlack(ast, o) },
  whatsapp: { label: 'WhatsApp', run: (ast, o) => toWhatsApp(ast, o) },
  telegram: { label: 'Telegram MarkdownV2', run: (ast, o) => toTelegram(ast, o) },
  jira: { label: 'Jira wiki markup', run: (ast) => toJira(ast) },
  cm: { label: 'CommonMark', run: (ast, o) => toMd(ast, 'cm', o) },
  txt: { label: 'Plain text', run: (ast) => toPlain(ast) },
  html: {
    label: 'HTML fragment',
    run: (ast, o) => blocksToHtml(ast, { nomm: 1, allowUnsafe: o.allowUnsafe }),
  },
  document: {
    label: 'Complete HTML page',
    run: (ast, o) =>
      toHtmlDocument(ast, {
        theme: o.theme,
        title: o.title,
        forPrint: o.forPrint,
        allowUnsafe: o.allowUnsafe,
      }),
  },
};

/**
 * Run `work`, turning a stack overflow into a ConversionError. Text nested thousands of levels
 * deep (quotes inside quotes, folds inside folds) overflows the call stack, and a library must
 * not let that escape as an unrelated RangeError. Any other error is a bug and passes through.
 */
function guarded(work) {
  try {
    return work();
  } catch (error) {
    if (error instanceof RangeError && /call stack/i.test(error.message)) {
      throw new ConversionError('INPUT_TOO_COMPLEX', 'markdown is nested too deeply to convert');
    }
    throw error;
  }
}

/** The formats convert() can write: `[{ id: 'gfm', label: 'GitHub Flavored Markdown' }, ...]`. */
export const formats = () => Object.entries(OUTPUTS).map(([id, { label }]) => ({ id, label }));

/** The themes for the `document` format: `[{ id: 'github', name: 'GitHub', dark: false }, ...]`. */
export const themes = () => THEMES.map(({ id, name, dark }) => ({ id, name, dark }));

/** Check the input text and return it ready to parse (no byte-order mark). */
function readInput(markdown, options) {
  if (typeof markdown !== 'string') {
    throw new ConversionError('INVALID_INPUT', 'markdown must be a string');
  }
  const maxLength = options.maxLength ?? DEFAULT_MAX_LENGTH;
  if (!(maxLength > 0)) throw new ConversionError('INVALID_INPUT', 'maxLength must be positive');
  if (markdown.length > maxLength) {
    throw new ConversionError(
      'INPUT_TOO_LARGE',
      `markdown is ${markdown.length} characters; the limit is ${maxLength}`
    );
  }
  return stripByteOrderMark(markdown);
}

/** Reject an unknown option value early, with the list of valid ones in the message. */
function checkOptions(options) {
  if (options.tables !== undefined && !['grid', 'list'].includes(options.tables)) {
    throw new ConversionError('INVALID_INPUT', 'tables must be "grid" or "list"');
  }
  if (options.theme !== undefined && !THEMES.some((theme) => theme.id === options.theme)) {
    const valid = THEMES.map((theme) => theme.id).join(', ');
    throw new ConversionError('UNKNOWN_THEME', `unknown theme "${options.theme}" (use ${valid})`);
  }
}

/**
 * Convert Markdown to one output format.
 * @param {string} markdown the source text (any of the supported flavors; they are all read at once)
 * @param {string} to a format id from formats(): gfm, github, reddit, discord, slack, whatsapp, telegram, jira, cm, txt, html, document
 * @param {object} [options]
 * @param {boolean} [options.strict] Reddit only: indent code blocks by 4 spaces (old Reddit)
 * @param {'grid'|'list'} [options.tables] Discord, Slack, WhatsApp and Telegram: a table as a code
 *   grid (default) or as a list
 * @param {string} [options.theme] `document` only: a theme id from themes() (default 'github')
 * @param {string} [options.title] `document` only: the page title (default: the first heading)
 * @param {boolean} [options.forPrint] `document` only: no script; spoilers and folds are shown
 * @param {number} [options.maxLength] longest accepted input in characters (default 200,000)
 * @param {(warning: Warning) => void} [options.onWarning] called once for each unsafe tag or attribute that is filtered out (or kept by an extension)
 * @param {object[]} [options.extensions] extension objects, e.g. [frontMatter(), highlight()]
 * @returns {string}
 * @throws {ConversionError}
 */
export function convert(markdown, to, options = {}) {
  return convertDetailed(markdown, to, options).output;
}

/**
 * Convert to a chat format and cut the message into parts that each fit the platform's limit.
 * @param {string} markdown
 * @param {string} to discord, slack or telegram
 * @param {object} [options] as for convert(), and: `limit` characters per part (default 2,000 for
 *   Discord, 4,000 for Slack, 4,096 for Telegram), `number` to start each part with "(1/3)"
 * @returns {string[]}
 * @throws {ConversionError}
 */
export function convertParts(markdown, to, options = {}) {
  const { limit, number } = options;
  if (limit !== undefined && !(limit >= 50)) {
    throw new ConversionError('INVALID_INPUT', 'limit must be at least 50');
  }
  const parts = splitMessage(convert(markdown, to, options), to, { limit, number });
  if (!parts) {
    const message = `"${to}" has no message limit (use discord, slack or telegram)`;
    throw new ConversionError('INVALID_INPUT', message);
  }
  return parts;
}

/**
 * Like convert(), and also says what was left out. Unsafe HTML (script, iframe, `on*` handlers,
 * `javascript:` addresses...) is never deleted from your text, but it is filtered out of every output;
 * each filtered tag or attribute is one warning.
 * @param {string} markdown
 * @param {string} to
 * @param {object} [options] same as convert()
 * @returns {{output: string, warnings: Warning[]}}
 * @throws {ConversionError}
 */
export function convertDetailed(markdown, to, options = {}) {
  const host = compileExtensions(options.extensions);
  checkFormats([to], host);
  checkOptions(options);
  const text = readInput(markdown, options);
  return guarded(() => {
    const ast = read(text, host);
    // GitHub output removes more than the unsafe HTML, and says so.
    const checked = to === 'github' && !host.allowUnsafe ? forGitHub(ast) : ast;
    const warnings = reportWarnings(checked, options, host);
    return { output: write(ast, to, options, host), warnings };
  });
}

/** Collect the document's warnings and hand each to `options.onWarning`, if given. */
function reportWarnings(ast, options, host) {
  const warnings = keptWarnings(host, collectWarnings(ast));
  if (typeof options.onWarning === 'function')
    warnings.forEach((warning) => options.onWarning(warning));
  return warnings;
}

/** Check format ids: the built-in ones and the dialects the extensions add. */
function checkFormats(ids, host) {
  for (const id of ids) {
    if (Object.hasOwn(OUTPUTS, id) || host.dialects.has(id)) continue;
    const valid = [...Object.keys(OUTPUTS), ...host.dialects.keys()].join(', ');
    throw new ConversionError('UNKNOWN_FORMAT', `unknown format "${id}" (use ${valid})`);
  }
}

/** Parse with the extensions' rules and hooks. */
const read = (text, host) => parseWith(host, text, parse$);

/** Write one format. Only an extension can switch the safety policy off, never an option. */
const write = (ast, to, options, host) =>
  // A dialect is written by the compiler of the format it is built on.
  OUTPUTS[host.dialects.get(to)?.base ?? to].run(
    lower(host, ast, to === 'document' ? 'html' : to, options),
    {
      ...options,
      // The page title is plain text, so it is read before extensions write their HTML.
      title: to === 'document' ? options.title || documentTitle(ast) : options.title,
      allowUnsafe: host.allowUnsafe,
    }
  );

/**
 * Parse Markdown into the syntax tree (docs/ast.md).
 * @param {string} markdown
 * @param {{extensions?: object[], maxLength?: number}} [options]
 * @returns {{t: 'doc', c: object[]}}
 * @throws {ConversionError}
 */
export function parse(markdown, options = {}) {
  const host = compileExtensions(options.extensions);
  const text = readInput(markdown, options);
  return guarded(() => read(text, host));
}

/**
 * Convert to several formats at once, parsing the text only once.
 * @param {string} markdown
 * @param {string[]} [to] format ids; default: every format except `document`
 * @param {object} [options] same as convert()
 * @returns {Record<string, string>} format id -> converted text
 * @throws {ConversionError}
 */
export function convertAll(markdown, to, options = {}) {
  const wanted = to ?? Object.keys(OUTPUTS).filter((id) => id !== 'document');
  const host = compileExtensions(options.extensions);
  checkFormats(wanted, host);
  checkOptions(options);
  const text = readInput(markdown, options);
  return guarded(() => {
    const ast = read(text, host);
    reportWarnings(ast, options, host); // once for the document, not once per format
    return Object.fromEntries(wanted.map((id) => [id, write(ast, id, options, host)]));
  });
}

/**
 * What would not survive intact: for each chat or Markdown flavor, the features the text uses that
 * the flavor has to change (`adapted`) or cannot show at all (`lost`), worst first, and the
 * `warnings` for unsafe HTML that every output filters out.
 * @param {string} markdown
 * @param {{maxLength?: number, extensions?: object[], tables?: 'grid'|'list'}} [options]
 * @returns {{flavors: Record<'gfm'|'reddit'|'discord'|'slack'|'whatsapp'|'telegram'|'jira'|'cm', {id: string, label: string, level: 'adapted'|'lost', count: number, fallback: string}[]>, warnings: Warning[]}}
 * @throws {ConversionError}
 */
export function analyze(markdown, options = {}) {
  const host = compileExtensions(options.extensions);
  checkOptions(options);
  const text = readInput(markdown, options);
  return guarded(() => {
    const ast = read(text, host);
    return {
      flavors: analyzeCompatibility(ast, host.notes, options),
      warnings: keptWarnings(host, collectWarnings(ast)),
    };
  });
}

/** The flavors analyze() reports on. */
export const flavors = () => [...FLAVORS];

/**
 * The library with options fixed once, mainly a set of extensions. Options given to a call are
 * added to them; its extensions come after the processor's.
 * @param {object} [defaults] any convert() option, including `extensions`
 * @throws {ConversionError} when an extension is not valid
 */
export function createProcessor(defaults = {}) {
  compileExtensions(defaults.extensions); // report a bad extension now, not on first use
  const merge = (options = {}) => ({
    ...defaults,
    ...options,
    extensions: [...(defaults.extensions ?? []), ...(options.extensions ?? [])],
  });
  return {
    parse: (markdown, options) => parse(markdown, merge(options)),
    convert: (markdown, to, options) => convert(markdown, to, merge(options)),
    convertDetailed: (markdown, to, options) => convertDetailed(markdown, to, merge(options)),
    convertAll: (markdown, to, options) => convertAll(markdown, to, merge(options)),
    analyze: (markdown, options) => analyze(markdown, merge(options)),
  };
}
