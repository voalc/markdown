/**
 * Export dialog: pick a theme, then download a standalone HTML file or a Word document, or save
 * a PDF.
 * PDF uses the browser's own print dialog ("Save as PDF"), because a PDF writer would be a runtime
 * dependency and printing gives selectable text, links and page breaks. The document is printed
 * from a hidden frame, so the app itself never changes.
 */

import { $ } from './dom.js';
import { buildAst } from './preview.js';
import { openMenu, closeMenu } from './menus.js';
import { toast } from './clipboard.js';
import { isDark } from './theme.js';
import { activeFileName } from './drafts.js';
import { downloadFile } from './download.js';
import { renderDiagram } from './mermaid.js';
import { svgToPng } from './diagram-png.js';
import { loadPictures, pictureName } from './export-pictures.js';
import { THEMES, getTheme, defaultThemeId } from '../compilers/themes.js';
import { lowered } from './pipeline.js';
import { toHtmlDocument, findMermaidCodes } from '../compilers/document.js';
import { toXlsx } from '../compilers/xlsx/xlsx.js';
import { toDocx } from '../compilers/docx/docx.js';
import { documentTitle, withExtension } from '../utils/file-names.js';

/** If the browser never reports that printing ended, the hidden frame is removed after this long. */
const PRINT_FRAME_TTL_MS = 120000;
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

let themeId = defaultThemeId(false);

/** Mermaid diagrams drawn as SVG (needs the CDN library, like the preview); failures stay code blocks. */
async function drawDiagrams(ast, dark) {
  const codes = findMermaidCodes(ast);
  const diagrams = new Map();
  if (codes.length) toast('Drawing diagrams…');
  for (const code of codes) {
    const svg = await renderDiagram(code, dark);
    if (svg) diagrams.set(code, svg);
  }
  return diagrams;
}

/** Build the page for the chosen theme. */
async function buildDocument(forPrint) {
  const { ast } = buildAst();
  const fileName = activeFileName();
  const title = documentTitle(ast) || withExtension(fileName, '');
  const diagrams = await drawDiagrams(ast, getTheme(themeId).dark);
  return {
    fileName,
    title,
    html: toHtmlDocument(lowered(ast, 'html'), { theme: themeId, title, forPrint, diagrams }),
  };
}

/**
 * Diagrams as PNG pictures, drawn light because Word pages are white. One that fails is left
 * out, and stays a code block.
 */
async function drawMermaid(ast) {
  const codes = findMermaidCodes(ast);
  const pictures = new Map();
  if (codes.length) toast('Drawing diagrams…');
  for (const code of codes) {
    const svg = await renderDiagram(code, false, { svgText: true });
    const picture = svg && (await svgToPng(svg));
    if (picture) pictures.set(code, picture);
  }
  return { pictures, missing: codes.length - pictures.size };
}

/** Name the pictures that are not in the document, and offer to take them as files. */
function showMissing(addresses) {
  const names = addresses.map((url) => pictureName(url) || 'an embedded WebP picture');
  $('exMissing').textContent =
    `Not included: ${names.join(', ')}. Download these, choose them below, then save again.`;
  $('exPick').hidden = false;
}

/** The Word compiler reads the tree as parsed, not lowered for HTML. */
/** The menu's "Export tables to Excel": no dialog, as themes do not apply to a spreadsheet. */
export function exportExcel() {
  const { ast } = buildAst();
  const fileName = activeFileName();
  const xlsxName = withExtension(fileName, '.xlsx');
  try {
    const bytes = toXlsx(lowered(ast, 'txt'));
    if (!bytes) return toast('There is no table to export');
    downloadFile(xlsxName, bytes, XLSX_TYPE);
  } catch {
    return toast('Could not make the Excel file');
  }
  toast('Saved ' + xlsxName);
}

