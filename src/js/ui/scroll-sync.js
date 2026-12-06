/**
 * Synchronized scrolling between the Markdown textarea and the live preview.
 *
 * The preview HTML carries data-line="n" (the source line of each block, list item and table row).
 * For each of those lines we measure how far each pane must scroll to put it at the top, and
 * interpolate between the measurements. On phones only one pane is visible, so we remember the
 * source line at the top and restore it when the other pane is shown.
 *
 * The rich-text editor is not synchronized: its content has no source line numbers.
 */

import { ed, pv } from './dom.js';
import { state } from './state.js';
import { buildScrollMap, mapPosition } from '../utils/scroll-map.js';

/** Scroll positions this close to what we set ourselves are our own echo (browsers round them). */
const ECHO_TOLERANCE_PX = 1.5;

let leader = ed; // the pane the user scrolled last
let topLine = 0; // source line (with fraction) at the top of that pane
let leftRichMode = false; // the next redraw may be the first one back in Markdown mode
const expected = new Map(); // pane -> scrollTop we gave it, until its scroll event arrives
const widths = new Map(); // pane -> width at the last layout check (0 = hidden)

let mirror; // off-screen copy of the textarea, used to find where wrapped lines are
let editorCache = null; // {text, width, tops}
let previewCache = null; // [{line, top}]

const isVisible = (pane) => pane.clientHeight > 0;
const maxScroll = (pane) => Math.max(pane.scrollHeight - pane.clientHeight, 0);
const otherPane = (pane) => (pane === ed ? pv : ed);

/**
 * Scroll position that puts each source line at the top of the textarea. A textarea cannot tell us
 * this (long lines wrap), so we lay the same text out in a hidden div with the same font and width.
 * @returns {number[]} indexed by line number
 */
function editorLineTops() {
  const text = ed.value;
  const width = ed.clientWidth;
  if (editorCache && editorCache.text === text && editorCache.width === width) {
    return editorCache.tops;
  }
  if (!mirror) {
    mirror = document.createElement('div');
    mirror.setAttribute('aria-hidden', 'true');
    document.body.appendChild(mirror);
  }
  const style = getComputedStyle(ed);
  mirror.style.cssText =
    'position:absolute;top:0;left:-99999px;visibility:hidden;box-sizing:border-box;' +
    'white-space:pre-wrap;overflow-wrap:break-word;';
  ['font', 'letterSpacing', 'tabSize', 'padding', 'wordBreak'].forEach(
    (property) => (mirror.style[property] = style[property])
  );
  mirror.style.width = width + 'px';
  const rows = text.split('\n').map((line) => {
    const row = document.createElement('div');
    row.textContent = line || '​'; // an empty div would have no height
    return row;
  });
  mirror.replaceChildren(...rows);
  const first = rows[0].offsetTop;
  const tops = rows.map((row) => row.offsetTop - first);
  mirror.replaceChildren(); // do not keep a second copy of the document in the page
  editorCache = { text, width, tops };
  return tops;
}

/** Scroll position that puts each marked preview element at the top, in document order. */
function previewAnchors() {
  if (previewCache) return previewCache;
  const origin =
    pv.getBoundingClientRect().top - pv.scrollTop + parseFloat(getComputedStyle(pv).paddingTop);
  previewCache = [...pv.querySelectorAll('[data-line]')]
    .filter((element) => !element.parentElement.closest('details:not([open])')) // folded away
    .map((element) => ({
      line: Number(element.dataset.line),
      top: element.getBoundingClientRect().top - origin,
    }));
  return previewCache;
}

/** Map between source lines (x) and one pane's scroll position (y). */
function lineMap(pane) {
  const points =
    pane === ed
      ? editorLineTops().map((top, line) => [line, top])
      : previewAnchors().map(({ line, top }) => [line, top]);
  return buildScrollMap(points, ed.value.split('\n').length, maxScroll(pane));
}

/** Map between the two panes' scroll positions: x = editor, y = preview. */
function paneMap() {
  const tops = editorLineTops();
  const points = previewAnchors()
    .filter(({ line }) => line < tops.length) // the preview may be a keystroke behind
    .map(({ line, top }) => [tops[line], top]);
  return buildScrollMap(points, maxScroll(ed), maxScroll(pv));
}

function scrollPane(pane, position) {
  const before = pane.scrollTop;
  pane.scrollTop = position;
  if (pane.scrollTop !== before) expected.set(pane, pane.scrollTop);
}

/** Move the other pane (if visible) to match `pane`, and remember where we are. */
function follow(pane) {
  if (state.emode !== 'md' || !isVisible(pane) || !maxScroll(pane)) return;
  topLine = mapPosition(lineMap(pane), pane.scrollTop, 1);
  const other = otherPane(pane);
  if (!isVisible(other)) return;
  scrollPane(other, mapPosition(paneMap(), pane.scrollTop, pane === ed ? 0 : 1));
}

/** Put the remembered source line back at the top of a pane. */
function restore(pane) {
  if (state.emode === 'md' && isVisible(pane)) {
    scrollPane(pane, mapPosition(lineMap(pane), topLine));
  }
}

/**
 * Realign after the preview was redrawn. The editor leads, except right after rich-text mode: the
 * browser has just scrolled the refilled textarea to its caret at the end, so the preview leads.
 */
export function alignPanes() {
  previewCache = null;
  const returning = leftRichMode && state.emode === 'md';
  leftRichMode = state.emode === 'rich';
  if (isVisible(ed) && isVisible(pv)) {
    leader = returning ? pv : ed;
    follow(leader);
  } else if (!isVisible(ed)) {
    restore(pv);
  }
}

/** A pane was shown, hidden or resized. */
function onResize() {
  previewCache = null;
  const changed = [ed, pv].filter((pane) => pane.clientWidth !== widths.get(pane));
  [ed, pv].forEach((pane) => widths.set(pane, pane.clientWidth));
  if (isVisible(ed) && isVisible(pv)) follow(leader);
  else changed.forEach(restore);
}

function onScroll(event) {
  const pane = event.currentTarget;
  const echo = expected.get(pane);
  expected.delete(pane);
  if (echo !== undefined && Math.abs(pane.scrollTop - echo) <= ECHO_TOLERANCE_PX) return;
  if (!isVisible(pane)) return;
  leader = pane;
  follow(pane);
}

/** Wire scroll events and watch for anything that moves the preview's content. */
export function initScrollSync() {
  ed.addEventListener('scroll', onScroll, { passive: true });
  pv.addEventListener('scroll', onScroll, { passive: true });
  const forget = () => (previewCache = null);
  pv.addEventListener('toggle', forget, true); // <details> opened or closed: do not jump
  pv.addEventListener(
    'load', // images change the height of everything below them
    () => {
      forget();
      follow(leader);
    },
    true
  );
  // Both observers are missing in the jsdom used by tests.
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(onResize);
    observer.observe(ed);
    observer.observe(pv);
  }
  if (typeof MutationObserver !== 'undefined') {
    // Mermaid diagrams are drawn after the preview, which moves the content below them.
    new MutationObserver(() => {
      forget();
      follow(leader);
    }).observe(pv, { childList: true, subtree: true });
  }
}
