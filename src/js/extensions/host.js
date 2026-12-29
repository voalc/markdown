/**
 * The extension host: checks extension objects, runs their hooks, and turns the nodes they add into
 * something every compiler understands. An extension is a plain object; every part is optional
 * except `name`:
 *
 *   preParse(text, ctx) -> text          change the source before it is parsed
 *   reads: true                          preParse reads the text as another syntax; one at a time
 *   block: [{ match, interrupts? }]      match(lines, i, helpers) -> { node, next } | null
 *   inline: [{ match }]                  match(text, i, helpers) -> { node, next } | null
 *   postParse(ast, ctx) -> ast|undefined change the finished tree
 *   render: { type: { html, gfm, ... } } render(node, helpers) -> string, per output format
 *   notes: [{ type, label, fallbacks }]  what analyze() says about the extension's nodes
 *   dialects: [{ name, label, base, styles }]  extra output formats (dialect.js)
 *   allow: { tags, attributes }          show these although the HTML policy filters them out
 *   allowUnsafe: true                    show everything the HTML policy filters out
 *
 * Parse rules run before the built-in block rules, and after escapes and code spans inline, so
 * code is never re-interpreted. Extensions are code the caller chose to run: nothing here
 * sandboxes them.
 */

import { ConversionError } from './errors.js';
import { writeJson } from './json-output.js';
import { toMd } from '../compilers/markdown.js';
import { toSlack } from '../compilers/slack.js';
import { toWhatsApp } from '../compilers/whatsapp.js';
import { toTelegram } from '../compilers/telegram.js';
import { toJira } from '../compilers/jira.js';
import { toPlain } from '../compilers/plain.js';
import { inlineToHtml, blocksToHtml, escapeHtml } from '../compilers/html.js';

/** Output formats a renderer can be written for (`document` uses `html`). */
export const TARGETS = [
  'gfm',
  'reddit',
  'discord',
  'slack',
  'whatsapp',
  'telegram',
  'jira',
  'cm',
  'txt',
  'html',
];

const CORE_TYPES = new Set(
  'doc p h hr code quote alert details table list item htmlblock def text htext br strong em del sup sub spoiler link img auto el comment raw'.split(
    ' '
  )
);
const BLOCK_TYPES = new Set('p h hr code quote alert details table list htmlblock def'.split(' '));

const invalid = (message) => new ConversionError('INVALID_EXTENSION', message);

/** Run one hook, reporting what it throws as a ConversionError that names the extension. */
function run(name, hook, work) {
  try {
    return work();
  } catch (error) {
    if (error instanceof ConversionError) throw error;
    // A stack overflow is about the document, and is reported as such by the caller.
    if (error instanceof RangeError && /call stack/i.test(error.message)) throw error;
    throw new ConversionError(
      'EXTENSION_FAILED',
      `extension "${name}" failed in ${hook}: ${error?.message ?? error}`,
      { cause: error }
    );
  }
}

/** A parse rule whose result is checked: a rule that does not move forward would loop for ever. */
function guardedRule(name, hook, rule) {
  if (typeof rule?.match !== 'function')
    throw invalid(`extension "${name}": ${hook} needs match()`);
  return {
    interrupts: Boolean(rule.interrupts),
    match: (source, i, helpers) =>
      run(name, hook, () => {
        const result = rule.match(source, i, helpers);
        if (!result) return null;
        const { node, next } = result;
        if (!(next > i) || !Number.isInteger(next) || typeof node?.t !== 'string')
          throw new Error('a match must return { node, next } with next greater than the start');
        return { node, next };
      }),
  };
}

/**
 * Check the extensions and gather what they add, in the order given.
 * @param {object[]} [extensions]
 */
