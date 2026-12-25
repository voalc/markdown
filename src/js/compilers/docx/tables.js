/**
 * Tables, from Markdown or HTML. Word needs every column width up front (`w:tblGrid`), so they are
 * estimated from the text, and a cell spanning rows is written again in each row it covers
 * (`w:vMerge`).
 */

import { plainText } from './text.js';
import { paragraph } from './runs.js';
import { htmlToBlocks } from './html.js';
import { INDENT_STEP } from './numbering.js';

/** Word refuses tables with more columns than this. */
const MAX_COLUMNS = 63;
/** Narrower columns than this leave no room for text. */
const MIN_COLUMN = 300;
const MARGIN = 100;
const SIDES = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'];

/** A Markdown `table` node in the shape HTML tables are read into (html-table.js). */
export function tableModel(node) {
  const row = (cells, header) => ({
    header,
    cells: cells.map((content, column) => ({
      blocks: [{ t: 'p', c: content }],
      align: node.al[column] ?? undefined,
      header,
      colSpan: 1,
      rowSpan: 1,
    })),
  });
  return { rows: [row(node.head, true), ...node.rows.map((cells) => row(cells, false))] };
}

/** Give every cell its column; `grid[r][c]` is what sits there, spans included. */
function place(rows) {
  const grid = rows.map(() => []);
  rows.forEach((row, r) => {
    let column = 0;
    for (const cell of row.cells) {
      while (grid[r][column]) column++;
      if (column >= MAX_COLUMNS + 1) break;
      const span = Math.min(cell.colSpan, MAX_COLUMNS + 1);
      const height = Math.min(cell.rowSpan, rows.length - r);
      for (let y = 0; y < height; y++)
        for (let x = 0; x < span; x++) grid[r + y][column + x] ??= { cell, first: y === 0, x };
      column += span;
    }
  });
  return grid;
}

/** How wide a picture in a cell wants to be, in twips; 0 when it will not be drawn. */
function pictureWidth(node, context) {
  const value = (name) => node.a?.find((a) => a.n.toLowerCase() === name && !a.u)?.v;
  const url = node.t === 'img' ? node.url : node.n === 'img' && value('src');
  const picture = url && context.picture(url);
  if (!picture) return 0;
  // A percentage follows the column, so it asks for nothing of its own.
  const given = value('width');
  return (given?.endsWith('%') ? 0 : Number.parseFloat(given) || picture.width) * 15;
}

/** Lines of text and pictures in a cell, with the list indent in front: what decides its width. */
function measure(value, found, indent = 0) {
  if (Array.isArray(value)) value.forEach((entry) => measure(entry, found, indent));
  else if (value && typeof value === 'object') {
    // HTML inside a list item or fold is still unread here.
    if (value.t === 'htmlblock') return measure(htmlToBlocks(value.c), found, indent);
    const lines =
      value.t === 'p' || value.t === 'h'
        ? plainText(value.c).split('\n')
        : value.t === 'code'
          ? value.v.split('\n')
          : [];
    found.lines.push(...lines.map((text) => ({ text, indent })));
    const picture = pictureWidth(value, found.context);
    if (picture) found.picture = Math.max(found.picture, picture + indent);
    const inner = value.t === 'list' ? indent + INDENT_STEP : indent;
    for (const key of ['sum', 'head', 'rows', 'c', 'model', 'cells', 'blocks'])
      measure(value[key], found, inner);
  }
  return found;
}

/**
 * Column widths in twips: as wide as the text asks for, and no wider than the page. When that is
 * too much, every column keeps its longest word if it can and the rest is shared out.
 */
function columnWidths(grid, columns, available, context) {
  const charWidth = context.look.size * 5;
  const wanted = Array(columns).fill(MIN_COLUMN * 2);
  const least = Array(columns).fill(MIN_COLUMN);
  const padding = 2 * MARGIN + 40;
  for (const row of grid) {
    row.forEach((slot, column) => {
      if (!slot?.first) return;
      const { lines, picture } = measure(slot.cell.blocks, { lines: [], picture: 0, context });
      const span = slot.cell.colSpan;
      const longest = (size) =>
        Math.max(0, ...lines.map((l) => l.indent + size(l.text) * charWidth));
      const line = longest((text) => text.length);
      const word = longest((text) =>
        Math.min(20, Math.max(...text.split(/\s+/).map((w) => w.length)))
      );
      const share = (size) => Math.min(available, size + padding) / span;
      wanted[column] = Math.max(wanted[column], share(Math.max(line, picture)));
      least[column] = Math.max(least[column], share(word));
    });
  }
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  if (sum(wanted) <= available) return wanted.map(Math.floor);
  const spare = available - sum(least);
  if (spare <= 0) return least.map((w) => Math.floor((w / sum(least)) * available));
  const extra = wanted.map((w, i) => Math.max(0, w - least[i]));
  return least.map((w, i) => Math.floor(w + (spare * extra[i]) / sum(extra)));
}

