/**
 * Toasts and everything that writes to the clipboard.
 * copyRich writes text/html AND text/plain in one ClipboardItem so Docs, Notion,
 * Gmail and Slack get formatting while plain editors get Markdown. Browsers that
 * block the async API fall back to a hidden selection + execCommand('copy').
 */

import { $, ICON } from './dom.js';
import { build } from './preview.js';
import { rbH } from '../compilers/html.js';
import { toMd } from '../compilers/markdown.js';

let tt;
/**
 * Show a short confirmation message.
 */
export function toast(m) {
  const t = $('toast');
  t.innerHTML = ICON('check') + '<span></span>';
  t.lastChild.textContent = m;
  t.classList.add('show');
  clearTimeout(tt);
  tt = setTimeout(() => t.classList.remove('show'), 1900);
}
/**
 * Copy a plain string and show a toast.
 */
export async function copyText(t, label) {
  try {
    await navigator.clipboard.writeText(t);
  } catch (e) {
    const a = document.createElement('textarea');
    a.value = t;
    a.style.cssText = 'position:fixed;left:-9999px';
    document.body.appendChild(a);
    a.select();
    document.execCommand('copy');
    a.remove();
  }
  toast('Copied ' + label);
}
/**
 * Copy rich text: text/html with inline styles + text/plain (GFM).
 */
export async function copyRich() {
  const { ast, O } = build(),
    html = '<div>' + rbH(ast, { inline: true }) + '</div>',
    plain = toMd(ast, 'gfm', O);
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      }),
    ]);
  } catch (e) {
    const d = document.createElement('div');
    d.contentEditable = 'true';
    d.style.cssText = 'position:fixed;left:-9999px';
    d.innerHTML = html;
    document.body.appendChild(d);
    const r = document.createRange();
    r.selectNodeContents(d);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
    document.execCommand('copy');
    s.removeAllRanges();
    d.remove();
  }
  toast('Copied rich text');
}
export const cp = (k, l) => () => {
  const { ast, O } = build();
  copyText(toMd(ast, k, O), l);
};
