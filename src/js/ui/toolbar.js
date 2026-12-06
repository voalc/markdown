/** Formatting toolbar and output-format chips. To add a button: add a row to TB, then handle its key in markdownFormat() and richFormat(). */

import { $, ICON } from './dom.js';
import { state } from './state.js';
import { markdownFormat } from './markdown-editor.js';
import { richFormat } from './rich-editor.js';

export const FM = [
  ['gfm', 'GFM'],
  ['reddit', 'Reddit'],
  ['discord', 'Discord'],
  ['slack', 'Slack'],
  ['cm', 'CommonMark'],
  ['txt', 'Plain text'],
  ['html', 'HTML'],
  ['ast', 'AST'],
];
export const FL = Object.fromEntries(FM);
const TB = [
  ['paste', 'paste', 'Paste rich text'],
  0,
  ['h', 'heading', 'Heading (tap again to change level)'],
  ['b', 'bold', 'Bold (Ctrl+B)'],
  ['i', 'italic', 'Italic (Ctrl+I)'],
  ['s', 'strike', 'Strikethrough'],
  0,
  ['code', 'code', 'Inline code'],
  ['link', 'link', 'Link (Ctrl+K)'],
  0,
  ['quote', 'quote', 'Quote'],
  ['ul', 'ul', 'Bullet list'],
  ['ol', 'ol', 'Numbered list'],
  ['task', 'task', 'Task list'],
  0,
  ['block', 'codeblock', 'Code block'],
  ['spoiler', 'spoiler', 'Spoiler'],
  ['sup', 'sup', 'Superscript'],
  ['table', 'table', 'Table'],
  ['mermaid', 'diagram', 'Mermaid diagram'],
  ['hr', 'hr', 'Divider'],
];
/** Apply a toolbar action in whichever editor is active. */
export function formatSelection(k) {
  return state.emode === 'rich' ? richFormat(k) : markdownFormat(k);
}

export function initToolbar() {
  $('chips').innerHTML = FM.map(
    (f) => `<button class="chip" data-fmt="${f[0]}">${f[1]}</button>`
  ).join('');
  $('tb').innerHTML = TB.map((t) =>
    t
      ? `<button class="btn" data-f="${t[0]}" title="${t[2]}" aria-label="${t[2]}">${ICON(t[1])}</button>`
      : '<span class="sep"></span>'
  ).join('');
  $('tb').addEventListener('pointerdown', (e) => e.preventDefault());
}
