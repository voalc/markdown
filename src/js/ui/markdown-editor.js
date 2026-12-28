/**
 * Markdown (textarea) editing helpers behind the toolbar buttons and shortcuts.
 * Edits go through execCommand('insertText') so the browser keeps native Undo/Redo
 * working; setRangeText is only a fallback.
 */

import { $, ed } from './dom.js';
import { update, scheduleUpdate } from './preview.js';
import { state } from './state.js';
import { htmlToMd } from '../importers/html-to-md.js';
import { tsvToMd } from '../importers/tsv-to-md.js';
import { toast } from './clipboard.js';
import { MERMAID_TEMPLATE } from '../sample.js';

/**
 * Insert text at the caret / over the selection (keeps native Undo).
 */
export function insertText(text) {
  ed.focus();
  if (!document.execCommand('insertText', false, text)) {
    ed.setRangeText(text, ed.selectionStart, ed.selectionEnd, 'end');
  }
  update();
}

/**
 * Wrap the selection in `before`/`after` (e.g. ** and **), or remove that wrapper if the selection
 * already has it. With no selection, inserts `placeholder` and selects it.
 */
function wrapSelection(before, after, placeholder) {
  const text = ed.value;
  const start = ed.selectionStart;
  const end = ed.selectionEnd;
  const selected = text.slice(start, end);
  const alreadyWrapped =
    selected &&
    text.slice(start - before.length, start) === before &&
    text.slice(end, end + after.length) === after;
  if (alreadyWrapped) {
    ed.setSelectionRange(start - before.length, end + after.length);
    insertText(selected);
    ed.setSelectionRange(start - before.length, start - before.length + selected.length);
    return;
  }
  const inner = selected || placeholder;
  ed.setSelectionRange(start, end);
  insertText(before + inner + after);
  ed.setSelectionRange(start + before.length, start + before.length + inner.length);
}

/**
 * Replace the whole lines touched by the selection with `transform(lines)`, then select the result.
 * @param {(lines: string[]) => string[]} transform
 */
function transformSelectedLines(transform) {
  const text = ed.value;
  const lineStart = text.lastIndexOf('\n', ed.selectionStart - 1) + 1;
  let lineEnd = text.indexOf('\n', ed.selectionEnd);
  if (lineEnd < 0) lineEnd = text.length;
  const result = transform(text.slice(lineStart, lineEnd).split('\n')).join('\n');
  ed.setSelectionRange(lineStart, lineEnd);
  insertText(result);
  ed.setSelectionRange(lineStart, lineStart + result.length);
}

/** Any list or quote prefix, removed before a different prefix is added. */
const ANY_LINE_PREFIX = /^(- \[[ xX]\] |[-*+] |\d+\. |> )/;

/**
 * Build a line transform that toggles a prefix: if every non-blank line already has it, remove it;
 * otherwise give each non-blank line the prefix (replacing any other list/quote prefix).
 * @param {RegExp} prefixPattern matches the prefix this button adds
 * @param {(lineIndex: number) => string} makePrefix
 */
const toggleLinePrefix = (prefixPattern, makePrefix) => (lines) => {
  const allPrefixed = lines.every((line) => !line.trim() || prefixPattern.test(line));
  return lines.map((line, index) => {
    if (allPrefixed) return line.replace(prefixPattern, '');
    return line.trim() ? makePrefix(index) + line.replace(ANY_LINE_PREFIX, '') : line;
  });
};

