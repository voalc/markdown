/**
 * Menu / button actions and the one delegated click handler.
 * Markup opts in with attributes: data-act (menu action), data-f (toolbar format),
 * data-m (editor mode), data-p (pane), data-fmt (output format).
 */

import { state } from './state.js';
import { buildAst, generateOutput, syncView, setPane, previewFlavor } from './preview.js';
import { toast, copyText, copyRich, copyAs } from './clipboard.js';
import { lowered } from './pipeline.js';
import { openExtensions } from './extensions.js';
import { toPlain } from '../compilers/plain.js';
import { setText, setMode } from './rich-editor.js';
import { openMenu, closeMenu } from './menus.js';
import { formatSelection, FL } from './toolbar.js';
import { openFile, saveFile } from './files.js';
import { newDraft, openInNewDraft, renameDraftInTabs, closeDraft } from './drafts.js';
import { exportExcel, openExport } from './export.js';
import { copyShareLink } from './share.js';
import { changeSuffix } from './compatibility.js';

/** Phones show one pane at a time; this is the width up to which that layout applies (see responsive.css). */
const PHONE_MAX_WIDTH = 760;

/** On a phone the tabs and editor are on the Edit pane: go there before acting on them. */
const showEditPane = () => {
  if (state.pane !== 'edit' && innerWidth <= PHONE_MAX_WIDTH) setPane('edit');
};

/** Menu actions, looked up by the `data-act` attribute of the clicked element. */
const ACTIONS = {
  'copy-rich': copyRich,
  'copy-txt': () => copyText(toPlain(lowered(buildAst().ast, 'txt')), 'plain text'),
  'copy-gfm': copyAs('gfm', 'GFM'),
  'copy-github': copyAs('github', 'GitHub Markdown'),
  'copy-reddit': copyAs('reddit', 'Reddit Markdown'),
  'copy-discord': copyAs('discord', 'Discord Markdown'),
  'copy-slack': copyAs('slack', 'Slack mrkdwn'),
  'copy-whatsapp': copyAs('whatsapp', 'WhatsApp text'),
  'copy-telegram': copyAs('telegram', 'Telegram MarkdownV2'),
  'copy-jira': copyAs('jira', 'Jira wiki markup'),
  'copy-cm': copyAs('cm', 'CommonMark'),
  'copy-dialect': ({ dataset }) => copyAs(dataset.dialect, dataset.label)(),
  // The main Copy button copies whatever the right pane is currently showing.
  'copy-cur': () => {
    if (state.rv === 'preview' && !previewFlavor()) return copyRich();
    const { ast, options } = buildAst();
    copyText(
      generateOutput(state.ofmt, ast, options),
      FL[state.ofmt] + changeSuffix(ast, state.ofmt, options)
    );
  },
  'open-file': openFile,
  'save-file': saveFile,
  export: openExport,
  excel: exportExcel,
  'share-link': copyShareLink,
  extensions: openExtensions,
  // Loaded only on request: the kitchen sink is test material, not page content (see kitchen-sink.js).
  sample: async () => {
    const { KITCHEN_SINK } = await import('../kitchen-sink.js');
    if (openInNewDraft(KITCHEN_SINK, 'Sample text')) showEditPane();
  },
  clear: () => {
    setText('');
    toast('Editor cleared');
  },
  'new-draft': () => {
    showEditPane();
    newDraft();
  },
  'rename-draft': () => {
    showEditPane();
    renameDraftInTabs();
  },
  'close-draft': () => {
    showEditPane();
    closeDraft();
  },
  about: () => openMenu('mAbout'),
};

export function initActions() {
  document.addEventListener('click', (event) => {
    let target;
    if ((target = event.target.closest('[data-f]'))) return formatSelection(target.dataset.f);
    if ((target = event.target.closest('[data-act]'))) {
      closeMenu();
      const action = ACTIONS[target.dataset.act];
      if (action) action(target);
      return;
    }
    if ((target = event.target.closest('[data-m]'))) return setMode(target.dataset.m);
    if ((target = event.target.closest('[data-p]'))) return setPane(target.dataset.p);
    if ((target = event.target.closest('[data-fmt]'))) {
      state.ofmt = target.dataset.fmt;
      syncView();
    }
  });
}
