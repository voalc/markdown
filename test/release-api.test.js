import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextVersion, packagesDiffer } from '../scripts/release-api.mjs';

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
