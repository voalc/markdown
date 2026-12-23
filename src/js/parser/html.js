/**
 * HTML reading for the Markdown parser: one tag at a time (`readTag`) and a whole HTML fragment as
 * a tree (`parseHtmlNodes`). No DOM, so it runs in Node and in workers.
 *
 * What the tree keeps, so that writing GitHub Markdown back reproduces the source exactly:
 *   el      { t:'el', n, a, o, tl, v?, x?, c?, unsafe?, line }
 *           n = lower-case name; a = attributes in source order, each { n, v, q, r, u? }
 *           (v = value or null, q = quote used, r = the text as written incl. the whitespace
 *           before it, u = why it is unsafe); o = the opening tag exactly as written; tl = what
 *           follows the last attribute (">" or " />"); v:1 = void tag; x = the closing tag as
 *           written; c = children (absent on void and unclosed tags)
 *   htext   { t:'htext', v }   text between tags, as written (entities are NOT decoded)
 *   comment { t:'comment', raw }
 * Unsafe tags and attributes are labelled by utils/html-policy.js, never removed.
 *
 * Limits keep hostile input linear: a tag longer than MAX_TAG_LENGTH is plain text, and nesting
 * deeper than MAX_DEPTH stops opening new containers.
 */

import { isProhibitedTag, unsafeAttributeReason } from '../utils/html-policy.js';

export const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

/** Content of these is not markup, so it runs to the matching close tag. */
const RAW_TEXT_TAGS = new Set(['script', 'style']);

const MAX_TAG_LENGTH = 4000;
export const MAX_DEPTH = 100;

