/**
 * Spreadsheet-style cell selection for tables, in the preview and in the rich-text editor.
 *
 * One selection exists at a time: a table, an anchor cell (the active one), a focus cell and
 * the selected range. Dragging and Shift+click make the range the rectangle between anchor and
 * focus; the bar can select a whole row or column while the active cell stays where it was.
 * It is drawn with CSS classes on the
 * cells, which the HTML -> Markdown conversion ignores, so nothing leaks into the document.
 *
 * Ways to select: drag across cells, Shift+click, Shift+Arrow, and the table bar (table-bar.js)
 * for a whole cell, row, column or table. A plain click in the rich editor just places the
 * caret as usual; the grid selection only starts once the mouse crosses into another cell.
 * Copy, cut, paste and delete live in table-clipboard.js.
 */

import { rt, pv } from './dom.js';
import {
  CELL_SELECTOR,
  gridOf,
  cellsIn,
  columnCount,
  positionOf,
  rangeBetween,
} from './table-cells.js';

const SELECTED = 'tg-sel';
const ACTIVE = 'tg-act';
const ROOTS = [rt, pv];
const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

let current = null; // { root, table, anchor, focus, range } or null
let painted = []; // cells that currently carry a CSS class
let drag = null; // { root, table, start, crossed } while the mouse button is down
const listeners = [];

/** Be told whenever the selection changes (the table bar follows it). */
export const onTableSelectionChange = (listener) => listeners.push(listener);
const notify = () => listeners.forEach((listener) => listener());

/** Take our marker classes off a cell, without leaving an empty class attribute behind. */
function unmark(cell) {
  cell.classList.remove(SELECTED, ACTIVE);
  if (!cell.getAttribute('class')) cell.removeAttribute('class');
}

/** Remove our marker classes from a copy of a table before it is turned into HTML. */
export function stripSelectionMarks(element) {
  element.querySelectorAll(`.${SELECTED},.${ACTIVE}`).forEach(unmark);
}

function paint() {
  painted.forEach((cell) => unmark(cell));
  painted = [];
  ROOTS.forEach((root) => root.classList.remove('tg-on'));
  if (!current) return;
  const { root, table, anchor, range } = current;
  painted = cellsIn(table, range).flat();
  painted.forEach((cell) => cell.classList.add(SELECTED));
  const active = (gridOf(table)[anchor.row] || [])[anchor.column];
  if (active) {
    active.classList.add(ACTIVE);
    painted.push(active);
  }
  root.classList.add('tg-on');
}

/**
 * The current selection, or null. A table that was redrawn away (the preview is rebuilt on
 * every edit) no longer counts.
 * @returns {{root: HTMLElement, table: HTMLTableElement, anchor: object, focus: object, range: object}|null}
 */
export function getTableSelection() {
  if (current && !current.root.contains(current.table)) {
    current = null;
    painted = [];
  }
  if (!current) return null;
  return { ...current };
}

/** Keep a caret in the active cell so typing and the browser's own commands still work there. */
function collapseToActiveCell() {
  if (!current) return;
  const active = (gridOf(current.table)[current.anchor.row] || [])[current.anchor.column];
  if (active) getSelection().collapse(active, 0);
}

/**
 * Select cells; `anchor` is the active cell. Without `range`, the selection is the rectangle
 * between `anchor` and `focus`.
 */
export function selectCells(root, table, anchor, focus, range = rangeBetween(anchor, focus)) {
  current = { root, table, anchor, focus, range };
  paint();
  if (root === rt) collapseToActiveCell();
  notify();
}

export function clearTableSelection() {
  if (!current) return;
  current = null;
  paint();
  notify();
}

const samePosition = (a, b) => a.row === b.row && a.column === b.column;

/** Move the focus corner (the one opposite the active cell) and redraw. */
function extendSelection(focus) {
  if (!current || samePosition(current.focus, focus)) return;
  current.focus = focus;
  current.range = rangeBetween(current.anchor, focus);
  paint();
  notify();
}

/** The rich editor's cell that holds the caret or all of the selected text, or null. */
export function caretCell() {
  if (rt.hidden) return null;
  const selection = getSelection();
  if (!selection.rangeCount) return null;
  const cellOf = (node) => {
    const element = node && (node.nodeType === 1 ? node : node.parentElement);
    const cell = element && element.closest(CELL_SELECTOR);
    return cell && rt.contains(cell) ? cell : null;
  };
  // A selection that runs across several cells (or the whole table) belongs to no single cell.
  const first = cellOf(selection.anchorNode);
  return first && first === cellOf(selection.focusNode) ? first : null;
}

