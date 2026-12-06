/**
 * Drafts on screen: several documents in tabs, kept in the browser so nothing is lost on refresh.
 *
 * The text in the editor stays the single source of truth (see architecture.md). This module keeps
 * a copy of every draft's text next to it: update() reports each change through noteTextChange(),
 * and a short pause after the last keystroke the changed text is written to storage. Switching tabs
 * saves, then loads the other draft into the editor.
 *
 * The rules (names, tab order, which draft opens after a close) are in utils/drafts.js, the
 * storage format in utils/draft-storage.js, and the tabs themselves in ui/draft-tabs.js.
 */

import { $, ed, rt } from './dom.js';
import { state } from './state.js';
import { toast } from './clipboard.js';
import { loadText, richToMd } from './rich-editor.js';
import { initDraftTabs, renderTabs, startRename } from './draft-tabs.js';
import { parse } from '../parser/block.js';
import { documentTitle, suggestFileName, toMarkdownFileName } from '../utils/file-names.js';
import { browserStorage, createDraftStorage } from '../utils/draft-storage.js';
import {
  MAX_DRAFTS,
  activeDraft,
  addDraft,
  cleanName,
  createStore,
  draftLabels,
  findDraft,
  isBlank,
  makeDraft,
  makeDraftId,
  removeDraft,
  renameDraft,
  setActiveDraft,
  setDraftText,
  uniqueName,
} from '../utils/drafts.js';

/** How long after the last change the text is written. Short enough to feel instant. */
const SAVE_DELAY_MS = 500;

let storage;
let store; // { drafts, activeId } (see utils/drafts.js)
let saveTimer;
const unsavedTexts = new Set(); // ids of drafts whose text still has to be written
let unsavedIndex = false; // order, names or the open draft changed
let neverSaved = false; // first visit: the welcome text is not stored until something changes
let saveFailed = false;

/** The document as Markdown. In rich mode the editable div is the newest copy, so convert it. */
export const currentMarkdown = () => (state.emode === 'rich' ? richToMd() : ed.value);

const labelOf = (id) => draftLabels(store)[store.drafts.findIndex((draft) => draft.id === id)];
const drawTabs = () => renderTabs(store, draftLabels(store));

// ---------- saving ----------

/** The note next to the character count: whether the text is safe on this device. */
function showSaveNote(ok) {
  const note = $('saveNote');
  const problem = !storage.available ? 'blocked' : 'full';
  note.textContent = ok ? ' · Saved on this device' : ` · Not saved: browser storage is ${problem}`;
  note.classList.toggle('warn', !ok);
  if (!ok && !saveFailed && storage.available)
    toast('Browser storage is full: drafts are not saved');
  saveFailed = !ok;
}

/** Write everything that changed. Texts go first, so the index never points at a missing text. */
function flushSave() {
  clearTimeout(saveTimer);
  let ok = true;
  for (const id of [...unsavedTexts]) {
    const draft = findDraft(store, id);
    if (!draft || storage.saveText(draft)) unsavedTexts.delete(id);
    else ok = false;
  }
  if (unsavedIndex) {
    if (storage.saveIndex(store)) unsavedIndex = false;
    else ok = false;
  }
  showSaveNote(ok);
}

/** Remember that something changed and save it shortly. */
function markChanged(textId, indexChanged = false) {
  if (neverSaved) {
    // The first change stores the whole starting state, not just what was touched.
    store.drafts.forEach((draft) => unsavedTexts.add(draft.id));
    unsavedIndex = true;
    neverSaved = false;
  }
  if (textId) unsavedTexts.add(textId);
  if (indexChanged) unsavedIndex = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, SAVE_DELAY_MS);
}

function recordText(id, text, title) {
  store = setDraftText(store, id, text, title);
  markChanged(id);
}

/** Copy the editor's text into the open draft (it is up to date within one update() otherwise). */
function captureActive() {
  const draft = activeDraft(store);
  const text = currentMarkdown();
  if (draft && text !== draft.text) recordText(draft.id, text, documentTitle(parse(text)));
}

/** Last chance: the page is being closed or hidden. */
function saveNow() {
  if (!store) return;
  captureActive();
  flushSave();
}

/**
 * Called by update() after every parse. Keeps the open draft and its tab in step with the editor.
 * @param {string} text the editor's Markdown
 * @param {object[]} ast the parsed text (its first heading is the tab's title)
 */
export function noteTextChange(text, ast) {
  const draft = store && activeDraft(store);
  if (!draft) return;
  if (text !== draft.text) recordText(draft.id, text, documentTitle(ast));
  drawTabs();
}

// ---------- opening, creating and closing ----------

/** Make a draft the open one and put its text in the editor. */
function showDraft(id) {
  store = setActiveDraft(store, id);
  markChanged(null, true);
  loadText(activeDraft(store).text);
  drawTabs();
}

/** Open another draft (the text of the current one is kept). */
export function switchDraft(id) {
  if (id === store.activeId || !findDraft(store, id)) return;
  captureActive();
  showDraft(id);
}

