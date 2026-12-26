/**
 * AST -> .xlsx bytes. Each level 1 or 2 heading starts a tab. Text goes in column A, one line per
 * row, and tables become real cells. Text is stored as inline strings, so nothing in a document
 * can run as a formula. No DOM, so it runs in Node.
 */
import { toPlain } from '../plain.js';
import { XML_HEADER, cleanXml, escapeXml } from '../docx/xml.js';
import { zipStore } from '../docx/zip.js';

const MAX_TABS = 100;
const MAX_CELL = 32767; // Excel's limit for one cell
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
/** A number Excel can hold exactly: no leading zeros (phone numbers, codes) and short. */
const NUMBER = /^-?(0|[1-9]\d{0,14})(\.\d{1,10})?$/;

const plain = (blocks) => toPlain({ t: 'doc', c: blocks }).replace(/\n+$/, '');
const inline = (nodes) => plain([{ t: 'p', c: nodes }]);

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

/** The document as tabs of rows: `[{ title, rows: [{ cells, bold }] }]`. */
function toTabs(blocks, title) {
  const tabs = [];
  let tab = null;
  const open = (name) => tabs.push((tab = { title: name, rows: [] }));
  for (const block of blocks) {
    // Past the limit, later headings stay in the last tab.
    if (block.t === 'h' && block.n <= 2 && tabs.length < MAX_TABS) open(inline(block.c));
    else if (!tab) open(title);
    if (block.t === 'table') {
      tab.rows.push({ cells: block.head.map(inline), bold: true });
      for (const row of block.rows) tab.rows.push({ cells: row.map(inline) });
    } else {
      const text = plain([block]);
      if (!text) continue;
      const bold = block.t === 'h';
      for (const line of text.split('\n')) tab.rows.push({ cells: [line], bold });
    }
    tab.rows.push({ cells: [] }); // a gap between blocks
  }
  if (!tabs.length) open(title);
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

function sheetXml({ rows }) {
  const data = rows
    .map(({ cells, bold }, r) => {
      const xml = cells.map((value, c) => cell(value, column(c) + (r + 1), bold)).join('');
      return `<row r="${r + 1}">${xml}</row>`;
    })
    .join('');
  const width = Math.max(1, ...rows.map((row) => row.cells.length));
  // Lone text lines may spill to the right; tables get readable columns.
  const cols = `<cols><col min="1" max="${width}" width="${width > 1 ? 24 : 90}" customWidth="1"/></cols>`;
  return `${XML_HEADER}<worksheet xmlns="${MAIN}">${cols}<sheetData>${data}</sheetData></worksheet>`;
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
 * @param {{title?: string}} [options] names the tab for text before the first heading
 * @returns {Uint8Array}
 */
export function toXlsx(ast, { title = 'Sheet' } = {}) {
  const used = new Set();
  const tabs = toTabs(ast.c, title).map((tab) => ({ ...tab, name: tabName(tab.title, used) }));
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
