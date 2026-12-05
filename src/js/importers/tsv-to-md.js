/**
 * Spreadsheet text -> Markdown table. Used when tab-separated text is pasted (Google Sheets,
 * a terminal, a text file) and there is no richer HTML version on the clipboard.
 * Cell values are literal text, so Markdown characters in them are escaped.
 */

import { parseTsv } from '../utils/tsv.js';
import { escapeMarkdown } from './html-to-md.js';

/**
 * @param {string} text clipboard plain text
 * @returns {string|null} a Markdown table, or null when the text does not look like a table
 */
export function tsvToMd(text) {
  const rows = parseTsv(text);
  const columnCount = rows.length ? rows[0].length : 0;
  // Everyday text must stay text: a table needs a header and a body, at least two columns,
  // the same number of cells on every line, and no blank header (indented code starts with a tab).
  if (rows.length < 2 || columnCount < 2) return null;
  if (rows.some((row) => row.length !== columnCount)) return null;
  if (rows[0].some((cell) => cell.trim() === '')) return null;

  const formatRow = (cells) =>
    '| ' +
    cells.map((cell) => escapeMarkdown(cell.replace(/\s*[\r\n]+\s*/g, ' ').trim())).join(' | ') +
    ' |';
  const [headRow, ...bodyRows] = rows;
  return [formatRow(headRow), '|' + ' --- |'.repeat(columnCount), ...bodyRows.map(formatRow)].join(
    '\n'
  );
}
