/**
 * Declarative extensions: plain JSON turned into an extension object. This is the only kind the
 * website downloads, so a manifest can describe new syntax but can never run code, see a draft,
 * or weaken the HTML policy: it has no way to say `allow`, choose an attribute or write HTML.
 *
 *   { "format": 1, "name": "inserts",
 *     "inline": [{ "name": "ins", "open": "++", "close": "++", "tag": "ins" }],
 *     "blocks": [{ "name": "note", "marker": "note", "tag": "aside" }] }
 *
 * A block is written `:::note`, its text, then `:::`. GitHub output keeps the source, HTML draws
 * the tag with class "x-<rule>" (prefixed so a document cannot borrow the site's own classes),
 * and every other format keeps the words.
 */
import { ConversionError } from './errors.js';

const INLINE_TAGS = 'mark ins del sub sup kbd samp var abbr small u s strong em span'.split(' ');
const BLOCK_TAGS = 'div aside section blockquote'.split(' ');
const NAME = /^[a-z][a-z0-9-]{0,29}$/;
/** Punctuation only; no backtick or backslash, which would reach into code spans and escapes. */
const DELIMITER = /^[!#$%&*+,./:;=?@^|~{}()<>[\]-]{2,4}$/;
const MAX_RULES = 20;
/** How far a block looks for its closing `:::`, so many unclosed openers stay fast. */
const MAX_BLOCK_LINES = 2000;

const invalid = (message) => new ConversionError('INVALID_EXTENSION', message);

function checkRule(rule, tags, seen) {
  if (!NAME.test(rule?.name ?? '') || seen.has(rule.name))
    throw invalid('every rule needs its own short lower-case name');
  seen.add(rule.name);
  if (!tags.includes(rule.tag)) throw invalid(`"${rule.name}": tag must be one of ${tags}`);
}

function inlineRule({ open, close }, type) {
  return {
    match(text, i, { parseInline, findClosingMarker }) {
      if (!text.startsWith(open, i) || /\s/.test(text[i + open.length] ?? ' ')) return null;
      const end = findClosingMarker(text, i + open.length, close);
      if (end <= i + open.length) return null;
      const inner = text.slice(i + open.length, end);
      return { node: { t: type, c: parseInline(inner) }, next: end + close.length };
    },
  };
}

function blockRule({ marker }, type) {
  return {
    match(lines, i, { parseInline }) {
      if (lines[i].trimEnd() !== `:::${marker}`) return null;
      const limit = Math.min(lines.length, i + MAX_BLOCK_LINES);
      let end = i + 1;
      while (end < limit && lines[end].trimEnd() !== ':::') end++;
      if (end === limit) return null;
      const body = lines.slice(i + 1, end);
      // Paragraphs of inline Markdown; block syntax inside is left as text.
      const c = body
        .join('\n')
        .split(/\n[ \t]*\n/)
        .filter((part) => part.trim())
        .map((part) => ({ t: 'p', c: parseInline(part.trim()) }));
      return { node: { t: type, c, raw: lines.slice(i, end + 1).join('\n') }, next: end + 1 };
    },
  };
}

/** One node type's output in every format. */
function renderers({ tag, name, open, close }, block) {
  const words = (node, { children }) => children();
  return {
    html: (node, { children }) => `<${tag} class="x-${name}">${children()}</${tag}>`,
    gfm: block ? (node) => node.raw : (node, { children }) => `${open}${children()}${close}`,
    reddit: words,
    discord: words,
    slack: words,
    cm: words,
    txt: words,
  };
}

function note(type, label, source) {
  const lost = { level: 'lost', fallback: 'plain text' };
  return {
    type,
    label,
    fallbacks: {
      gfm: { level: 'lost', fallback: `shown as written, with ${source}` },
      reddit: lost,
      discord: lost,
      slack: lost,
      cm: lost,
    },
  };
}

/**
 * @param {object} manifest parsed JSON (see the comment above)
 * @returns {object} an extension
 * @throws {ConversionError} INVALID_EXTENSION
 */
export function declarativeExtension(manifest) {
  const { format, name, inline = [], blocks = [] } = manifest ?? {};
  if (format !== 1) throw invalid('unsupported manifest format (expected 1)');
  if (!NAME.test(name ?? '')) throw invalid('the manifest needs a short lower-case name');
  if (!Array.isArray(inline) || !Array.isArray(blocks))
    throw invalid('inline and blocks must be arrays');
  if (!(inline.length + blocks.length) || inline.length + blocks.length > MAX_RULES)
    throw invalid(`a manifest holds 1 to ${MAX_RULES} rules`);

  const extension = { name: `declarative:${name}`, inline: [], block: [], render: {}, notes: [] };
  const seen = new Set();
  for (const rule of inline) {
    checkRule(rule, INLINE_TAGS, seen);
    if (!DELIMITER.test(rule.open ?? '') || !DELIMITER.test(rule.close ?? ''))
      throw invalid(`"${rule.name}": open and close are 2 to 4 punctuation characters`);
    const type = `${name}/${rule.name}`;
    extension.inline.push(inlineRule(rule, type));
    extension.render[type] = renderers(rule, false);
    extension.notes.push(note(type, rule.name, `its ${rule.open} signs`));
  }
  for (const rule of blocks) {
    checkRule(rule, BLOCK_TAGS, seen);
    if (!NAME.test(rule.marker ?? '')) throw invalid(`"${rule.name}": marker must be a word`);
    const type = `${name}/${rule.name}`;
    extension.block.push(blockRule(rule, type));
    extension.render[type] = renderers(rule, true);
    extension.notes.push(note(type, rule.name, 'its ::: lines'));
  }
  return extension;
}
