/**
 * An HTML `<table>` read into rows and cells. Rows and cells are searched for at any depth, because
 * with their closing tags left out (`<td>a<td>b`) the parser nests one inside the other.
 */

import { visibility } from '../html-nodes.js';
import { attribute, alignmentOf, htmlToBlocks } from './html.js';

const CELLS = ['td', 'th'];
const isText = (node) => node.t === 'htext' && node.v.trim() !== '';

const span = (node, name) => {
  const value = Number.parseInt(attribute(node, name) ?? '1', 10);
  return value > 0 ? value : 1;
};

/**
 * @param {object} table the `<table>` element
 * @param {string} [align] inherited text alignment
 * @returns {object[]|null} block nodes (stray text, caption, table), or null without any row
 */
export function htmlTableBlocks(table, align) {
  const rows = [];
  const captions = [];
  const stray = [];

  /** The content of a cell: everything in it except the cells and rows nested by accident. */
  const contentOf = (nodes, found) =>
    nodes.filter((node) => {
      if (node.t !== 'el' || node.close || !['tr', ...CELLS].includes(node.n)) return true;
      found.push(node);
      return false;
    });

  const walk = (nodes, state) => {
    for (const node of nodes) {
      if (node.t !== 'el') {
        if (isText(node)) stray.push(node);
        continue;
      }
      if (node.close || visibility(node) === 'drop') continue;
      const own = alignmentOf(node) ?? state.align;
      if (node.n === 'tr') {
        const row = { cells: [], head: state.head };
        rows.push(row);
        walk(node.c ?? [], { ...state, row, align: own });
      } else if (CELLS.includes(node.n)) {
        if (!state.row) rows.push((state.row = { cells: [], head: state.head }));
        const nested = [];
        const content = contentOf(node.c ?? [], nested);
        state.row.cells.push({
          nodes: content, // for outputs that only want the words
          blocks: htmlToBlocks(content, own),
          align: own,
          header: node.n === 'th',
          colSpan: span(node, 'colspan'),
          rowSpan: span(node, 'rowspan'),
        });
        walk(nested, state);
      } else if (node.n === 'caption') {
        captions.push({ t: 'p', c: node.c ?? [], align: own ?? 'center' });
      } else if (['thead', 'tbody', 'tfoot', 'colgroup', 'col'].includes(node.n)) {
        walk(node.c ?? [], { head: node.n === 'thead', align: own });
      } else {
        stray.push(node); // a browser puts this before the table
      }
    }
  };
  walk(table.c ?? [], { head: false, align });

  const filled = rows.filter((row) => row.cells.length);
  if (!filled.length) return null;
  // `<td>`, a blank line, Markdown: the cells are still empty when this HTML block ends. An empty
  // grid ahead of the text would be wrong, so leave it out.
  const empty = filled.every((row) => row.cells.every((cell) => !cell.blocks.length));
  if (table.x === undefined && empty) return null;
  const model = {
    align: ['center', 'right'].includes(attribute(table, 'align')?.toLowerCase())
      ? attribute(table, 'align').toLowerCase()
      : undefined,
    rows: filled.map((row) => ({
      cells: row.cells,
      header: row.head || row.cells.every((cell) => cell.header),
    })),
  };
  return [...htmlToBlocks(stray, align), ...captions, { t: 'table', model }];
}
