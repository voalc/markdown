/**
 * Keeps drafts in the browser (localStorage), so a refresh, a crash or a closed tab loses nothing.
 *
 * Why localStorage and not IndexedDB: it is synchronous, so the last keystrokes can be written while
 * the page is closing and the saved text is there before the first screen is drawn. Its limit (a few
 * MB for everything) is plenty for text, and a failed write is reported rather than hidden.
 *
 * Layout: one small "index" entry (order, names, which draft is open) and one entry per draft with
 * its text, so typing rewrites only that draft's text and never the others.
 *
 * `backend` is anything shaped like localStorage (getItem, setItem, removeItem, key, length), or
 * null when the browser blocks storage. Passing it in keeps this file testable in Node.
 */

import { makeDraft } from './drafts.js';

const INDEX_KEY = 'markdown-studio:drafts';
const TEXT_PREFIX = 'markdown-studio:draft:';
const FORMAT_VERSION = 1;

/** localStorage if the browser lets this page use it, else null (private modes and blocked cookies). */
export function browserStorage() {
  try {
    const storage = globalThis.localStorage;
    const probe = 'markdown-studio:probe';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

/**
 * @param {Storage|null} backend
 */
export function createDraftStorage(backend) {
  /** Run a write; false means it did not happen (storage full, blocked or missing). */
  const attempt = (write) => {
    if (!backend) return false;
    try {
      write();
      return true;
    } catch {
      return false;
    }
  };

  return {
    /** False when nothing can be saved, so the app can say so instead of promising. */
    available: backend !== null,

    /**
     * The saved drafts, or null when there are none (first visit, or the saved data is unusable).
     * A draft whose text is missing is skipped; the rest still load.
     * @returns {import('./drafts.js').DraftStore|null}
     */
    load() {
      if (!backend) return null;
      try {
        const index = JSON.parse(backend.getItem(INDEX_KEY));
        if (!index || index.v !== FORMAT_VERSION || !Array.isArray(index.drafts)) return null;
        const drafts = [];
        for (const entry of index.drafts) {
          const text = entry && backend.getItem(TEXT_PREFIX + entry.id);
          if (typeof entry?.id !== 'string' || typeof text !== 'string') continue;
          drafts.push(makeDraft(entry.id, String(entry.name ?? ''), text));
        }
        if (!drafts.length) return null;
        const open = drafts.find((draft) => draft.id === index.active) || drafts[0];
        return { drafts, activeId: open.id };
      } catch {
        return null; // unreadable data: start fresh rather than break the editor
      }
    },

    /** Save the order, the names and which draft is open. */
    saveIndex(store) {
      const index = {
        v: FORMAT_VERSION,
        active: store.activeId,
        drafts: store.drafts.map(({ id, name }) => ({ id, name })),
      };
      return attempt(() => backend.setItem(INDEX_KEY, JSON.stringify(index)));
    },

    /** Save one draft's text. */
    saveText: (draft) => attempt(() => backend.setItem(TEXT_PREFIX + draft.id, draft.text)),

    /** Delete one draft's text. */
    removeText: (id) => attempt(() => backend.removeItem(TEXT_PREFIX + id)),

    /**
     * Delete texts that no draft in the index points to (left behind when a save was interrupted),
     * so they cannot slowly fill the storage.
     */
    removeOrphans(store) {
      attempt(() => {
        const known = new Set(store.drafts.map((draft) => TEXT_PREFIX + draft.id));
        const orphans = [];
        for (let position = 0; position < backend.length; position++) {
          const key = backend.key(position);
          if (key.startsWith(TEXT_PREFIX) && !known.has(key)) orphans.push(key);
        }
        orphans.forEach((key) => backend.removeItem(key));
      });
    },
  };
}
