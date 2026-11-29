/** Popup menus and dialogs (Copy, More, About, Insert link). One open at a time; the scrim closes it. */

import { $ } from './dom.js';

let openMenuElement = null;

export function closeMenu() {
  if (openMenuElement) openMenuElement.classList.remove('on');
  openMenuElement = null;
  $('scrim').classList.remove('on');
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
