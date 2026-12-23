/**
 * Small helpers for opening and saving files. They never touch the page, so they run in Node and
 * are unit tested directly; the browser side lives in ui/files.js.
 */

import { parse } from '../parser/block.js';
import { toPlain } from '../compilers/plain.js';

const MARKDOWN_EXTENSION = /\.(md|markdown|mdown)$/i;
const MAX_NAME_LENGTH = 60;

/** Lower-case words joined by dashes ("Hello, World!" -> "hello-world"). Letters of any language stay. */
const slugify = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');

/**
 * The text of a document's first heading ('' if it has none), used for page titles and file names.
 * Works on the AST, so a "# comment" inside a code block is never mistaken for a heading.
 * @param {object[]} ast
 * @returns {string}
 */
export function documentTitle(ast) {
  const blocks = Array.isArray(ast) ? ast : ast.c;
  const heading = blocks.find((block) => block.t === 'h');
  return heading ? toPlain([heading]).trim() : '';
}

/**
 * A file name for a new document, taken from its first heading ("document.md" if it has none).
 * @param {string} markdown
 * @returns {string}
 */
export function suggestFileName(markdown) {
  const words = slugify(documentTitle(parse(markdown)));
  const name = words.slice(0, MAX_NAME_LENGTH).replace(/-+$/, '');
  return (name || 'document') + '.md';
}

/**
 * The same file name with a different extension ("notes.md", ".html" -> "notes.html").
 * @param {string} fileName
 * @param {string} extension including the dot
 * @returns {string}
 */
export const withExtension = (fileName, extension) =>
  fileName.replace(/\.[^./\\]+$/, '') + extension;

/**
 * The name to save an opened file under: .md, .markdown and .mdown are kept, anything else
 * ("notes.txt", "notes") becomes .md.
 * @param {string} fileName
 * @returns {string}
 */
export function toMarkdownFileName(fileName) {
  if (MARKDOWN_EXTENSION.test(fileName)) return fileName;
  return fileName.replace(/\.txt$/i, '') + '.md';
}

/** Some editors start text files with an invisible byte-order mark; it is not part of the text. */
export const stripByteOrderMark = (text) => text.replace(/^﻿/, '');

/** True when the text holds NUL characters, which real text files never do (an image, a zip...). */
export const looksBinary = (text) => text.includes('\u0000');

/** Text files conventionally end with a newline. */
export const withTrailingNewline = (text) => (text.endsWith('\n') ? text : text + '\n');
