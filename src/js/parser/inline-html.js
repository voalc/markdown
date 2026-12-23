/**
 * Inline HTML: `<kbd>Ctrl</kbd>`, `<span class="x">text</span>`, `<br>`, `<custom-tag>`.
 *
 * A tag with a matching closing tag in the same text becomes one `el` node whose children are the
 * Markdown between them, so `<span>**bold**</span>` keeps its bold. A tag without a partner stays
 * a childless `el` (and a stray closing tag an `el` with `close: 1`), written back as it came.
 * Tags inside code spans are never paired: code is never re-interpreted.
 *
 * Pairing is one linear pass per text (pairTags), so hostile input such as thousands of unclosed
 * tags stays fast, and nesting stops at MAX_NESTING levels.
 */

import { readTag, elementFromTag, VOID_TAGS } from './html.js';

const MAX_NESTING = 40;

/**
 * Pair every opening tag in `text` with its closing tag in ONE left-to-right pass, so a document
 * full of unclosed tags costs linear time (looking ahead from each tag would be quadratic).
 * Same-name tags pair like brackets: a closing tag ends the most recent opening tag of its name.
 * Code spans and comments are skipped, so tags inside them never pair.
 * @returns {Map<number, object>} index of an opening tag -> its closing tag (as read by readTag, plus `start`)
 */
function pairTags(text, skipCodeSpan) {
  const pairs = new Map();
  const open = new Map(); // tag name -> indexes of its still-unclosed opening tags
  const stops = /[<`]/g;
  let found;
  while ((found = stops.exec(text))) {
    const at = found.index;
    if (text[at] === '`') {
      stops.lastIndex = skipCodeSpan(text, at) + 1;
    } else if (text.startsWith('<!--', at)) {
      const end = text.indexOf('-->', at + 4);
      stops.lastIndex = end < 0 ? text.length : end + 3;
    } else {
      const tag = readTag(text, at);
      if (!tag) continue;
      stops.lastIndex = tag.end;
      if (tag.selfClosing || VOID_TAGS.has(tag.name)) continue;
      if (!tag.close) {
        if (!open.has(tag.name)) open.set(tag.name, []);
        open.get(tag.name).push(at);
      } else if (open.has(tag.name) && open.get(tag.name).length) {
        pairs.set(open.get(tag.name).pop(), { ...tag, start: at });
      }
    }
  }
  return pairs;
}

/**
 * @param {string} text
 * @param {number} i index of a "<"
 * @param {object} context inline context (carries the nesting depth)
 * @param {Function} parseInline the inline parser (passed in to avoid a circular import)
 * @param {Function} skipCodeSpan index of the last character of the code span starting at an index
 * @returns {{node: object, next: number}|null}
 */
export function tryHtmlTag(text, i, context, parseInline, skipCodeSpan) {
  const tag = readTag(text, i);
  if (!tag) return null;
  const node = elementFromTag(tag);
  delete node.line; // the walker that reports problems uses the enclosing block's line
  if (tag.close || node.v) return { node, next: tag.end };
  const depth = context.htmlDepth || 0;
  if (depth < MAX_NESTING) {
    // The pairing is worked out once per text and kept on the context (a nested text gets its own).
    if (!context.htmlPairs || context.htmlPairs.text !== text) {
      context.htmlPairs = { text, pairs: pairTags(text, skipCodeSpan) };
    }
    const closing = context.htmlPairs.pairs.get(i);
    if (closing) {
      const inner = text.slice(tag.end, closing.start);
      node.c = parseInline(inner, { ...context, htmlDepth: depth + 1 });
      node.x = closing.raw;
      return { node, next: closing.end };
    }
  }
  return { node, next: tag.end };
}
