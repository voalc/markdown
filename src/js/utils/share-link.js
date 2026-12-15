/**
 * Share links: a document's text packed into the URL fragment as `#pre=<payload>`.
 * The fragment is never sent to a server, so a shared document stays between the people who
 * hold the link. No DOM needed, so this runs in Node and is unit tested directly.
 *
 * Payload = one format letter + base64url:
 *   z  UTF-8 text compressed with deflate-raw (CompressionStream)
 *   u  UTF-8 text, uncompressed (when CompressionStream is missing or would not help)
 * The letter lets later versions change the format without breaking links already shared.
 */

/** Fragment key that marks a share link. */
export const SHARE_HASH_KEY = 'pre';

/**
 * Share URLs longer than this still work, but chat apps, mail clients and some sites cut long
 * URLs, so the caller warns the person. There is no hard limit on the URL itself.
 */
export const LONG_SHARE_URL_LENGTH = 2000;

/**
 * Largest document (UTF-8 bytes) a share link may hold. The decoder stops inflating at this
 * size, so a tiny link cannot expand into gigabytes (a "decompression bomb").
 */
export const MAX_SHARE_TEXT_BYTES = 200 * 1024;

/** Longest payload worth decoding: an uncompressed maximum-size document, plus its letter. */
const MAX_PAYLOAD_LENGTH = Math.ceil((MAX_SHARE_TEXT_BYTES * 4) / 3) + 1;

const COMPRESSED = 'z';
const PLAIN = 'u';
const BASE64URL = /^[A-Za-z0-9_-]*$/;

/**
 * @typedef {{ ok: true, text: string }
 *   | { ok: false, reason: 'empty' | 'unknown-format' | 'bad-encoding' | 'corrupt'
 *       | 'too-large' | 'bad-text' | 'unsupported' }} ShareDecodeResult
 */

/**
 * Pack text into a share payload (without the `#pre=` part).
 * Uses the shorter of the compressed and plain forms, since deflate adds bytes to tiny texts.
 * @param {string} text
 * @param {{ compress?: boolean }} [options] compress=false forces the plain form
 * @returns {Promise<string>}
 * @throws {RangeError} with reason 'too-large' when the text is over MAX_SHARE_TEXT_BYTES,
 *   because no share link could open it
 */
export async function encodeShare(text, options = {}) {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > MAX_SHARE_TEXT_BYTES) {
    throw Object.assign(new RangeError('Document is too large to share as a link'), {
      reason: 'too-large',
    });
  }
  const plain = PLAIN + toBase64Url(bytes);
  if (options.compress === false || typeof CompressionStream !== 'function') return plain;
  try {
    const compressed = COMPRESSED + toBase64Url(await deflate(bytes));
    return compressed.length < plain.length ? compressed : plain;
  } catch {
    return plain; // a browser that lists CompressionStream but lacks deflate-raw
  }
}

/**
 * Unpack a share payload. Never throws: a bad link gives `{ ok: false, reason }`.
 * @param {string} payload
 * @returns {Promise<ShareDecodeResult>}
 */
export async function decodeShare(payload) {
  if (typeof payload !== 'string' || payload === '') return fail('empty');
  const format = payload[0];
  if (format !== COMPRESSED && format !== PLAIN) return fail('unknown-format');
  if (payload.length > MAX_PAYLOAD_LENGTH) return fail('too-large');
  const bytes = fromBase64Url(payload.slice(1));
  if (!bytes) return fail('bad-encoding');

  let textBytes = bytes;
  if (format === COMPRESSED) {
    if (typeof DecompressionStream !== 'function') return fail('unsupported');
    const inflated = await inflate(bytes, MAX_SHARE_TEXT_BYTES);
    if (!inflated.ok) return inflated;
    textBytes = inflated.bytes;
  }
  if (textBytes.length > MAX_SHARE_TEXT_BYTES) return fail('too-large');
  try {
    return { ok: true, text: new TextDecoder('utf-8', { fatal: true }).decode(textBytes) };
  } catch {
    return fail('bad-text');
  }
}

/**
 * The full share URL for a payload. Any fragment already on `base` is replaced. Compare the
 * length with LONG_SHARE_URL_LENGTH to decide whether to warn.
 * @param {string} base page address, e.g. location.href
 * @param {string} payload from encodeShare()
 * @returns {string}
 */
export function buildShareUrl(base, payload) {
  const hashAt = base.indexOf('#');
  const page = hashAt === -1 ? base : base.slice(0, hashAt);
  return `${page}#${SHARE_HASH_KEY}=${payload}`;
}

/**
 * The payload from a URL fragment, or null when the fragment is not a share link.
 * `#pre=` with nothing after it gives '' (a share link that decodeShare() reports as empty).
 * @param {string} hash location.hash, with or without the leading '#'
 * @returns {string | null}
 */
export function parseShareHash(hash) {
  const fragment = String(hash || '').replace(/^#/, '');
  const prefix = `${SHARE_HASH_KEY}=`;
  return fragment.startsWith(prefix) ? fragment.slice(prefix.length) : null;
}

/** @returns {{ ok: false, reason: any }} */
const fail = (reason) => ({ ok: false, reason });

/** @param {Uint8Array} bytes */
function toBase64Url(bytes) {
  let binary = '';
  // Chunked so String.fromCharCode never gets more arguments than the engine allows.
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * @param {string} text base64url without padding
 * @returns {Uint8Array | null} null when the text is not valid base64url
 */
function fromBase64Url(text) {
  if (!BASE64URL.test(text) || text.length % 4 === 1) return null;
  try {
    const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  } catch {
    return null;
  }
}

/** @param {Uint8Array} bytes */
async function deflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * Inflate deflate-raw bytes, giving up as soon as the output passes `limit` bytes.
 * @param {Uint8Array} bytes
 * @param {number} limit
 * @returns {Promise<{ ok: true, bytes: Uint8Array } | { ok: false, reason: any }>}
 */
async function inflate(bytes, limit) {
  let stream;
  try {
    stream = new DecompressionStream('deflate-raw');
  } catch {
    return fail('unsupported');
  }
  const writer = stream.writable.getWriter();
  // Errors surface on the reader below; these catches only stop unhandled rejections.
  writer.write(bytes).catch(() => {});
  writer.close().catch(() => {});

  const reader = stream.readable.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        reader.cancel().catch(() => {});
        return fail('too-large');
      }
      chunks.push(value);
    }
  } catch {
    return fail('corrupt');
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return { ok: true, bytes: out };
}
