/**
 * Open a Markdown file from disk into the editor, and save the editor text as a .md download.
 * Opening uses a hidden <input type="file"> and saving uses a temporary <a download> link, so both
 * work on phones and in every browser (no browser-specific file API). Helpers that need no page
 * live in utils/file-names.js.
 */

import { $, ed } from './dom.js';
import { state } from './state.js';
import { richToMd, setText } from './rich-editor.js';
import { toast } from './clipboard.js';
import { downloadFile } from './download.js';
import {
  suggestFileName,
  toMarkdownFileName,
  stripByteOrderMark,
  looksBinary,
  withTrailingNewline,
} from '../utils/file-names.js';

/** Inserting a huge text freezes the live preview, so bigger files are refused with a message. */
const MAX_OPEN_BYTES = 2 * 1024 * 1024;

/** Name of the file opened last, so Save writes it back under the same name ('' = none yet). */
let openedFileName = '';

/** The document as Markdown. In rich mode the editable div is the newest copy, so convert it. */
const currentMarkdown = () => (state.emode === 'rich' ? richToMd() : ed.value);

/** Forget the opened file's name (the text it belonged to was replaced or cleared). */
export function forgetOpenedFile() {
  openedFileName = '';
}

/** Show the browser's file picker; onFileChosen continues from there. */
export function openFile() {
  $('fileIn').click();
}

async function onFileChosen(event) {
  const input = event.target;
  const file = input.files[0];
  input.value = ''; // so choosing the same file again still fires "change"
  if (!file) return;
  if (file.size > MAX_OPEN_BYTES) return toast('File is too large (limit 2 MB)');

  let text;
  try {
    text = stripByteOrderMark(await file.text());
  } catch {
    return toast('Could not read ' + file.name);
  }
  if (looksBinary(text)) return toast(file.name + ' is not a text file');

  setText(text); // keeps Undo in the Markdown editor, so an accidental open can be reverted
  openedFileName = file.name;
  toast('Opened ' + file.name);
}

/** The .md name for the current document: the opened file's name, else from the first heading. */
export function currentFileName() {
  return openedFileName ? toMarkdownFileName(openedFileName) : suggestFileName(currentMarkdown());
}

/** Download the editor text as a .md file named after the opened file or the first heading. */
export function saveFile() {
  const markdown = currentMarkdown();
  if (!markdown.trim()) return toast('Nothing to save yet');

  const fileName = currentFileName();
  downloadFile(fileName, withTrailingNewline(markdown), 'text/markdown;charset=utf-8');
  toast('Saved ' + fileName);
}

/** Ctrl/Cmd + key shortcuts. Without them the browser would open its own dialogs instead. */
const SHORTCUTS = { o: openFile, s: saveFile };

export function initFiles() {
  $('fileIn').addEventListener('change', onFileChosen);
  addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    const action = SHORTCUTS[event.key.toLowerCase()];
    if (!action) return;
    event.preventDefault();
    action();
  });
}