/** Whether key presses and clipboard events are meant for this pane right now. */
export function keyboardInside(root) {
  const focused = document.activeElement;
  if (root === rt) return rt.contains(focused);
  return !focused || focused === document.body || pv.contains(focused);
}

const cellAt = (target) => (target instanceof Element ? target.closest(CELL_SELECTOR) : null);
const rootOf = (node) => ROOTS.find((root) => root.contains(node));

/**
 * Undo can leave a whole table selected. Pressing inside a selection starts dragging it around
 * instead of selecting, so a selection that spans several cells has to go before a drag starts.
 */
function dropSelectionSpanningCells() {
  if (!caretCell() && getSelection().rangeCount) getSelection().removeAllRanges();
}

/**
 * Shift+click: grow the selection to the clicked cell, or start one from the caret's cell in
 * the rich editor. Returns false when there is nothing to extend from.
 */
function extendWithShiftClick(event, root, table, position) {
  if (current && current.table === table) {
    event.preventDefault();
    extendSelection(position);
    return true;
  }
  const caret = !current && root === rt ? caretCell() : null;
  if (caret && caret.closest('table') === table) {
    event.preventDefault();
    selectCells(root, table, positionOf(caret), position);
    return true;
  }
  return false;
}

function onMouseDown(event) {
  const target = event.target;
  if (event.button !== 0 || (target instanceof Element && target.closest('#tgBar'))) return;
  const root = rootOf(target);
  const cell = root && cellAt(target);
  const table = cell && cell.closest('table');
  if (!cell || !root.contains(table)) {
    drag = null;
    clearTableSelection(); // a click anywhere else ends the selection
    return;
  }
  const position = positionOf(cell);
  if (event.shiftKey && extendWithShiftClick(event, root, table, position)) return;

  if (root === rt && !event.shiftKey) dropSelectionSpanningCells();
  // A plain press may turn into a drag; onMouseMove decides once the mouse leaves this cell.
  drag = { root, table, start: position, crossed: false };
  if (root === pv) {
    selectCells(pv, table, position, position); // the preview has no caret, so mark the cell
  } else {
    clearTableSelection(); // the rich editor just places its caret
  }
}

function onMouseMove(event) {
  if (!drag) return;
  if (!(event.buttons & 1)) {
    drag = null; // the button was released outside the window
    return;
  }
  const cell = cellAt(event.target);
  if (!cell || cell.closest('table') !== drag.table) return;
  const position = positionOf(cell);
  if (!drag.crossed) {
    if (position.row === drag.start.row && position.column === drag.start.column) return;
    // The mouse left the first cell: from here on this is a cell selection, not a text selection.
    drag.crossed = true;
    drag.root.classList.add('tg-drag');
    if (drag.root === pv) getSelection().removeAllRanges();
    selectCells(drag.root, drag.table, drag.start, position);
    return;
  }
  extendSelection(position);
}

function onMouseUp() {
  if (!drag) return;
  const { root, crossed } = drag;
  root.classList.remove('tg-drag');
  drag = null;
  // The browser keeps extending its own text selection while the mouse moves (it cannot be
  // stopped inside an editable area, only hidden), so once the button is up, put the caret back.
  if (crossed && root === rt) setTimeout(collapseToActiveCell, 0);
}

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function onKeyDown(event) {
  const selection = getTableSelection();
  if (!selection || !keyboardInside(selection.root)) return;
  const { root, table, focus } = selection;
  if (event.key === 'Escape') return clearTableSelection();
  const step = ARROWS[event.key];
  if (!step || event.ctrlKey || event.metaKey || event.altKey) {
    // Typing goes into the active cell, so the range is no longer what the user is working on.
    const isTyping =
      event.key === 'Enter' || (event.key.length === 1 && !event.ctrlKey && !event.metaKey);
    if (root === rt && isTyping) clearTableSelection();
    return;
  }
  if (root === rt && !event.shiftKey) return clearTableSelection(); // the caret moves on
  event.preventDefault();
  const next = {
    row: clamp(focus.row + step[0], 0, table.rows.length - 1),
    column: clamp(focus.column + step[1], 0, columnCount(table) - 1),
  };
  if (event.shiftKey) extendSelection(next);
  else selectCells(root, table, next, next);
}

/** Wire mouse and keyboard handling for tables in the preview and the rich editor. */
export function initTableGrid() {
  document.addEventListener('mousedown', onMouseDown);
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mouseup', onMouseUp);
  document.addEventListener('keydown', onKeyDown);
}
