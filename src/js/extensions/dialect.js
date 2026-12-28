/**
 * How a JSON extension says what each output format writes, and the formats it defines itself.
 * Everything here is data checked against a short list, so a manifest still cannot write HTML:
 * markers may not contain "<", and the only tags are the ones declarative.js allows.
 */
import { ConversionError } from './errors.js';
import { readJson } from './json-output.js';

export const invalid = (message) => new ConversionError('INVALID_EXTENSION', message);

export const NAME = /^[a-z][a-z0-9-]{0,29}$/;
const FLAVORS = ['gfm', 'reddit', 'discord', 'slack', 'whatsapp', 'telegram', 'jira', 'cm', 'txt'];
/** Flavors that draw inline HTML tags. */
const HTML_FLAVORS = ['gfm', 'cm'];
// `github` is GFM with less HTML (compilers/github.js): rules are written for `gfm`.
const RESERVED = [...FLAVORS, 'github', 'html', 'document', 'ast'];
/** Built-in syntax a new dialect may write its own way, and the node type behind each. */
const STYLES = 'strong em del sup sub spoiler heading link quote'.split(' ');
const TYPES = { heading: 'h' };

/** `{open, close}` around a node's text. No "<" or line breaks, and no way to start a link. */
function checkMarkers(value, where) {
  const ok = (text) => typeof text === 'string' && /^[^<\r\n]{0,40}$/.test(text);
  if (!ok(value?.open) || !ok(value?.close) || /\]\(|script:/i.test(value.open + value.close))
    throw invalid(`${where}: open and close are short text without "<", "](" or line breaks`);
}

/** Check the manifest's `dialects` list. */
export function readDialects(list = []) {
  if (!Array.isArray(list) || list.length > 5) throw invalid('dialects is a list of up to 5');
  const seen = new Set();
  return list.map(({ name, label, base, styles = {}, json } = {}) => {
    if (!NAME.test(name ?? '') || RESERVED.includes(name) || seen.has(name))
      throw invalid('every dialect needs its own short lower-case name, not a built-in one');
    seen.add(name);
    if (!FLAVORS.includes(base)) throw invalid(`"${name}": base must be one of ${FLAVORS}`);
    for (const [key, value] of Object.entries(styles)) {
      if (!STYLES.includes(key)) throw invalid(`"${name}": styles can hold ${STYLES}`);
      checkMarkers(value, `"${name}" ${key}`);
    }
    return {
      name,
      label: String(label || name).slice(0, 30),
      base,
      ...(json !== undefined && { json: readJson(json, name) }),
      styles: new Map(Object.entries(styles).map(([key, v]) => [TYPES[key] ?? key, v])),
    };
  });
}

/**
 * A rule's `as` map turned into renderers and compatibility notes.
 * @param {object} rule
 * @param {boolean} block
 * @param {object[]} dialects the manifest's own dialects
 */
export function ruleOutput(rule, block, dialects) {
  const { tag, name, open, close, as = {} } = rule;
  const targets = [...FLAVORS, ...dialects.map((dialect) => dialect.name)];
  for (const [target, value] of Object.entries(as)) {
    const where = `"${name}" as.${target}`;
    if (!targets.includes(target)) throw invalid(`${where}: unknown format`);
    if (value === 'tag' && !HTML_FLAVORS.includes(target)) {
      const base = dialects.find((dialect) => dialect.name === target)?.base;
      if (!HTML_FLAVORS.includes(base)) throw invalid(`${where}: this format cannot show HTML`);
    } else if (value === 'quote' && !block) throw invalid(`${where}: "quote" is for blocks`);
    else if (!['keep', 'text', 'tag', 'quote'].includes(value)) checkMarkers(value, where);
  }

  const source = block
    ? (node) => node.raw
    : (node, { children }) => `${open}${children()}${close}`;
  const words = (node, { children }) => children();
  const writer = (value) => {
    if (value === 'keep') return source;
    if (value === 'text') return words;
    if (value === 'tag') return (node, { children }) => `<${tag}>${children()}</${tag}>`;
    if (value === 'quote')
      return (node, { children }) => children().replace(/^/gm, '> ').replace(/ +$/gm, '');
    return (node, { children }) => `${value.open}${children()}${value.close}`;
  };
  const render = {
    html: (node, { children }) => `<${tag} class="x-${name}">${children()}</${tag}>`,
  };
  const fallbacks = {};
  for (const target of targets) {
    // Without `as`, GitHub keeps the source (so the text survives a round trip), others the words.
    const value = as[target] ?? (target === 'gfm' ? 'keep' : null);
    if (value) render[target] = writer(value);
    else if (FLAVORS.includes(target)) render[target] = words;
    if (!FLAVORS.includes(target) || value === 'tag') continue;
    const signs = block ? 'its ::: lines' : `its ${open} signs`;
    if (value === 'keep') fallbacks[target] = lost(`shown as written, with ${signs}`);
    else if (!value || value === 'text') fallbacks[target] = lost('plain text');
    else if (value === 'quote') fallbacks[target] = adapted('becomes a quote');
    else fallbacks[target] = adapted(`written as ${value.open}text${value.close}`);
  }
  delete fallbacks.txt; // plain text is not one of the flavors analyze() reports on
  return { render, fallbacks };
}

const lost = (fallback) => ({ level: 'lost', fallback });
const adapted = (fallback) => ({ level: 'adapted', fallback });
