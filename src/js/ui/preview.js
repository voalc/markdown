/**
 * Rendering loop. Every edit goes: text -> build() (parse) -> update() (draw the
 * active view). `sched` debounces keystrokes; `view` syncs buttons with state.
 */

import { $, ed, pv, raw, main, outPane } from './dom.js';
import { state } from './state.js';
import { parse } from '../parser/block.js';
import { rbH } from '../compilers/html.js';
import { toMd } from '../compilers/markdown.js';
import { toPlain } from '../compilers/plain.js';
import { mermaidPass } from './mermaid.js';
import { richToMd } from './rich-editor.js';

let timer;
/**
 * Parse the current text. In rich mode, first syncs the textarea from the editor.
 * @returns {{ast: object[], O: {strict: boolean}}}
 */
export function build() {
  if (state.emode === 'rich') ed.value = richToMd();
  return { ast: parse(ed.value), O: { strict: $('strict').checked } };
}
/**
 * Produce the text shown in the Output tab for one format key (gfm, reddit, cm, txt, html, ast).
 */
export function gen(k, ast, O) {
  return k === 'txt'
    ? toPlain(ast)
    : k === 'gfm'
      ? toMd(ast, 'gfm', O)
      : k === 'reddit'
        ? toMd(ast, 'reddit', O)
        : k === 'cm'
          ? toMd(ast, 'cm', O)
          : k === 'html'
            ? rbH(ast, { nomm: 1 })
            : JSON.stringify(ast, null, 2);
}
/**
 * Redraw counts and the active view (preview or output).
 */
export function update() {
  const { ast, O } = build();
  const v = ed.value,
    w = v.trim() ? v.trim().split(/\s+/).length : 0;
  $('cnt').textContent = v.length + ' chars · ' + w + ' words';
  pv.hidden = state.rv !== 'preview';
  raw.hidden = state.rv === 'preview';
  if (state.rv === 'preview') {
    pv.innerHTML = rbH(ast, {});
    mermaidPass();
  } else raw.textContent = gen(state.ofmt, ast, O);
}
/**
 * Debounced update(): call on every keystroke.
 */
export const sched = () => {
  clearTimeout(timer);
  timer = setTimeout(update, 80);
};
/**
 * Sync button highlights / visible pane with state, then update().
 */
export function view() {
  main.dataset.pane = state.pane;
  outPane.dataset.rv = state.rv;
  document
    .querySelectorAll('.nav [data-p]')
    .forEach((b) => b.classList.toggle('on', b.dataset.p === state.pane));
  document
    .querySelectorAll('.seg [data-p]')
    .forEach((b) => b.classList.toggle('on', b.dataset.p === state.rv));
  document
    .querySelectorAll('.chip')
    .forEach((b) => b.classList.toggle('on', b.dataset.fmt === state.ofmt));
  update();
}
export function setPane(p) {
  state.pane = p;
  if (p !== 'edit') state.rv = p;
  view();
}

/** Wire preview-related events. */
export function initPreview() {
  $('strict').onchange = update;
  pv.addEventListener('click', (e) => {
    const s = e.target.closest('.spoiler');
    if (s) s.classList.toggle('on');
  });
}