export function compileExtensions(extensions = []) {
  if (!Array.isArray(extensions)) throw invalid('extensions must be an array');
  const host = {
    pre: [],
    post: [],
    block: [],
    inline: [],
    render: new Map(),
    notes: [],
    dialects: new Map(),
    tags: new Set(),
    attributes: new Set(),
    allowUnsafe: false,
  };
  const names = new Set();
  let reader; // the extension that reads the text as another syntax
  for (const extension of extensions) {
    const name = extension?.name;
    if (typeof name !== 'string' || !name) throw invalid('every extension needs a name');
    if (names.has(name)) continue; // the same extension given twice counts once
    names.add(name);
    if (extension.reads) {
      // Their rules contradict each other: *text* is bold in Slack and italic in Discord.
      if (reader) throw invalid(`"${reader}" and "${name}" both read the text; use only one`);
      reader = name;
    }
    for (const [key, list] of [
      ['preParse', host.pre],
      ['postParse', host.post],
    ]) {
      if (extension[key] === undefined) continue;
      if (typeof extension[key] !== 'function')
        throw invalid(`"${name}": ${key} must be a function`);
      list.push({ name, hook: extension[key] });
    }
    for (const key of ['block', 'inline']) {
      if (extension[key] !== undefined && !Array.isArray(extension[key]))
        throw invalid(`"${name}": ${key} must be an array of rules`);
      for (const rule of extension[key] ?? [])
        host[key].push(guardedRule(name, `${key} rule`, rule));
    }
    for (const dialect of extension.dialects ?? []) {
      if (host.dialects.has(dialect.name))
        throw invalid(`"${name}": dialect "${dialect.name}" is already taken`);
      host.dialects.set(dialect.name, dialect);
    }
    for (const [type, targets] of Object.entries(extension.render ?? {})) {
      if (CORE_TYPES.has(type)) throw invalid(`"${name}": "${type}" is a built-in node type`);
      if (host.render.has(type)) throw invalid(`"${name}": node type "${type}" is already taken`);
      for (const [target, render] of Object.entries(targets)) {
        const known =
          TARGETS.includes(target) || extension.dialects?.some((d) => d.name === target);
        if (!known || typeof render !== 'function')
          throw invalid(`"${name}": render.${type}.${target} is not a renderer for a known format`);
      }
      host.render.set(type, { name, targets });
    }
    host.notes.push(...(extension.notes ?? []));
    for (const tag of extension.allow?.tags ?? []) host.tags.add(tag.toLowerCase());
    for (const attr of extension.allow?.attributes ?? []) host.attributes.add(attr.toLowerCase());
    if (extension.allowUnsafe === true) host.allowUnsafe = true;
  }
  return host;
}

/** preParse, parse, postParse. */
export function parseWith(host, text, parse) {
  const ctx = {};
  for (const { name, hook } of host.pre)
    text = run(name, 'preParse', () => {
      const out = hook(text, ctx);
      if (out !== undefined && typeof out !== 'string') throw new Error('must return a string');
      return out ?? text;
    });
  let ast = parse(text, { block: host.block, inline: host.inline });
  for (const { name, hook } of host.post)
    ast = run(name, 'postParse', () => {
      const out = hook(ast, ctx) ?? ast;
      if (out?.t !== 'doc' || !Array.isArray(out.c)) throw new Error('must return a doc node');
      return out;
    });
  return ast;
}

/**
 * What extensions let through, listed like the other warnings: these items run or load external
 * code wherever the output is opened.
 */
export function keptWarnings(host, warnings) {
  return warnings.map((warning) => {
    const kept =
      host.allowUnsafe ||
      (warning.attr ? host.attributes.has(warning.attr.toLowerCase()) : host.tags.has(warning.tag));
    if (!kept) return warning;
    const what = warning.attr
      ? `The ${warning.attr} attribute on <${warning.tag}>`
      : `<${warning.tag}>`;
    return {
      ...warning,
      code: 'unsafe-kept',
      message: `${what} is kept in the output because an extension allows it. It can run or load external code: do not show this output to anyone unless you trust the source.`,
    };
  });
}

