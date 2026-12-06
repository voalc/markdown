/**
 * Shows where the document does not translate cleanly to a flavor (see
 * compilers/compatibility.js for the rules). Three quiet places, all driven by update():
 *   - a small count on the flavor chips (GFM, Reddit, Discord, Slack, CommonMark) and Copy menu items,
 *     amber when something stops working, with the details in the tooltip;
 *   - a strip above the Output text for the flavor being shown: one line naming the features,
 *     and a click away, what each one becomes;
 *   - the Copy toast, which says how many features changed.
 * Nothing here changes the Markdown that is produced.
 */

import { $ } from './dom.js';
import { state } from './state.js';
import { analyzeCompatibility, FLAVORS } from '../compilers/compatibility.js';

/** How each flavor is named in this UI (the chips say "GFM", the menu says "GitHub Markdown"). */
const NAMES = {
  gfm: 'GitHub',
  reddit: 'Reddit',
  discord: 'Discord',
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

/** The strip above the Output text. Hidden in Preview and for formats that are not a flavor. */
function showStrip(notes) {
  const strip = $('compat');
  const flavor = state.ofmt;
  const visible = state.rv === 'output' && FLAVORS.includes(flavor) && notes.length > 0;
  strip.hidden = !visible;
  if (!visible) return;
  const count = el('span', 'cn', notes.length);
  count.classList.toggle('lost', hasLost(notes));
  $('compatSum').replaceChildren(
    count,
    el('span', 'ct', `${changeText(notes.length)} for ${NAMES[flavor]}`),
    el('span', 'cl', notes.map((note) => note.label).join(', '))
  );
  $('compatList').replaceChildren(...notes.map(noteRow));
}

/** Refresh the counts, tooltips and strip for the document that was just parsed. */
export function showCompatibility(ast) {
  const byFlavor = analyzeCompatibility(ast);
  for (const flavor of FLAVORS) {
    setBadge(document.querySelector(`.chip[data-fmt="${flavor}"]`), flavor, byFlavor[flavor]);
    setBadge(document.querySelector(`[data-act="copy-${flavor}"]`), flavor, byFlavor[flavor]);
  }
  showStrip(byFlavor[state.ofmt] || []);
}

/** Text to add to the "Copied ..." toast, or '' when nothing changes for that flavor. */
export function changeSuffix(ast, flavor) {
  const notes = analyzeCompatibility(ast)[flavor] || [];
  return notes.length ? ` · ${changeText(notes.length)}` : '';
}
