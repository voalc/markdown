/**
 * HTML at block level: where an HTML block starts and ends, and the `<details>` fold.
 *
 * The start and end rules are CommonMark's seven kinds of HTML block (the ones GitHub uses), so a
 * `<div>` wrapper, a comment or a table behaves here as it does there:
 *   1  <script> <pre> <style> <textarea>   runs to the line with the closing tag
 *   2  <!-- comment -->                     runs to the line holding -->
 *   3-5  <? ?>  <!X ... >  <![CDATA[ ]]>    run to their end marker
 *   6  a block tag such as <div> <table>    runs to the next blank line
 *   7  any other complete tag alone on a line   same, but cannot interrupt a paragraph
 * Markdown after a blank line is read as Markdown again, as on GitHub. On top of CommonMark's list
 * of block tags we also treat <video>, <audio> and <picture> (and their children) as block tags,
 * so media wrappers are not split into a paragraph and a code block.
 *
 * A block keeps its source lines (`raw`) so GitHub output reproduces them, and a parsed tree (`c`)
 * the preview is drawn from. See parser/html.js for the tree.
 */

import { readTag, parseHtmlNodes, labelAttributes } from './html.js';

export const DETAILS_START = /^\s*<details/i;

const BLOCK_TAG_NAMES = new Set(
  (
    'address article aside base basefont blockquote body caption center col colgroup dd details dialog dir div dl dt ' +
    'fieldset figcaption figure footer form frame frameset h1 h2 h3 h4 h5 h6 head header hr html iframe legend li link ' +
    'main menu menuitem nav noframes ol optgroup option p param search section summary table tbody td tfoot th thead ' +
    'title tr track ul video audio picture source'
  ).split(' ')
);

const RAW_START = /^ {0,3}<(script|pre|style|textarea)(?:\s|>|$)/i;
const RAW_END = { 1: /<\/(script|pre|style|textarea)>/i, 2: /-->/, 3: /\?>/, 4: />/, 5: /\]\]>/ };

/**
 * Which kind of HTML block (1-7) starts on this line, or 0.
 * @param {string} line
 * @param {boolean} [interrupting] a paragraph is running: kind 7 may not interrupt it
 */
export function htmlBlockKind(line, interrupting = false) {
  if (!/^ {0,3}</.test(line)) return 0;
  const rest = line.trimStart();
  if (rest.startsWith('<!--')) return 2;
  if (RAW_START.test(line)) return 1;
  if (rest.startsWith('<?')) return 3;
  if (rest.startsWith('<![CDATA[')) return 5;
  if (/^<![A-Za-z]/.test(rest)) return 4;
  const named = /^<\/?([A-Za-z][A-Za-z0-9-]*)(?:\s|\/?>|$)/.exec(rest);
  if (named && BLOCK_TAG_NAMES.has(named[1].toLowerCase())) return 6;
  if (interrupting) return 0;
  const tag = readTag(rest, 0);
  return tag && !rest.slice(tag.end).trim() ? 7 : 0;
}

/** Index of the first line after the HTML block of `kind` that starts at `start`. */
function htmlBlockEnd(lines, start, kind) {
  let i = start;
  if (kind <= 5) {
    for (; i < lines.length; i++) if (RAW_END[kind].test(lines[i])) return i + 1;
    return lines.length;
  }
  while (i < lines.length && lines[i].trim()) i++;
  return i;
}

/** An HTML block: its source lines, and the tree the preview is drawn from. */
export function parseHtmlBlock(lines, start, kind, offset) {
  const end = htmlBlockEnd(lines, start, kind);
  const raw = lines.slice(start, end).join('\n');
  return [{ t: 'htmlblock', raw, c: parseHtmlNodes(raw, offset + start) }, end];
}

/** Remove the indentation shared by every non-blank line, so a nested body is not read as code. */
function dedent(lines) {
  const widths = lines.filter((line) => line.trim()).map((line) => /^ */.exec(line)[0].length);
  const common = widths.length ? Math.min(...widths) : 0;
  return common
    ? lines.map((line) => line.slice(Math.min(common, /^ */.exec(line)[0].length)))
    : lines;
}

/**
 * `<details>` ... `</details>`: a fold whose body is Markdown (and HTML) again. Keeps the opening
 * tag's attributes (`open`), and the source lines so GitHub output reproduces them.
 * @param {Function} parseBlocks the block parser (passed in to avoid a circular import)
 */
export function parseDetails(lines, start, offset, ctx, parseBlocks, parseInline) {
  // Collect lines until the <details> that opened here is closed (they can nest).
  let depth = 0;
  const collected = [];
  let i = start;
  for (; i < lines.length; i++) {
    const line = lines[i];
    depth += (line.match(/<details/gi) || []).length - (line.match(/<\/details>/gi) || []).length;
    collected.push(line);
    if (depth <= 0) {
      i++;
      break;
    }
  }
  const html = collected.join('\n');
  const lead = /^\s*/.exec(html)[0].length;
  const openTag = readTag(html, lead);
  const summaryMatch = /<summary[^>]*>([\s\S]*?)<\/summary>/i.exec(html);
  // Removed tags leave their line breaks behind, so body lines keep their source line numbers.
  const keepLineBreaks = (removed) => removed.replace(/[^\n]/g, '');
  const body = html
    .replace(/^\s*<details[^>]*>/i, keepLineBreaks)
    .replace(/<summary[^>]*>[\s\S]*?<\/summary>/i, keepLineBreaks)
    .replace(/<\/details>\s*$/i, '');
  const summary = summaryMatch ? summaryMatch[1] : 'Details';
  const node = {
    t: 'details',
    sum: parseInline(summary.trim(), ctx),
    c: parseBlocks(dedent(body.split('\n')), offset + start, ctx),
    a: openTag && openTag.name === 'details' ? labelAttributes(openTag) : [],
    o: openTag && openTag.name === 'details' ? openTag.raw : '<details>',
    raw: html,
  };
  return [node, i];
}
