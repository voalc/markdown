/**
 * Markdown (textarea) editing helpers behind the toolbar buttons and shortcuts.
 * Edits go through execCommand('insertText') so the browser keeps native Undo/Redo
 * working; setRangeText is only a fallback.
 */

import { $, ed } from './dom.js';
import { update, sched } from './preview.js';
import { htmlToMd } from '../importers/html-to-md.js';
import { toast } from './clipboard.js';

/**
 * Insert text at the caret / over the selection (keeps native Undo).
 */
export function ex(t) {
  ed.focus();
  if (!document.execCommand('insertText', false, t))
    ed.setRangeText(t, ed.selectionStart, ed.selectionEnd, 'end');
  update();
}
function wrap(a, b, ph) {
  const v = ed.value,
    s = ed.selectionStart,
    e = ed.selectionEnd,
    sel = v.slice(s, e);
  if (sel && v.slice(s - a.length, s) === a && v.slice(e, e + b.length) === b) {
    ed.setSelectionRange(s - a.length, e + b.length);
    ex(sel);
    ed.setSelectionRange(s - a.length, s - a.length + sel.length);
    return;
  }
  const t = sel || ph;
  ed.setSelectionRange(s, e);
  ex(a + t + b);
  ed.setSelectionRange(s + a.length, s + a.length + t.length);
}
function lines(fn) {
  const v = ed.value,
    s = ed.selectionStart,
    e = ed.selectionEnd,
    ls = v.lastIndexOf('\n', s - 1) + 1;
  let le = v.indexOf('\n', e);
  if (le < 0) le = v.length;
  const out = fn(v.slice(ls, le).split('\n')).join('\n');
  ed.setSelectionRange(ls, le);
  ex(out);
  ed.setSelectionRange(ls, ls + out.length);
}
const STRIP = /^(- \[[ xX]\] |[-*+] |\d+\. |> )/;
const pre = (re, mk) => (L) => {
  const all = L.every((l) => !l.trim() || re.test(l));
  return L.map((l, i) => (all ? l.replace(re, '') : l.trim() ? mk(i) + l.replace(STRIP, '') : l));
};
async function pasteRich() {
  try {
    for (const it of await navigator.clipboard.read()) {
      if (it.types.includes('text/html')) {
        const md = htmlToMd(await (await it.getType('text/html')).text());
        if (md && md.trim()) {
          ex(md);
          toast('Rich text converted to Markdown');
          return;
        }
      }
      if (it.types.includes('text/plain')) {
        ex(await (await it.getType('text/plain')).text());
        toast('Pasted text');
        return;
      }
    }
    toast('Clipboard is empty');
  } catch (x) {
    toast('Clipboard blocked here - use Ctrl+V in the editor');
  }
}
/**
 * Toolbar action for the Markdown textarea.
 * @param {string} k action key (b, i, h, link, ...)
 */
export function markdownFormat(k) {
  switch (k) {
    case 'paste':
      return pasteRich();
    case 'h':
      return lines((L) =>
        L.map((l) => {
          const m = /^(#{1,6}) /.exec(l),
            n = m ? m[1].length : 0,
            base = l.replace(/^#{1,6} /, '');
          return n >= 3 ? base : '#'.repeat(n + 1) + ' ' + base;
        })
      );
    case 'b':
      return wrap('**', '**', 'bold');
    case 'i':
      return wrap('*', '*', 'italic');
    case 's':
      return wrap('~~', '~~', 'strike');
    case 'code':
      return wrap('`', '`', 'code');
    case 'block':
      return wrap('```\n', '\n```', 'code');
    case 'spoiler':
      return wrap('>!', '!<', 'spoiler');
    case 'sup':
      return wrap('^(', ')', 'text');
    case 'quote':
      return lines(pre(/^> /, () => '> '));
    case 'ul':
      return lines(pre(/^- (?!\[[ xX]\] )/, () => '- '));
    case 'task':
      return lines(pre(/^- \[[ xX]\] /, () => '- [ ] '));
    case 'ol':
      return lines(pre(/^\d+\. /, (i) => i + 1 + '. '));
    case 'mermaid':
      return ex(
        '\n```mermaid\ngraph TD\n  A[Start] --> B{Choice}\n  B -->|Yes| C[Done]\n  B -->|No| D[Retry]\n```\n'
      );
    case 'hr':
      return ex('\n\n---\n\n');
    case 'table':
      return ex('\n| Column 1 | Column 2 |\n| --- | --- |\n| Cell | Cell |\n');
    case 'link': {
      const s = ed.selectionStart,
        e = ed.selectionEnd,
        t = ed.value.slice(s, e) || 'text';
      ex(`[${t}](https://)`);
      const p = s + t.length + 3;
      ed.setSelectionRange(p, p + 8);
      return;
    }
  }
}

/** Wire textarea events: typing, rich paste, shortcuts, Tab. */
export function initMarkdownEditor() {
  ed.addEventListener('input', sched);
  ed.addEventListener('paste', (e) => {
    if (!$('rp').checked || !e.clipboardData) return;
    const h = e.clipboardData.getData('text/html');
    if (!h || !h.trim()) return;
    let md = null;
    try {
      md = htmlToMd(h);
    } catch (x) {}
    if (md === null || !md.trim()) return;
    e.preventDefault();
    ex(md);
    toast('Rich text converted to Markdown');
  });
  ed.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
      const m = { b: 'b', i: 'i', k: 'link' }[e.key.toLowerCase()];
      if (m) {
        e.preventDefault();
        markdownFormat(m);
        return;
      }
    }
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const sel = ed.selectionStart !== ed.selectionEnd;
    if (!sel && !e.shiftKey) ex('    ');
    else lines((L) => L.map((l) => (e.shiftKey ? l.replace(/^( {1,4}|\t)/, '') : '    ' + l)));
  });
}
