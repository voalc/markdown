/**
 * Writing the editor's HTML elements back as HTML (see compilers/html-editor.js for the markers).
 * Markdown cannot express a <div align="center"> or a <span style>, so they stay HTML.
 */

import { VOID_TAGS } from '../parser/html.js';

/** Elements whose inside must stay HTML: Markdown cannot be written between their parts. */
const HTML_ONLY = new Set(
  'table thead tbody tfoot tr ul ol dl picture video audio select pre textarea'.split(' ')
);
/** An unmarked one of these inside an HTML wrapper is Markdown, so the wrapper is written around it. */
const MARKDOWN_BLOCKS = 'p,div,h1,h2,h3,h4,h5,h6,ul,ol,pre,blockquote,table,details'
  .split(',')
  .map((tag) => tag + ':not([data-md-html])')
  .join(',');
/** Kept elements that sit on their own lines, on top of the importer's usual block tags. */
export const KEPT_BLOCK_TAGS = new Set(
  'address body caption dialog fieldset figcaption form legend nav option picture summary tbody td tfoot th thead tr video audio'.split(
    ' '
  )
);

export const isKept = (element) => element.hasAttribute('data-md-html');

const tagName = (element) => element.tagName.toLowerCase();

const escapeText = (text) =>
  text.replace(/[&<>\u00a0]/g, (ch) =>
    ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : '&nbsp;'
  );

/** The opening tag: every attribute except the editor's markers, plus the hidden ones. */
export function openTag(element) {
  const attributes = [...element.attributes]
    .filter((attribute) => !attribute.name.startsWith('data-md-'))
    .map(({ name, value }) =>
      value === ''
        ? ` ${name}`
        : ` ${name}="${value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`
    );
  const hidden = element.getAttribute('data-md-unsafe') || '';
  return '<' + tagName(element) + attributes.join('') + hidden + '>';
}

export const closeTag = (element) =>
  VOID_TAGS.has(tagName(element)) ? '' : `</${tagName(element)}>`;

/** A subtree as HTML source. */
function serialize(node) {
  if (node.nodeType === 3) return escapeText(node.nodeValue);
  if (node.nodeType === 8) return `<!--${node.nodeValue}-->`;
  if (node.nodeType !== 1) return '';
  if (node.hasAttribute('data-md-raw')) return node.getAttribute('data-md-raw');
  if (tagName(node) === 'template') return '';
  let inner = [...node.childNodes].map(serialize).join('');
  // A blank line would end the HTML block, so inside <pre> it is written as a character reference.
  if (tagName(node) === 'pre' && /\n[ \t]*\n/.test(inner)) inner = inner.replace(/\n/g, '&#10;');
  return openTag(node) + inner + closeTag(node);
}

/**
 * A kept block element as Markdown source.
 * @param {(element: Element) => string} blocksToMd converts Markdown content inside a wrapper
 */
export function keptBlock(element, blocksToMd) {
  if (!HTML_ONLY.has(tagName(element)) && element.querySelector(MARKDOWN_BLOCKS)) {
    return `${openTag(element)}\n\n${blocksToMd(element)}\n\n${closeTag(element)}`;
  }
  return serialize(element).replace(/\n[ \t]*(?=\n)/g, '');
}
