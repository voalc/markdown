import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { convert, declarativeExtension } from '../api/index.js';
import { APPROVED } from '../src/js/extensions/approved.js';
import { manifestUrl, downloadManifest } from '../src/js/extensions/remote.js';
import { pin, writeRegistry } from '../scripts/extension.mjs';

const sample = await readFile(
  new URL('../examples/extension-sample/extension.json', import.meta.url),
  'utf8'
);
const serve = (text) => async () => new Response(text);
const first = { id: 'owner/repo', commit: 'a'.repeat(40) };

test('the sample extension works', () => {
  const extensions = [declarativeExtension(JSON.parse(sample))];
  assert.match(convert('++a++', 'html', { extensions }), /<ins class="x-ins">a<\/ins>/);
  assert.match(convert(':::note\nb\n:::', 'html', { extensions }), /<aside class="x-note">/);
});

test('every approved entry is pinned', () => {
  for (const entry of APPROVED) assert.doesNotThrow(() => manifestUrl(entry), entry.id);
});

test('pinning records the commit and checksum, and an upgrade moves both', async () => {
  const { entry } = await pin([], first, serve(sample));
  assert.equal(entry.version, JSON.parse(sample).version);
  assert.ok(manifestUrl(entry).includes(first.commit));
  await downloadManifest(entry, serve(sample));

  const changed = sample.replace(JSON.parse(sample).version, '9.0.0');
  await assert.rejects(downloadManifest(entry, serve(changed)), /checksum/);
  const next = await pin([entry], { ...first, commit: 'b'.repeat(40) }, serve(changed));
  assert.equal(next.entry.version, '9.0.0');
  assert.notEqual(next.entry.sha256, entry.sha256);
});

test('a branch name or an invalid manifest is never recorded', async () => {
  await assert.rejects(pin([], { ...first, commit: 'main' }, serve(sample)), /pinned/);
  await assert.rejects(pin([], first, serve('{"format":1}')), /name/);
});

test('rewriting the registry keeps its comment', () => {
  const out = writeRegistry('/** why */\nexport const APPROVED = Object.freeze([]);\n', [first]);
  assert.ok(out.startsWith('/** why */\n'));
  assert.ok(out.includes('owner/repo'));
});
