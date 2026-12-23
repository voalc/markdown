/**
 * Keeps a document's HTML from interfering with the page that draws it. Used only by the website's
 * preview and rich-text editor (`options.userContent`); copied, exported and API HTML is unchanged.
 *
 * - An `id` or `name` from the document could stand in for one of the app's own (with
 *   `<img name="getElementById">`, `document.getElementById` stops being a function), so both get
 *   a prefix, as on GitHub, and so does everything that points at them.
 * - A popover is drawn above the whole page, past any CSS containment, so those attributes are
 *   held back under a `data-held-` name.
 */

export const PREFIX = 'user-content-';
const HELD = 'data-held-';

const ONE_NAME = new Set(['id', 'name', 'for', 'form', 'list']);
const MANY_NAMES = new Set(
  'headers aria-labelledby aria-describedby aria-controls aria-owns aria-activedescendant'.split(
    ' '
  )
);
const HASH_LINK = new Set(['href', 'usemap']);
const TOP_LAYER = new Set([
  'popover',
  'popovertarget',
  'popovertargetaction',
  'command',
  'commandfor',
]);

/** An address inside the document (`#title`) with the prefix; any other address unchanged. */
export const isolateHash = (url) =>
  url.length > 1 && url[0] === '#' ? '#' + PREFIX + url.slice(1) : url;

/**
 * @param {string} name attribute name
 * @param {string} value
 * @returns {[string, string]} the name and value to draw
 */
export function isolate(name, value) {
  const key = name.toLowerCase();
  if (TOP_LAYER.has(key)) return [HELD + key, value];
  if (ONE_NAME.has(key)) return [name, value && PREFIX + value];
  if (MANY_NAMES.has(key)) return [name, value.replace(/\S+/g, (word) => PREFIX + word)];
  if (HASH_LINK.has(key)) return [name, isolateHash(value)];
  return [name, value];
}

/** Undo isolate() on a DOM element, before the editor's HTML becomes Markdown again. */
export function restoreElement(element) {
  for (const { name, value } of [...element.attributes]) {
    if (name.startsWith(HELD)) {
      element.removeAttribute(name);
      element.setAttribute(name.slice(HELD.length), value);
    } else if (ONE_NAME.has(name) || MANY_NAMES.has(name)) {
      const words = MANY_NAMES.has(name) ? /(^|\s)user-content-/g : /^()user-content-/;
      element.setAttribute(name, value.replace(words, '$1'));
    } else if (HASH_LINK.has(name) && value.startsWith('#' + PREFIX)) {
      element.setAttribute(name, '#' + value.slice(PREFIX.length + 1));
    }
  }
}
