/**
 * Download an approved manifest. Only the website calls this, after the user agrees: the library
 * never touches the network. The bytes must match the pinned SHA-256 whether they come from the
 * repository or from this browser's saved copy.
 */
import { declarativeExtension } from './declarative.js';

export const MAX_MANIFEST_BYTES = 32_768;

const URLS = {
  github: (repo, commit, file) => `https://raw.githubusercontent.com/${repo}/${commit}/${file}`,
  gitlab: (repo, commit, file) => `https://gitlab.com/${repo}/-/raw/${commit}/${file}`,
};

const PATH = /^(?!.*\.\.)[\w.-]+(\/[\w.-]+)*$/;

/** The address of an approved entry; throws if the entry is not pinned properly. */
export function manifestUrl({ id, host, commit, file, sha256 }) {
  const valid =
    Object.hasOwn(URLS, host) &&
    PATH.test(id ?? '') &&
    id.includes('/') &&
    PATH.test(file ?? '') &&
    /^[0-9a-f]{40}$/.test(commit ?? '') &&
    /^[0-9a-f]{64}$/.test(sha256 ?? '');
  if (!valid) throw new Error('this extension is not pinned to a commit and a checksum');
  return URLS[host](id, commit, file);
}

/**
 * Check saved or downloaded text against the entry and compile it.
 * @returns {Promise<object>} the extension
 */
export async function verifyManifest(entry, text) {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > MAX_MANIFEST_BYTES) throw new Error('the extension file is too large');
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (hex !== entry.sha256) throw new Error('the file does not match its approved checksum');
  return declarativeExtension(JSON.parse(text));
}

/** @returns {Promise<{text: string, extension: object}>} */
export async function downloadManifest(entry, fetcher = fetch) {
  const response = await fetcher(manifestUrl(entry), {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
  });
  if (!response.ok) throw new Error(`the download failed (${response.status})`);
  const text = await response.text();
  return { text, extension: await verifyManifest(entry, text) };
}
