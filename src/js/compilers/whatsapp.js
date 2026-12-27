/**
 * AST -> WhatsApp formatting: *bold*, _italic_, ~strike~, `code`, ``` blocks, "- " and "1. "
 * lists and "> " quotes. There are no headings, named links, tables or spoilers.
 */
import { blockquote } from './markdown.js';
import { toChat } from './chat.js';

const STYLE = {
  guard: true, // no backslash escape here
  text: (v) => v,
  code: (v) => '`' + v + '`',
  fence: (v) => '```\n' + v + '\n```',
  bold: (x) => `*${x}*`,
  italic: (x) => `_${x}_`,
  strike: (x) => `~${x}~`,
  spoiler: (x, bold) => bold('Spoiler:') + ' ' + x,
  link: (url, label) => (label && label !== url ? `${label} (${url})` : url),
  quote: blockquote,
  bullet: '-',
  number: (n) => `${n}.`,
};

/** @param {object|object[]} ast @param {{tables?: 'grid'|'list'}} [options] @returns {string} */
export const toWhatsApp = (ast, options) => toChat(ast, STYLE, options);
