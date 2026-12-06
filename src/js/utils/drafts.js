/**
 * Drafts: the documents you can switch between in the editor. This file is only the data and the
 * rules (add, close, rename, name clashes, tab labels), so it runs in Node and is unit tested
 * directly. Keeping them in the browser's storage is utils/draft-storage.js; the tabs on screen
 * are ui/drafts.js and ui/draft-tabs.js.
 *
 * Every function returns a new store instead of changing the one it is given, so a mistake can
 * never leave the app half-updated.
 */

import { parse } from '../parser/block.js';
import { documentTitle } from './file-names.js';

/** More drafts than this and the tab strip stops being useful (and storage fills up). */
export const MAX_DRAFTS = 30;
export const MAX_NAME_LENGTH = 60;

/**
 * @typedef {object} Draft
 * @property {string} id
 * @property {string} name chosen by the person or taken from an opened file; '' = follow the title
 * @property {string} text the Markdown
 * @property {string} title first heading of the text ('' if none); worked out, never stored
 */

/**
 * @typedef {object} DraftStore
 * @property {Draft[]} drafts in tab order
 * @property {string} activeId the draft shown in the editor
 */

/** An id that two browser windows will not pick at the same moment. */
export const makeDraftId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** Spaces tidied and cut to length. '' is allowed and means "no name of my own". */
export const cleanName = (name) => name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);

/** A draft from its parts; the title is read from the text. */
export function makeDraft(id, name = '', text = '') {
  return { id, name: cleanName(name), text, title: documentTitle(parse(text)) };
}

/** A store holding one draft. */
export const createStore = (draft) => ({ drafts: [draft], activeId: draft.id });

export const findDraft = (store, id) => store.drafts.find((draft) => draft.id === id);
export const activeDraft = (store) => findDraft(store, store.activeId);

/** True for text with nothing in it but whitespace. */
export const isBlank = (text) => !text.trim();

/** Add a draft at the end of the tabs and make it the active one. */
export const addDraft = (store, draft) => ({
  drafts: [...store.drafts, draft],
  activeId: draft.id,
});

/**
 * Remove a draft. When it was the active one, its right-hand neighbour takes over (or the left one
 * for the last tab), like browser tabs. The result can have no drafts: the caller adds a fresh one.
 */
export function removeDraft(store, id) {
  const position = store.drafts.findIndex((draft) => draft.id === id);
  if (position < 0) return store;
  const drafts = store.drafts.filter((draft) => draft.id !== id);
  if (id !== store.activeId) return { drafts, activeId: store.activeId };
  const next = drafts[Math.min(position, drafts.length - 1)];
  return { drafts, activeId: next ? next.id : '' };
}

const updateDraft = (store, id, changes) => ({
  ...store,
  drafts: store.drafts.map((draft) => (draft.id === id ? { ...draft, ...changes } : draft)),
});

/** Give a draft a name of its own ('' goes back to following its title). */
export const renameDraft = (store, id, name) => updateDraft(store, id, { name: cleanName(name) });

/** Replace a draft's text. The caller passes the title it already has from parsing the text. */
export const setDraftText = (store, id, text, title) => updateDraft(store, id, { text, title });

export const setActiveDraft = (store, id) =>
  findDraft(store, id) ? { ...store, activeId: id } : store;

/**
 * A name no other draft has: "notes.md" becomes "notes (2).md" when "notes.md" is taken.
 * @param {DraftStore} store
 * @param {string} wanted
 */
export function uniqueName(store, wanted) {
  const base = cleanName(wanted);
  const taken = new Set(store.drafts.map((draft) => draft.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  const dot = base.lastIndexOf('.');
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const extension = dot > 0 ? base.slice(dot) : '';
  for (let number = 2; ; number++) {
    const candidate = `${stem} (${number})${extension}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/**
 * What each tab says: the draft's own name, else the first heading, else "Untitled". Several
 * unnamed, untitled drafts are numbered ("Untitled", "Untitled 2") so tabs can be told apart.
 * @param {DraftStore} store
 * @returns {string[]} one label per draft, in tab order
 */
export function draftLabels(store) {
  let untitled = 0;
  return store.drafts.map((draft) => {
    if (draft.name || draft.title) return draft.name || draft.title;
    untitled += 1;
    return untitled === 1 ? 'Untitled' : `Untitled ${untitled}`;
  });
}
