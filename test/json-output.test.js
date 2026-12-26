import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { convert, declarativeExtension, slackBlocks } from '../api/index.js';

const extensions = [slackBlocks()];
const blocks = (md) => JSON.parse(convert(md, 'slack-blocks', { extensions })).blocks;

test('headings, dividers and text become their Block Kit types', () => {
  const out = blocks('# A *b*\n\n---\n\n**c** "d" & e\n');
  assert.deepEqual(out, [
    { type: 'header', text: { type: 'plain_text', text: 'A b' } },
    { type: 'divider' },
    { type: 'section', text: { type: 'mrkdwn', text: '*c* "d" &amp; e' } },
  ]);
});

test('web pictures on their own become image blocks', () => {
  assert.deepEqual(blocks('![A](https://x.com/a.png)\n![](http://x.com/b.gif)'), [
    { type: 'image', image_url: 'https://x.com/a.png', alt_text: 'A' },
    { type: 'image', image_url: 'http://x.com/b.gif', alt_text: 'Image' },
  ]);
  assert.equal(blocks('See ![A](https://x.com/a.png)')[0].type, 'section');
});

test('pictures Slack cannot fetch keep their description', () => {
  for (const url of ['data:image/gif;base64,R0lGOD', 'img/a.png'])
    assert.deepEqual(blocks(`![A & B](${url})`), [
      { type: 'section', text: { type: 'mrkdwn', text: 'A &amp; B' } },
    ]);
});

test('long text is split, fences stay closed and a long heading is a section', () => {
  const out = blocks('```\n' + 'x'.repeat(50).concat('\n').repeat(150) + '```');
  assert.ok(out.length > 1);
  for (const { text } of out) {
    assert.ok(text.text.length <= 3000);
    assert.equal(text.text.match(/```/g).length, 2);
  }
  assert.equal(blocks('# ' + 'a'.repeat(200))[0].type, 'section');
  assert.deepEqual(blocks(''), []);
});

test('unsafe content stays filtered and too many blocks is an error', () => {
  assert.ok(
    !JSON.stringify(blocks('<script>alert(1)</script>\n\n[x](javascript:1)')).includes(
      'javascript:'
    )
  );
  assert.throws(
    () => blocks('a\n\n'.repeat(51)),
    /Too long for Slack Block Kit: 51 items, limit 50/
  );
});

test('a bad json description is refused', () => {
  const make = (json) =>
    declarativeExtension({ format: 1, name: 'x', dialects: [{ name: 'y', base: 'txt', json }] });
  for (const json of [
    null,
    {},
    { root: {}, default: {}, nope: {} },
    { root: {}, default: {}, maxText: 1 },
  ])
    assert.throws(() => make(json), { code: 'INVALID_EXTENSION' });
});

test('the Discord example in the extensions guide works', async () => {
  const guide = await readFile(new URL('../site/guide/extensions.md', import.meta.url), 'utf8');
  const example = guide.split('### Describe your own JSON format')[1].split(/```(?:json)?/)[1];
  const own = [declarativeExtension(JSON.parse(example))];
  const out = JSON.parse(convert('a "b"', 'discord-embeds', { extensions: own }));
  assert.deepEqual(out, { embeds: [{ description: 'a "b"' }] });
});
