/**
 * Spreadsheet text <-> rows of cells.
 * Excel, Google Sheets and LibreOffice put tab-separated values (TSV) on the clipboard as
 * plain text: cells are separated by tabs, rows by line breaks, and a cell that contains a tab,
 * a line break or a double quote is wrapped in double quotes (with `"` written as `""`).
 * No DOM needed, so this runs in Node and is unit tested directly.
 */

/**
 * Split spreadsheet text into rows of cells.
 * @param {string} text
 * @returns {string[][]} rows of cell text (no rows for empty text)
 */
export function parseTsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let atCellStart = true; // a quote only opens a quoted cell at the very start of a cell
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"' && atCellStart) {
      // Quoted cell: read up to the closing quote. A doubled quote inside is a literal quote.
      for (i++; i < text.length; i++) {
        if (text[i] !== '"') cell += text[i];
        else if (text[i + 1] === '"') cell += text[i++];
        else break;
      }
      atCellStart = false;
    } else if (char === '\t') {
      row.push(cell);
      cell = '';
      atCellStart = true;
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++; // Windows line break
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      atCellStart = true;
    } else {
      cell += char;
      atCellStart = false;
    }
  }
  // The last row usually has no line break after it. Excel does add one, and that must not
  // turn into an extra empty row.
  if (!atCellStart || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** Wrap a cell in quotes when leaving it bare would change the number of cells or rows. */
const quoteIfNeeded = (value) =>
  /[\t\r\n"]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;

/**
 * Join rows of cells into spreadsheet text that Excel and Google Sheets paste cell by cell.
 * @param {string[][]} rows
 * @returns {string}
 */
export const toTsv = (rows) => rows.map((row) => row.map(quoteIfNeeded).join('\t')).join('\n');
