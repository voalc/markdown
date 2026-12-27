import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert, discordInput } from '../api/index.js';

const read = (text, to = 'gfm') => convert(text, to, { extensions: [discordInput()] });

test('Discord underline, small text and spoilers', () => {
  assert.equal(
    read('__u__ ___both___ ||s||', 'html'),
    '<p><u>u</u> <u><em>both</em></u> ' + convert('||s||', 'html').slice(3)
  );
  assert.equal(read('-# fine print'), '<sub>fine print</sub>\n');
});

test('mentions, custom emoji and timestamps become words', () => {
  assert.equal(read('<@123> <@!4> <@&5> <#6>', 'txt'), '@user @user @role #channel\n');
  assert.equal(
    read('<:party:789> <a:wave:1> <t:0:R>', 'txt'),
    ':party: :wave: 1970-01-01 00:00 UTC\n'
  );
});

test('line breaks and quotes keep the shape Discord shows', () => {
  assert.equal(read('a\nb', 'html'), '<p>a<br>b</p>');
  assert.equal(read('> q\nafter', 'txt'), convert('> q\n\nafter', 'txt'));
  assert.match(read('>>> one\ntwo'), /^> one {2}\n> two\n$/);
  assert.doesNotMatch(read('text\n---', 'html'), /<h2/);
});

test('code comes through unchanged, and so do addresses', () => {
  const block = '```js\n__a__ <@1>\n-# no\n```';
  assert.equal(read(block), convert(block, 'gfm'));
  assert.equal(read('`__a__ <@1>` https://e.com/__a__', 'txt'), '__a__ <@1> https://e.com/__a__\n');
});
