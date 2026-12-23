// Emoji shortcodes (:heart:) become real emoji in every output, so nobody depends on a site
// understanding the shortcode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';
import { blocksToHtml } from '../src/js/compilers/html.js';
import { toPlain } from '../src/js/compilers/plain.js';
import { EMOJI } from '../src/js/utils/emoji.js';
import { md } from './helpers.js';

/** The blocks of a parsed document: parse() returns a `doc` node, and these tests read its children. */
const blocks = (source) => parse(source).c;

const HEART = '\u2764\uFE0F'; // U+FE0F makes browsers draw the colourful emoji, not a text symbol

test('a shortcode becomes the emoji itself, as a plain text node', () => {
  assert.deepEqual(blocks(':heart:')[0].c, [{ t: 'text', v: HEART }]);
});

test('shortcodes become emoji in GFM, Reddit and CommonMark', () => {
  for (const dialect of ['gfm', 'reddit', 'cm']) {
    assert.equal(
      md('I :heart: this :tada: :+1: :100:', dialect),
      `I ${HEART} this 🎉 👍 💯\n`,
      dialect
    );
  }
});

test('shortcodes become emoji in plain text and HTML', () => {
  const ast = blocks('**Done** :white_check_mark: :rocket:');
  assert.equal(toPlain(ast), 'Done ✅ 🚀\n');
  assert.equal(blocksToHtml(ast, {}), '<p><strong>Done</strong> ✅ 🚀</p>');
});

test('shortcodes work inside headings, links, lists and tables', () => {
  assert.equal(md('# Hi :wave:', 'gfm'), '# Hi 👋\n');
  assert.equal(md('[docs :book:](https://a.b)', 'reddit'), '[docs 📖](https://a.b)\n');
  assert.equal(md('- :x: no\n- :white_check_mark: yes', 'cm'), '- ❌ no\n- ✅ yes\n');
  assert.match(md('| a |\n|---|\n| :fire: |', 'gfm'), /\| 🔥 \|/);
});

test('aliases give the same emoji', () => {
  assert.equal(EMOJI.get('+1'), EMOJI.get('thumbsup'));
  assert.equal(EMOJI.get('-1'), EMOJI.get('thumbsdown'));
  assert.equal(EMOJI.get('poop'), EMOJI.get('hankey'));
  assert.equal(EMOJI.get('memo'), EMOJI.get('pencil'));
});

test('anything that is not a known lower-case shortcode stays as typed', () => {
  for (const text of [':nope:', ':HEART:', ':heart', 'heart:', '10:30:45', ':constructor:', '::']) {
    assert.equal(md(text, 'gfm'), text + '\n', text);
  }
});

test('shortcodes are left alone in code, when escaped and inside URLs', () => {
  assert.equal(md('`:heart:`', 'gfm'), '`:heart:`\n');
  assert.equal(md('```\n:heart:\n```', 'gfm'), '```\n:heart:\n```\n');
  assert.equal(md('\\:heart:', 'gfm'), '\\:heart:\n');
  assert.equal(blocks('see https://a.b/:heart:')[0].c.filter((n) => n.t === 'auto').length, 1);
});

test('the table is well formed', () => {
  assert.ok(EMOJI.size > 300);
  for (const [name, emoji] of EMOJI) {
    assert.match(name, /^[a-z0-9_+-]+$/, name);
    assert.match(emoji, /^[^\x00-\x7f]\S*$/u, `${name} must be an emoji without spaces`);
  }
  assert.equal(EMOJI.get('heart'), HEART);
  assert.equal(EMOJI.has('constructor'), false);
});
