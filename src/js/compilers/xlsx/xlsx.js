/**
 * AST -> .xlsx bytes, for tables only: one tab per table, named after the heading above it.
 * Text is stored as inline strings, so nothing in a document can run as a formula.
 * No DOM, so it runs in Node.
 */
import { toPlain } from '../plain.js';
import { htmlTreeToText } from '../html-nodes.js';
import { htmlToBlocks } from '../docx/html.js';
import { XML_HEADER, cleanXml, escapeXml } from '../docx/xml.js';
import { zipStore } from '../docx/zip.js';

const MAX_TABS = 100;
const MAX_CELL = 32767; // Excel's limit for one cell
const MAX_SPAN = 100; // a wider colspan is a mistake, not a table
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
/** A number Excel can hold exactly: no leading zeros (phone numbers, codes) and short. */
const NUMBER = /^-?(0|[1-9]\d{0,14})(\.\d{1,10})?$/;

const inline = (nodes) => toPlain({ t: 'doc', c: [{ t: 'p', c: nodes }] }).replace(/\n+$/, '');

/** A tab name Excel accepts: 31 characters, none of []:*?/\\, unique whatever the case. */
function tabName(title, used) {
  const base =
    cleanXml(title)
      .replace(/[\[\]:*?/\\\s]+/g, ' ')
      .replace(/^['\s]+|['\s]+$/g, '') || 'Sheet';
  for (let n = 1; ; n++) {
    const suffix = n > 1 ? ` (${n})` : '';
    const name = base.slice(0, 31 - suffix.length).replace(/['\s]+$/, '') + suffix;
    const key = name.toLowerCase();
    if (key !== 'history' && !used.has(key)) {
      used.add(key);
      return name;
    }
  }
}

/**
 * An HTML table's cells as a grid. A cell covering several rows or columns is merged: its text is
 * in the first place and the others stay empty, so later cells keep their columns.
 */
function htmlGrid({ rows }) {
  const grid = rows.map(({ header }) => ({ cells: [], bold: header }));
  const merges = [];
  rows.forEach((row, r) => {
    let c = 0;
    for (const cell of row.cells) {
      while (grid[r].cells[c] !== undefined) c++;
      // Stop short of a cell reaching down from above: Excel rejects overlapping merges.
      let width = 1;
      while (width < Math.min(cell.colSpan, MAX_SPAN) && grid[r].cells[c + width] === undefined)
        width++;
      const height = Math.min(cell.rowSpan, rows.length - r);
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) grid[r + y].cells[c + x] = '';
      grid[r].cells[c] = htmlTreeToText(cell.nodes);
      if (width > 1 || height > 1)
        merges.push(`${column(c)}${r + 1}:${column(c + width - 1)}${r + height}`);
      c += width;
    }
  });
  // Rows may be of different lengths; fill the holes.
  for (const row of grid) row.cells = Array.from(row.cells, (value) => value ?? '');
  return { rows: grid, merges };
}

function markdownGrid(node) {
  const rows = [{ cells: node.head.map(inline), bold: true }];
  for (const row of node.rows) rows.push({ cells: row.map(inline) });
  return { rows, merges: [] };
}

/** Every table, Markdown or HTML, also those inside lists, quotes and collapsible sections. */
function toTabs(blocks) {
  const tabs = [];
  let heading = '';
  const visit = (node) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== 'object') return;
    if (node.t === 'htmlblock') return visit(htmlToBlocks(node.c));
    if (node.t === 'h') {
      const isHtml = node.c.some((child) => child.t === 'htext');
      heading = isHtml ? htmlTreeToText(node.c) : inline(node.c);
    }
    if (node.t !== 'table') return Object.values(node).forEach(visit);
    if (tabs.length >= MAX_TABS) throw new RangeError(`more than ${MAX_TABS} tables`);
    const grid = node.model ? htmlGrid(node.model) : markdownGrid(node);
    tabs.push({ title: heading || `Table ${tabs.length + 1}`, ...grid });
    // A table inside a cell of this one gets its own tab too.
    node.model?.rows.forEach((row) => row.cells.forEach((cell) => visit(cell.blocks)));
  };
  visit(blocks);
  return tabs;
}

function column(index) {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26))
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

function cell(value, ref, bold) {
  const style = bold ? ' s="1"' : '';
  if (!bold && NUMBER.test(value) && value.replace(/\D/g, '').length <= 15)
    return `<c r="${ref}"><v>${value}</v></c>`;
  const text = escapeXml(value.slice(0, MAX_CELL));
  return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${text}</t></is></c>`;
}

function sheetXml({ rows, merges }) {
  const data = rows
    .map(({ cells, bold }, r) => {
      const xml = cells.map((value, c) => cell(value, column(c) + (r + 1), bold)).join('');
      return `<row r="${r + 1}">${xml}</row>`;
    })
    .join('');
  const width = Math.max(...rows.map((row) => row.cells.length));
  const cols = `<cols><col min="1" max="${width}" width="24" customWidth="1"/></cols>`;
  const merged = merges.length
    ? `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`
    : '';
  return `${XML_HEADER}<worksheet xmlns="${MAIN}">${cols}<sheetData>${data}</sheetData>${merged}</worksheet>`;
}

const rels = (list) =>
  `${XML_HEADER}<Relationships xmlns="${PKG}/relationships">` +
  list
    .map(
      ([type, target], i) =>
        `<Relationship Id="rId${i + 1}" Type="${REL}/${type}" Target="${target}"/>`
    )
    .join('') +
  '</Relationships>';

const STYLES = `${XML_HEADER}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/**
 * @param {{c: object[]}} ast
 * @returns {Uint8Array|null} null when the document has no table
 */
export function toXlsx(ast) {
  const used = new Set();
  const tabs = toTabs(ast.c).map((tab) => ({ ...tab, name: tabName(tab.title, used) }));
  if (!tabs.length) return null;
  const part = (name, type) =>
    `<Override PartName="/xl/${name}" ContentType="${TYPE}.${type}+xml"/>`;
  const types =
    `${XML_HEADER}<Types xmlns="${PKG}/content-types">` +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    part('workbook.xml', 'sheet.main') +
    part('styles.xml', 'styles') +
    tabs.map((_, i) => part(`worksheets/sheet${i + 1}.xml`, 'worksheet')).join('') +
    '</Types>';
  const sheets = tabs
    .map((tab, i) => `<sheet name="${escapeXml(tab.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join('');
  return zipStore([
    { name: '[Content_Types].xml', data: types },
    { name: '_rels/.rels', data: rels([['officeDocument', 'xl/workbook.xml']]) },
    {
      name: 'xl/workbook.xml',
      data: `${XML_HEADER}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${sheets}</sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: rels([
        ...tabs.map((_, i) => ['worksheet', `worksheets/sheet${i + 1}.xml`]),
        ['styles', 'styles.xml'],
      ]),
    },
    { name: 'xl/styles.xml', data: STYLES },
    ...tabs.map((tab, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(tab) })),
  ]);
}