function tableProperties(width, align, indent, color) {
  const borders = SIDES.map(
    (side) => `<w:${side} w:val="single" w:sz="6" w:space="0" w:color="${color}"/>`
  ).join('');
  const position = align
    ? `<w:jc w:val="${align}"/>`
    : indent
      ? `<w:tblInd w:w="${indent}" w:type="dxa"/>`
      : '';
  return (
    `<w:tblPr><w:tblW w:w="${width}" w:type="dxa"/>${position}<w:tblBorders>${borders}</w:tblBorders>` +
    '<w:tblLayout w:type="fixed"/><w:tblCellMar>' +
    `<w:top w:w="60" w:type="dxa"/><w:left w:w="${MARGIN}" w:type="dxa"/>` +
    `<w:bottom w:w="60" w:type="dxa"/><w:right w:w="${MARGIN}" w:type="dxa"/></w:tblCellMar></w:tblPr>`
  );
}

/**
 * @param {{rows: object[], align?: string}} table from tableModel() or html-table.js
 * @param {ReturnType<import('./context.js').createContext>} context
 * @param {{width: number, indent: number}} container
 * @param {(blocks: object[], inner: object) => string} compile the block compiler
 * @returns {string} the table and the paragraph that must follow it
 */
export function tableToDocx(table, context, container, compile) {
  const grid = place(table.rows);
  const columns = Math.max(0, ...grid.map((row) => row.length));
  const available = container.width - container.indent;
  if (!columns) return '';
  // Too many columns to draw: keep the content, one cell after the other.
  if (columns > MAX_COLUMNS || available / columns < MIN_COLUMN) {
    const blocks = table.rows.flatMap((row) => row.cells.flatMap((cell) => cell.blocks));
    return compile(blocks, { width: container.width, indent: container.indent });
  }
  const { colors } = context.look;
  const widths = columnWidths(grid, columns, available, context);
  const total = widths.reduce((a, b) => a + b, 0);

  const cellXml = (slot, column) => {
    const span = slot ? Math.min(slot.cell.colSpan, columns - column) : 1;
    const width = widths.slice(column, column + span).reduce((a, b) => a + b, 0);
    const cell = slot?.cell;
    let merge = '';
    if (cell?.rowSpan > 1) merge = slot.first ? '<w:vMerge w:val="restart"/>' : '<w:vMerge/>';
    const properties =
      `<w:tcW w:w="${width}" w:type="dxa"/>` +
      (span > 1 ? `<w:gridSpan w:val="${span}"/>` : '') +
      merge +
      (cell?.header ? `<w:shd w:val="clear" w:color="auto" w:fill="${colors.code}"/>` : '');
    let body = slot?.first
      ? compile(cell.blocks, {
          width: width - 2 * MARGIN,
          style: 'TableText',
          align: cell.align,
          format: cell.header ? { bold: true } : undefined,
        })
      : '';
    // A cell has to end with a paragraph.
    if (!body.endsWith('</w:p>')) body += paragraph('', { style: 'TableText' });
    return { xml: `<w:tc><w:tcPr>${properties}</w:tcPr>${body}</w:tc>`, span };
  };

  let leading = true; // header rows repeat on each page only when they come first
  const rows = grid.map((slots, r) => {
    leading &&= table.rows[r].header;
    let cells = '';
    for (let column = 0; column < columns;) {
      const { xml, span } = cellXml(slots[column], column);
      cells += xml;
      column += span;
    }
    return `<w:tr>${leading ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${cells}</w:tr>`;
  });

  return (
    `<w:tbl>${tableProperties(total, table.align, container.indent, colors.border)}` +
    `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>` +
    `${rows.join('')}</w:tbl>${paragraph('', { style: 'Spacer' })}`
  );
}
