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
 *                link or mention. Slack has no backslash escape, so an escaped `\*` is just `*`.
 *
 * What each missing feature becomes is described in compilers/compatibility.js.
 */

import { ALERT } from './alerts.js';
import { alignedGrid, blockquote, DIVIDER_LINE } from './markdown.js';
import { inlineToPlain } from './plain.js';
import { blocksOf } from './ast.js';
import { visibility, htmlTreeToText } from './html-nodes.js';

/** Slack reads & < > as control characters, so text must carry them as entities. */
const escapeSlack = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * An address safe to put inside <...>. The characters that would end the link or split it from
 * its label are percent-encoded; a plain & is left alone because Slack accepts it in addresses.
 */
const slackUrl = (url) => url.replace(/[<>|\s]/g, (character) => encodeURIComponent(character));

/** `<url|label>`, or just `<url>` when there is no label or the label already is the address. */
const slackLink = (url, label) =>
  label && label !== url ? `<${slackUrl(url)}|${escapeSlack(label)}>` : `<${slackUrl(url)}>`;

/**
 * Compile inline nodes.
 * @param {object[]} nodes
 * @param {boolean} [insideBold] already inside a bold run (a heading), so nested bold adds no
 *   markers: `**x**` inside `*...*` would end the run early.
 */
function inlineToSlack(nodes, insideBold = false) {
  const bold = (text) => (insideBold ? text : `*${text}*`);
  return nodes
    .map((node) => {
      const children = node.c ? inlineToSlack(node.c, insideBold || node.t === 'strong') : '';
      switch (node.t) {
        case 'raw':
          return node.v;
        case 'text':
          return escapeSlack(node.v);
        case 'br':
          return '\n';
        case 'code':
          return '`' + escapeSlack(node.v) + '`';
        case 'strong':
          return bold(children);
        case 'em':
          return `_${children}_`;
        case 'del':
          return `~${children}~`;
        case 'spoiler':
          // Slack has no spoilers, so the text is shown openly with a label.
          return bold('Spoiler:') + ' ' + children;
        case 'link':
          // The label is plain text: Slack does not draw formatting inside a link label.
          return node.unsafe ? children : slackLink(node.url, inlineToPlain(node.c));
        case 'img':
          if (node.unsafe) return escapeSlack(node.alt);
          return slackLink(node.url, node.alt);
        case 'auto':
          if (node.kind === 'email') return slackLink('mailto:' + node.url, node.url);
          if (node.kind === 'url') return slackLink(node.url);
          return slackLink(
            `https://www.reddit.com/${node.kind}/${node.name}`,
            (node.slash ? '/' : '') + node.kind + '/' + node.name
          );
        case 'comment':
          return '';
        case 'el': {
          // Slack ignores HTML: the tag goes, its words stay (unsafe code tags go with their contents).
          const mode = visibility(node);
          if (mode === 'drop') return '';
          return node.v && node.n === 'br' ? '\n' : children;
        }
        default:
          // sup, sub: the words stay, the raising and lowering is lost.
          return children;
      }
    })
    .join('');
}

function listToSlack(node) {
  const items = node.c.map((item, index) => {
    const marker = node.ordered ? node.start + index + '.' : '•';
    const checkbox = item.task === null ? '' : item.task ? '☑ ' : '☐ ';
    const [first, ...rest] = blocksToSlack(item.c, !node.loose).split('\n');
    return [
      marker + ' ' + checkbox + first,
      // Four spaces, because Slack's font is proportional and two would barely show.
      ...rest.map((line) => (line ? '    ' + line : line)),
    ].join('\n');
  });
  return items.join(node.loose ? '\n\n' : '\n');
}

/** Slack has no tables, so draw one as an aligned grid inside a code block. */
function tableToSlack(node) {
  const rows = [node.head, ...node.rows].map((row) =>
    row.map((cell) => inlineToPlain(cell).replace(/\s+/g, ' '))
  );
  // Escape after aligning: Slack shows &lt; as <, so the widths must be measured on the real text.
  return escapeSlack(alignedGrid(rows));
}

/** Compile a list of blocks. `tight` joins them with one newline instead of a blank line. */
function blocksToSlack(blocks, tight) {
  return blocks
    .map((node) => {
      switch (node.t) {
        case 'raw':
          return node.v;
        case 'p':
          return inlineToSlack(node.c);
        case 'h':
          // Trimmed because Slack does not bold text that has a space inside the markers, and a
          // removed HTML tag can leave one behind.
          return `*${inlineToSlack(node.c, true).trim()}*`;
        case 'hr':
          return DIVIDER_LINE;
        case 'code':
          // Slack shows a language name as text inside the block, so it is dropped.
          return '```\n' + escapeSlack(node.v) + '\n```';
        case 'quote':
          return blockquote(blocksToSlack(node.c));
        case 'alert': {
          const body = blocksToSlack(node.c);
          return blockquote(`*${ALERT[node.k][0]}*` + (body ? '\n' + body : ''));
        }
        case 'details':
          return blockquote(`*${inlineToSlack(node.sum, true)}*\n${blocksToSlack(node.c)}`);
        case 'table':
          return tableToSlack(node);
        case 'list':
          return listToSlack(node);
        case 'htmlblock':
          return escapeSlack(htmlTreeToText(node.c));
      }
      return '';
    })
    .filter((text, index) => text !== '' || !['htmlblock', 'def'].includes(blocks[index].t))
    .join(tight ? '\n' : '\n\n');
}

/**
 * Compile an AST to Slack mrkdwn.
 * @param {object|object[]} ast a `doc` node (from parse) or an array of blocks
 * @returns {string}
 */
export const toSlack = (ast) => blocksToSlack(blocksOf(ast), false) + '\n';
