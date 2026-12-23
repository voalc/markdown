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

import { parse } from '../src/js/parser/block.js';
import { toMd } from '../src/js/compilers/markdown.js';
import { toSlack } from '../src/js/compilers/slack.js';
import { toPlain } from '../src/js/compilers/plain.js';
import { blocksToHtml } from '../src/js/compilers/html.js';
import { toHtmlDocument } from '../src/js/compilers/document.js';
import { analyzeCompatibility, FLAVORS } from '../src/js/compilers/compatibility.js';
import { collectWarnings } from '../src/js/compilers/warnings.js';
import { THEMES } from '../src/js/compilers/themes.js';
import { stripByteOrderMark } from '../src/js/utils/file-names.js';

export { parse };

/** @typedef {{code: 'tag-stripped'|'attr-stripped', tag: string, attr?: string, line: number, message: string}} Warning */

/** Longest input accepted by default, in characters. Override with the `maxLength` option. */
export const DEFAULT_MAX_LENGTH = 200_000;

/**
 * Every output format: its key, a label, and the compiler. `options` are the ones passed to
 * convert(); each compiler reads only the ones it understands.
 */
const OUTPUTS = {
  gfm: { label: 'GitHub Flavored Markdown', run: (ast, o) => toMd(ast, 'gfm', o) },
  reddit: { label: 'Reddit Markdown', run: (ast, o) => toMd(ast, 'reddit', o) },
  discord: { label: 'Discord', run: (ast, o) => toMd(ast, 'discord', o) },
  slack: { label: 'Slack mrkdwn', run: (ast) => toSlack(ast) },
  cm: { label: 'CommonMark', run: (ast, o) => toMd(ast, 'cm', o) },
  txt: { label: 'Plain text', run: (ast) => toPlain(ast) },
  html: { label: 'HTML fragment', run: (ast) => blocksToHtml(ast, { nomm: 1 }) },
  document: {
    label: 'Complete HTML page',
    run: (ast, o) => toHtmlDocument(ast, { theme: o.theme, title: o.title, forPrint: o.forPrint }),
  },
};

/** What went wrong, in a form a caller can switch on (`error.code`) without parsing messages. */
export class ConversionError extends Error {
  /** @param {'INVALID_INPUT'|'INPUT_TOO_LARGE'|'INPUT_TOO_COMPLEX'|'UNKNOWN_FORMAT'|'UNKNOWN_THEME'} code */
  constructor(code, message) {
    super(message);
    this.name = 'ConversionError';
    this.code = code;
  }
}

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
  if (options.theme !== undefined && !THEMES.some((theme) => theme.id === options.theme)) {
    const valid = THEMES.map((theme) => theme.id).join(', ');
    throw new ConversionError('UNKNOWN_THEME', `unknown theme "${options.theme}" (use ${valid})`);
  }
}

/**
 * Convert Markdown to one output format.
 * @param {string} markdown the source text (any of the supported flavors; they are all read at once)
 * @param {string} to a format id from formats(): gfm, reddit, discord, slack, cm, txt, html, document
 * @param {object} [options]
 * @param {boolean} [options.strict] Reddit only: indent code blocks by 4 spaces (old Reddit)
 * @param {string} [options.theme] `document` only: a theme id from themes() (default 'github')
 * @param {string} [options.title] `document` only: the page title (default: the first heading)
 * @param {boolean} [options.forPrint] `document` only: no script; spoilers and folds are shown
 * @param {number} [options.maxLength] longest accepted input in characters (default 200,000)
 * @param {(warning: Warning) => void} [options.onWarning] called once for each unsafe tag or attribute that is hidden
 * @returns {string}
 * @throws {ConversionError}
 */
export function convert(markdown, to, options = {}) {
  return convertDetailed(markdown, to, options).output;
}

/**
 * Like convert(), and also says what was left out. Unsafe HTML (script, iframe, `on*` handlers,
 * `javascript:` addresses...) is never deleted from your text, but it is hidden from every output;
 * each hidden tag or attribute is one warning.
 * @param {string} markdown
 * @param {string} to
 * @param {object} [options] same as convert()
 * @returns {{output: string, warnings: Warning[]}}
 * @throws {ConversionError}
 */
export function convertDetailed(markdown, to, options = {}) {
  if (!Object.hasOwn(OUTPUTS, to)) {
    const valid = Object.keys(OUTPUTS).join(', ');
    throw new ConversionError('UNKNOWN_FORMAT', `unknown format "${to}" (use ${valid})`);
  }
  checkOptions(options);
  const text = readInput(markdown, options);
  return guarded(() => {
    const ast = parse(text);
    const warnings = reportWarnings(ast, options);
    return { output: OUTPUTS[to].run(ast, options), warnings };
  });
}

/** Collect the document's warnings and hand each to `options.onWarning`, if given. */
function reportWarnings(ast, options) {
  const warnings = collectWarnings(ast);
  if (typeof options.onWarning === 'function')
    warnings.forEach((warning) => options.onWarning(warning));
  return warnings;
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
  for (const id of wanted) {
    if (!Object.hasOwn(OUTPUTS, id)) {
      const valid = Object.keys(OUTPUTS).join(', ');
      throw new ConversionError('UNKNOWN_FORMAT', `unknown format "${id}" (use ${valid})`);
    }
  }
  checkOptions(options);
  const text = readInput(markdown, options);
  return guarded(() => {
    const ast = parse(text);
    reportWarnings(ast, options); // once for the document, not once per format
    return Object.fromEntries(wanted.map((id) => [id, OUTPUTS[id].run(ast, options)]));
  });
}

/**
 * What would not survive intact: for each chat or Markdown flavor, the features the text uses that
 * the flavor has to change (`adapted`) or cannot show at all (`lost`), worst first, and the
 * `warnings` for unsafe HTML that every output hides.
 * @param {string} markdown
 * @param {{maxLength?: number}} [options]
 * @returns {{flavors: Record<'gfm'|'reddit'|'discord'|'slack'|'cm', {id: string, label: string, level: 'adapted'|'lost', count: number, fallback: string}[]>, warnings: Warning[]}}
 * @throws {ConversionError}
 */
export function analyze(markdown, options = {}) {
  const text = readInput(markdown, options);
  return guarded(() => {
    const ast = parse(text);
    return { flavors: analyzeCompatibility(ast), warnings: collectWarnings(ast) };
  });
}

/** The flavors analyze() reports on. */
export const flavors = () => [...FLAVORS];