/** Heading button: each press goes # -> ## -> ### -> no heading. */
function cycleHeadingLevel(lines) {
  return lines.map((line) => {
    const match = /^(#{1,6}) /.exec(line);
    const level = match ? match[1].length : 0;
    const withoutHashes = line.replace(/^#{1,6} /, '');
    return level >= 3 ? withoutHashes : '#'.repeat(level + 1) + ' ' + withoutHashes;
  });
}

async function pasteRichText() {
  try {
    for (const item of await navigator.clipboard.read()) {
      if (item.types.includes('text/html')) {
        const markdown = htmlToMd(await (await item.getType('text/html')).text());
        if (markdown && markdown.trim()) {
          insertText(markdown);
          toast('Rich text converted to Markdown');
          return;
        }
      }
      if (item.types.includes('text/plain')) {
        const text = await (await item.getType('text/plain')).text();
        insertText(tsvToMd(text) ?? text);
        toast('Pasted text');
        return;
      }
    }
    toast('Clipboard is empty');
  } catch {
    toast('Clipboard blocked here - use Ctrl+V in the editor');
  }
}

/** The clipboard's plain text exactly as it is: no rich-text or table conversion. */
async function pastePlainText() {
  try {
    const text = await navigator.clipboard.readText();
    if (!text) return toast('Clipboard is empty');
    insertText(text);
    toast('Pasted as plain text');
  } catch {
    toast('Clipboard blocked here - use Ctrl+Shift+V in the editor');
  }
}

/** Insert `[text](https://)` and select the placeholder address so it can be typed over. */
function insertLink() {
  const start = ed.selectionStart;
  const end = ed.selectionEnd;
  const text = ed.value.slice(start, end) || 'text';
  insertText(`[${text}](https://)`);
  const addressStart = start + text.length + 3;
  ed.setSelectionRange(addressStart, addressStart + 'https://'.length);
}

/**
 * Toolbar action for the Markdown textarea.
 * @param {string} action action key (b, i, h, link, ...)
 */
export function markdownFormat(action) {
  switch (action) {
    case 'paste':
      return pasteRichText();
    case 'paste-plain':
      return pastePlainText();
    case 'h':
      return transformSelectedLines(cycleHeadingLevel);
    case 'b':
      return wrapSelection('**', '**', 'bold');
    case 'i':
      return wrapSelection('*', '*', 'italic');
    case 's':
      return wrapSelection('~~', '~~', 'strike');
    case 'code':
      return wrapSelection('`', '`', 'code');
    case 'block':
      return wrapSelection('```\n', '\n```', 'code');
    case 'spoiler':
      return wrapSelection('>!', '!<', 'spoiler');
    case 'sup':
      return wrapSelection('^(', ')', 'text');
    case 'quote':
      return transformSelectedLines(toggleLinePrefix(/^> /, () => '> '));
    case 'ul':
      return transformSelectedLines(toggleLinePrefix(/^- (?!\[[ xX]\] )/, () => '- '));
    case 'task':
      return transformSelectedLines(toggleLinePrefix(/^- \[[ xX]\] /, () => '- [ ] '));
    case 'ol':
      return transformSelectedLines(toggleLinePrefix(/^\d+\. /, (index) => index + 1 + '. '));
    case 'mermaid':
      return insertText('\n```mermaid\n' + MERMAID_TEMPLATE + '\n```\n');
    case 'hr':
      return insertText('\n\n---\n\n');
    case 'table':
      return insertText('\n| Column 1 | Column 2 |\n| --- | --- |\n| Cell | Cell |\n');
    case 'link':
      return insertLink();
  }
}

/** Ctrl/Cmd + key shortcuts -> toolbar action keys. */
const SHORTCUTS = { b: 'b', i: 'i', k: 'link' };

/** Wire textarea events: typing, rich paste, shortcuts, Tab. */
export function initMarkdownEditor() {
  ed.addEventListener('input', scheduleUpdate);
  ed.addEventListener('paste', (event) => {
    if (state.raw || !$('rp').checked || !event.clipboardData) return;
    const html = event.clipboardData.getData('text/html');
    let markdown = null;
    if (html && html.trim()) {
      try {
        markdown = htmlToMd(html);
      } catch {
        // Unconvertible HTML: fall back to the browser's normal paste.
      }
    }
    if (markdown && markdown.trim()) {
      event.preventDefault();
      insertText(markdown);
      toast('Rich text converted to Markdown');
      return;
    }
    // Tab-separated text (Google Sheets, a terminal) becomes a table when there is no richer HTML.
    const table = tsvToMd(event.clipboardData.getData('text/plain'));
    if (!table) return;
    event.preventDefault();
    insertText(table);
    toast('Pasted cells as a table');
  });
  ed.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey) {
      const action = SHORTCUTS[event.key.toLowerCase()];
      if (action) {
        event.preventDefault();
        markdownFormat(action);
        return;
      }
    }
    if (event.key !== 'Tab') return;
    event.preventDefault();
    const hasSelection = ed.selectionStart !== ed.selectionEnd;
    if (!hasSelection && !event.shiftKey) {
      insertText('    ');
    } else {
      // Tab indents the selected lines by 4 spaces; Shift+Tab removes up to 4.
      transformSelectedLines((lines) =>
        lines.map((line) => (event.shiftKey ? line.replace(/^( {1,4}|\t)/, '') : '    ' + line))
      );
    }
  });
}
