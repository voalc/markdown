/**
 * Block parser: Markdown text -> array of block nodes (headings, lists, tables, ...).
 *
 * How it works: the text is split into lines and consumed top to bottom. At each
 * line we ask "what block starts here?" in a fixed order (fence, details, rule,
 * heading, quote, table, indented code, list, paragraph). A paragraph followed by an `===` or
 * `---` underline becomes a heading instead. Containers (quote, list item, <details>) strip their
 * own prefix and call parseBlocks again - that is what makes nesting work.
 *
 * Every parseXxx helper below takes (lines, start) and returns [node, nextIndex]:
 * the finished block and the index of the first line that was NOT consumed.
 *
 * Every block node and list item records `line`: the 0-based source line it starts on (the preview
 * uses it to keep both panes scrolled together). Containers pass an `offset` down so nested blocks
 * count from the top of the document too.
 *
 * Inline syntax (bold, links, spoilers...) is NOT handled here; paragraph and
 * heading text is handed to parseInline.  Node shapes are documented in docs/ast.md.
 */

import { parseInline } from './inline.js';

const CODE_FENCE = /^( {0,3})(`{3,}|~{3,})\s*([^`\s]*)[^`]*$/;
const LIST_ITEM = /^( {0,3})([-*+]|\d{1,9}[.)])( +|$)/;
const HORIZONTAL_RULE = /^ {0,3}([-*_])(?: *\1){2,} *$/;
const HEADING = /^ {0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+)?\s*$/;
// "Title\n=====" (level 1) or "Title\n-----" (level 2): the underline turns the paragraph above it into a heading.
const SETEXT_UNDERLINE = /^ {0,3}(=+|-+) *$/;
const TABLE_DELIMITER_ROW = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
// ">!" starts a Reddit spoiler, not a quote.
const QUOTE_LINE = /^ {0,3}>(?!!)/;
const INDENTED_CODE_LINE = /^( {4}|\t)/;
const DETAILS_START = /^\s*<details/i;

const isBlank = (line) => !line.trim();
const indentWidth = (line) => /^ */.exec(line)[0].length;

/** True if `line` starts a list item. A numbered list may only interrupt a paragraph if it starts at 1. */
function isListItemStart(line) {
  const match = LIST_ITEM.exec(line);
  if (!match) return false;
  const marker = match[2];
  const hasContent = line.trim().length > marker.length;
  const isOrdered = /\d/.test(marker[0]);
  return hasContent && (!isOrdered || parseInt(marker, 10) === 1);
}

/** True if `line` begins some block other than a paragraph, so a running paragraph must stop. */
const interruptsParagraph = (line) =>
  CODE_FENCE.test(line) ||
  HEADING.test(line) ||
  HORIZONTAL_RULE.test(line) ||
  QUOTE_LINE.test(line) ||
  DETAILS_START.test(line) ||
  isListItemStart(line);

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
  return [{ t: 'code', lang: fenceMatch[3], v: body.join('\n') }, i];
}

function parseDetails(lines, start, offset) {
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
  const summaryMatch = /<summary[^>]*>([\s\S]*?)<\/summary>/i.exec(html);
  // Removed tags leave their line breaks behind, so body lines keep their source line numbers.
  const keepLineBreaks = (removed) => removed.replace(/[^\n]/g, '');
  const body = html
    .replace(/^\s*<details[^>]*>/i, keepLineBreaks)
    .replace(/<summary[^>]*>[\s\S]*?<\/summary>/i, keepLineBreaks)
    .replace(/<\/details>\s*$/i, '');
  const summary = summaryMatch ? summaryMatch[1] : 'Details';
  const children = parseBlocks(body.split('\n'), offset + start);
  return [{ t: 'details', sum: parseInline(summary.trim()), c: children }, i];
}

/** A quote, or a GitHub alert (`> [!NOTE]`) which is a quote whose first line names the kind. */
function parseQuote(lines, start, offset) {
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
        c: parseBlocks(quoted.slice(1), offset + start + 1),
      }
    : { t: 'quote', c: parseBlocks(quoted, offset + start) };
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

function parseTable(lines, start) {
  const headCells = splitTableRow(lines[start]);
  const columnCount = headCells.length;
  const al = splitTableRow(lines[start + 1]).map(columnAlignment);
  const rows = [];
  let i = start + 2;
  while (i < lines.length && !isBlank(lines[i]) && !interruptsParagraph(lines[i])) {
    const cells = splitTableRow(lines[i]);
    while (cells.length < columnCount) cells.push(''); // short rows are padded...
    rows.push(cells.slice(0, columnCount).map((cell) => parseInline(cell))); // ...long rows are cut
    i++;
  }
  return [{ t: 'table', al, head: headCells.map((cell) => parseInline(cell)), rows }, i];
}

function parseIndentedCode(lines, start) {
  const body = [];
  let i = start;
  while (i < lines.length && (isBlank(lines[i]) || INDENTED_CODE_LINE.test(lines[i]))) {
    body.push(lines[i].replace(INDENTED_CODE_LINE, ''));
    i++;
  }
  while (body.length && isBlank(body[body.length - 1])) body.pop(); // trailing blank lines
  return [{ t: 'code', lang: '', v: body.join('\n') }, i];
}

/**
 * Collect the lines that belong to one list item.
 * @param {string} firstLine the item's text after its marker
 * @param {number} contentIndent columns a continuation line must be indented to stay inside the item
 * @returns {{body: string[], next: number, hasBlankLine: boolean}} hasBlankLine: the item contains blank-line-separated blocks (makes the list "loose")
 */
function collectItemBody(lines, start, contentIndent, firstLine) {
  const body = [firstLine];
  let hasBlankLine = false;
  let i = start;
  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) {
      let nextContent = i;
      while (nextContent < lines.length && isBlank(lines[nextContent])) nextContent++;
      const continues =
        nextContent < lines.length && indentWidth(lines[nextContent]) >= contentIndent;
      if (!continues) break;
      for (; i < nextContent; i++) body.push('');
      hasBlankLine = true;
      continue;
    }
    if (indentWidth(line) >= contentIndent) {
      body.push(line.slice(contentIndent));
    } else if (LIST_ITEM.test(line) || interruptsParagraph(line)) {
      break;
    } else {
      body.push(line.trim()); // lazy continuation of the item's paragraph
    }
    i++;
  }
  return { body, next: i, hasBlankLine };
}

function parseList(lines, start, firstMatch, offset) {
  const ordered = /\d/.test(firstMatch[2][0]);
  const startNumber = ordered ? parseInt(firstMatch[2], 10) : 1;
  const items = [];
  let loose = false;
  let i = start;
  while (i < lines.length) {
    if (items.length) {
      // Blank lines between two items make the whole list loose.
      let nextContent = i;
      while (nextContent < lines.length && isBlank(lines[nextContent])) nextContent++;
      const nextIsItem =
        nextContent < lines.length &&
        LIST_ITEM.test(lines[nextContent]) &&
        !HORIZONTAL_RULE.test(lines[nextContent]);
      if (nextContent > i && nextIsItem) {
        loose = true;
        i = nextContent;
      }
    }
    const match = LIST_ITEM.exec(lines[i]);
    const sameKind = match && /\d/.test(match[2][0]) === ordered;
    if (!match || HORIZONTAL_RULE.test(lines[i]) || !sameKind) break;

    const contentIndent = match[1].length + match[2].length + 1;
    // Up to 3 extra spaces after the marker are padding; 4 or more means the text is indented code.
    const textStart = match[0].length > contentIndent + 3 ? contentIndent : match[0].length;
    const itemLine = offset + i;
    const item = collectItemBody(lines, i + 1, contentIndent, lines[i].slice(textStart));
    i = item.next;
    if (item.hasBlankLine) loose = true;

    // "[ ] todo" / "[x] done" at the start of an item makes it a task.
    let task = null;
    const taskMatch = /^\[( |x|X)\]\s+/.exec(item.body[0]);
    if (taskMatch) {
      task = taskMatch[1] !== ' ';
      item.body[0] = item.body[0].slice(taskMatch[0].length);
    }
    items.push({ task, line: itemLine, c: parseBlocks(item.body, itemLine) });
  }
  return [{ t: 'list', ordered, start: startNumber, loose, items }, i];
}

function parseParagraph(lines, start) {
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
    if (interruptsParagraph(lines[i])) break;
    paragraphLines.push(lines[i]);
    i++;
  }
  const trimmedLines = paragraphLines.map((line) => line.replace(/^\s+/, ''));
  if (headingLevel) {
    // A heading is one line in every output, so a title wrapped over several lines becomes one.
    const title = trimmedLines.map((line) => line.trim()).join(' ');
    return [{ t: 'h', n: headingLevel, c: parseInline(title) }, i];
  }
  return [{ t: 'p', c: parseInline(trimmedLines.join('\n').trimEnd()) }, i];
}

/**
 * Parse an array of lines into block nodes. Recursive: quotes, list items and <details> call it again.
 * @param {string[]} lines
 * @param {number} [offset] source line number of lines[0]
 */
export function parseBlocks(lines, offset = 0) {
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) {
      i++;
      continue;
    }
    let match;
    let node;
    const start = i;
    if ((match = CODE_FENCE.exec(line))) {
      [node, i] = parseFencedCode(lines, i, match);
    } else if (DETAILS_START.test(line)) {
      [node, i] = parseDetails(lines, i, offset);
    } else if (HORIZONTAL_RULE.test(line)) {
      node = { t: 'hr' };
      i++;
    } else if ((match = HEADING.exec(line))) {
      node = { t: 'h', n: match[1].length, c: parseInline((match[2] || '').trim()) };
      i++;
    } else if (QUOTE_LINE.test(line)) {
      [node, i] = parseQuote(lines, i, offset);
    } else if (startsTable(lines, i)) {
      [node, i] = parseTable(lines, i);
    } else if (INDENTED_CODE_LINE.test(line)) {
      [node, i] = parseIndentedCode(lines, i);
    } else if ((match = LIST_ITEM.exec(line))) {
      [node, i] = parseList(lines, i, match, offset);
    } else {
      [node, i] = parseParagraph(lines, i);
    }
    node.line = offset + start;
    blocks.push(node);
  }
  return blocks;
}

/**
 * Parse Markdown into an AST (array of block nodes). Entry point of the pipeline; node shapes are in docs/ast.md.
 * @param {string} src
 * @returns {object[]}
 */
export const parse = (src) =>
  parseBlocks(
    src
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => line.replace(/^\t+/, (tabs) => '    '.repeat(tabs.length)))
  );
