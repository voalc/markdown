/**
 * Small bar above a table that follows the selection: Cell, Row, Column and Table select that
 * part of the table around the active cell, and Copy copies it. It appears when the caret is in
 * a table cell (rich editor) or a cell is selected (preview), and works with touch, where there
 * is no drag-to-select. Like the link bar, it never takes focus from the editor.
 */

import { $, rt } from './dom.js';
import { positionOf, gridOf, rowRange, columnRange, tableRange } from './table-cells.js';
import { getTableSelection, selectCells, caretCell, onTableSelectionChange } from './table-grid.js';
import { copyTableSelection } from './table-clipboard.js';

const bar = $('tgBar');
const GAP = 6;

/** What the bar acts on: the selected table and its active cell, else the cell with the caret. */
function target() {
  const selection = getTableSelection();
  if (selection) return { root: selection.root, table: selection.table, at: selection.anchor };
  const cell = caretCell();
  return cell ? { root: rt, table: cell.closest('table'), at: positionOf(cell) } : null;
}

/** Show the bar above the table (or stuck to the top of the pane when the table starts above it). */
function refresh() {
  const found = target();
  const active = found && (gridOf(found.table)[found.at.row] || [])[found.at.column];
  if (!active) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  const tableBox = found.table.getBoundingClientRect();
  const paneBox = found.root.getBoundingClientRect();
  if (tableBox.bottom < paneBox.top + bar.offsetHeight || tableBox.top > paneBox.bottom) {
    bar.hidden = true; // the table is scrolled out of view
    return;
  }
  const top = Math.max(tableBox.top - bar.offsetHeight - GAP, paneBox.top + GAP);
  bar.style.top = top + 'px';
  bar.style.left = Math.max(8, Math.min(tableBox.left, innerWidth - bar.offsetWidth - 8)) + 'px';
}

function onClick(event) {
  const button = event.target.closest('button');
  const found = button && target();
  if (!found) return;
  const { root, table, at } = found;
  if (button.dataset.tg === 'copy') return copyTableSelection();
  const range = {
    cell: { top: at.row, bottom: at.row, left: at.column, right: at.column },
    row: rowRange(table, at.row),
    column: columnRange(table, at.column),
    table: tableRange(table),
  }[button.dataset.tg];
  // The active cell stays where it was, so Row then Column acts on the same cell.
  if (range) selectCells(root, table, at, at, range);
}

/** Wire the table bar. */
export function initTableBar() {
  bar.addEventListener('click', onClick);
  // Keep the editor's caret and focus while a bar button is pressed.
  bar.addEventListener('pointerdown', (event) => {
    if (event.target.closest('button')) event.preventDefault();
  });
  onTableSelectionChange(refresh);
  document.addEventListener('selectionchange', refresh);
  document.addEventListener('scroll', refresh, true);
  addEventListener('resize', refresh);
}
