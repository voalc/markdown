/**
 * Slack compiler: AST -> Slack "mrkdwn", the text format of Slack's API, incoming webhooks, bots
 * and Block Kit. (Slack's own message box does not read `<url|text>` links, so for pasting there
 * use "Copy as rich text" instead.)
 *
 * mrkdwn is not Markdown with a few changes, so it has its own compiler instead of a dialect:
 *
 *   bold         *x*              (Markdown: **x**)
 *   italic       _x_              (Markdown: *x*)
 *   strike       ~x~              (Markdown: ~~x~~)
 *   link         <url|text>       (Markdown: [text](url))
 *   headings     none, so a heading becomes a bold line
 *   lists        "• item" and "1. item" typed out; there is no list syntax
 *   code         `x` and ``` fences, with no language name
 *   tables, spoilers, sub/superscript, HTML, dividers: none
 *   & < >        must be written &amp; &lt; &gt; everywhere, because Slack reads < as the start of a
 *                link or mention. Slack has no backslash escape, so an escaped `\*` is written with zero-width
 *                spaces around it, which keep it from formatting anything.
 *
 * What each missing feature becomes is described in compilers/compatibility.js.
 */

import { blockquote } from './markdown.js';
import { toChat } from './chat.js';

/** Slack reads & < > as control characters, so text must carry them as entities. */
const escapeSlack = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The characters that would end the link or split it from its label are percent-encoded. */
const slackUrl = (url) => url.replace(/[<>|\s]/g, (character) => encodeURIComponent(character));

const STYLE = {
  guard: true, // no backslash escape here
  text: escapeSlack,
  code: (v) => '`' + escapeSlack(v) + '`',
  // Slack shows a language name as text inside the block, so it is dropped.
  fence: (v) => '```\n' + escapeSlack(v) + '\n```',
  bold: (x) => `*${x}*`,
  italic: (x) => `_${x}_`,
  strike: (x) => `~${x}~`,
  // No spoilers, so the text is shown openly with a label.
  spoiler: (x, bold) => bold('Spoiler:') + ' ' + x,
  /** `<url|label>`, or just `<url>` when there is no label or it is the address. */
  link: (url, label) =>
    label && label !== url ? `<${slackUrl(url)}|${escapeSlack(label)}>` : `<${slackUrl(url)}>`,
  // Slack can only open web addresses, so a data: or relative picture keeps its description.
  image: (url, alt) => (/^https?:\/\//i.test(url) ? STYLE.link(url, alt) : escapeSlack(alt)),
  quote: blockquote,
  bullet: '•',
  number: (n) => `${n}.`,
};

/**
 * Compile an AST to Slack mrkdwn.
 * @param {object|object[]} ast a `doc` node (from parse) or an array of blocks
 * @param {{tables?: 'grid'|'list'}} [options]
 * @returns {string}
 */
export const toSlack = (ast, options) => toChat(ast, STYLE, options);
