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
 *
 * GFM is the faithful dialect: GFM -> AST -> GFM reproduces the source, because nodes remember
 * how they were written (list marker `m`, emphasis marker `m`, rule text, entity `src`, table
 * delimiter `dl`, blank lines `gap`, HTML tags `o`/`x`, reference links `ref`). The other dialects
 * may normalize. The few places GFM cannot be exact are listed in docs/ast.md.
 *
 * Unsafe HTML (labelled in the AST, see utils/html-policy.js) is left out of every dialect unless
 * `options.allowUnsafe` is set.
 */

import { expandFootnotes } from '../parser/footnotes.js';
import { ALERT } from './alerts.js';
import { blocksOf } from './ast.js';
import { hug } from './hug.js';
import { isUnsafeUrl } from '../utils/safe-url.js';
import { forGitHub } from './github.js';
import {
  visibility,
  openTagSource,
  treeToSource,
  htmlTreeToText,
  hasUnsafe,
} from './html-nodes.js';
import { textWidth, padToWidth } from './text-width.js';
import { tableList } from './table-list.js';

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
export const urlMd = (url) => {
  const safe = url.replace(/[<>]/g, encodeURIComponent);
  return /[\s()]/.test(safe) ? `<${safe}>` : safe;
};

/** Prefix every line with "> " (empty lines become a bare ">"). */
export const blockquote = (text) =>
  text
    .split('\n')
    .map((line) => (line ? '> ' + line : '>'))
    .join('\n');

const titleMd = (title) => (title ? ` "${title}"` : '');

/**
 * An HTML element inside text. GFM and CommonMark keep HTML, so the tag is written as it was;
 * Reddit and Discord ignore HTML, so the tag goes and its text stays.
 */
function elementToMd(node, dialect, options) {
  const mode = visibility(node, options);
  if (mode === 'drop') return '';
  const inner = node.c ? inlineToMd(node.c, dialect, options) : '';
  if (mode === 'unwrap' || dialect === 'reddit' || dialect === 'discord') return inner;
  if (node.close || node.v) return openTagSource(node, options);
  return openTagSource(node, options) + inner + (node.x || '');
}

