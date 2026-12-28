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
import { update, scheduleUpdate } from './preview.js';
import { blocksToHtml, escapeHtml } from '../compilers/html.js';
import { parse } from '../parser/block.js';
import { htmlToMd } from '../importers/html-to-md.js';
import { splitSource, rebuildSource } from '../importers/keep-source.js';
import { tsvToMd } from '../importers/tsv-to-md.js';
import { pasteIntoTable } from './table-clipboard.js';
import { toast } from './clipboard.js';
import { openMenu, closeMenu } from './menus.js';
import { insertText } from './markdown-editor.js';
import { MERMAID_TEMPLATE } from '../sample.js';
import { isUnsafeUrl } from '../utils/safe-url.js';

// While the link dialog is open the editor loses focus, so we remember what to act on.
let savedSelection = null; // selection range to restore (for inserting a new link)
let linkBeingEdited = null; // existing <a> being edited (null when inserting a new link)

/** What an empty editable div needs to stay editable on every browser. */
const EMPTY_EDITOR_HTML = '<p><br></p>';

/** Run a browser editing command on the current selection. */
const exec = (command, value) => document.execCommand(command, false, value);

/** Markdown -> editor HTML (mermaid blocks stay plain code, and checkboxes become clickable). */
const markdownToEditorHtml = (markdown) =>
  blocksToHtml(parse(markdown), { nomm: 1, editor: true, userContent: true });

// What the editor was drawn from. Untouched blocks give their source back exactly, and an edit
// changes only the words it touched (importers/keep-source.js).
let drawn = { split: splitSource(''), groups: [], html: null, source: '' };

/** The editor's top-level nodes as HTML, each with the whitespace in front of it. */
function editorItems(nodes) {
  const items = [];
  let lead = '';
  for (const node of nodes) {
    if (node.nodeType === 3 && !node.nodeValue.trim()) {
      lead += node.nodeValue;
      continue;
    }
    const html = node.nodeType === 3 ? escapeHtml(node.nodeValue) : node.outerHTML;
    items.push({ lead, html });
    lead = '';
  }
  return items;
}

/** Task boxes become clickable; a disabled <input> written as HTML stays as written. */
const enableTaskBoxes = (root) =>
  root
    .querySelectorAll('input[type=checkbox]:not([data-md-html])')
    .forEach((checkbox) => (checkbox.disabled = false));

function renderRich(markdown) {
  const split = splitSource(markdown);
  rt.textContent = '';
  const nodes = split.segments.map((segment) => {
    const holder = document.createElement('template');
    holder.innerHTML = segment.html;
    enableTaskBoxes(holder.content);
    const added = [...holder.content.childNodes];
    rt.append(holder.content, '\n');
    return added;
  });
  // Markers alone (a document that is one comment) would leave nowhere to type.
  if (!rt.querySelector(':not(template)')) rt.insertAdjacentHTML('beforeend', EMPTY_EDITOR_HTML);
  drawn = {
    split,
    groups: nodes.map((added) => editorItems(added).map((item) => item.html)),
    html: rt.innerHTML,
    source: markdown,
  };
}

/**
 * Current WYSIWYG content as Markdown.
 */
export const richToMd = () => {
  if (rt.innerHTML === drawn.html) return drawn.source;
  try {
    return rebuildSource(
      drawn.split,
      drawn.groups,
      editorItems(rt.childNodes),
      (html) => htmlToMd(html, true) || ''
    );
  } catch {
    return rt.innerText;
  }
};

/**
 * Copy and cut without the editor's markers: they carry hidden source (scripts, handlers) that
 * must not leave the document through the clipboard.
 */
function copyWithoutHidden(event) {
  const selection = getSelection();
  if (event.defaultPrevented || selection.isCollapsed || !event.clipboardData) return;
  const holder = document.createElement('div');
  holder.append(selection.getRangeAt(0).cloneContents());
  holder.querySelectorAll('template').forEach((template) => template.remove());
  holder
    .querySelectorAll('*')
    .forEach((element) =>
      [...element.attributes]
        .filter((attribute) => attribute.name.startsWith('data-md-'))
        .forEach((attribute) => element.removeAttribute(attribute.name))
    );
  event.preventDefault();
  event.clipboardData.setData('text/html', holder.innerHTML);
  event.clipboardData.setData('text/plain', String(selection));
  if (event.type === 'cut') exec('delete');
}

