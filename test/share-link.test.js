import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import {
  MAX_SHARE_TEXT_BYTES,
  LONG_SHARE_URL_LENGTH,
  buildShareUrl,
  decodeShare,
  encodeShare,
  parseShareHash,
} from '../src/js/utils/share-link.js';

const b64url = (bytes) => Buffer.from(bytes).toString('base64url');

/** Raw deflate of some bytes, built here so tests can make payloads encodeShare() refuses. */
const deflateRaw = async (bytes) =>
  new Uint8Array(
    await new Response(
      new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))
    ).arrayBuffer()
  );

const SAMPLES = {
  empty: '',
  ascii: '# Title\n\nSome **bold** text and a [link](https://example.com).\n',
  emoji: 'Ship it 🚀👩🏽‍💻 — naïve café, 日本語, עברית\n',
  crlf: 'line one\r\nline two\r\n\r\n- item\r\n',
  repetitive: '| a | b |\n|---|---|\n'.repeat(500),
};

test('encodeShare/decodeShare round-trip text exactly, compressed or not', async () => {
  for (const [name, text] of Object.entries(SAMPLES)) {
    for (const compress of [true, false]) {
      const payload = await encodeShare(text, { compress });
      assert.match(payload, /^[zu][A-Za-z0-9_-]*$/, `${name}: URL-safe payload`);
      if (!compress) assert.equal(payload[0], 'u', `${name}: plain when asked`);
      assert.deepEqual(await decodeShare(payload), { ok: true, text }, `${name} (${compress})`);
    }
  }
});

test('encodeShare compresses when it helps and stays plain when it does not', async () => {
  assert.equal((await encodeShare(SAMPLES.repetitive))[0], 'z');
  assert.ok((await encodeShare(SAMPLES.repetitive)).length < 500);
  assert.equal(await encodeShare(''), 'u');
  assert.equal(await encodeShare('a'), 'u' + b64url(Buffer.from('a')));
});

test('encodeShare refuses text over the size cap', async () => {
  const text = 'a'.repeat(MAX_SHARE_TEXT_BYTES + 1);
  await assert.rejects(
    encodeShare(text),
    (err) => err instanceof RangeError && err.reason === 'too-large'
  );
  await assert.doesNotReject(encodeShare('a'.repeat(MAX_SHARE_TEXT_BYTES)));
});

test('decodeShare reports an empty payload or an unknown format letter', async () => {
  assert.deepEqual(await decodeShare(''), { ok: false, reason: 'empty' });
  assert.deepEqual(await decodeShare(undefined), { ok: false, reason: 'empty' });
  assert.deepEqual(await decodeShare('xaGk'), { ok: false, reason: 'unknown-format' });
  assert.deepEqual(await decodeShare('ZaGk'), { ok: false, reason: 'unknown-format' });
});

test('decodeShare rejects text that is not base64url', async () => {
  for (const payload of ['uaGk=', 'ua+b/', 'u%41', 'u a', 'za', 'uabcde', 'z!!!!']) {
    assert.deepEqual(await decodeShare(payload), { ok: false, reason: 'bad-encoding' }, payload);
  }
});

test('decodeShare rejects a corrupt or truncated compressed stream', async () => {
  const good = await encodeShare(SAMPLES.repetitive);
  const truncated = good.slice(0, Math.floor(good.length / 2));
  const junk = 'z' + b64url(Uint8Array.from([0xff, 0xff, 0xff, 0xff, 0x00, 0x13, 0x37]));
  // Bytes after a complete stream are not checked here: Node ignores them, browsers may not.
  for (const payload of [truncated, junk, 'z']) {
    const result = await decodeShare(payload);
    assert.equal(result.ok, false, payload.slice(0, 20));
    assert.ok(['corrupt', 'bad-encoding'].includes(result.reason), result.reason);
  }
});

test('decodeShare rejects bytes that are not UTF-8', async () => {
  assert.deepEqual(await decodeShare('u' + b64url([0xff, 0xfe])), {
    ok: false,
    reason: 'bad-text',
  });
  const compressed = 'z' + b64url(await deflateRaw(Uint8Array.from([0xc3, 0x28])));
  assert.deepEqual(await decodeShare(compressed), { ok: false, reason: 'bad-text' });
});

test('decodeShare stops a compressed payload that expands past the size cap', async () => {
  // About 10 MB of zeros deflates to a few kilobytes: a small "decompression bomb".
  const bomb = 'z' + b64url(await deflateRaw(new Uint8Array(10 * 1024 * 1024)));
  assert.ok(bomb.length < LONG_SHARE_URL_LENGTH * 10);
  assert.deepEqual(await decodeShare(bomb), { ok: false, reason: 'too-large' });

  const justOver = 'z' + b64url(await deflateRaw(new Uint8Array(MAX_SHARE_TEXT_BYTES + 1)));
  assert.deepEqual(await decodeShare(justOver), { ok: false, reason: 'too-large' });
  const atCap = 'z' + b64url(await deflateRaw(new Uint8Array(MAX_SHARE_TEXT_BYTES).fill(0x61)));
  assert.equal((await decodeShare(atCap)).ok, true);
});

test('decodeShare rejects an uncompressed payload over the size cap', async () => {
  const plain = 'u' + b64url(Buffer.alloc(MAX_SHARE_TEXT_BYTES + 3, 'a'));
  assert.deepEqual(await decodeShare(plain), { ok: false, reason: 'too-large' });
});

test('buildShareUrl adds #pre= and replaces any existing fragment', () => {
  assert.equal(buildShareUrl('https://x.dev/app/', 'uaGk'), 'https://x.dev/app/#pre=uaGk');
  assert.equal(buildShareUrl('https://x.dev/?a=1#old', 'uaGk'), 'https://x.dev/?a=1#pre=uaGk');
  assert.equal(buildShareUrl('https://x.dev/#pre=zOld', 'uaGk'), 'https://x.dev/#pre=uaGk');
});

test('buildShareUrl never refuses a long link, so the caller can warn instead', async () => {
  const base = 'https://x.dev/';
  // Random bytes barely compress: this link is far past the point where apps start cutting URLs.
  const text = randomBytes(8 * 1024).toString('latin1');
  const url = buildShareUrl(base, await encodeShare(text));
  assert.ok(url.length > LONG_SHARE_URL_LENGTH);
  assert.equal(LONG_SHARE_URL_LENGTH, 2000);
  assert.deepEqual(await decodeShare(parseShareHash(new URL(url).hash)), { ok: true, text });
  assert.ok(buildShareUrl(base, await encodeShare(SAMPLES.repetitive)).length < url.length);
});

test('parseShareHash finds the payload only in a #pre= fragment', () => {
  assert.equal(parseShareHash('#pre=zAbc_-1'), 'zAbc_-1');
  assert.equal(parseShareHash('pre=uaGk'), 'uaGk');
  assert.equal(parseShareHash('#pre='), '');
  for (const hash of ['', '#', '#top', '#prefix=u', '#xpre=u', undefined, null]) {
    assert.equal(parseShareHash(hash), null, String(hash));
  }
});

test('a full link survives parse -> decode', async () => {
  const url = buildShareUrl('https://x.dev/', await encodeShare(SAMPLES.emoji));
  const payload = parseShareHash(new URL(url).hash);
  assert.deepEqual(await decodeShare(payload), { ok: true, text: SAMPLES.emoji });
});
