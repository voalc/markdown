/**
 * Cell geometry and edits for tables in the preview and the rich-text editor.
 * Everything works on the <table> element passed in (no page elements are imported), so it
 * can be tested with jsdom. Tables come from Markdown, so they are plain grids with no
 * merged cells: grid[row][column] always exists for the columns a row has.
 *
 * A position is `{ row, column }` and a range is `{ top, left, bottom, right }` (inclusive).
 */

export const CELL_SELECTOR = 'td,th';

/** Cells as rows: gridOf(table)[row][column] is a <td> or <th>. */
export const gridOf = (table) => [...table.rows].map((row) => [...row.cells]);

export const columnCount = (table) =>
  Math.max(0, ...[...table.rows].map((row) => row.cells.length));

/** Where a cell sits in its table. */
export const positionOf = (cell) => ({ row: cell.parentElement.rowIndex, column: cell.cellIndex });

/** The smallest range that contains both positions. */
export const rangeBetween = (a, b) => ({
  top: Math.min(a.row, b.row),
  bottom: Math.max(a.row, b.row),
  left: Math.min(a.column, b.column),
  right: Math.max(a.column, b.column),
});

export const rowRange = (table, row) => ({
  top: row,
  bottom: row,
  left: 0,
  right: columnCount(table) - 1,
});

export const columnRange = (table, column) => ({
  top: 0,
  bottom: table.rows.length - 1,
  left: column,
  right: column,
});

export const tableRange = (table) => ({
  top: 0,
  bottom: table.rows.length - 1,
  left: 0,
  right: columnCount(table) - 1,
});

/** The cells inside a range, as rows (a short row simply contributes fewer cells). */
export const cellsIn = (table, range) =>
  gridOf(table)
    .slice(range.top, range.bottom + 1)
    .map((row) => row.slice(range.left, range.right + 1));

export const rangeSize = (range) => ({
  rows: range.bottom - range.top + 1,
  columns: range.right - range.left + 1,
});

/** What a spreadsheet would call the cell's value: its text, with non-breaking spaces made plain. */
export const cellText = (cell) => cell.textContent.replace(/\u00a0/g, ' ').trim();

/** The text of every cell in a range, as rows. */
export const textRows = (table, range) =>
  cellsIn(table, range).map((row) => row.map((cell) => cellText(cell)));

/** Pasted HTML cannot use our stylesheet, so borders are inline. Headers stay bold. */
const CELL_STYLE = 'border:1px solid #bbb;padding:4px 8px;';

/** A standalone HTML table of the cells in a range, for pasting into Docs, Word, Excel or mail. */
export function rangeToHtml(table, range) {
  const rows = cellsIn(table, range).map((row) => {
    const cells = row.map((cell) => {
      const tag = cell.tagName.toLowerCase();
      const style = CELL_STYLE + (tag === 'th' ? 'font-weight:bold;' : '');
      return `<${tag} style="${style}">${cell.innerHTML}</${tag}>`;
    });
    return `<tr>${cells.join('')}</tr>`;
  });
  return `<table style="border-collapse:collapse;">${rows.join('')}</table>`;
}

/** Make sure the table has at least `rows` x `columns` cells by adding empty ones below and right. */
export function growTable(table, rows, columns) {
  const doc = table.ownerDocument;
  while (table.rows.length < rows) {
    const body = table.tBodies[0] || table.appendChild(doc.createElement('tbody'));
    body.appendChild(doc.createElement('tr'));
  }
  for (const row of table.rows) {
    const isHeaderRow = row.parentElement.tagName === 'THEAD';
    while (row.cells.length < columns)
      row.appendChild(doc.createElement(isHeaderRow ? 'th' : 'td'));
  }
}

/** Set every cell in a range to the same text (an empty string clears them). */
export function fillRange(table, range, value) {
  for (const row of cellsIn(table, range)) for (const cell of row) cell.textContent = value;
}

/**
 * Write rows of text with the top-left value at (top, left). The table grows when the values
 * run past its edge, like a spreadsheet. Returns the range that was written.
 */
export function pasteValues(table, top, left, values) {
  const height = values.length;
  const width = Math.max(...values.map((row) => row.length));
  growTable(table, top + height, left + width);
  const grid = gridOf(table);
  values.forEach((rowValues, r) => {
    for (let c = 0; c < width; c++) grid[top + r][left + c].textContent = rowValues[c] ?? '';
  });
  return { top, left, bottom: top + height - 1, right: left + width - 1 };
}
