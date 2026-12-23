import { test } from 'node:test';
import assert from 'node:assert/strict';
import { md } from './helpers.js';
import { toSlack } from '../src/js/compilers/slack.js';
import { parse } from '../src/js/parser/block.js';
import { textWidth } from '../src/js/compilers/text-width.js';

test('textWidth counts columns, not string length', () => {
  assert.equal(textWidth('abc'), 3);
  assert.equal(textWidth('한국어'), 6);
  assert.equal(textWidth('한국어'.normalize('NFD')), 6);
  assert.equal(textWidth('中文ｆ'), 6);
  assert.equal(textWidth('👍'), 2);
  assert.equal(textWidth('e\u0301'), 1);
});

test('Slack table with wide characters stays aligned', () => {
  const out = toSlack(parse('| Name | Qty |\n|---|---|\n| apple | 1 |\n| 한국어 | 2 |'));
  assert.ok(out.includes('apple  | 1\n한국어 | 2'), out);
});

const details = (body) => `<details>\n<summary>More</summary>\n\n${body}\n\n</details>`;

test('Reddit: the summary stays and HTML block words are hidden', () => {
  const src = details('text\n\n<div>in div</div>');
  assert.equal(md(src, 'reddit'), '**More**\n\n>!text!<\n\n>!in div!<\n');
});

test('Reddit: a label that was only HTML falls back to the address', () => {
  assert.equal(md('[<div>](https://example.com)', 'reddit'), 'https://example.com\n');
});
