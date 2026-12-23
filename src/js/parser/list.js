/**
 * List parsing: bullets and numbers, nesting, task items and "loose" spacing.
 *
 * A list keeps the marker it was written with (`m`: "-", "*", "+", "." or ")"), and a change of
 * marker starts a new list, as in CommonMark. Items are `{ t:'item', task, line, c }` nodes in the
 * list's `c`.
 */

import {
  LIST_ITEM,
  HORIZONTAL_RULE,
  isBlank,
  indentWidth,
  interruptsParagraph,
  markerOf,
} from './lines.js';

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

/**
 * @param {Function} parseBlocks the block parser (passed in to avoid a circular import)
 */
export function parseList(lines, start, firstMatch, offset, ctx, parseBlocks) {
  const marker = markerOf(firstMatch);
  const ordered = /\d/.test(firstMatch[2][0]);
  const startNumber = ordered ? parseInt(firstMatch[2], 10) : 1;
  const items = [];
  let loose = false;
  let i = start;
  while (i < lines.length) {
    if (items.length) {
      // Blank lines between two items make the whole list loose; a blank line before anything
      // else (or another marker) ends the list and is left for the caller to count.
      let nextContent = i;
      while (nextContent < lines.length && isBlank(lines[nextContent])) nextContent++;
      if (nextContent > i) {
        const next = nextContent < lines.length ? LIST_ITEM.exec(lines[nextContent]) : null;
        const continuesList =
          next && !HORIZONTAL_RULE.test(lines[nextContent]) && markerOf(next) === marker;
        if (!continuesList) break;
        loose = true;
        i = nextContent;
      }
    }
    const match = LIST_ITEM.exec(lines[i]);
    if (!match || HORIZONTAL_RULE.test(lines[i]) || markerOf(match) !== marker) break;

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
    items.push({ t: 'item', task, line: itemLine, c: parseBlocks(item.body, itemLine, ctx) });
  }
  return [{ t: 'list', m: marker, ordered, start: startNumber, loose, c: items }, i];
}
