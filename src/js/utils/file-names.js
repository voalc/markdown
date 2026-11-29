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
 * A file name for a new document, taken from its first heading ("document.md" if it has none).
 * The parser finds the heading, so a "# comment" inside a code block is never mistaken for one.
 * @param {string} markdown
 * @returns {string}
 */
export function suggestFileName(markdown) {
  const heading = parse(markdown).find((block) => block.t === 'h');
  const words = heading ? slugify(toPlain([heading])) : '';
  const name = words.slice(0, MAX_NAME_LENGTH).replace(/-+$/, '');
  return (name || 'document') + '.md';
}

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
