/** Light/dark theme. Follows the OS until the user presses the toggle. */
import { $, ICON } from './dom.js';
import { update } from './preview.js';

const STORE = 'md.theme'; // the guides read it too (site/template.html)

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
  try {
    const saved = localStorage.getItem(STORE);
    if (saved === 'light' || saved === 'dark') document.documentElement.dataset.theme = saved;
  } catch {
    // Storage is blocked: follow the system.
  }
  $('bTheme').onclick = () => {
    document.documentElement.dataset.theme = isDark() ? 'light' : 'dark';
    try {
      localStorage.setItem(STORE, document.documentElement.dataset.theme);
    } catch {
      // Storage is blocked: the choice lasts until the page is closed.
    }
    themeIcon();
    update();
  };
  themeIcon();
}
