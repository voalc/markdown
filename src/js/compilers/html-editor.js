/**
 * Extra markers for the rich-text editor's HTML (`options.editor`), so that
 * importers/html-to-md.js can turn the editor's content back into Markdown without losing things.
 *
 *   data-md-html    the element was written as HTML, so it is written back as HTML
 *   data-md-unsafe  its hidden attributes, as written
 *   data-md-url     the hidden address of an unsafe Markdown link or image
 *   <template data-md-raw>    source that is never shown (comment, link definition, unsafe tag)
 *   <template data-md-break>  an HTML block starts here
 *
 * Hidden things are carried as attribute TEXT on an inert <template>, so the editor cannot run
 * or draw them. <template> is used because the HTML parser leaves it in place inside tables.
 */

import { toMd } from './markdown.js';
import { treeToSource, openTagSource } from './html-nodes.js';

const attributeText = (text) => String(text).replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);

export const BLOCK_START = '<template data-md-break></template>';

/**
 * Source that must come back but must not be shown.
 * @param {boolean} [block] it is a block of its own, not part of a line of text
 */
export const hiddenSource = (source, block) =>
  `<template data-md-raw="${attributeText(source)}"${block ? ' data-md-block' : ''}></template>`;

/** The unsafe attributes of an element as written, ready to add to its opening tag ('' if none). */
export function unsafeAttributeMarker(attrs) {
  const unsafe = (attrs || []).filter((attribute) => attribute.u).map((attribute) => attribute.r);
  return unsafe.length ? ` data-md-unsafe="${attributeText(unsafe.join(''))}"` : '';
}

/** The source of a whole element, unsafe parts included. */
function sourceOf(node) {
  const options = { allowUnsafe: true };
  // In an HTML block the children are HTML nodes; in a line of text they are Markdown nodes.
  if (node.v || !node.c || node.c.some((child) => child.t === 'htext'))
    return treeToSource([node], options);
  return toMd([{ t: 'p', c: [node] }], 'gfm', options).replace(/\n$/, '');
}

/**
 * A hidden (unsafe) element in the editor.
 * @param {'drop'|'unwrap'} mode see visibility() in html-nodes.js
 * @param {string} inner the already compiled content that stays visible ('unwrap' only)
 */
export function hiddenElement(node, mode, inner) {
  if (mode === 'drop') return hiddenSource(sourceOf(node));
  const open = openTagSource(node, { allowUnsafe: true });
  return hiddenSource(open) + inner + (node.x ? hiddenSource(node.x) : '');
}
