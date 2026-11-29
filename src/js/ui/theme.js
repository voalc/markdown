/** Light/dark theme. Follows the OS until the user presses the toggle. */

import { $, ICON } from './dom.js';
import { update } from './preview.js';

export const isDark = () => {
  const r = document.documentElement;
  return r.dataset.theme
    ? r.dataset.theme === 'dark'
    : matchMedia('(prefers-color-scheme:dark)').matches;
};
const themeIcon = () => {
  $('bTheme').innerHTML = ICON(isDark() ? 'sun' : 'moon');
};

export function initTheme() {
  $('bTheme').onclick = () => {
    document.documentElement.dataset.theme = isDark() ? 'light' : 'dark';
    themeIcon();
    update();
  };
  themeIcon();
}
