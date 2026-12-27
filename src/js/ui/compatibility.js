/**
 * Shows where the document does not translate cleanly to a flavor (see
 * compilers/compatibility.js for the rules). Three quiet places, all driven by update():
 *   - a small count on the flavor chips (GFM, Reddit, Discord, Slack, CommonMark) and Copy menu items,
 *     amber when something stops working, with the details in the tooltip;
 *   - a strip above the Output text for the flavor being shown: one line naming the features,
 *     and a click away, what each one becomes;
 *   - the Copy toast, which says how many features changed.
 * The strip also lists unsafe HTML that is filtered out of every output (script, iframe, `on*`
 * handlers, `javascript:` addresses; see utils/html-policy.js), with its line, in every view. The
 * text itself is never changed: the website has no way to turn the filtering off.
 * Nothing here changes the Markdown that is produced.
 */

import { $ } from './dom.js';
import { state } from './state.js';
import { analyzeCompatibility, FLAVORS } from '../compilers/compatibility.js';
import { extensionNotes } from './pipeline.js';
import { collectWarnings } from '../compilers/warnings.js';

/** How each flavor is named in this UI (the chips say "GFM", the menu says "GitHub Markdown"). */
const NAMES = {
  jira: 'Jira',
  gfm: 'GitHub',
  reddit: 'Reddit',
  discord: 'Discord',
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  slack: 'Slack',
  cm: 'CommonMark',
};

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** "1 feature changes" / "3 features change" */
const changeText = (count) => `${count} ${count === 1 ? 'feature changes' : 'features change'}`;

const hasLost = (notes) => notes.some((note) => note.level === 'lost');

/** The details as plain text, for tooltips: one line per feature. */
const tooltipText = (flavor, notes) =>
  [`${NAMES[flavor]}: ${changeText(notes.length)}`]
    .concat(notes.map((note) => `${note.label}: ${note.fallback}`))
    .join('\n');

/** The count that sits on a chip or menu item. Created once, then updated. */
function setBadge(host, flavor, notes) {
  if (!host) return;
  let badge = host.querySelector('.cn');
  if (!badge) {
    badge = el('span', 'cn');
    badge.setAttribute('aria-hidden', 'true'); // the host's label and tooltip carry the meaning
    host.append(badge);
  }
  badge.hidden = notes.length === 0;
  badge.textContent = notes.length;
  badge.classList.toggle('lost', hasLost(notes));
  if (notes.length) host.title = tooltipText(flavor, notes);
  else host.removeAttribute('title');
}

function noteRow(note) {
  const row = el('li');
  row.append(el('span', `tag ${note.level}`, note.level === 'lost' ? 'Lost' : 'Adapted'));
  const text = el('span');
  text.append(el('b', '', note.label));
  if (note.count > 1) text.append(` ×${note.count}`);
  text.append(`: ${note.fallback}`);
  row.append(text);
  return row;
}

/** At most this many filtered-HTML lines are listed; the summary still counts them all. */
const MAX_WARNING_ROWS = 12;

function warningRow(warning) {
  const row = el('li');
  row.append(el('span', 'tag lost', 'Filtered'));
  row.append(el('span', '', `Line ${warning.line + 1}: ${warning.message}`));
  return row;
}

/** "3 unsafe HTML items filtered out" */
const filteredText = (count) =>
  `${count} unsafe HTML ${count === 1 ? 'item' : 'items'} filtered out`;

/**
 * The strip above the text. For a flavor in the Output tab it names the features that change; in
 * every view it also lists the unsafe HTML that is filtered out, so the author can see why a tag is missing.
 */
function showStrip(notes, warnings) {
  const strip = $('compat');
  const flavor = state.ofmt;
  const flavorView = state.rv === 'output' && FLAVORS.includes(flavor);
  const shownNotes = flavorView ? notes : [];
  strip.hidden = shownNotes.length === 0 && warnings.length === 0;
  if (strip.hidden) return;
  const count = el('span', 'cn', shownNotes.length || warnings.length);
  count.classList.toggle('lost', shownNotes.length ? hasLost(shownNotes) : true);
  const title = shownNotes.length
    ? `${changeText(shownNotes.length)} for ${NAMES[flavor]}`
    : filteredText(warnings.length);
  const labels = shownNotes.length
    ? shownNotes.map((note) => note.label).join(', ')
    : [...new Set(warnings.map((warning) => `<${warning.tag}>`))].join(', ');
  $('compatSum').replaceChildren(count, el('span', 'ct', title), el('span', 'cl', labels));
  $('compatList').replaceChildren(
    ...shownNotes.map(noteRow),
    ...warnings.slice(0, MAX_WARNING_ROWS).map(warningRow)
  );
}

/** Refresh the counts, tooltips and strip for the document that was just parsed. */
export function showCompatibility(ast, options) {
  const byFlavor = analyzeCompatibility(ast, extensionNotes(), options);
  for (const flavor of FLAVORS) {
    setBadge(document.querySelector(`.chip[data-fmt="${flavor}"]`), flavor, byFlavor[flavor]);
    setBadge(document.querySelector(`[data-act="copy-${flavor}"]`), flavor, byFlavor[flavor]);
  }
  showStrip(byFlavor[state.ofmt] || [], collectWarnings(ast));
}

/** Text to add to the "Copied ..." toast, or '' when nothing changes for that flavor. */
export function changeSuffix(ast, flavor, options) {
  const notes = analyzeCompatibility(ast, extensionNotes(), options)[flavor] || [];
  return notes.length ? ` · ${changeText(notes.length)}` : '';
}
