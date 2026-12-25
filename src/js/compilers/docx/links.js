/**
 * Hyperlinks. An outside address becomes an external relationship; `#name` jumps to a bookmark
 * (anchors.js). Only http, https and mailto leave the document: a relative path would point into
 * the reader's own folders, and other schemes can start programs.
 */

import { REL } from './relationships.js';
import { escapeXml } from './xml.js';

const ALLOWED = /^(https?|mailto):/i;
const CONTROLS = /[\x00-\x1F\x7F]/g;

/** @returns {string|null} the address in a form Word accepts, or null when it may not be linked */
export function webAddress(url) {
  const clean = String(url).replace(CONTROLS, '').trim();
  if (!ALLOWED.test(clean)) return null;
  try {
    // Word calls the whole file corrupt over a malformed target, so only what parses gets through.
    return new URL(clean).href;
  } catch {
    return null;
  }
}

/** @param {object} node an `auto` node @returns {string} where it leads */
export const autoAddress = (node) => {
  if (node.kind === 'email') return `mailto:${node.url}`;
  return node.kind === 'url' ? node.url : `https://www.reddit.com/${node.kind}/${node.name}`;
};

/**
 * @param {string} url
 * @param {string|undefined} title shown as the tooltip
 * @param {ReturnType<import('./context.js').createContext>} context
 * @returns {{rId?: string, anchor?: string, title?: string}|null} null: draw as ordinary words
 */
export function linkTo(url, title, context) {
  if (typeof url !== 'string') return null;
  if (url.startsWith('#')) {
    const anchor = context.anchors.find(url.slice(1));
    return anchor ? { anchor, title } : null;
  }
  const address = webAddress(url);
  if (!address) return null;
  const rId = context.relationships.add(REL.hyperlink, address, { external: true });
  return { rId, title };
}

/** The formatting of linked text. A run has one character style, so code keeps its own. */
export const linkFormat = (format, colors) =>
  format.charStyle
    ? { ...format, color: colors.accent, underline: true }
    : { ...format, charStyle: 'Hyperlink' };

/** Wrap runs in the `<w:hyperlink>` for a link made by linkTo(). */
export function hyperlink({ rId, anchor, title }, runs) {
  const target = rId ? `r:id="${rId}"` : `w:anchor="${anchor}"`;
  const tip = title ? ` w:tooltip="${escapeXml(title.slice(0, 250))}"` : '';
  return `<w:hyperlink ${target}${tip} w:history="1">${runs}</w:hyperlink>`;
}