/**
 * Switch editor mode.
 * @param {"md"|"rich"} mode
 */
export function setMode(mode) {
  if (mode === state.emode) return;
  if (mode === 'rich') {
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
    .forEach((button) => button.classList.toggle('on', button.dataset.m === state.emode));
  ed.placeholder = state.emode === 'md' ? 'Type or paste Markdown or rich text here…' : '';
  hideLinkPopover();
  update();
}

/**
 * Replace the whole document, keeping Undo in the textarea.
 */
export function setText(text) {
  if (state.emode === 'rich') {
    ed.value = text;
    renderRich(text);
    update();
    return;
  }
  ed.focus();
  ed.select();
  insertText(text);
  ed.setSelectionRange(0, 0);
  ed.scrollTop = 0;
}

/**
 * Show a different document in whichever editor is open, from the top and with a fresh Undo
 * history: unlike setText, Ctrl+Z must not bring back the draft that was on screen before.
 */
export function loadText(text) {
  ed.value = text;
  ed.scrollTop = 0;
  if (state.emode === 'rich') {
    renderRich(text);
    rt.scrollTop = 0;
  }
  update();
}

const selectedText = () => String(getSelection());

/** The <a href> the caret is inside, or null. */
function linkAtCaret() {
  const selection = getSelection();
  if (!selection.rangeCount || !rt.contains(selection.anchorNode)) return null;
  const anchor = selection.anchorNode;
  const element = anchor.nodeType === 1 ? anchor : anchor.parentElement;
  const link = element && element.closest('a[href]');
  return link && rt.contains(link) ? link : null;
}

const hideLinkPopover = () => {
  $('lkPop').hidden = true;
};

/**
 * Small bar under a link showing its address with Edit / Remove buttons.
 * Appears whenever the caret is inside a link (tap, click or arrow keys).
 */
function showLinkPopover() {
  const link = state.emode === 'rich' && getSelection().isCollapsed ? linkAtCaret() : null;
  if (!link) return hideLinkPopover();
  const href = link.getAttribute('href');
  const popover = $('lkPop');
  const addressLink = $('lkPopUrl');
  addressLink.href = isUnsafeUrl(href) ? '#' : href;
  addressLink.textContent = href;
  popover.hidden = false;
  // Place it just under the link, kept inside the window.
  const linkBox = link.getBoundingClientRect();
  popover.style.left =
    Math.max(8, Math.min(linkBox.left, innerWidth - popover.offsetWidth - 8)) + 'px';
  popover.style.top = Math.min(linkBox.bottom + 6, innerHeight - popover.offsetHeight - 8) + 'px';
}

/** Select a node (or just its contents) so execCommand acts on it and Undo keeps working. */
function selectNode(node, wholeNode) {
  const range = document.createRange();
  if (wholeNode) range.selectNode(node);
  else range.selectNodeContents(node);
  const selection = getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

const linkHtml = (url) => `<a href="${escapeHtml(url)}">${escapeHtml(url)}</a>`;

/** Change the address of an existing link (and its text, when the text was the address). */
function editLink(link, url) {
  if (link.textContent.trim() === link.getAttribute('href')) {
    selectNode(link, true);
    exec('insertHTML', linkHtml(url));
  } else {
    selectNode(link, false);
    exec('createLink', url);
  }
}

/** Remove the link but keep its text. */
function removeLink(link) {
  selectNode(link, false);
  document.execCommand('unlink');
}

/** Open the link dialog: inserts a new link, or edits the one under the caret. */
export function richLink() {
  const selection = getSelection();
  savedSelection = selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
  linkBeingEdited = linkAtCaret();
  $('lkTitle').textContent = linkBeingEdited ? 'Edit link' : 'Insert link';
  $('lkOk').textContent = linkBeingEdited ? 'Save link' : 'Add link';
  $('lkRm').hidden = !linkBeingEdited;
  $('lkUrl').value = linkBeingEdited ? linkBeingEdited.getAttribute('href') : '';
  hideLinkPopover();
  openMenu('mLink');
  // Wait for the dialog to appear before focusing its field.
  setTimeout(() => {
    $('lkUrl').focus();
    $('lkUrl').select();
  }, 50);
}

/** "Add link" / "Save link" button in the dialog. */
function confirmLinkDialog() {
  let url = $('lkUrl').value.trim();
  closeMenu();
  if (!url || isUnsafeUrl(url)) return;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) url = 'https://' + url; // "example.com" -> https://example.com
  rt.focus();
  if (linkBeingEdited && rt.contains(linkBeingEdited)) {
    editLink(linkBeingEdited, url);
    linkBeingEdited = null;
    scheduleUpdate();
    return;
  }
  const selection = getSelection();
  if (savedSelection) {
    selection.removeAllRanges();
    selection.addRange(savedSelection);
  }
  // Nothing selected: insert the address as the link text. Otherwise link the selected text.
  if (selection.isCollapsed) exec('insertHTML', linkHtml(url));
  else exec('createLink', url);
  scheduleUpdate();
}

async function pasteRichText() {
  try {
    for (const item of await navigator.clipboard.read()) {
      let markdown = null;
      if (item.types.includes('text/html')) {
        markdown = htmlToMd(await (await item.getType('text/html')).text());
      }
      rt.focus();
      if (markdown && markdown.trim()) {
        exec('insertHTML', markdownToEditorHtml(markdown));
        scheduleUpdate();
        toast('Rich text pasted');
        return;
      }
      if (item.types.includes('text/plain')) {
        const text = await (await item.getType('text/plain')).text();
        const table = tsvToMd(text);
        if (table) exec('insertHTML', markdownToEditorHtml(table));
        else exec('insertText', text);
        scheduleUpdate();
        return;
      }
    }
    toast('Clipboard is empty');
  } catch {
    toast('Clipboard blocked here - use Ctrl+V in the editor');
  }
}

/** Plain text read as Markdown, so `**bold**` arrives bold. Any HTML on the clipboard is ignored. */
async function pasteAsMarkdown() {
  try {
    const text = await navigator.clipboard.readText();
    if (!text) return toast('Clipboard is empty');
    rt.focus();
    if (state.raw) exec('insertText', text);
    else exec('insertHTML', markdownToEditorHtml(text));
    scheduleUpdate();
    toast(state.raw ? 'Pasted as plain text' : 'Pasted as Markdown');
  } catch {
    toast('Clipboard blocked here - switch to the Markdown editor and use Ctrl+Shift+V');
  }
}

const TABLE_TEMPLATE_HTML =
  '<table><thead><tr><th>Column 1</th><th>Column 2</th></tr></thead><tbody><tr><td>Cell</td><td>Cell</td></tr></tbody></table><p><br></p>';

/** Pressing the heading button repeatedly cycles h1 -> h2 -> h3 -> paragraph. */
const NEXT_HEADING = { h1: 'h2', h2: 'h3', h3: 'p' };

/**
 * Toolbar action for the WYSIWYG editor.
 * @param {string} action action key (b, i, h, link, ...)
 */
export function richFormat(action) {
  if (action === 'paste') return pasteRichText();
  if (action === 'paste-plain') return pasteAsMarkdown();
  if (action === 'link') return richLink();
  rt.focus();
  // The current block type ("h1", "blockquote", "pre"...) lets a button toggle itself off.
  const currentBlock = String(document.queryCommandValue('formatBlock'))
    .toLowerCase()
    .replace(/[<>]/g, '');
  const selected = selectedText();
  switch (action) {
    case 'h':
      exec('formatBlock', '<' + (NEXT_HEADING[currentBlock] || 'h1') + '>');
      break;
    case 'b':
      exec('bold');
      break;
    case 'i':
      exec('italic');
      break;
    case 's':
      exec('strikeThrough');
      break;
    case 'sup':
      exec('superscript');
      break;
    case 'code':
      exec('insertHTML', `<code>${escapeHtml(selected || 'code')}</code>`);
      break;
    case 'quote':
      exec('formatBlock', currentBlock === 'blockquote' ? '<p>' : '<blockquote>');
      break;
    case 'ul':
      exec('insertUnorderedList');
      break;
    case 'ol':
      exec('insertOrderedList');
      break;
    case 'task':
      exec('insertHTML', '<ul><li style="list-style:none"><input type="checkbox"> </li></ul>');
      break;
    case 'block':
      exec('formatBlock', currentBlock === 'pre' ? '<p>' : '<pre>');
      break;
    case 'spoiler':
      exec('insertHTML', `<span class="spoiler">${escapeHtml(selected || 'spoiler')}</span>&nbsp;`);
      break;
    case 'table':
      exec('insertHTML', TABLE_TEMPLATE_HTML);
      break;
    case 'mermaid':
      exec(
        'insertHTML',
        '<pre><code class="language-mermaid">' +
          escapeHtml(MERMAID_TEMPLATE) +
          '</code></pre><p><br></p>'
      );
      break;
    case 'hr':
      exec('insertHorizontalRule');
      break;
  }
  scheduleUpdate();
}

/** Whether Ctrl+V turns rich text and cells into Markdown. */
const converts = () => !state.raw && $('rp').checked;

/** Wire rich-editor events. */
export function initRichEditor() {
  rt.addEventListener('input', scheduleUpdate);
  rt.addEventListener('copy', copyWithoutHidden);
  rt.addEventListener('cut', copyWithoutHidden);
  rt.addEventListener('paste', (event) => {
    if (pasteIntoTable(event)) return; // cells go into the table that has the caret or selection
    event.preventDefault();
    const clipboard = event.clipboardData;
    if (!clipboard) return;
    const html = clipboard.getData('text/html');
    let markdown = null;
    if (html && html.trim() && converts()) {
      try {
        markdown = htmlToMd(html);
      } catch {
        // Unconvertible HTML: paste the plain text instead.
      }
    }
    // Tab-separated text (Google Sheets, a terminal) becomes a table when there is no richer HTML.
    if (!(markdown && markdown.trim()) && converts()) {
      markdown = tsvToMd(clipboard.getData('text/plain'));
    }
    if (markdown && markdown.trim()) exec('insertHTML', markdownToEditorHtml(markdown));
    else exec('insertText', clipboard.getData('text/plain'));
    scheduleUpdate();
  });
  rt.addEventListener('change', (event) => {
    if (event.target.type === 'checkbox') {
      // Keep the checked state in the markup so it survives the HTML -> Markdown conversion.
      event.target.toggleAttribute('checked', event.target.checked);
      scheduleUpdate();
    }
  });
  rt.addEventListener('keydown', (event) => {
    const isLinkShortcut =
      (event.ctrlKey || event.metaKey) &&
      !event.shiftKey &&
      !event.altKey &&
      event.key.toLowerCase() === 'k';
    if (isLinkShortcut) {
      event.preventDefault();
      richLink();
    }
  });
  $('lkOk').onclick = confirmLinkDialog;
  $('lkRm').onclick = () => {
    closeMenu();
    const link = linkBeingEdited;
    linkBeingEdited = null;
    if (link && rt.contains(link)) {
      rt.focus();
      removeLink(link);
      scheduleUpdate();
    }
  };
  $('lkPopEdit').onclick = richLink;
  $('lkPopRm').onclick = () => {
    const link = linkAtCaret();
    if (link) {
      removeLink(link);
      scheduleUpdate();
    }
    hideLinkPopover();
  };
  // Keep the editor selection while a popover button is pressed.
  $('lkPop').addEventListener('pointerdown', (event) => {
    if (event.target.closest('button')) event.preventDefault();
  });
  document.addEventListener('selectionchange', showLinkPopover);
  rt.addEventListener('scroll', hideLinkPopover);
  addEventListener('resize', hideLinkPopover);
  $('lkUrl').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      confirmLinkDialog();
    }
  });
}
