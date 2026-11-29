/**
 * WYSIWYG editor. Markdown (the textarea value) stays the source of truth:
 *   enter rich mode -> render Markdown to HTML into the editable div
 *   every edit      -> convert the div's HTML back to Markdown (richToMd)
 *   leave rich mode -> put that Markdown in the textarea
 * Toolbar buttons call document.execCommand, which browsers still support well
 * for contenteditable even though it is formally deprecated.
 */

import { $, ed, rt } from './dom.js';
import { state } from './state.js';
import { update, sched } from './preview.js';
import { rbH, E } from '../compilers/html.js';
import { parse } from '../parser/block.js';
import { htmlToMd } from '../importers/html-to-md.js';
import { toast } from './clipboard.js';
import { openMenu, closeMenu } from './menus.js';
import { ex } from './markdown-editor.js';

let lkRange = null; // selection saved while the link dialog is open
const RP = '<p><br></p>';
function renderRich(md) {
  rt.innerHTML = rbH(parse(md), { nomm: 1 }) || RP;
  rt.querySelectorAll('input[type=checkbox]').forEach((c) => (c.disabled = false));
}
/**
 * Current WYSIWYG content as Markdown.
 */
export const richToMd = () => {
  try {
    return htmlToMd(rt.innerHTML, true) || '';
  } catch (e) {
    return rt.innerText;
  }
};
/**
 * Switch editor mode.
 * @param {"md"|"rich"} m
 */
export function setMode(m) {
  if (m === state.emode) return;
  if (m === 'rich') {
    renderRich(ed.value);
    ed.hidden = true;
    rt.hidden = false;
    state.emode = 'rich';
    rt.focus();
  } else {
    ed.value = richToMd();
    rt.hidden = true;
    ed.hidden = false;
    state.emode = 'md';
    ed.focus();
  }
  document
    .querySelectorAll('#modeSeg [data-m]')
    .forEach((b) => b.classList.toggle('on', b.dataset.m === state.emode));
  ed.placeholder = state.emode === 'md' ? 'Type or paste Markdown or rich text here…' : '';
  update();
}
/**
 * Replace the whole document, keeping Undo in the textarea.
 */
export function setText(v) {
  if (state.emode === 'rich') {
    ed.value = v;
    renderRich(v);
    update();
    return;
  }
  ed.focus();
  ed.select();
  ex(v);
  ed.setSelectionRange(0, 0);
  ed.scrollTop = 0;
}
const selText = () => String(getSelection());
function richLink() {
  const s = getSelection();
  lkRange = s.rangeCount ? s.getRangeAt(0).cloneRange() : null;
  $('lkUrl').value = '';
  openMenu('mLink');
  setTimeout(() => $('lkUrl').focus(), 50);
}
function richLinkOk() {
  let u = $('lkUrl').value.trim();
  closeMenu();
  if (!u || /^\s*(javascript|vbscript|data):/i.test(u)) return;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
  rt.focus();
  const s = getSelection();
  if (lkRange) {
    s.removeAllRanges();
    s.addRange(lkRange);
  }
  if (s.isCollapsed) document.execCommand('insertHTML', false, `<a href="${E(u)}">${E(u)}</a>`);
  else document.execCommand('createLink', false, u);
  sched();
}
async function pasteRichRt() {
  try {
    for (const it of await navigator.clipboard.read()) {
      let md = null;
      if (it.types.includes('text/html'))
        md = htmlToMd(await (await it.getType('text/html')).text());
      rt.focus();
      if (md && md.trim()) {
        document.execCommand('insertHTML', false, rbH(parse(md), { nomm: 1 }));
        sched();
        toast('Rich text pasted');
        return;
      }
      if (it.types.includes('text/plain')) {
        document.execCommand('insertText', false, await (await it.getType('text/plain')).text());
        sched();
        return;
      }
    }
    toast('Clipboard is empty');
  } catch (x) {
    toast('Clipboard blocked here - use Ctrl+V in the editor');
  }
}
/**
 * Toolbar action for the WYSIWYG editor.
 * @param {string} k action key (b, i, h, link, ...)
 */
export function richFormat(k) {
  if (k === 'paste') return pasteRichRt();
  if (k === 'link') return richLink();
  rt.focus();
  const c = (a, v) => document.execCommand(a, false, v),
    blk = String(document.queryCommandValue('formatBlock')).toLowerCase().replace(/[<>]/g, ''),
    t = selText();
  switch (k) {
    case 'h':
      c('formatBlock', '<' + ({ h1: 'h2', h2: 'h3', h3: 'p' }[blk] || 'h1') + '>');
      break;
    case 'b':
      c('bold');
      break;
    case 'i':
      c('italic');
      break;
    case 's':
      c('strikeThrough');
      break;
    case 'sup':
      c('superscript');
      break;
    case 'code':
      c('insertHTML', `<code>${E(t || 'code')}</code>`);
      break;
    case 'quote':
      c('formatBlock', blk === 'blockquote' ? '<p>' : '<blockquote>');
      break;
    case 'ul':
      c('insertUnorderedList');
      break;
    case 'ol':
      c('insertOrderedList');
      break;
    case 'task':
      c('insertHTML', '<ul><li style="list-style:none"><input type="checkbox"> </li></ul>');
      break;
    case 'block':
      c('formatBlock', blk === 'pre' ? '<p>' : '<pre>');
      break;
    case 'spoiler':
      c('insertHTML', `<span class="spoiler">${E(t || 'spoiler')}</span>&nbsp;`);
      break;
    case 'table':
      c(
        'insertHTML',
        '<table><thead><tr><th>Column 1</th><th>Column 2</th></tr></thead><tbody><tr><td>Cell</td><td>Cell</td></tr></tbody></table><p><br></p>'
      );
      break;
    case 'mermaid':
      c(
        'insertHTML',
        '<pre><code class="language-mermaid">' +
          E('graph TD\n  A[Start] --> B{Choice}\n  B -->|Yes| C[Done]\n  B -->|No| D[Retry]') +
          '</code></pre><p><br></p>'
      );
      break;
    case 'hr':
      c('insertHorizontalRule');
      break;
  }
  sched();
}

/** Wire rich-editor events. */
export function initRichEditor() {
  rt.addEventListener('input', sched);
  rt.addEventListener('paste', (e) => {
    e.preventDefault();
    const cd = e.clipboardData;
    if (!cd) return;
    const h = cd.getData('text/html');
    let md = null;
    if (h && h.trim() && $('rp').checked) {
      try {
        md = htmlToMd(h);
      } catch (x) {}
    }
    if (md && md.trim()) document.execCommand('insertHTML', false, rbH(parse(md), { nomm: 1 }));
    else document.execCommand('insertText', false, cd.getData('text/plain'));
    sched();
  });
  rt.addEventListener('change', (e) => {
    if (e.target.type === 'checkbox') {
      e.target.toggleAttribute('checked', e.target.checked);
      sched();
    }
  });
  rt.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      richLink();
    }
  });
  $('lkOk').onclick = richLinkOk;
  $('lkUrl').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      richLinkOk();
    }
  });
}
