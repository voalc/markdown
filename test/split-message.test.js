import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitMessage } from '../src/js/utils/split-message.js';
import { telegramText } from '../src/js/utils/message-limits.js';
import { convert } from '../api/index.js';

const split = (text, limit = 50, format = 'discord') => splitMessage(text, format, { limit });

test('a short message stays whole and formats without a limit are not split', () => {
  assert.deepEqual(split('hi\n'), ['hi']);
  assert.equal(splitMessage('hi', 'gfm'), null);
});

test('cuts between blocks first, then lines, then words', () => {
  const a = 'a'.repeat(30);
  const b = 'b'.repeat(30);
  assert.deepEqual(split(`${a}\n\n${b}`), [a, b]);
  assert.deepEqual(split(`${a}\n${b}`), [a, b]);
  assert.deepEqual(split(`${a} ${b}`), [a, b]);
});

test('a cut code block is closed and opened again', () => {
  const parts = split('```js\n' + 'let x = 1;\n'.repeat(10) + '```');
  assert.ok(parts.length > 1);
  for (const part of parts) assert.match(part, /^```js\n[\s\S]+\n```$/);
  assert.equal(parts.join('\n').match(/let x = 1;/g).length, 10);
});

test('formatting is reopened, quotes stay quoted and links stay whole', () => {
  for (const part of split('**' + 'word '.repeat(30).trim() + '**'))
    assert.match(part, /^\*\*[^*]+\*\*$/);
  for (const part of split('> ' + 'word '.repeat(30))) assert.match(part, /^> word/);
  const link = '[label](https://example.com/a/rather/long/address)';
  const parts = split(`some words before the link ${link} and after`, 60);
  assert.ok(parts.some((part) => part.includes(link)));
});

test('every part fits, numbering included, and nothing is lost', () => {
  const source = '# Title\n\n' + 'Some **bold** and _it_ with a_b. '.repeat(400);
  for (const format of ['discord', 'telegram', 'slack']) {
    const output = convert(source, format);
    const size = (s) => (format === 'telegram' ? telegramText(s) : s).length;
    const parts = splitMessage(output, format, { limit: 500, number: true });
    for (const part of parts) assert.ok(size(part) <= 500, `${format}: ${size(part)}`);
    const words = (s) =>
      s
        .replace(/\\?\(\d+\/\d+\\?\)|[*_\\]/g, '')
        .split(/\s+/)
        .filter(Boolean);
    assert.deepEqual(words(parts.join('\n')), words(output), format);
  }
});

test('Telegram escapes are never cut', () => {
  for (const part of split('\\.'.repeat(200), 50, 'telegram')) assert.match(part, /^(\\\.)+$/);
});

test('a heading is not left alone before a long paragraph', () => {
  assert.match(split('## Notes\n\n' + 'word '.repeat(40))[0], /^## Notes\n\nword/);
});
