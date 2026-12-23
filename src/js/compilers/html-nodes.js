/**
 * What the compilers share about HTML elements (`el`, `htext`, `comment` nodes; see parser/html.js).
 *
 * The rule for unsafe things (utils/html-policy.js): they stay in the AST, labelled, and every
 * compiler leaves them out of its output unless `options.allowUnsafe` is set (only an extension,
 * such as the library's `rawHtml`, may set it; the website never does).
 *   - an unsafe TAG is filtered out; its content text is kept, except for code tags (script, style)
 *   - an unsafe ATTRIBUTE is left out of its tag
 */

import { hidesContent } from '../utils/html-policy.js';
import { decodeEntity } from '../utils/entities.js';

/** 'show' (normal), 'unwrap' (remove the tag, keep its content) or 'drop' (remove tag and content). */
export function visibility(node, options) {
  if (!node.unsafe || (options && options.allowUnsafe)) return 'show';
  return hidesContent(node.n) ? 'drop' : 'unwrap';
}

/** True when this node or anything inside it is labelled unsafe. */
export function hasUnsafe(value) {
  if (Array.isArray(value)) return value.some(hasUnsafe);
  if (!value || typeof value !== 'object') return false;
  if (value.unsafe || value.u) return true;
  return hasUnsafe(value.c) || hasUnsafe(value.a) || hasUnsafe(value.sum);
}

/**
 * An element's opening tag as written; when it has unsafe attributes and they are being filtered out,
 * the same tag without them (everything else keeps its spacing and quotes).
 */
export function openTagSource(node, options) {
  const attrs = node.a || [];
  if ((options && options.allowUnsafe) || !attrs.some((attribute) => attribute.u)) return node.o;
  const kept = attrs.filter((attribute) => !attribute.u).map((attribute) => attribute.r);
  return '<' + node.o.slice(1, 1 + node.n.length) + kept.join('') + (node.tl || '>');
}

/** Decode the entities in text that was kept as written (`htext`), for outputs that have no HTML. */
export const decodeText = (text) =>
  text.replace(/&(#[xX][0-9a-fA-F]+|#\d+|[A-Za-z][A-Za-z0-9]{1,31});/g, (entity) =>
    decodeEntity(entity)
  );

/** Escape text taken from HTML source: only a bare "&" and angle brackets, so written entities survive. */
export const escapeSource = (text) =>
  String(text)
    .replace(/&(?!#?[A-Za-z0-9]+;)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/** Same for an attribute value: also the double quote it is written inside. */
export const escapeAttributeSource = (text) => escapeSource(text).replace(/"/g, '&quot;');

/**
 * A tree of HTML nodes written back as HTML source, leaving out what is unsafe. Used when an
 * HTML block cannot be reproduced from its source lines because part of it is being filtered out.
 */
export function treeToSource(nodes, options) {
  return nodes
    .map((node) => {
      if (node.t === 'htext') return node.v;
      if (node.t === 'comment') return node.raw;
      if (node.t !== 'el') return '';
      const mode = visibility(node, options);
      const inner = node.c ? treeToSource(node.c, options) : '';
      if (mode === 'drop') return '';
      if (mode === 'unwrap') return inner;
      if (node.close || node.v) return openTagSource(node, options);
      return openTagSource(node, options) + inner + (node.x || '');
    })
    .join('');
}

const PARAGRAPH_BREAK_TAGS = new Set(
  'address article aside blockquote body center details dialog div dl fieldset figure footer form h1 h2 h3 h4 h5 h6 header hr main nav ol p pre section table ul'.split(
    ' '
  )
);
const LINE_BREAK_TAGS = new Set('br caption dd dt figcaption li summary tr'.split(' '));

/**
 * The words in a tree of HTML nodes, as plain text with line breaks where the layout would have
 * them. For outputs that cannot show HTML (Reddit, Discord, Slack, plain text): the tags are
 * removed and their text stays. Returns '' when nothing is left.
 */
export function htmlTreeToText(nodes, options) {
  let out = '';
  let pending = 0; // line breaks waiting for the next word
  const breakLines = (count) => {
    pending = Math.max(pending, count);
  };
  const emit = (text) => {
    const clean = pending ? text.replace(/^ +/, '') : text;
    if (!clean) return;
    if (pending && out) out = out.replace(/ +$/, '') + '\n'.repeat(pending);
    pending = 0;
    out += clean;
  };
  const walk = (list) => {
    for (const node of list) {
      if (node.t === 'htext') emit(decodeText(node.v).replace(/\s+/g, ' '));
      else if (node.t === 'el' && !node.close) {
        const mode = visibility(node, options);
        if (mode === 'drop') continue;
        const hidden = mode === 'unwrap';
        const paragraph = !hidden && PARAGRAPH_BREAK_TAGS.has(node.n);
        const line = !hidden && LINE_BREAK_TAGS.has(node.n);
        if (paragraph) breakLines(2);
        else if (line) breakLines(1);
        if (node.c) walk(node.c);
        if (paragraph) breakLines(2);
        else if (line && node.n !== 'br') breakLines(1);
      }
    }
  };
  walk(nodes);
  return out.trim();
}