const tooManyDrafts = () => store.drafts.length >= MAX_DRAFTS;

/** Add a draft after the others and open it. False when there is no room for another. */
function addAndShow(draft) {
  if (tooManyDrafts()) {
    toast(`Too many drafts (limit ${MAX_DRAFTS}). Close one first.`);
    return false;
  }
  captureActive();
  store = addDraft(store, draft);
  markChanged(draft.id, true);
  loadText(draft.text);
  drawTabs();
  return true;
}

/** A new empty draft, ready to type in. */
export function newDraft() {
  if (addAndShow(makeDraft(makeDraftId()))) (state.emode === 'rich' ? rt : ed).focus();
}

/**
 * Show a document (an opened file, the sample text) in a draft of its own, so the draft that was
 * open stays as it was. An empty, unnamed draft is used up instead of leaving it behind.
 * @param {string} text
 * @param {string} name what to call the draft; a name already in use gets a number
 * @returns {boolean} false when there was no room for another draft
 */
export function openInNewDraft(text, name) {
  captureActive();
  const current = activeDraft(store);
  const draftName = uniqueName(store, name);
  if (!current || !isBlank(current.text) || current.name) {
    return addAndShow(makeDraft(makeDraftId(), draftName, text));
  }
  store = renameDraft(
    setDraftText(store, current.id, text, documentTitle(parse(text))),
    current.id,
    draftName
  );
  markChanged(current.id, true);
  loadText(text);
  drawTabs();
  return true;
}

/**
 * Close a draft (the open one by default). Its text is deleted from this device, so a draft with
 * something in it asks first. Closing the last draft leaves a fresh empty one.
 */
export function closeDraft(id = store.activeId) {
  captureActive();
  const draft = findDraft(store, id);
  if (!draft) return;
  if (
    !isBlank(draft.text) &&
    !confirm(`Close "${labelOf(id)}"? Its text will be deleted from this device.`)
  ) {
    return;
  }
  const wasOpen = id === store.activeId;
  store = removeDraft(store, id);
  unsavedTexts.delete(id);
  const emptied = store.drafts.length === 0;
  if (emptied) {
    const fresh = makeDraft(makeDraftId());
    store = addDraft(store, fresh);
    unsavedTexts.add(fresh.id);
  }
  markChanged(null, true);
  if (wasOpen || emptied) loadText(activeDraft(store).text);
  flushSave();
  storage.removeText(id);
  drawTabs();
}

// ---------- names ----------

/** Let the person type a new name for a draft (the open one by default). */
export function renameDraftInTabs(id = store.activeId) {
  const draft = findDraft(store, id);
  if (draft) startRename(id, draft.name || labelOf(id));
}

/** Keep (or, with null, drop) the name typed into a tab. */
function finishRename(id, typed) {
  const draft = findDraft(store, id);
  if (draft && typed !== null) {
    const name = cleanName(typed);
    // Leaving the box as it was must not turn a title that follows the text into a fixed name.
    const unchanged = draft.name ? name === draft.name : name === labelOf(id);
    if (!unchanged) {
      store = renameDraft(store, id, name);
      markChanged(null, true);
    }
  }
  drawTabs();
}

/** The .md file name to save or export the open draft under. */
export function activeFileName() {
  captureActive();
  const draft = activeDraft(store);
  return draft.name ? toMarkdownFileName(draft.name) : suggestFileName(draft.text);
}

// ---------- another window ----------

/**
 * Two windows can have the app open. When this one comes back into view, pick up what the other
 * one saved, unless this one has changes of its own that are not written yet (those win).
 */
function refreshFromStorage() {
  if (!store || !storage.available || unsavedTexts.size || unsavedIndex) return;
  const latest = storage.load();
  if (!latest) return;
  const before = activeDraft(store);
  const stillThere = latest.drafts.some((draft) => draft.id === store.activeId);
  store = { drafts: latest.drafts, activeId: stillThere ? store.activeId : latest.activeId };
  const after = activeDraft(store);
  if (after.id !== before.id || after.text !== before.text) loadText(after.text);
  drawTabs();
}

// ---------- start ----------

/**
 * Load the saved drafts (or start with the welcome text), show the open one and listen for the
 * moments that need a save. Call once, before the first syncView().
 * @param {string} welcomeText what a first-time visitor sees
 */
export function initDrafts(welcomeText) {
  storage = createDraftStorage(browserStorage());
  const saved = storage.load();
  neverSaved = !saved;
  store = saved || createStore(makeDraft(makeDraftId(), '', welcomeText));
  if (saved) storage.removeOrphans(store);

  initDraftTabs({
    onSwitch: switchDraft,
    onClose: closeDraft,
    onRenameStart: renameDraftInTabs,
    onRename: finishRename,
  });
  ed.value = activeDraft(store).text;
  drawTabs();
  if (!storage.available) showSaveNote(false);

  addEventListener('pagehide', saveNow);
  addEventListener('focus', refreshFromStorage);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveNow();
    else refreshFromStorage();
  });
}
