/**
 * Hand a text file to the browser as a download (Save as .md and Export HTML both use this).
 * A temporary <a download> link works on phones and in every browser, with no file-system API.
 */

/** The browser needs a moment to start the download before the temporary file can be freed. */
const REVOKE_DELAY_MS = 1000;

/**
 * @param {string} fileName name the browser suggests in its save dialog
 * @param {string} text file contents
 * @param {string} mimeType e.g. 'text/markdown;charset=utf-8'
 */
export function downloadFile(fileName, text, mimeType) {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link); // Firefox only follows links that are in the page
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}
