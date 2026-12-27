/** The "Tables as" choice for chat formats: shown when it matters, and remembered. */
import { $ } from './dom.js';
import { TABLE_STYLE_FLAVORS, countFeatures } from '../compilers/compatibility.js';

const STORE = 'md.tables';

/** @returns {'grid'|'list'} */
export const tableStyle = () => $('tables').value;

/** Show the choice only for a format it changes, and only when the text has a table. */
export function showTableStyle(format, ast) {
  $('tstyle').hidden = !(TABLE_STYLE_FLAVORS.includes(format) && countFeatures(ast).table);
}

export function initTableStyle(redraw) {
  const select = $('tables');
  try {
    if (localStorage.getItem(STORE) === 'list') select.value = 'list';
  } catch {
    // Storage is blocked: start with the grid.
  }
  select.onchange = () => {
    try {
      localStorage.setItem(STORE, select.value);
    } catch {
      // Storage is blocked: the choice lasts until the page is closed.
    }
    redraw();
  };
}
