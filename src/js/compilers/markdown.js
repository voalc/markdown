/**
 * Markdown compilers: AST -> Markdown text for four dialects.
 *
 *   'gfm'    GitHub Flavored Markdown (keeps tables, task lists, alerts; uses <details>/<sup>)
 *   'reddit' Reddit Markdown (>!spoiler!<, ^(sup), 4-space code on old Reddit, no raw HTML)
 *   'cm'     Strict CommonMark (downgrades everything non-standard)
 *   'discord' Discord chat (||spoiler||, headings up to level 3, no tables, HTML or sub/superscript)
 *
 * All four share one walker; differences are small `dialect === ...` branches so a new
 * node type only has to be handled in one place.  Text nodes carry an `esc` flag
 * (a character the author escaped) so `\*` survives a round trip.
 */

import { ALERT } from './alerts.js';

/** Length of the longest run of backticks in `text` (0 if there are none). */
export const longestBacktickRun = (text) =>
  (text.match(/`+/g) || []).reduce((longest, run) => Math.max(longest, run.length), 0);

/** Inline code span. The fence is longer than any backtick run inside, so the code can't end it early. */
export const codeMd = (text) => {
  const run = longestBacktickRun(text);
  const fence = '`'.repeat(run ? run + 1 : 1);
  // A space keeps a leading or trailing backtick from merging with the fence.
  return fence + (/^`|`$/.test(text) ? ' ' + text + ' ' : text) + fence;
};

/** Discord and Slack have no horizontal rule (`---` would show as typed), so a line of box characters stands in. */
export const DIVIDER_LINE = '─'.repeat(12);

/** URLs containing spaces or parentheses must be wrapped in <...>. */
export const urlMd = (url) => (/[\s()]/.test(url) ? `<${url}>` : url);

/** Prefix every line with "> " (empty lines become a bare ">"). */
export const blockquote = (text) =>
  text
    .split('\n')
    .map((line) => (line ? '> ' + line : '>'))
    .join('\n');

const titleMd = (title) => (title ? ` "${title}"` : '');

/** Compile inline nodes (a paragraph's contents, a heading, a table cell...). */
function inlineToMd(nodes, dialect, options) {
  return nodes
    .map((node) => {
      const children = node.c ? inlineToMd(node.c, dialect, options) : '';
      switch (node.t) {
        case 'text':
          return node.esc ? '\\' + node.v : node.v;
        case 'br':
          // Discord shows every newline, so it needs no trailing spaces.
          return dialect === 'discord' ? '\n' : '  \n';
        case 'code':
          return codeMd(node.v);
        case 'strong':
          return `**${children}**`;
        case 'em':
          return `*${children}*`;
        case 'del':
          return dialect === 'cm' ? children : `~~${children}~~`;
        case 'sup':
          if (dialect === 'gfm') return `<sup>${children}</sup>`;
          return dialect === 'reddit' ? `^(${children})` : children;
        case 'sub':
          return dialect === 'gfm' ? `<sub>${children}</sub>` : children;
        case 'spoiler':
          if (dialect === 'gfm') return `<details><summary>Spoiler</summary>${children}</details>`;
          if (dialect === 'discord') return `||${children}||`;
          return dialect === 'reddit' ? `>!${children}!<` : `**Spoiler:** ${children}`;
        case 'link':
          // Discord has no link titles; text after the address would break the link.
          return `[${children}](${urlMd(node.url)}${dialect === 'discord' ? '' : titleMd(node.title)})`;
        case 'img':
          // Discord does not draw Markdown images; a bare address is previewed as a picture instead.
          if (dialect === 'discord') return node.url;
          return `![${node.alt}](${urlMd(node.url)}${titleMd(node.title)})`;
        case 'html':
          return dialect === 'reddit' || dialect === 'discord' ? '' : node.raw;
        case 'auto': {
          if (node.kind === 'url') return dialect === 'cm' ? `<${node.url}>` : node.url;
          const label = (node.slash ? '/' : '') + node.kind + '/' + node.name;
          return dialect === 'reddit'
            ? label
            : `[${label}](https://www.reddit.com/${node.kind}/${node.name})`;
        }
      }
      return '';
    })
    .join('');
}

/** Compile a list of blocks. `tight` joins them with one newline instead of a blank line. */
function blocksToMd(blocks, dialect, options, tight) {
  return blocks.map((block) => blockToMd(block, dialect, options)).join(tight ? '\n' : '\n\n');
}

function codeBlockToMd(node, dialect, options) {
  if (dialect === 'reddit' && options.strict) {
    // Old Reddit only understands indented code blocks.
    return node.v
      .split('\n')
      .map((line) => (line ? '    ' + line : ''))
      .join('\n');
  }
  const fence = '`'.repeat(Math.max(3, longestBacktickRun(node.v) + 1));
  return fence + node.lang + '\n' + node.v + '\n' + fence;
}

function alertToMd(node, dialect, options) {
  const label = ALERT[node.k][0];
  const body = blocksToMd(node.c, dialect, options);
  if (dialect === 'gfm') return blockquote(`[!${label.toUpperCase()}]` + (body ? '\n' + body : ''));
  return blockquote(`**${label}**` + (body ? '\n\n' + body : ''));
}

function detailsToMd(node, dialect, options) {
  if (dialect === 'gfm') {
    const summary = inlineToMd(node.sum, dialect, options);
    return `<details>\n<summary>${summary}</summary>\n\n${blocksToMd(node.c, dialect, options)}\n\n</details>`;
  }
  if (dialect === 'reddit' || dialect === 'discord') {
    // Neither has <details>, so each paragraph or heading becomes its own spoiler.
    const [open, close] = dialect === 'reddit' ? ['>!', '!<'] : ['||', '||'];
    return node.c
      .map((block) => {
        if (block.t !== 'p' && block.t !== 'h') return blockToMd(block, dialect, options);
        const oneLine = blockToMd(block, dialect, options)
          .replace(/^#+ /, '')
          .replace(/\s*\n+\s*/g, ' ');
        return open + oneLine + close;
      })
      .join('\n\n');
  }
  return blockquote(
    `**${inlineToMd(node.sum, dialect, options)}**\n\n${blocksToMd(node.c, dialect, options)}`
  );
}

/**
 * Rows of cell text -> an aligned plain-text grid inside a code block. For flavors with no tables
 * (CommonMark, Discord, Slack); the first row is the header.
 * @param {string[][]} rows
 */
export function alignedGrid(rows) {
  const columnWidths = rows[0].map((_, column) =>
    Math.max(3, ...rows.map((row) => row[column].length))
  );
  const formatRow = (row) =>
    row
      .map((cell, column) => cell.padEnd(columnWidths[column]))
      .join(' | ')
      .trimEnd();
  const divider = columnWidths.map((width) => '-'.repeat(width)).join('-|-');
  const [headRow, ...bodyRows] = rows;
  return '```\n' + [formatRow(headRow), divider, ...bodyRows.map(formatRow)].join('\n') + '\n```';
}

function tableAsAlignedText(node, options) {
  return alignedGrid(
    [node.head, ...node.rows].map((row) =>
      row.map((cell) => inlineToMd(cell, 'cm', options).replace(/\n/g, ' '))
    )
  );
}

const TABLE_DIVIDERS = { center: ':---:', left: ':---', right: '---:' };

function tableToMd(node, dialect, options) {
  if (dialect === 'cm' || dialect === 'discord') return tableAsAlignedText(node, options);
  const cellText = (cell) => inlineToMd(cell, dialect, options).replace(/\|/g, '\\|');
  const dividers = node.al.map((align) => TABLE_DIVIDERS[align] || '---');
  return [node.head.map(cellText), dividers, ...node.rows.map((row) => row.map(cellText))]
    .map((cells) => '| ' + cells.join(' | ') + ' |')
    .join('\n');
}

/** "[x] " style checkbox prefix for a task item ('' when the item is not a task). */
function taskBox(task, dialect) {
  if (task === null) return '';
  if (dialect === 'gfm') return task ? '[x] ' : '[ ] ';
  // Other dialects have no task lists, so use a Unicode box.
  return task ? '☑ ' : '☐ ';
}

function listToMd(node, dialect, options) {
  const items = node.items.map((item, index) => {
    const marker = node.ordered ? node.start + index + '.' : '-';
    // Old Reddit needs 4 spaces to keep continuation lines inside the item.
    const indent = dialect === 'reddit' ? 4 : marker.length + 1;
    const lines = blocksToMd(item.c, dialect, options, !node.loose).split('\n');
    const [first, ...rest] = lines;
    return [
      marker + ' ' + taskBox(item.task, dialect) + first,
      ...rest.map((line) => (line ? ' '.repeat(indent) + line : line)),
    ].join('\n');
  });
  return items.join(node.loose ? '\n\n' : '\n');
}

function blockToMd(node, dialect, options) {
  switch (node.t) {
    case 'p':
      if (dialect === 'gfm' && node.c.length === 1 && node.c[0].t === 'spoiler') {
        const spoilerText = inlineToMd(node.c[0].c, dialect, options);
        return `<details><summary>Spoiler</summary>\n\n${spoilerText}\n\n</details>`;
      }
      return inlineToMd(node.c, dialect, options);
    case 'h':
      // Discord draws headings only up to level 3; deeper ones would show their # characters.
      return (
        '#'.repeat(dialect === 'discord' ? Math.min(node.n, 3) : node.n) +
        ' ' +
        inlineToMd(node.c, dialect, options)
      );
    case 'hr':
      return dialect === 'discord' ? DIVIDER_LINE : '---';
    case 'code':
      return codeBlockToMd(node, dialect, options);
    case 'quote':
      return blockquote(blocksToMd(node.c, dialect, options));
    case 'alert':
      return alertToMd(node, dialect, options);
    case 'details':
      return detailsToMd(node, dialect, options);
    case 'table':
      return tableToMd(node, dialect, options);
    case 'list':
      return listToMd(node, dialect, options);
  }
  return '';
}

/**
 * Compile an AST to Markdown.
 * @param {object[]} ast
 * @param {"gfm"|"reddit"|"cm"|"discord"} dialect target dialect
 * @param {{strict?: boolean}} options strict = Reddit: indent code blocks by 4 spaces (old Reddit)
 * @returns {string}
 */
export const toMd = (ast, dialect, options) => blocksToMd(ast, dialect, options, false) + '\n';
