/**
 * Toasts and everything that writes to the clipboard.
 * copyRich writes text/html AND text/plain in one ClipboardItem so Docs, Notion,
 * Gmail and Slack get formatting while plain editors get Markdown. Browsers that
 * block the async API fall back to a hidden selection + execCommand('copy').
 */

import { $, ICON } from './dom.js';
import { buildAst, generateOutput } from './preview.js';
import { lowered } from './pipeline.js';
import { blocksToHtml } from '../compilers/html.js';
import { toMd } from '../compilers/markdown.js';
import { changeSuffix } from './compatibility.js';

const TOAST_DURATION_MS = 1900;
const LONG_TOAST_DURATION_MS = 7000;
let toastTimer;

/**
 * Show a short confirmation message.
 * @param {string} message
 * @param {boolean} [long] keep it on screen longer, for a message that needs reading
 */
export function toast(message, long = false) {
  const toastElement = $('toast');
  toastElement.innerHTML = ICON('check') + '<span></span>';
  toastElement.lastChild.textContent = message; // textContent: the message is never parsed as HTML
  toastElement.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(
    () => toastElement.classList.remove('show'),
    long ? LONG_TOAST_DURATION_MS : TOAST_DURATION_MS
  );
}

/**
 * Copy a plain string and show a toast.
 */
export async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Clipboard API blocked (e.g. insecure context): select a hidden textarea and copy that.
    const field = document.createElement('textarea');
    field.value = text;
    field.style.cssText = 'position:fixed;left:-9999px';
    document.body.appendChild(field);
    field.select();
    document.execCommand('copy');
    field.remove();
  }
  toast('Copied ' + label);
}

/**
 * Put text/html and text/plain on the clipboard together, so rich editors keep the formatting
 * and plain editors get the text. No toast: callers say what was copied.
 */
export async function writeRichClipboard(html, plain) {
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      }),
    ]);
  } catch {
    // Fallback: put the HTML in a hidden editable div, select it, and copy the selection.
    const container = document.createElement('div');
    container.contentEditable = 'true';
    container.style.cssText = 'position:fixed;left:-9999px';
    container.innerHTML = html;
    document.body.appendChild(container);
    const range = document.createRange();
    range.selectNodeContents(container);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    document.execCommand('copy');
    selection.removeAllRanges();
    container.remove();
  }
}

/**
 * Copy rich text: text/html with inline styles + text/plain (GFM).
 */
export async function copyRich() {
  const { ast, options } = buildAst();
  await writeRichClipboard(
    '<div>' + blocksToHtml(lowered(ast, 'html'), { inline: true }) + '</div>',
    toMd(lowered(ast, 'gfm'), 'gfm', options)
  );
  toast('Copied rich text');
}

/**
 * Make a click handler that copies the document in one flavor: the same text the Output tab
 * shows for that chip, so the Copy menu and the Output tab cannot disagree.
 * @param {"gfm"|"reddit"|"discord"|"slack"|"cm"} flavor
 * @param {string} label shown in the toast ("Copied <label>")
 */
export const copyAs = (flavor, label) => () => {
  const { ast, options } = buildAst();
  copyText(generateOutput(flavor, ast, options), label + changeSuffix(ast, flavor, options));
};
