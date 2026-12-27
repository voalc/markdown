/**
 * AST -> Telegram Bot API MarkdownV2 (send it with parse_mode "MarkdownV2"). Every reserved
 * character in ordinary text must be escaped, or the API rejects the whole message.
 */
import { toChat } from './chat.js';

const escape = (v) => v.replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, '\\$&');
/** Inside code only the backtick and the backslash are special. */
const escapeCode = (v) => v.replace(/[`\\]/g, '\\$&');
const escapeUrl = (v) => v.replace(/[)\\]/g, '\\$&');

const STYLE = {
  text: escape,
  code: (v) => '`' + escapeCode(v) + '`',
  fence: (v, lang = '') => '```' + lang.replace(/[^\w+-]/g, '') + '\n' + escapeCode(v) + '\n```',
  bold: (x) => `*${x}*`,
  italic: (x) => `_${x}_`,
  strike: (x) => `~${x}~`,
  spoiler: (x) => `||${x}||`,
  link: (url, label) =>
    label && label !== url ? `[${escape(label)}](${escapeUrl(url)})` : escape(url),
  // One level only: MarkdownV2 has no quote inside a quote.
  quote: (text) =>
    text
      .split('\n')
      .map((line) => '>' + line.replace(/^>/, ''))
      .join('\n'),
  bullet: '•',
  number: (n) => `${n}\\.`,
};

/** @param {object|object[]} ast @param {{tables?: 'grid'|'list'}} [options] @returns {string} */
export const toTelegram = (ast, options) => toChat(ast, STYLE, options);
