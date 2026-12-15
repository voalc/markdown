/**
 * Which addresses could run script. Shared by the HTML compiler and the rich editor's link dialog,
 * so the two cannot disagree. No DOM needed.
 */

/**
 * Browsers drop tabs and line breaks anywhere in a URL and control characters or spaces at
 * its start, so `java<TAB>script:` still runs script. Remove all ASCII control characters
 * (and leading whitespace) before reading the scheme; we remove more than browsers do, so a
 * URL that is safe here cannot become unsafe there.
 */
const URL_NOISE = /[\x00-\x1F\x7F]/g;

/**
 * True for javascript: and vbscript: addresses, and for data: unless it is an image source.
 * @param {string} url
 * @param {boolean} [isImage]
 */
export function isUnsafeUrl(url, isImage) {
  const cleaned = String(url).replace(URL_NOISE, '');
  const runsScript = /^\s*(javascript|vbscript):/i.test(cleaned);
  const isDataLink = !isImage && /^\s*data:/i.test(cleaned);
  return runsScript || isDataLink;
}
