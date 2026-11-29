/** Light/dark theme. Follows the OS until the user presses the toggle. */

import { $, ICON } from './dom.js';
import { update } from './preview.js';

export const isDark = () => {
  const root = document.documentElement;
  // An explicit choice (the toggle button) wins; otherwise follow the OS setting.
  return root.dataset.theme
    ? root.dataset.theme === 'dark'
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