/** The formats with a compiler of their own; the rest are Markdown dialects. */
const WRITERS = {
  slack: toSlack,
  whatsapp: toWhatsApp,
  telegram: toTelegram,
  jira: toJira,
  txt: toPlain,
};

/** What a renderer gets: the format, escaping, and the node's children written in that format. */
function helpersFor(host, node, target, { tables } = {}) {
  return {
    target,
    escape: escapeHtml,
    /** The node's children in this output format. */
    children() {
      const children = node.c ?? [];
      const blocks = children.some((child) => BLOCK_TYPES.has(child.t));
      const wrapped = blocks ? children : [{ t: 'p', c: children }];
      const options = { allowUnsafe: host.allowUnsafe, tables };
      if (target === 'html') options.nomm = 1;
      if (target === 'html')
        return blocks ? blocksToHtml(children, options) : inlineToHtml(children, options);
      const write = Object.hasOwn(WRITERS, target) ? WRITERS[target] : null;
      const compiled = write ? write(wrapped, options) : toMd(wrapped, target, options);
      return compiled.replace(/\n+$/, '');
    },
  };
}

/** A built-in node written with a dialect's own markers. */
function styleNode(host, node, { base, styles }, options) {
  const { open, close } = styles.get(node.t);
  const { children } = helpersFor(host, node, base, options);
  const url = node.url ?? '';
  const fill = (text) => text.replace(/\{url\}/g, () => url);
  return [{ t: 'raw', v: fill(open) + children() + fill(close), line: node.line, gap: node.gap }];
}

/** One extension node as the compilers' `raw` node, or its children when it has no renderer. */
function renderNode(host, node, target, options) {
  const { name, targets } = host.render.get(node.t);
  const base = host.dialects.get(target)?.base ?? target;
  const render = targets[target] ?? targets[base];
  if (!render) return node.c ?? [];
  const helpers = helpersFor(host, node, base, options);
  const out = run(name, `render.${node.t}.${target}`, () => {
    const text = render(node, helpers);
    if (typeof text !== 'string') throw new Error('a renderer must return a string');
    return text;
  });
  return out ? [{ t: 'raw', v: out, line: node.line, gap: node.gap }] : [];
}

/** A copy of the tree ready for one output format. The parsed tree itself is not changed. */
export function lower(host, ast, target, options) {
  // The github format is GFM with less HTML, so extensions write for it as they do for GFM.
  if (target === 'github') target = 'gfm';
  const dialect = host.dialects.get(target);
  if (
    !dialect &&
    !host.render.size &&
    !host.allowUnsafe &&
    !host.tags.size &&
    !host.attributes.size
  )
    return ast;
  const walk = (value) => {
    if (Array.isArray(value))
      return value.flatMap((item) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return [walk(item)];
        const copy = walk(item);
        if (host.render.has(copy.t)) return renderNode(host, copy, target, options);
        // An unsafe link is left to the compiler, which hides its address.
        return dialect?.styles.has(copy.t) && !copy.unsafe
          ? styleNode(host, copy, dialect, options)
          : [copy];
      });
    if (!value || typeof value !== 'object') return value;
    const copy = {};
    for (const [key, child] of Object.entries(value)) copy[key] = walk(child);
    // Lifting the labels is what makes every compiler show the thing.
    if (copy.unsafe && (host.allowUnsafe || host.tags.has(copy.n))) delete copy.unsafe;
    if (copy.u && (host.allowUnsafe || host.attributes.has(copy.n?.toLowerCase()))) delete copy.u;
    return copy;
  };
  const tree = walk(ast);
  if (!dialect?.json) return tree;
  // The whole document becomes one raw node, which the base compiler writes unchanged.
  const write = (node) => helpersFor(host, { c: [node] }, dialect.base, options).children();
  return {
    ...tree,
    c: [{ t: 'raw', v: writeJson(tree.c, dialect.json, write, dialect.label), line: 0 }],
  };
}
