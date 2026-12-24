import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crc32, zipStore } from '../src/js/compilers/docx/zip.js';
import { unzip } from './docx-helpers.js';

const bytes = (text) => new TextEncoder().encode(text);

test('crc32 matches the standard check values', () => {
  assert.equal(crc32(bytes('123456789')), 0xcbf43926);
  assert.equal(crc32(bytes('')), 0);
});

test('zipStore round-trips text, binary, empty files and UTF-8 names', () => {
  const binary = new Uint8Array([0, 255, 128, 10, 13]);
  const files = unzip(
    zipStore([
      { name: 'a.txt', data: 'héllo 😀' },
      { name: 'dir/b.bin', data: binary },
      { name: 'né-名.xml', data: '' },
    ])
  );
  assert.deepEqual([...files.keys()], ['a.txt', 'dir/b.bin', 'né-名.xml']);
  assert.equal(files.get('a.txt').text(), 'héllo 😀');
  assert.deepEqual([...files.get('dir/b.bin').data], [...binary]);
  assert.equal(files.get('né-名.xml').data.length, 0);
});

test('zipStore gives the same bytes for the same input, and refuses duplicates', () => {
  const input = [{ name: 'a', data: 'x' }];
  assert.deepEqual(zipStore(input), zipStore(input));
  assert.throws(() => zipStore([...input, ...input]), /duplicate/);
});

test('zipStore writes a valid empty archive', () => {
  assert.equal(unzip(zipStore([])).size, 0);
});
