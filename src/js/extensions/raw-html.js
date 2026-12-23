/**
 * Turns off the HTML safety policy: scripts, iframes, event handlers and `javascript:` addresses
 * reach every output. Only for text you wrote or fully trust. The website never uses it.
 */

let warned = false;

export const RAW_HTML_WARNING =
  'rawHtml() is on: output can contain scripts and other active content that runs external code wherever it is opened. Never use it on text you do not fully trust.';

/** @returns {object} the raw HTML extension */
export function rawHtml() {
  // Said once per process, so it is seen even by callers that do not read warnings.
  if (!warned) console.warn(`[@voalc/markdown-studio] ${RAW_HTML_WARNING}`);
  warned = true;
  return { name: 'rawHtml', allowUnsafe: true };
}
