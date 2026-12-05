/**
 * Copy, cut, paste and delete for selected table cells, so values move to and from Excel,
 * Google Sheets and LibreOffice.
 *
 * Copy puts two versions on the clipboard: tab-separated text (what spreadsheets read cell by
 * cell) and an HTML table (what Docs, Word and mail keep formatted). Paste reads the same two,
 * preferring the text. Pasted values start at the active cell and the table grows if they run
 * past its edge. One value pasted over a selected block fills the whole block, like Excel.
 */

import { rt } from './dom.js';
import { toast, writeRichClipboard } from './clipboard.js';
import { scheduleUpdate } from './preview.js';
import { parseTsv, toTsv } from '../utils/tsv.js';
import {
  positionOf,
  tableRange,
  rangeSize,
  textRows,
  rangeToHtml,
  fillRange,
  pasteValues,
} from './table-cells.js';
import {
  getTableSelection,
  selectCells,
  stripSelectionMarks,
  caretCell,
  keyboardInside,
} from './table-grid.js';

const describe = ({ rows, columns }) =>
  rows === 1 && columns === 1 ? 'cell' : `${rows} × ${columns} cells`;

/** Line breaks cannot live in a Markdown table cell. */
const oneLine = (value) => value.replace(/\s*[\r\n]+\s*/g, ' ');

function copyPayload({ table, range }) {
  return {
    html: rangeToHtml(table, range),
    text: toTsv(textRows(table, range)),
    size: rangeSize(range),
  };
}

/**
 * Edit a copy of a table in the rich editor and swap it in with insertHTML. Going through the
 * browser's own editing command keeps Ctrl+Z working: one Undo brings the old table back.
 * @param {(copy: HTMLTableElement) => object} edit changes the copy and returns the range it touched
 * @returns {{table: HTMLTableElement, range: object}|null} the new table and that range
 */
function editTable(table, edit) {
  const index = [...rt.querySelectorAll('table')].indexOf(table);
  const copy = table.cloneNode(true);
  stripSelectionMarks(copy);
  const range = edit(copy);
  const whole = document.createRange();
  whole.selectNode(table);
  const selection = getSelection();
  selection.removeAllRanges();
  selection.addRange(whole);
  document.execCommand('insertHTML', false, copy.outerHTML);
  scheduleUpdate();
  const fresh = rt.querySelectorAll('table')[index];
  return fresh ? { table: fresh, range } : null;
}

function selectRange(table, range) {
  selectCells(
    rt,
    table,
    { row: range.top, column: range.left },
    { row: range.bottom, column: range.right }
  );
}

function clearCells({ table, range }) {
  const result = editTable(table, (copy) => (fillRange(copy, range, ''), range));
  if (result) selectRange(result.table, result.range);
}

function handleCopy(event, isCut) {
  const selection = getTableSelection();
  if (!selection || !keyboardInside(selection.root) || !event.clipboardData) return;
  const { html, text, size } = copyPayload(selection);
  event.preventDefault();
  event.clipboardData.setData('text/html', html);
  event.clipboardData.setData('text/plain', text);
  if (isCut && selection.root === rt) {
    clearCells(selection);
    toast('Cut ' + describe(size));
  } else {
    toast('Copied ' + describe(size));
  }
}

/** Copy the selected cells without a keyboard shortcut (the bar's Copy button). */
export async function copyTableSelection() {
  let selection = getTableSelection();
  if (!selection) {
    const cell = caretCell();
    if (!cell) return;
    const position = positionOf(cell);
    selectCells(rt, cell.closest('table'), position, position);
    selection = getTableSelection();
  }
  const { html, text, size } = copyPayload(selection);
  await writeRichClipboard(html, text);
  toast('Copied ' + describe(size));
}

/** Rows of text from the clipboard, or null when it holds no text. */
function clipboardValues(data) {
  const rows = parseTsv(data.getData('text/plain'));
  if (rows.length > 1 || (rows[0] && rows[0].length > 1)) return rows;
  // No tabs in the text: a spreadsheet may still have sent an HTML table with several cells.
  const html = data.getData('text/html');
  const table = html && new DOMParser().parseFromString(html, 'text/html').querySelector('table');
  if (table) {
    const cells = textRows(table, tableRange(table));
    if (cells.length > 1 || cells[0].length > 1) return cells;
  }
  return rows.length ? rows : null;
}

/**
 * Paste into the table that holds the selection or the caret. Called first by the rich
 * editor's paste handler.
 * @param {ClipboardEvent} event
 * @returns {boolean} true when the paste was handled here
 */
export function pasteIntoTable(event) {
  const data = event.clipboardData;
  const selection = getTableSelection();
  const grid = selection && selection.root === rt ? selection : null;
  const cell = grid ? null : caretCell();
  if (!data || (!grid && !cell)) return false;
  const values = clipboardValues(data);
  if (!values) return false;
  event.preventDefault();
  const rows = values.map((row) => row.map(oneLine));
  const isSingleValue = rows.length === 1 && rows[0].length === 1;

  if (isSingleValue && !grid) {
    document.execCommand('insertText', false, rows[0][0]); // ordinary typing in one cell
    return true;
  }
  const table = grid ? grid.table : cell.closest('table');
  const start = grid ? { row: grid.range.top, column: grid.range.left } : positionOf(cell);
  const result = editTable(table, (copy) => {
    if (!isSingleValue) return pasteValues(copy, start.row, start.column, rows);
    fillRange(copy, grid.range, rows[0][0]);
    return grid.range;
  });
  if (result) {
    selectRange(result.table, result.range);
    toast('Pasted ' + describe(rangeSize(result.range)));
  }
  return true;
}

/** Delete / Backspace empties the selected cells instead of deleting the table's markup. */
function onKeyDown(event) {
  if (event.key !== 'Delete' && event.key !== 'Backspace') return;
  const selection = getTableSelection();
  if (!selection || selection.root !== rt || !keyboardInside(rt)) return;
  event.preventDefault();
  clearCells(selection);
}

/** Wire copy, cut and delete. (Paste is called from the rich editor's own paste handler.) */
export function initTableClipboard() {
  document.addEventListener('copy', (event) => handleCopy(event, false));
  document.addEventListener('cut', (event) => handleCopy(event, true));
  document.addEventListener('keydown', onKeyDown);
}
