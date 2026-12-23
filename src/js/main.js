/**
 * Entry point. Reads top to bottom as "what happens when the page loads".
 * Each init* wires up one area; see src/js/ui/ for the modules.
 */
import { WELCOME } from './sample.js';
import { initToolbar } from './ui/toolbar.js';
import { initMenus } from './ui/menus.js';
import { initTheme } from './ui/theme.js';
import { initPreview, syncView } from './ui/preview.js';
import { initMarkdownEditor } from './ui/markdown-editor.js';
import { initRichEditor } from './ui/rich-editor.js';
import { initFormGuard } from './ui/form-guard.js';
import { initTableGrid } from './ui/table-grid.js';
import { initTableClipboard } from './ui/table-clipboard.js';
import { initTableBar } from './ui/table-bar.js';
import { initActions } from './ui/actions.js';
import { initFiles } from './ui/files.js';
import { initDrafts } from './ui/drafts.js';
import { openSharedLink } from './ui/share.js';
import { initExtensions } from './ui/extensions.js';
import { initExport } from './ui/export.js';
import { initScrollSync } from './ui/scroll-sync.js';
import { registerServiceWorker } from './pwa.js';

initToolbar();
initMenus();
initTheme();
initPreview();
initMarkdownEditor();
initRichEditor();
initFormGuard();
initTableGrid();
initTableClipboard();
initTableBar();
initActions();
initFiles();
initExport();
initScrollSync();
registerServiceWorker();

initDrafts(WELCOME); // puts the open draft in the editor
openSharedLink().finally(syncView); // a #pre= link adds its draft before the first view
initExtensions(); // switches on the saved extensions, then redraws
