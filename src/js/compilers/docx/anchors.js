/**
 * Where `#name` links can lead: headings (by the name GitHub gives them) and elements written with
 * an `id` or `name`. Found before compiling, because a link may point further down the document.
 *
 * Word bookmark names allow no spaces or hyphens and at most 40 characters, so every target gets a
 * short generated name and links are translated to it.
 */

import { visibility, decodeText } from '../html-nodes.js';
import { BLOCK_TAGS, attribute } from './html.js';
import { plainText } from './text.js';

const HEADING_TAG = /^h[1-6]$/;

/** The anchor GitHub makes of a heading: lower case, punctuation removed, spaces to hyphens. */
export const slugOf = (text) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
    .replace(/ /g, '-');

/**
 * @param {object[]} [blocks] the document
 * @returns {{open: (key: object) => string, find: (fragment: string) => string|undefined}}
 */
export function createAnchors(blocks = []) {
  const byFragment = new Map(); // "my-heading" -> "md_1"
  const byTarget = new Map(); // the node (or heading content) -> names to put there
  const used = new Map(); // slug -> how often it appeared, for "title-1", "title-2"
  let count = 0;

  const register = (fragment, target) => {
    if (!fragment || byFragment.has(fragment)) return;
    const name = `md_${++count}`;
    byFragment.set(fragment, name);
    byTarget.set(target, [...(byTarget.get(target) ?? []), name]);
  };

  const registerHeading = (content) => {
    const slug = slugOf(plainText(content));
    if (!slug) return;
    const seen = used.get(slug) ?? 0;
    used.set(slug, seen + 1);
    register(seen ? `${slug}-${seen}` : slug, content);
  };

  const walk = (value) => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!value || typeof value !== 'object') return;
    if (value.t === 'h') registerHeading(value.c);
    if (value.t === 'el') {
      if (value.close || visibility(value) === 'drop') return;
      const heading = HEADING_TAG.test(value.n) && value.c;
      // Headings are found again by their content; other blocks have no place for a bookmark.
      const target = heading ? value.c : BLOCK_TAGS.has(value.n) ? null : value;
      if (target) {
        for (const name of ['id', 'name']) {
          const written = attribute(value, name);
          if (written) register(decodeText(written), target);
        }
      }
      if (heading) registerHeading(value.c);
    }
    for (const key of ['sum', 'head', 'rows', 'c']) walk(value[key]);
  };
  walk(blocks);

  let id = 0;
  return {
    /** Empty bookmarks marking this place; '' when nothing links here by name. */
    open(target) {
      return (byTarget.get(target) ?? [])
        .map(
          (name) =>
            `<w:bookmarkStart w:id="${++id}" w:name="${name}"/><w:bookmarkEnd w:id="${id}"/>`
        )
        .join('');
    },
    /** @param {string} fragment what follows the "#" @returns {string|undefined} bookmark name */
    find(fragment) {
      let wanted = fragment;
      try {
        wanted = decodeURIComponent(fragment);
      } catch {
        // A stray "%": the fragment is meant as written.
      }
      wanted = wanted.replace(/^user-content-/, '');
      return byFragment.get(wanted) ?? byFragment.get(wanted.toLowerCase());
    },
  };
}