/** Compile inline nodes (a paragraph's contents, a heading, a table cell...). */
function inlineToMd(nodes, dialect, options) {
  return nodes
    .map((node) => {
      const children = node.c ? inlineToMd(node.c, dialect, options) : '';
      switch (node.t) {
        case 'fnref': // GitHub only: toMd() expands footnotes for the other dialects
          return `[^${node.label}]`;
        case 'raw': // an extension's own output for this format
          return node.v;
        case 'text':
          if (dialect === 'gfm' && node.src) return node.src; // the entity as written
          return node.esc ? '\\' + node.v : node.v;
        case 'br':
          // Discord shows every newline, so it needs no trailing spaces.
          return dialect === 'discord' ? '\n' : '  \n';
        case 'code':
          return codeMd(node.v);
        case 'strong': {
          const marker = (dialect === 'gfm' && node.m) || '**';
          return hug(children, (body) => marker + body + marker);
        }
        case 'em': {
          const marker = (dialect === 'gfm' && node.m) || '*';
          return hug(children, (body) => marker + body + marker);
        }
        case 'del':
          return dialect === 'cm' ? children : hug(children, (body) => `~~${body}~~`);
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
          if (node.unsafe && !options.allowUnsafe) return children; // the address is hidden
          if (dialect === 'gfm' && node.ref !== undefined) {
            return node.rk === 'shortcut'
              ? `[${children}]`
              : `[${children}][${node.rk === 'collapsed' ? '' : node.ref}]`;
          }
          // With its HTML removed a label can end up empty, which would make the link invisible.
          if ((dialect === 'reddit' || dialect === 'discord') && !children.trim())
            return urlMd(node.url);
          // Discord has no link titles; text after the address would break the link.
          return `[${children}](${urlMd(node.url)}${dialect === 'discord' ? '' : titleMd(node.title)})`;
        case 'img':
          if (node.unsafe && !options.allowUnsafe) return '';
          // Discord does not draw Markdown images; a bare address is previewed as a picture instead.
          if (dialect === 'discord') return node.url;
          if (dialect === 'gfm' && node.ref !== undefined) {
            return node.rk === 'shortcut'
              ? `![${node.alt}]`
              : `![${node.alt}][${node.rk === 'collapsed' ? '' : node.ref}]`;
          }
          return `![${node.alt}](${urlMd(node.url)}${titleMd(node.title)})`;
        case 'el':
          return elementToMd(node, dialect, options);
        case 'comment':
          return dialect === 'reddit' || dialect === 'discord' ? '' : node.raw;
        case 'auto': {
          if (node.kind === 'email') {
            return dialect === 'reddit' || dialect === 'discord' ? node.url : `<${node.url}>`;
          }
          if (node.kind === 'url') {
            if (dialect === 'cm' || (dialect === 'gfm' && node.angle)) return `<${node.url}>`;
            return node.url;
          }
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

/** What goes between two blocks: GFM keeps the blank lines the author wrote, the rest use the usual spacing. */
const separator = (block, dialect, tight) =>
  dialect === 'gfm' && block.gap !== undefined ? '\n'.repeat(block.gap + 1) : tight ? '\n' : '\n\n';

/** Compile a list of blocks. `tight` joins them with one newline instead of a blank line. */
function blocksToMd(blocks, dialect, options, tight) {
  let out = '';
  let first = true;
  for (const block of blocks) {
    const text = blockToMd(block, dialect, options);
    // Hidden HTML and link definitions that no output needs leave no empty gap behind.
    if (text === '' && (block.t === 'htmlblock' || block.t === 'def')) continue;
    if (!first) out += separator(block, dialect, tight);
    out += text;
    first = false;
  }
  return out;
}

function codeBlockToMd(node, dialect, options) {
  if (dialect === 'reddit' && options.strict) {
    // Old Reddit only understands indented code blocks.
    return node.v
      .split('\n')
      .map((line) => (line ? '    ' + line : ''))
      .join('\n');
  }
  if (dialect === 'gfm' && node.ind) {
    return node.v
      .split('\n')
      .map((line) => (line ? '    ' + line : ''))
      .join('\n');
  }
  let fence = '`'.repeat(Math.max(3, longestBacktickRun(node.v) + 1));
  // A fence written with ~ (or a longer one) is kept, as long as the code cannot end it early.
  const kept = dialect === 'gfm' && node.f;
  if (kept && (kept[0] === '~' ? !node.v.includes(kept) : kept.length >= fence.length))
    fence = kept;
  const info = dialect === 'gfm' && node.info !== undefined ? node.info : node.lang;
  return fence + info + '\n' + node.v + '\n' + fence;
}

function alertToMd(node, dialect, options) {
  const label = ALERT[node.k][0];
  const body = blocksToMd(node.c, dialect, options);
  if (dialect === 'gfm') return blockquote(`[!${label.toUpperCase()}]` + (body ? '\n' + body : ''));
  return blockquote(`**${label}**` + (body ? '\n\n' + body : ''));
}

function detailsToMd(node, dialect, options) {
  if (dialect === 'gfm') {
    // As written, unless something inside is being hidden or the node was built without source.
    if (node.raw !== undefined && !(hasUnsafe(node) && !options.allowUnsafe)) return node.raw;
    const summary = inlineToMd(node.sum, dialect, options);
    const open = node.o
      ? openTagSource({ o: node.o, a: node.a, n: 'details' }, options)
      : '<details>';
    return `${open}\n<summary>${summary}</summary>\n\n${blocksToMd(node.c, dialect, options)}\n\n</details>`;
  }
  if (dialect === 'reddit' || dialect === 'discord') {
    // Neither has <details>, so each paragraph or heading becomes its own spoiler.
    const [open, close] = dialect === 'reddit' ? ['>!', '!<'] : ['||', '||'];
    const hide = (text) => open + text.replace(/\s*\n+\s*/g, ' ') + close;
    const body = node.c.map((block) => {
      const text = blockToMd(block, dialect, options);
      if (block.t === 'p') return hide(text);
      if (block.t === 'h') return hide(text.replace(/^#+ /, ''));
      // An HTML block is only words by now, so it can be hidden like paragraphs.
      if (block.t === 'htmlblock')
        return text
          .split(/\n\s*\n/)
          .filter(Boolean)
          .map(hide)
          .join('\n\n');
      return text;
    });
    // The summary is the visible heading of the section, so it is never hidden.
    const summary = inlineToMd(node.sum, dialect, options).trim();
    return [summary && `**${summary}**`, ...body].filter(Boolean).join('\n\n');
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
    Math.max(3, ...rows.map((row) => textWidth(row[column])))
  );
  const formatRow = (row) =>
    row
      .map((cell, column) => padToWidth(cell, columnWidths[column]))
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

/** Cells sit in bold titles, so bold of their own is dropped: `****x****` would show as typed. */
const withoutBold = (nodes) =>
  nodes.flatMap((node) => {
    if (node.t === 'strong') return withoutBold(node.c);
    return node.c ? [{ ...node, c: withoutBold(node.c) }] : [node];
  });

/** A header such as "# of users" must not turn into a heading, list or quote at a line's start. */
const escapeLineStart = (line) =>
  line.replace(/^(\d+)([.)] )/, '$1\\$2').replace(/^(#{1,3} |-# |>|[-*+] )/, '\\$1');

function tableAsDiscordList(node, options) {
  return tableList(node, {
    cell: (nodes, isTitle) => inlineToMd(isTitle ? withoutBold(nodes) : nodes, 'discord', options),
    bold: (text) => `**${text}**`,
    bullet: '-',
    line: escapeLineStart,
  });
}

const TABLE_DIVIDERS = { center: ':---:', left: ':---', right: '---:' };

function tableToMd(node, dialect, options) {
  if (dialect === 'discord' && options.tables === 'list') return tableAsDiscordList(node, options);
  if (dialect === 'cm' || dialect === 'discord') return tableAsAlignedText(node, options);
  const cellText = (cell) => inlineToMd(cell, dialect, options).replace(/\|/g, '\\|');
  const dividers = node.al.map((align) => TABLE_DIVIDERS[align] || '---');
  const lines = [
    node.head.map(cellText),
    dividers,
    ...node.rows.map((row) => row.map(cellText)),
  ].map((cells) => '| ' + cells.join(' | ') + ' |');
  if (dialect === 'gfm' && node.dl) lines[1] = node.dl; // the delimiter row as written
  return lines.join('\n');
}

/** "[x] " style checkbox prefix for a task item ('' when the item is not a task). */
function taskBox(task, dialect) {
  if (task === null) return '';
  if (dialect === 'gfm') return task ? '[x] ' : '[ ] ';
  // Other dialects have no task lists, so use a Unicode box.
  return task ? '☑ ' : '☐ ';
}

function listToMd(node, dialect, options) {
  // GFM keeps the bullet or the "." / ")" the author used; the other dialects write "-" and ".".
  const written = dialect === 'gfm' && node.m;
  const orderedMark = written && /[.)]/.test(node.m) ? node.m : '.';
  const bullet = written && !/[.)]/.test(node.m) ? node.m : '-';
  const items = node.c.map((item, index) => {
    const marker = node.ordered ? node.start + index + orderedMark : bullet;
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

function headingMd(node, dialect, options) {
  const text = inlineToMd(node.c, dialect, options);
  const hashes = '#'.repeat(dialect === 'discord' ? Math.min(node.n, 3) : node.n);
  return text ? hashes + ' ' + text : hashes; // an empty heading is a bare "#"
}

/** An HTML block: its own lines in GFM and CommonMark, only its words in Reddit and Discord. */
function htmlBlockToMd(node, dialect, options) {
  if (dialect === 'reddit' || dialect === 'discord') return htmlTreeToText(node.c, options);
  const hidingSomething = hasUnsafe(node.c) && !options.allowUnsafe;
  if (!hidingSomething && node.raw !== undefined) return node.raw;
  const source = treeToSource(node.c, options);
  // A removed wrapper leaves blank and indented lines behind, which would read as a code block.
  if (!options.tidyHtml || /<pre[\s>]/i.test(source)) return source;
  return source
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

function blockToMd(node, dialect, options) {
  switch (node.t) {
    case 'raw':
      return node.v;
    case 'p':
      if (dialect === 'gfm' && node.c.length === 1 && node.c[0].t === 'spoiler') {
        const spoilerText = inlineToMd(node.c[0].c, dialect, options);
        return `<details><summary>Spoiler</summary>\n\n${spoilerText}\n\n</details>`;
      }
      return inlineToMd(node.c, dialect, options);
    case 'h':
      // Discord draws headings only up to level 3; deeper ones would show their # characters.
      return headingMd(node, dialect, options);
    case 'hr':
      if (dialect === 'discord') return DIVIDER_LINE;
      return (dialect === 'gfm' && node.m) || '---';
    case 'htmlblock':
      return htmlBlockToMd(node, dialect, options);
    case 'footnotes':
      return node.c
        .map((note) => {
          const [first, ...rest] = note.c
            .map((block) => toMd([block], 'gfm', options).trimEnd())
            .join('\n\n')
            .split('\n');
          const more = rest.map((line) => (line ? '    ' + line : line));
          return [`[^${note.label}]: ${first}`, ...more].join('\n');
        })
        .join('\n');
    case 'def':
      // A definition with an unsafe address is as hidden as the links that use it.
      if (isUnsafeUrl(node.url) && !options.allowUnsafe) return '';
      return dialect === 'gfm' ? node.raw : '';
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
 * @param {object|object[]} ast a `doc` node (from parse) or an array of blocks
 * @param {"gfm"|"github"|"reddit"|"cm"|"discord"} dialect target dialect; "github" is GFM without the
 *   HTML that github.com removes (github.js)
 * @param {{strict?: boolean, tables?: 'grid'|'list', allowUnsafe?: boolean}} options tables = Discord: a table as a code grid (default) or a list; strict = Reddit: indent code blocks by 4 spaces (old Reddit); allowUnsafe = keep HTML that is labelled unsafe (set only by an extension)
 * @returns {string}
 */
export const toMd = (ast, dialect, options = {}) => {
  if (dialect === 'github') {
    if (options.allowUnsafe) return toMd(ast, 'gfm', options);
    return toMd(forGitHub(blocksOf(ast)), 'gfm', { ...options, tidyHtml: true });
  }
  const blocks = dialect === 'gfm' ? blocksOf(ast) : expandFootnotes(blocksOf(ast));
  return blocksToMd(blocks, dialect, options, false) + '\n';
};
