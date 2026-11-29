/** Popup menus and dialogs (Copy, More, About, Insert link). One open at a time; the scrim closes it. */

import { $ } from './dom.js';

let openM = null;
export function closeMenu() {
  if (openM) openM.classList.remove('on');
  openM = null;
  $('scrim').classList.remove('on');
}
/**
 * Open a menu/dialog by element id (closes it if already open).
 */
export function openMenu(id) {
  const m = $(id);
  if (openM === m) {
    closeMenu();
    return;
  }
  closeMenu();
  m.classList.add('on');
  openM = m;
  $('scrim').classList.add('on');
}

export function initMenus() {
  $('bCopy').onclick = () => openMenu('mCopy');
  $('bMore').onclick = () => openMenu('mMore');
  $('scrim').onclick = closeMenu;
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenu();
  });
}
