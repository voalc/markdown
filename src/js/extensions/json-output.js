/**
 * JSON output dialects: a manifest describes the shape as data and this module fills it in, so an
 * extension needs no code to produce Slack Block Kit, Discord embeds and the like.
 *
 *   "json": { "root": { "blocks": "{items}" }, "default": { ...template with "{text}" }, ... }
 *
 * Every top-level Markdown block becomes one item, from the template named after its kind or from
 * "default". "{text}" is the block in the dialect's base format, "{plain}" its words only.
 * With an "image" template, a paragraph holding only web pictures becomes one item per picture,
 * filled with "{url}" and "{alt}".
 * Values are placed into objects and then serialised, so they can never break the JSON.
 */
import { ConversionError } from './errors.js';

const KINDS = {
  h: 'heading',
  hr: 'divider',
  code: 'code',
  quote: 'quote',
  list: 'list',
  table: 'table',
};
// Slack's limits for an image block; a longer address stays a link in a text block.
const MAX_URL = 3000;
const MAX_ALT = 2000;
const LIMITS = { maxText: 3000, maxPlain: 150, maxItems: 50 };
const MAX_DEPTH = 8;

const invalid = (message) => new ConversionError('INVALID_EXTENSION', message);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function checkDepth(value, name, depth = 0) {
  if (depth > MAX_DEPTH) throw invalid(`"${name}": json templates are nested too deeply`);
  if (value && typeof value === 'object')
    Object.values(value).forEach((child) => checkDepth(child, name, depth + 1));
}

/** Check a dialect's `json` object and fill in the defaults. */
export function readJson(json, name) {
  if (!isObject(json) || !isObject(json.default) || !isObject(json.root))
    throw invalid(`"${name}": json needs "root" and "default" objects`);
  const allowed = ['root', 'default', 'image', ...Object.values(KINDS), ...Object.keys(LIMITS)];
  for (const [key, value] of Object.entries(json)) {
    if (!allowed.includes(key)) throw invalid(`"${name}": json can hold ${allowed.join(', ')}`);
    if (key in LIMITS) {
      const least = key === 'maxItems' ? 1 : 20;
      if (!Number.isInteger(value) || value < least)
        throw invalid(`"${name}": ${key} is a whole number, ${least} or more`);
    } else if (!isObject(value)) throw invalid(`"${name}": json.${key} must be an object`);
    checkDepth(value, name);
  }
  return { ...LIMITS, ...json };
}

/** A copy of the template with each string passed through `swap`. */
function fill(template, swap) {
  if (typeof template === 'string') return swap(template);
  if (Array.isArray(template)) return template.map((item) => fill(item, swap));
  if (!isObject(template)) return template;
  return Object.fromEntries(Object.entries(template).map(([k, v]) => [k, fill(v, swap)]));
}

const plainText = (node) => node.v ?? (node.c ?? node.sum ?? []).map(plainText).join('');

/** A platform fetches the picture itself, so only a public web address will do. */
const isWebPicture = (node) =>
  node.t === 'img' && !node.unsafe && /^https?:\/\//i.test(node.url) && node.url.length <= MAX_URL;

/** The pictures of a paragraph with nothing else in it, or an empty list. */
function picturesOf(node) {
  if (node.t !== 'p') return [];
  const rest = node.c.filter(
    (child) => child.t !== 'br' && !(child.t === 'text' && !child.v.trim())
  );
  return rest.every(isWebPicture) ? rest : [];
}

const imageItem = (template, { url, alt }) => {
  const values = { url, alt: (alt.trim() || 'Image').slice(0, MAX_ALT) };
  return fill(template, (s) => s.replace(/\{(url|alt)\}/g, (_, key) => values[key]));
};

/** Cut long text at line breaks, closing and reopening a code fence that gets cut. */
function split(text, limit) {
  const parts = [];
  const room = limit - 8; // space for the two added fences
  while (text.length > limit) {
    let cut = text.lastIndexOf('\n', room);
    if (cut < 4) cut = room;
    // Never cut an emoji in half.
    if (/[\uD800-\uDBFF]/.test(text[cut - 1])) cut--;
    let head = text.slice(0, cut);
    let tail = text.slice(cut).replace(/^\n/, '');
    if ((head.match(/```/g) ?? []).length % 2) {
      head += '\n```';
      tail = '```\n' + tail;
    }
    parts.push(head);
    text = tail;
  }
  return [...parts, text];
}

/**
 * @param {object[]} nodes the top-level blocks, ready for output
 * @param {object} json a checked `json` object
 * @param {(node: object) => string} write one block in the base format
 * @returns {string} the JSON document
 * @throws {ConversionError} when there are more items than the platform accepts
 */
export function writeJson(nodes, json, write, label = 'this format') {
  const items = nodes.flatMap((node) => {
    const pictures = json.image ? picturesOf(node) : [];
    if (pictures.length) return pictures.map((picture) => imageItem(json.image, picture));
    const kind = KINDS[node.t];
    const plain = plainText(node).trim();
    let template = (Object.hasOwn(json, kind) && json[kind]) || json.default;
    // A heading too long for its own template is written like any other block.
    if (JSON.stringify(template).includes('{plain}') && (!plain || plain.length > json.maxPlain))
      template = json.default;
    const source = JSON.stringify(template);
    const text = write(node);
    if (!text.trim() && node.t !== 'hr') return [];
    const parts = source.includes('{text}') ? split(text, json.maxText) : [text];
    return parts.map((part) =>
      fill(template, (s) =>
        s.replace(/\{(text|plain)\}/g, (_, key) => (key === 'text' ? part : plain))
      )
    );
  });
  if (items.length > json.maxItems)
    throw new ConversionError(
      'EXTENSION_FAILED',
      `Too long for ${label}: ${items.length} items, limit ${json.maxItems}. ` +
        'Convert one section at a time.'
    );
  const out = fill(json.root, (s) => (s === '{items}' ? items : s));
  return JSON.stringify(out, null, 2);
}
