/**
 * Element references + tiny helpers shared by every UI module.
 * Modules load after the page is parsed, so the elements below exist at import time.
 * If you add an element that several modules need, export it from here.
 */

export const $ = (id) => document.getElementById(id);
/** Markup for an icon from the SVG sprite in index.html (symbol id "i-<name>"). */
export const ICON = (name) => `<svg class="i"><use href="#i-${name}"/></svg>`;

export const ed = $('ed'); // Markdown textarea (also the single source of truth for the text)
export const rt = $('rt'); // rich-text (WYSIWYG) editor
export const pv = $('pv'); // live preview
export const raw = $('raw'); // raw output viewer
export const main = document.querySelector('main');
export const outPane = $('outPane');
