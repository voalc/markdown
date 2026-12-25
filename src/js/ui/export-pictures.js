/**
 * Gets the pictures a Word document cannot read by itself, before it is compiled: WebP `data:`
 * pictures are redrawn as PNG, and, only when asked for, web pictures are downloaded. SVG is never
 * opened: only bytes that start like a PNG, JPEG, GIF or WebP file are used, whatever the address
 * or the server calls them.
 */

import { toDocx } from '../compilers/docx/docx.js';
import { imageSize } from '../compilers/docx/image-size.js';

const WEB = /^\s*https?:/i;
const WEBP_DATA = /^\s*data:image\/webp;base64,/i;

/** Limits that keep one export from filling the memory of a phone. */
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL = 50 * 1024 * 1024;
const TIMEOUT_MS = 15000;
const MAX_SIDE = 4096;

const ascii = (data, at, word) => [...word].every((ch, i) => data[at + i] === ch.charCodeAt(0));
const isWebp = (data) => ascii(data, 0, 'RIFF') && ascii(data, 8, 'WEBP');

/** Every address the compiler asks a picture for, found by compiling once. */
function pictureAddresses(ast) {
  const addresses = new Set();
  toDocx(ast, { pictures: { get: (url) => void addresses.add(url) } });
  return [...addresses];
}

/** The body of a web address, given up on as soon as it passes `limit` bytes. */
async function download(url, limit) {
  // No cookies and no referrer: the host learns as little as possible.
  const response = await fetch(url.trim(), {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) return null;
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

/** WebP -> PNG, on a canvas that is never shown (an animation gives its first frame). */
async function webpToPng(data) {
  const bitmap = await createImageBitmap(new Blob([data], { type: 'image/webp' }));
  const scale = Math.min(1, MAX_SIDE / bitmap.width, MAX_SIDE / bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  return blob && new Uint8Array(await blob.arrayBuffer());
}

const fromBase64 = (url) =>
  Uint8Array.from(atob(url.replace(WEBP_DATA, '').replace(/\s+/g, '')), (ch) => ch.charCodeAt(0));

/**
 * @param {object} ast the document as parsed
 * @param {object} [options]
 * @param {boolean} [options.web] download http and https pictures
 * @param {(data: Uint8Array) => Promise<Uint8Array|null>} [options.convert] WebP -> PNG
 * @returns {Promise<{pictures: Map<string, Uint8Array>, missing: number}>} bytes by address, and
 *   how many pictures that were tried could not be used
 */
export async function loadPictures(ast, { web = false, convert = webpToPng } = {}) {
  const wanted = pictureAddresses(ast).filter(
    (url) => WEBP_DATA.test(url) || (web && WEB.test(url))
  );
  const pictures = new Map();
  let total = 0;
  // One at a time, so the total limit holds.
  for (const url of wanted) {
    try {
      let data = WEBP_DATA.test(url)
        ? fromBase64(url)
        : await download(url, Math.min(MAX_BYTES, MAX_TOTAL - total));
      if (data && isWebp(data)) data = await convert(data);
      if (!data || !imageSize(data)) continue;
      total += data.length;
      pictures.set(url, data);
    } catch {
      // Blocked by the site, offline, too slow or damaged: the document keeps the label.
    }
  }
  return { pictures, missing: wanted.length - pictures.size };
}