const SPACE = /\s/;
const NAME_CHAR = /[A-Za-z0-9:-]/;
const ATTRIBUTE_NAME_STOP = /[\s"'<>\/=]/;
const UNQUOTED_STOP = /[\s"'=<>`]/;

/**
 * Read the tag that starts at `text[start]` (which must be "<"). Quotes are respected, so a ">"
 * inside an attribute value does not end the tag, and a tag may span lines.
 * @returns {{raw:string, rawName:string, name:string, close:boolean, attrs:object[], selfClosing:boolean, tail:string, end:number}|null} null when this is not a complete tag
 */
export function readTag(text, start) {
  const limit = Math.min(text.length, start + MAX_TAG_LENGTH);
  let i = start + 1;
  const close = text[i] === '/';
  if (close) i++;
  const nameStart = i;
  if (!/[A-Za-z]/.test(text[i] || '')) return null;
  while (i < limit && NAME_CHAR.test(text[i])) i++;
  const rawName = text.slice(nameStart, i);
  const tag = { rawName, name: rawName.toLowerCase(), close, attrs: [], selfClosing: false };

  if (close) {
    while (i < limit && SPACE.test(text[i])) i++;
    if (text[i] !== '>') return null;
    return { ...tag, raw: text.slice(start, i + 1), tail: '>', end: i + 1 };
  }

  let attrEnd = i;
  for (;;) {
    const gapStart = i;
    while (i < limit && SPACE.test(text[i])) i++;
    if (i >= limit) return null;
    if (text[i] === '>') {
      i++;
      break;
    }
    if (text[i] === '/' && text[i + 1] === '>') {
      tag.selfClosing = true;
      i += 2;
      break;
    }
    if (i === gapStart) return null; // attributes need whitespace before them
    const nameBegin = i;
    while (i < limit && !ATTRIBUTE_NAME_STOP.test(text[i])) i++;
    if (i === nameBegin) return null;
    const attribute = { n: text.slice(nameBegin, i), v: null, q: '', r: '' };
    let j = i;
    while (j < limit && SPACE.test(text[j])) j++;
    if (text[j] === '=') {
      j++;
      while (j < limit && SPACE.test(text[j])) j++;
      const quote = text[j];
      if (quote === '"' || quote === "'") {
        const closeQuote = text.indexOf(quote, j + 1);
        if (closeQuote < 0 || closeQuote >= limit) return null;
        attribute.v = text.slice(j + 1, closeQuote);
        attribute.q = quote;
        i = closeQuote + 1;
      } else {
        const valueStart = j;
        while (j < limit && !UNQUOTED_STOP.test(text[j])) j++;
        if (j === valueStart) return null;
        attribute.v = text.slice(valueStart, j);
        i = j;
      }
    }
    attribute.r = text.slice(gapStart, i);
    attrEnd = i;
    tag.attrs.push(attribute);
  }
  return { ...tag, raw: text.slice(start, i), tail: text.slice(attrEnd, i), end: i };
}

/** Attribute list for an `el` node: the tag's attributes, each labelled when unsafe. */
export function labelAttributes(tag) {
  return tag.attrs.map((attribute) => {
    const reason = unsafeAttributeReason(tag.name, attribute.n, attribute.v);
    return reason ? { ...attribute, u: reason } : attribute;
  });
}

/** An `el` node for one tag (open, or a stray closing tag). */
export function elementFromTag(tag, line) {
  const node = { t: 'el', n: tag.name, a: labelAttributes(tag), o: tag.raw, tl: tag.tail, line };
  if (tag.close) node.close = 1;
  else if (VOID_TAGS.has(tag.name) || tag.selfClosing) node.v = 1;
  if (isProhibitedTag(tag.name)) node.unsafe = 1;
  return node;
}

/** Parse an HTML fragment (a whole HTML block) into `el`, `htext` and `comment` nodes. */
export function parseHtmlNodes(text, baseLine = 0) {
  const root = [];
  const stack = [];
  const sink = () => (stack.length ? stack[stack.length - 1].c : root);

  let lineAtMark = baseLine;
  let mark = 0;
  const lineAt = (position) => {
    for (let k = mark; k < position; k++) if (text[k] === '\n') lineAtMark++;
    mark = position;
    return lineAtMark;
  };

  const unclosedRawText = new Set(); // names of script/style tags that have no closing tag at all
  let i = 0;
  let textStart = 0;
  const flushText = (until) => {
    if (until > textStart) sink().push({ t: 'htext', v: text.slice(textStart, until) });
  };

  while (i < text.length) {
    const open = text.indexOf('<', i);
    if (open < 0) break;
    if (text.startsWith('<!--', open)) {
      flushText(open);
      const endIndex = text.indexOf('-->', open + 4);
      const end = endIndex < 0 ? text.length : endIndex + 3;
      sink().push({ t: 'comment', raw: text.slice(open, end) });
      i = textStart = end;
      continue;
    }
    const tag = readTag(text, open);
    if (!tag) {
      i = open + 1; // a lone "<" is just text
      continue;
    }
    flushText(open);
    const line = lineAt(open);
    i = textStart = tag.end;

    if (tag.close) {
      let found = -1;
      for (let k = stack.length - 1; k >= 0; k--) {
        if (stack[k].n === tag.name) {
          found = k;
          break;
        }
      }
      if (found >= 0) {
        stack[found].x = tag.raw;
        stack.length = found; // anything opened inside and never closed ends here too
      } else {
        sink().push(elementFromTag(tag, line));
      }
      continue;
    }

    const node = elementFromTag(tag, line);
    sink().push(node);
    if (node.v) continue;
    if (RAW_TEXT_TAGS.has(tag.name)) {
      // Looking for a closing tag that is not there would rescan the rest of the text each time.
      let hit = null;
      if (!unclosedRawText.has(tag.name)) {
        const closer = new RegExp('</' + tag.name + '\\s*>', 'ig');
        closer.lastIndex = tag.end;
        hit = closer.exec(text);
        if (!hit) unclosedRawText.add(tag.name);
      }
      const contentEnd = hit ? hit.index : text.length;
      node.c = contentEnd > tag.end ? [{ t: 'htext', v: text.slice(tag.end, contentEnd) }] : [];
      if (hit) node.x = hit[0];
      i = textStart = hit ? hit.index + hit[0].length : text.length;
      continue;
    }
    if (stack.length < MAX_DEPTH) {
      node.c = [];
      stack.push(node);
    }
  }
  flushText(text.length);
  return root;
}
