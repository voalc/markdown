/**
 * Rendering loop. Every edit goes: text -> buildAst() (parse) -> update() (draw the
 * active view). `scheduleUpdate` debounces keystrokes; `syncView` syncs buttons with state.
 */

import { $, ed, pv, raw, main, outPane } from './dom.js';
import { state } from './state.js';
import { parseDocument, lowered, dialects } from './pipeline.js';
import { blocksToHtml } from '../compilers/html.js';
import { toMd } from '../compilers/markdown.js';
import { toSlack } from '../compilers/slack.js';
import { toJira } from '../compilers/jira.js';
import { toWhatsApp } from '../compilers/whatsapp.js';
import { toTelegram } from '../compilers/telegram.js';
import { toPlain } from '../compilers/plain.js';
import { mermaidPass } from './mermaid.js';
import { richToMd } from './rich-editor.js';
import { alignPanes } from './scroll-sync.js';
import { showCompatibility } from './compatibility.js';
import { noteTextChange } from './drafts.js';
import { showLength } from './parts.js';
import { tableStyle, showTableStyle, initTableStyle } from './table-style.js';

const UPDATE_DELAY_MS = 80;
let updateTimer;

/**
 * Parse the current text. In rich mode, first syncs the textarea from the editor.
 * @returns {{ast: object[], options: {strict: boolean, tables: 'grid'|'list'}}}
 */
export function buildAst() {
  if (state.emode === 'rich') ed.value = richToMd();
  return {
    ast: parseDocument(ed.value),
    options: { strict: $('strict').checked, tables: tableStyle() },
  };
}

/** One function per output format key (the chips in the Output tab). */
const OUTPUT_FORMATS = {
  txt: (ast) => toPlain(ast),
  gfm: (ast, options) => toMd(ast, 'gfm', options),
  reddit: (ast, options) => toMd(ast, 'reddit', options),
  discord: (ast, options) => toMd(ast, 'discord', options),
  slack: (ast, options) => toSlack(ast, options),
  whatsapp: (ast, options) => toWhatsApp(ast, options),
  telegram: (ast, options) => toTelegram(ast, options),
  jira: (ast) => toJira(ast),
  cm: (ast, options) => toMd(ast, 'cm', options),
  html: (ast) => blocksToHtml(ast, { nomm: 1 }),
  ast: (ast) => JSON.stringify(ast, null, 2),
};

/**
 * Produce the text shown in the Output tab for one format key (gfm, reddit, discord, slack, cm, txt, html, ast).
 */
export function generateOutput(formatKey, ast, options) {
  const base = dialects().find((dialect) => dialect.name === formatKey)?.base;
  const format = OUTPUT_FORMATS[base ?? formatKey] || OUTPUT_FORMATS.ast;
  return format(format === OUTPUT_FORMATS.ast ? ast : lowered(ast, formatKey, options), options);
}

/**
 * Redraw counts and the active view (preview or output).
 */
export function update() {
  const { ast, options } = buildAst();
  const text = ed.value;
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  $('cnt').textContent = text.length + ' chars · ' + wordCount + ' words';
  noteTextChange(text, ast);
  showCompatibility(ast, options);
  showTableStyle(state.rv === 'output' ? state.ofmt : null, ast);
  pv.hidden = state.rv !== 'preview';
  raw.hidden = state.rv === 'preview';
  if (state.rv === 'preview') {
    showLength(null);
    pv.innerHTML = blocksToHtml(lowered(ast, 'html'), { lines: true, userContent: true });
    mermaidPass();
    alignPanes();
  } else {
    raw.textContent = generateOutput(state.ofmt, ast, options);
    showLength(state.ofmt, raw.textContent, update);
  }
}

/**
 * Debounced update(): call on every keystroke.
 */
export const scheduleUpdate = () => {
  clearTimeout(updateTimer);
  updateTimer = setTimeout(update, UPDATE_DELAY_MS);
};

/**
 * Sync button highlights / visible pane with state, then update().
 */
export function syncView() {
  main.dataset.pane = state.pane;
  outPane.dataset.rv = state.rv;
  document
    .querySelectorAll('.nav [data-p]')
    .forEach((button) => button.classList.toggle('on', button.dataset.p === state.pane));
  document
    .querySelectorAll('.seg [data-p]')
    .forEach((button) => button.classList.toggle('on', button.dataset.p === state.rv));
  document
    .querySelectorAll('.chip')
    .forEach((chip) => chip.classList.toggle('on', chip.dataset.fmt === state.ofmt));
  update();
}

export function setPane(pane) {
  state.pane = pane;
  if (pane !== 'edit') state.rv = pane;
  syncView();
}

/** Wire preview-related events. */
export function initPreview() {
  $('strict').onchange = update;
  initTableStyle(update);
  pv.addEventListener('click', (event) => {
    const spoiler = event.target.closest('.spoiler');
    if (spoiler) spoiler.classList.toggle('on');
  });
}
