import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { convert, analyze, declarativeExtension, ConversionError } from '../api/index.js';
import { downloadManifest, manifestUrl } from '../src/js/extensions/remote.js';

const manifest = {
  format: 1,
  name: 'demo',
  inline: [{ name: 'ins', open: '++', close: '++', tag: 'ins' }],
  blocks: [{ name: 'note', marker: 'note', tag: 'aside' }],
};
const extensions = [declarativeExtension(manifest)];
const to = (source, format) => convert(source, format, { extensions });

test('a declarative rule renders per format, and code is left alone', () => {
  assert.match(to('++new++', 'html'), /<ins class="x-ins">new<\/ins>/);
  assert.equal(to('++new++', 'gfm'), '++new++\n');
  assert.equal(to('++new++', 'discord'), 'new\n');
  assert.match(to('`++no++`', 'html'), /<code>\+\+no\+\+<\/code>/);
});

test('a block rule keeps its source in GitHub output and cannot smuggle HTML', () => {
  const source = ':::note\nHi <script>alert(1)</script>\n:::';
  assert.match(to(source, 'html'), /<aside class="x-note">/);
  assert.doesNotMatch(to(source, 'html'), /<script/);
  assert.equal(to(':::note\nHi\n:::', 'gfm'), ':::note\nHi\n:::\n');
  assert.equal(analyze('++a++', { extensions }).flavors.slack.length, 1);
});

test('a manifest cannot choose unsafe tags, code spans or allowances', () => {
  const bad = (rule) => () => declarativeExtension({ ...manifest, inline: [rule] });
  const rule = manifest.inline[0];
  assert.throws(bad({ ...rule, tag: 'script' }), ConversionError);
  assert.throws(bad({ ...rule, open: '``' }), ConversionError);
  const sneaky = declarativeExtension({ ...manifest, allowUnsafe: true, allow: { tags: ['x'] } });
  assert.equal(sneaky.allowUnsafe, undefined);
  assert.equal(sneaky.allow, undefined);
});

test('downloads need a full commit and a matching checksum', async () => {
  const text = JSON.stringify(manifest);
  const entry = {
    id: 'owner/repo',
    host: 'github',
    commit: 'a'.repeat(40),
    file: 'extension.json',
    sha256: createHash('sha256').update(text).digest('hex'),
  };
  const fetcher = async () => new Response(text);
  assert.equal((await downloadManifest(entry, fetcher)).extension.name, 'declarative:demo');
  await assert.rejects(downloadManifest({ ...entry, sha256: '0'.repeat(64) }, fetcher), /checksum/);
  assert.throws(() => manifestUrl({ ...entry, commit: 'main' }), /pinned/);
});
