/**
 * Block parser: Markdown text -> a `doc` node holding block nodes (headings, lists, tables, ...).
 *
 * How it works: the text is split into lines and consumed top to bottom. At each
 * line we ask "what block starts here?" in a fixed order (fence, details, HTML block, rule,
 * heading, quote, definition, table, indented code, list, paragraph). A paragraph followed by an
 * `===` or `---` underline becomes a heading instead. Containers (quote, list item, <details>)
 * strip their own prefix and call parseBlocks again - that is what makes nesting work.
 *
 * Every parseXxx helper below takes (lines, start) and returns [node, nextIndex]:
 * the finished block and the index of the first line that was NOT consumed.
 *
 * Every block node and list item records `line`: the 0-based source line it starts on (the preview
 * uses it to keep both panes scrolled together). Containers pass an `offset` down so nested blocks
 * count from the top of the document too. A block also records `gap`, the number of blank lines
 * before it, when that is not the usual one, so GitHub output can reproduce the spacing.
 *
 * Inline syntax (bold, links, spoilers...) is NOT handled here; paragraph and
 * heading text is handed to parseInline.  Node shapes are documented in docs/ast.md.
 */

import {
  FOOTNOTE_DEF,
  arrangeFootnotes,
  collectFootnoteLabels,
  readFootnote,
} from './footnotes.js';
import { parseInline } from './inline.js';
import { parseList } from './list.js';
import { htmlBlockKind, parseHtmlBlock, parseDetails, DETAILS_START } from './html-block.js';
import {
  CODE_FENCE,
  LIST_ITEM,
  HORIZONTAL_RULE,
  HEADING,
  SETEXT_UNDERLINE,
  TABLE_DELIMITER_ROW,
  QUOTE_LINE,
  INDENTED_CODE_LINE,
  DEFINITION,
  isBlank,
  interruptsParagraph,
  collectDefinitions,
  definitionFields,
} from './lines.js';

