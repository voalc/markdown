import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextVersion, packagesDiffer, stampChangelog } from '../scripts/release-api.mjs';

test('the next version is the repository one when ahead, else the next patch', () => {
  assert.equal(nextVersion('2.0.0', null), '2.0.0');
  assert.equal(nextVersion('2.0.0', '2.0.0'), '2.0.1');
  assert.equal(nextVersion('2.0.0', '2.0.7'), '2.0.8');
  assert.equal(nextVersion('2.1.0', '2.0.7'), '2.1.0');
  assert.equal(nextVersion('3.0.0', '2.9.9'), '3.0.0');
  assert.equal(nextVersion('2.0.10', '2.0.9'), '2.0.10');
  assert.throws(() => nextVersion('2.0.0-beta.1', '2.0.0'), /version like/);
});

test('a version number alone is not a change to the package', () => {
  const pack = (version, code = 'export {};') =>
    new Map([
      ['package.json', JSON.stringify({ name: 'x', version })],
      ['dist/x.mjs', `/*! x v${version} | MIT */\n${code}`],
    ]);
  assert.equal(packagesDiffer(pack('1.0.0'), pack('1.0.5')), false);
  assert.equal(packagesDiffer(pack('1.0.0'), pack('1.0.0', 'export const a = 1;')), true);
  assert.equal(packagesDiffer(pack('1.0.0'), new Map([...pack('1.0.0'), ['new', '']])), true);
});

test('a minor or major release can be asked for', () => {
  assert.equal(nextVersion('3.3.0', '3.2.4'), '3.3.0', 'the new series starts as written');
  assert.equal(nextVersion('3.3.0', '3.3.0'), '3.3.1');
  assert.equal(nextVersion('3.3.0', '3.3.4', 'minor'), '3.4.0');
  assert.equal(nextVersion('3.3.0', '3.2.4', 'major'), '4.0.0');
  assert.throws(() => nextVersion('3.3.0', '3.3.0', 'huge'), /patch, minor or major/);
});

test('the unreleased notes are dated once, and only when there are some', () => {
  const log = '## [Unreleased]\n\n- New.\n\n## [1.0.0] - 2026-01-01\n';
  const stamped = stampChangelog(log, '1.0.1', '2026-02-02');
  assert.match(stamped, /## \[Unreleased\]\n\n## \[1\.0\.1\] - 2026-02-02\n\n- New\./);
  assert.equal(stampChangelog(stamped, '1.0.2', '2026-03-03'), stamped);
});
