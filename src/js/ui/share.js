/**
 * Share links on screen: open the document in a `#pre=` address (after asking), and copy a link to
 * the open one. The link format and its limits are in utils/share-link.js.
 */

import { $ } from './dom.js';
import { toast, copyText } from './clipboard.js';
import { currentMarkdown, openInNewDraft } from './drafts.js';
import { closeMenu, openMenu, whenClosed } from './menus.js';
import {
  LONG_SHARE_URL_LENGTH,
  buildShareUrl,
  decodeShare,
  encodeShare,
  parseShareHash,
} from '../utils/share-link.js';

const DAMAGED = 'This share link is damaged or incomplete';

/** What to say for the failures that are not simply a damaged link. */
const OPEN_ERRORS = {
  'too-large': 'This shared document is too large to open',
  unsupported: 'This browser cannot open compressed share links',
};

const clearShareHash = () => history.replaceState(null, '', location.pathname + location.search);

/**
 * Ask whether to open a shared document. Closing the dialog any other way counts as "no".
 * @param {string} text
 * @returns {Promise<boolean>}
 */
function askToOpen(text) {
  return new Promise((resolve) => {
    let accepted = false;
    $('shCount').textContent = text.length.toLocaleString('en-US');
    $('shOk').onclick = () => {
      accepted = true;
      closeMenu();
    };
    $('shNo').onclick = closeMenu;
    whenClosed('mShare', () => resolve(accepted));
    openMenu('mShare');
    setTimeout(() => $('shOk').focus(), 50);
  });
}

/**
 * If the address is a share link, ask whether to open its document in a draft of its own. Either
 * answer clears the fragment, so a refresh does not ask again. Call after initDrafts().
 * Resolves once the question is on screen (or the link was damaged), not when it is answered,
 * so the page can draw behind the dialog.
 * @returns {Promise<void>}
 */
export async function openSharedLink() {
  const payload = parseShareHash(location.hash);
  if (payload === null) return;
  const result = await decodeShare(payload);
  if (!result.ok) {
    toast(OPEN_ERRORS[result.reason] || DAMAGED);
    clearShareHash();
    return;
  }
  askToOpen(result.text).then((accepted) => {
    // openInNewDraft says so itself when there is no room for another draft.
    if (accepted) openInNewDraft(result.text, 'Shared document');
    clearShareHash();
  });
}

/**
 * Copy a link that holds the open document. A long link is still copied, with a warning,
 * because some apps cut long links.
 * @returns {Promise<void>}
 */
export async function copyShareLink() {
  let payload;
  try {
    payload = await encodeShare(currentMarkdown());
  } catch (error) {
    toast(
      error.reason === 'too-large'
        ? 'Too large to share as a link. Use Save as .md instead.'
        : 'Could not create a share link'
    );
    return;
  }
  const url = buildShareUrl(location.href, payload);
  await copyText(url, 'share link');
  if (url.length > LONG_SHARE_URL_LENGTH) {
    toast(
      `Copied, but this link is ${url.length.toLocaleString('en-US')} characters long. Some apps cut long links, so check each platform's limit before posting.`,
      true
    );
  }
}