async function exportDocx() {
  const { ast } = buildAst();
  const fileName = activeFileName();
  const theme = themeId;
  const web = $('exWeb').checked;
  // A second click while pictures download would save the file twice.
  $('exDocx').disabled = true;
  const diagrams = await drawMermaid(ast);
  if (web) toast('Getting pictures…');
  const files = await Promise.all(
    [...$('exFiles').files].map(async (file) => ({
      name: file.name,
      data: new Uint8Array(await file.arrayBuffer()),
    }))
  );
  const images = await loadPictures(ast, { web, files });
  const title = documentTitle(ast) || withExtension(fileName, '');
  const docxName = withExtension(fileName, '.docx');
  try {
    const bytes = toDocx(ast, {
      theme,
      title,
      mermaidImages: diagrams.pictures,
      pictures: images.pictures,
    });
    downloadFile(docxName, bytes, DOCX_TYPE);
  } catch {
    return toast('Could not make the Word file');
  } finally {
    $('exDocx').disabled = false;
  }
  const { length } = images.missing;
  // The dialog stays open so the files can be picked and the document saved again.
  if (length) showMissing(images.missing);
  else closeMenu();
  const notes = [
    diagrams.missing && 'Diagrams not drawn are shown as code',
    length && `Pictures not included: ${length}`,
  ].filter(Boolean);
  toast(['Saved ' + docxName, ...notes].join('. '));
}

/** Show the chosen theme in the small preview (no diagrams here, so it appears instantly). */
function refreshPreview() {
  const { ast } = buildAst();
  $('exPreview').srcdoc = toHtmlDocument(lowered(ast, 'html'), { theme: themeId, forPrint: true });
}

function selectTheme(id) {
  themeId = id;
  document.querySelectorAll('#exThemes [data-doctheme]').forEach((button) => {
    const chosen = button.dataset.doctheme === id;
    button.classList.toggle('on', chosen);
    button.setAttribute('aria-checked', String(chosen));
  });
  refreshPreview();
}

/** Open the dialog, starting with the theme that matches the app's light or dark look. */
export function openExport() {
  if (!buildAst().ast.c.length) return toast('Nothing to export yet');
  openMenu('mExport');
  $('exWeb').checked = false;
  $('exFiles').value = '';
  $('exMissing').textContent = '';
  $('exPick').hidden = true;
  selectTheme(defaultThemeId(isDark()));
}

async function exportHtml() {
  const { fileName, html } = await buildDocument(false);
  const htmlName = withExtension(fileName, '.html');
  closeMenu();
  downloadFile(htmlName, html, 'text/html;charset=utf-8');
  toast('Saved ' + htmlName);
}

async function exportPdf() {
  const { title, html } = await buildDocument(true);
  closeMenu();

  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  // Off-screen but page-sized: a 0x0 or display:none frame prints blank in some browsers.
  frame.style.cssText =
    'position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;visibility:hidden';
  const pageTitle = document.title;
  const cleanUp = () => {
    clearTimeout(timer);
    document.title = pageTitle;
    frame.remove();
  };
  const timer = setTimeout(cleanUp, PRINT_FRAME_TTL_MS);
  frame.onload = () => {
    // Browsers suggest the PDF's file name from the page title.
    document.title = title;
    frame.contentWindow.onafterprint = cleanUp;
    frame.contentWindow.focus();
    frame.contentWindow.print();
  };
  frame.srcdoc = html;
  document.body.appendChild(frame);
  toast('Choose "Save as PDF" in the print window');
}

export function initExport() {
  $('exThemes').innerHTML = THEMES.map(
    (theme) =>
      `<button type="button" class="tchip" role="radio" data-doctheme="${theme.id}">` +
      `<span class="sw" style="background:${theme.colors.bg};border-color:${theme.colors.accent}"></span>${theme.name}</button>`
  ).join('');
  $('exThemes').addEventListener('click', (event) => {
    const button = event.target.closest('[data-doctheme]');
    if (button) selectTheme(button.dataset.doctheme);
  });
  $('exHtml').onclick = exportHtml;
  $('exPdf').onclick = exportPdf;
  $('exDocx').onclick = exportDocx;
}
