/**
 * The tab strip above the editor: draws one tab per draft and reports what the person did (switch,
 * close, rename). It knows nothing about storage or the editor; ui/drafts.js decides what happens.
 *
 * Mouse: click a tab to open it, x to close it, double-click to rename.
 * Keyboard: Left / Right / Home / End move between tabs, F2 renames, Delete closes.
 */

import { $, ICON } from './dom.js';
import { MAX_NAME_LENGTH } from '../utils/drafts.js';

let handlers; // { onSwitch(id), onClose(id), onRenameStart(id), onRename(id, name | null) }
let drawn = ''; // what the strip shows now, so an unchanged strip is not rebuilt on every keystroke

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const tabList = () => $('draftTabs');
const tabs = () => [...tabList().querySelectorAll('.dtab')];
const tabFor = (id) => tabs().find((tab) => tab.dataset.id === id);
const idOf = (node) => node.closest('.dtab')?.dataset.id;

function tabElement(id, label, isActive) {
  const tab = el('div', 'dtab' + (isActive ? ' on' : ''));
  tab.dataset.id = id;
  tab.setAttribute('role', 'presentation');

  const name = el('button', 'dn', label);
  name.setAttribute('role', 'tab');
  name.setAttribute('aria-selected', String(isActive));
  name.tabIndex = isActive ? 0 : -1; // one stop in the Tab order; arrow keys move within the strip
  name.title = label + ' (double-click to rename)';

  const close = el('button', 'dx');
  close.innerHTML = ICON('x');
  close.tabIndex = -1;
  close.title = 'Close draft';
  close.setAttribute('aria-label', 'Close ' + label);

  tab.append(name, close);
  return tab;
}

/**
 * Draw the tabs. Does nothing when they would look the same as now.
 * @param {import('../utils/drafts.js').DraftStore} store
 * @param {string[]} labels one per draft, in tab order
 */
export function renderTabs(store, labels) {
  const signature = JSON.stringify([store.activeId, store.drafts.map((draft) => draft.id), labels]);
  if (signature === drawn) return;
  drawn = signature;
  tabList().replaceChildren(
    ...store.drafts.map((draft, position) =>
      tabElement(draft.id, labels[position], draft.id === store.activeId)
    )
  );
  // scrollIntoView is missing in some test environments; the strip scrolls sideways when full.
  tabList().querySelector('.dtab.on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

/** Put the keyboard focus on a tab (after the strip was redrawn). */
export function focusTab(id) {
  tabFor(id)?.querySelector('.dn').focus();
}

/**
 * Turn a tab's name into a text box. Enter or leaving the box keeps the new name, Escape keeps
 * the old one; either way the strip is redrawn through handlers.onRename (null = unchanged).
 * @param {string} id
 * @param {string} current what the box starts with
 */
export function startRename(id, current) {
  const name = tabFor(id)?.querySelector('.dn');
  if (!name) return;
  const box = el('input', 'dr');
  box.value = current;
  box.maxLength = MAX_NAME_LENGTH;
  box.setAttribute('aria-label', 'Draft name');
  let finished = false;
  const finish = (keep) => {
    if (finished) return; // Enter and the blur it causes both arrive here
    finished = true;
    drawn = ''; // the box is not part of the signature: force a redraw
    handlers.onRename(id, keep ? box.value : null);
  };
  box.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') finish(true);
    if (event.key === 'Escape') finish(false);
    event.stopPropagation(); // typing a name must not trigger the app's shortcuts
  });
  box.addEventListener('blur', () => finish(true));
  name.replaceWith(box);
  box.focus();
  box.select();
}

const KEY_TARGETS = {
  ArrowLeft: (all, here) => all[here - 1],
  ArrowRight: (all, here) => all[here + 1],
  Home: (all) => all[0],
  End: (all) => all[all.length - 1],
};

function onKeydown(event) {
  const id = idOf(event.target);
  if (!id || !event.target.classList.contains('dn')) return;
  if (event.key === 'F2') return handlers.onRenameStart(id);
  if (event.key === 'Delete') return handlers.onClose(id);
  const pick = KEY_TARGETS[event.key];
  if (!pick) return;
  const all = tabs();
  const target = pick(all, all.indexOf(tabFor(id)));
  if (!target) return;
  event.preventDefault();
  handlers.onSwitch(target.dataset.id);
  focusTab(target.dataset.id);
}

/** Start listening. `callbacks` are described at the top of this file. */
export function initDraftTabs(callbacks) {
  handlers = callbacks;
  const list = tabList();
  list.addEventListener('click', (event) => {
    const id = idOf(event.target);
    if (!id) return;
    if (event.target.closest('.dx')) handlers.onClose(id);
    else if (event.target.closest('.dn')) handlers.onSwitch(id);
  });
  list.addEventListener('dblclick', (event) => {
    if (event.target.closest('.dn')) handlers.onRenameStart(idOf(event.target));
  });
  list.addEventListener('keydown', onKeydown);
}
