import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lengthStatus, telegramText } from '../src/js/utils/message-limits.js';
import { convert } from '../api/index.js';

test('limits are inclusive and only known formats have one', () => {
  assert.equal(lengthStatus('discord', 'a'.repeat(2000) + '\n').level, 'ok');
  assert.equal(lengthStatus('discord', 'a'.repeat(2001)).level, 'over');
  assert.equal(lengthStatus('slack', 'a'.repeat(4001)).level, 'warn');
  assert.equal(lengthStatus('slack', 'a'.repeat(40001)).level, 'over');
  assert.equal(lengthStatus('gfm', 'a'), null);
  assert.equal(lengthStatus('toString', 'a'), null);
});

test('Telegram is measured on the text it shows, not the MarkdownV2 source', () => {
  const shown = (md) => telegramText(convert(md, 'telegram').trimEnd());
  assert.equal(shown('**a.** _b_ [c](https://x.com/long/address) `d_e`'), 'a. b c d_e');
  assert.equal(shown('```js\nx *= 2;\n```'), 'x *= 2;');
  assert.equal(shown('> q!'), 'q!');
});
