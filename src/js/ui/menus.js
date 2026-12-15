/** Popup menus and dialogs (Copy, More, About, Insert link). One open at a time; the scrim closes it. */

import { $ } from './dom.js';

let openMenuElement = null;
const closeCallbacks = new Map(); // menu id -> function to run once, when that menu closes

/**
 * Run `callback` once when the menu or dialog closes, however it closes (button, scrim, Escape).
 * @param {string} id
 * @param {() => void} callback
 */
export const whenClosed = (id, callback) => closeCallbacks.set(id, callback);

export function closeMenu() {
  const closing = openMenuElement;
  if (closing) closing.classList.remove('on');
  openMenuElement = null;
  $('scrim').classList.remove('on');
  const callback = closing && closeCallbacks.get(closing.id);
  if (callback) {
    closeCallbacks.delete(closing.id);
    callback();
  }
}
/**
 * Open a menu/dialog by element id (closes it if already open).
 */
export function openMenu(id) {
  const menu = $(id);
  if (openMenuElement === menu) {
    closeMenu();
    return;
  }
  closeMenu();
  menu.classList.add('on');
  openMenuElement = menu;
  $('scrim').classList.add('on');
}

export function initMenus() {
  $('bCopy').onclick = () => openMenu('mCopy');
  $('bMore').onclick = () => openMenu('mMore');
  $('scrim').onclick = closeMenu;
  addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenu();
  });
}