/** Split one table row into trimmed cell strings. `\|` is a literal pipe, not a column break. */
function splitTableRow(row) {
  const trimmed = row
    .trim()
    .replace(/^\|/, '')
    .replace(/([^\\])\|$/, '$1');
  const cells = [];
  let current = '';
  for (let i = 0; i < trimmed.length; i++) {
    const char = trimmed[i];
    if (char === '\\' && trimmed[i + 1] === '|') {
      current += '|';
      i++;
    } else if (char === '|') {
      cells.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseFencedCode(lines, start, fenceMatch) {
  const fenceIndent = fenceMatch[1].length;
  const fenceChar = fenceMatch[2][0];
  const fenceLength = fenceMatch[2].length;
  const closingFence = new RegExp('^ {0,3}' + fenceChar + '{' + fenceLength + ',}\\s*$');
  const stripFenceIndent = new RegExp('^ {0,' + fenceIndent + '}');
  const body = [];
  let i = start + 1;
  while (i < lines.length && !closingFence.test(lines[i])) {
    body.push(lines[i].replace(stripFenceIndent, ''));
    i++;
  }
  i++; // skip the closing fence (or run off the end if it is missing)
  const node = { t: 'code', lang: fenceMatch[3], v: body.join('\n') };
  // Remember a fence that is not the usual three backticks, and any text after the language.
  if (fenceMatch[2] !== '```') node.f = fenceMatch[2];
  const info = lines[start].trim().slice(fenceMatch[2].length).trim();
  if (info !== fenceMatch[3]) node.info = info;
  return [node, i];
}

/** A quote, or a GitHub alert (`> [!NOTE]`) which is a quote whose first line names the kind. */
function parseQuote(lines, start, offset, ctx) {
  const quoted = [];
  let i = start;
  while (i < lines.length && QUOTE_LINE.test(lines[i])) {
    quoted.push(lines[i].replace(/^ {0,3}> ?/, ''));
    i++;
  }
  const alertMatch = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i.exec(quoted[0]);
  const node = alertMatch
    ? {
        t: 'alert',
        k: alertMatch[1].toLowerCase(),
        c: parseBlocks(quoted.slice(1), offset + start + 1, ctx),
      }
    : { t: 'quote', c: parseBlocks(quoted, offset + start, ctx) };
  return [node, i];
}

/** A table is a header row followed by a delimiter row (`|---|---|`) with the same number of columns. */
function startsTable(lines, i) {
  return (
    lines[i].includes('|') &&
    i + 1 < lines.length &&
    TABLE_DELIMITER_ROW.test(lines[i + 1]) &&
    splitTableRow(lines[i]).length === splitTableRow(lines[i + 1]).length
  );
}

function columnAlignment(delimiterCell) {
  if (/^:-+:$/.test(delimiterCell)) return 'center';
  if (/^:/.test(delimiterCell)) return 'left';
  if (/:$/.test(delimiterCell)) return 'right';
  return null;
}

function parseTable(lines, start, ctx) {
  const headCells = splitTableRow(lines[start]);
  const columnCount = headCells.length;
  const al = splitTableRow(lines[start + 1]).map(columnAlignment);
  const rows = [];
  let i = start + 2;
  while (i < lines.length && !isBlank(lines[i]) && !interruptsParagraph(lines[i])) {
    const cells = splitTableRow(lines[i]);
    while (cells.length < columnCount) cells.push(''); // short rows are padded...
    rows.push(cells.slice(0, columnCount).map((cell) => parseInline(cell, ctx))); // ...long rows are cut
    i++;
  }
  // `dl` is the delimiter row as written, so GitHub output keeps its exact look.
  const head = headCells.map((cell) => parseInline(cell, ctx));
  return [{ t: 'table', al, dl: lines[start + 1].trim(), head, rows }, i];
}

function parseIndentedCode(lines, start) {
  const body = [];
  let i = start;
  while (i < lines.length && (isBlank(lines[i]) || INDENTED_CODE_LINE.test(lines[i]))) {
    body.push(lines[i].replace(INDENTED_CODE_LINE, ''));
    i++;
  }
  // Blank lines at the end are not part of the code; they are given back so the next block
  // counts them as its gap.
  let trailing = 0;
  while (body.length && isBlank(body[body.length - 1])) {
    body.pop();
    trailing++;
  }
  return [{ t: 'code', lang: '', v: body.join('\n'), ind: 1 }, i - trailing];
}

/** What an extension's block rule is told. */
const blockHelpers = (line, ctx) => ({ line, parseInline: (text) => parseInline(text, ctx) });

function tryExtensions(lines, i, line, ctx) {
  for (const rule of ctx.ext?.block ?? []) {
    const result = rule.match(lines, i, blockHelpers(line, ctx));
    if (result) return result;
  }
  return null;
}

const interruptedByExtension = (lines, i, ctx) =>
  (ctx.ext?.block ?? []).some(
    (rule) => rule.interrupts && rule.match(lines, i, blockHelpers(undefined, ctx))
  );

function parseParagraph(lines, start, ctx) {
  const paragraphLines = [lines[start]];
  let i = start + 1;
  let headingLevel = 0;
  while (i < lines.length && !isBlank(lines[i])) {
    const underline = SETEXT_UNDERLINE.exec(lines[i]);
    if (underline) {
      // Checked before interruptsParagraph: "---" would otherwise end the paragraph as a divider.
      headingLevel = underline[1][0] === '=' ? 1 : 2;
      i++;
      break;
    }
    if (interruptsParagraph(lines[i]) || FOOTNOTE_DEF.test(lines[i])) break;
    if (interruptedByExtension(lines, i, ctx)) break;
    paragraphLines.push(lines[i]);
    i++;
  }
  if (headingLevel) {
    // A heading is one line in every output, so a title wrapped over several lines becomes one.
    const title = paragraphLines.map((line) => line.trim()).join(' ');
    return [{ t: 'h', n: headingLevel, c: parseInline(title, ctx) }, i];
  }
  // Only the first line loses its indentation; later lines keep theirs, because inside an HTML
  // tag that spans lines the indentation is part of what was written.
  const text = [paragraphLines[0].replace(/^\s+/, ''), ...paragraphLines.slice(1)].join('\n');
  return [{ t: 'p', c: parseInline(text.trimEnd(), ctx) }, i];
}

/**
 * Parse an array of lines into block nodes. Recursive: quotes, list items and <details> call it again.
 * @param {string[]} lines
 * @param {number} [offset] source line number of lines[0]
 * @param {{defs: Map}} [ctx] reference definitions, shared by the whole document
 */
export function parseBlocks(lines, offset = 0, ctx = { defs: new Map() }) {
  const blocks = [];
  let i = 0;
  let blanks = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) {
      i++;
      blanks++;
      continue;
    }
    let match;
    let node;
    let kind;
    const start = i;
    if ((match = tryExtensions(lines, i, offset + i, ctx))) {
      node = match.node;
      i = match.next;
    } else if ((match = CODE_FENCE.exec(line))) {
      [node, i] = parseFencedCode(lines, i, match);
    } else if (DETAILS_START.test(line)) {
      [node, i] = parseDetails(lines, i, offset, ctx, parseBlocks, parseInline);
    } else if ((kind = htmlBlockKind(line))) {
      [node, i] = parseHtmlBlock(lines, i, kind, offset);
    } else if (HORIZONTAL_RULE.test(line)) {
      node = { t: 'hr', m: line.trim() };
      i++;
    } else if ((match = HEADING.exec(line))) {
      node = { t: 'h', n: match[1].length, c: parseInline((match[2] || '').trim(), ctx) };
      i++;
    } else if (QUOTE_LINE.test(line)) {
      [node, i] = parseQuote(lines, i, offset, ctx);
    } else if ((match = FOOTNOTE_DEF.exec(line))) {
      const { body, next } = readFootnote(lines, i, interruptsParagraph);
      const id = match[1].toLowerCase();
      node = { t: 'fndef', id, label: match[1], c: parseBlocks(body, offset + i, ctx) };
      i = next;
    } else if ((match = DEFINITION.exec(line))) {
      node = { t: 'def', label: match[1], ...definitionFields(match), raw: line.trim() };
      i++;
    } else if (startsTable(lines, i)) {
      [node, i] = parseTable(lines, i, ctx);
    } else if (INDENTED_CODE_LINE.test(line)) {
      [node, i] = parseIndentedCode(lines, i);
    } else if ((match = LIST_ITEM.exec(line))) {
      [node, i] = parseList(lines, i, match, offset, ctx, parseBlocks);
    } else {
      [node, i] = parseParagraph(lines, i, ctx);
    }
    node.line = offset + start;
    if (blocks.length && blanks !== 1) node.gap = blanks;
    blanks = 0;
    blocks.push(node);
  }
  return blocks;
}

/**
 * Parse Markdown into an AST: `{ t: 'doc', c: [blocks] }`. Entry point of the pipeline; node shapes are in docs/ast.md.
 * @param {string} src
 * @param {{block: object[], inline: object[]}} [ext] parse rules from extensions (extensions/host.js)
 * @returns {{t: 'doc', c: object[]}}
 */
export function parse(src, ext) {
  const lines = src
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^\t+/, (tabs) => '    '.repeat(tabs.length)));
  // Definitions can come after the links that use them, so they are collected before parsing.
  const ctx = { defs: collectDefinitions(lines), notes: collectFootnoteLabels(lines), ext };
  return arrangeFootnotes({ t: 'doc', c: parseBlocks(lines, 0, ctx) });
}
