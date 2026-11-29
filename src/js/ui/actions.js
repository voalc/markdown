/**
 * Menu / button actions and the one delegated click handler.
 * Markup opts in with attributes: data-act (menu action), data-f (toolbar format),
 * data-m (editor mode), data-p (pane), data-fmt (output format).
 */

import { state } from './state.js';
import { build, gen, view, setPane } from './preview.js';
import { toast, copyText, copyRich, cp } from './clipboard.js';
import { toPlain } from '../compilers/plain.js';
import { setText, setMode } from './rich-editor.js';
import { openMenu, closeMenu } from './menus.js';
import { formatSelection, FL } from './toolbar.js';
import { SAMPLE } from '../sample.js';

const ACT = {
  'copy-rich': copyRich,
  'copy-txt': () => copyText(toPlain(build().ast), 'plain text'),
  'copy-gfm': cp('gfm', 'GitHub Markdown'),
  'copy-reddit': cp('reddit', 'Reddit Markdown'),
  'copy-cm': cp('cm', 'CommonMark'),
  'copy-cur': () => {
    if (state.rv === 'preview') return copyRich();
    const { ast, O } = build();
    copyText(gen(state.ofmt, ast, O), FL[state.ofmt]);
  },
  sample: () => {
    setText(SAMPLE);
    if (state.pane !== 'edit' && innerWidth <= 760) setPane('edit');
  },
  clear: () => {
    setText('');
    toast('Editor cleared');
  },
  about: () => openMenu('mAbout'),
};

export function initActions() {
  document.addEventListener('click', (e) => {
    let t;
    if ((t = e.target.closest('[data-f]'))) return formatSelection(t.dataset.f);
    if ((t = e.target.closest('[data-act]'))) {
      closeMenu();
      const f = ACT[t.dataset.act];
      if (f) f();
      return;
    }
    if ((t = e.target.closest('[data-m]'))) return setMode(t.dataset.m);
    if ((t = e.target.closest('[data-p]'))) return setPane(t.dataset.p);
    if ((t = e.target.closest('[data-fmt]'))) {
      state.ofmt = t.dataset.fmt;
      view();
    }
  });
}
