import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatPreview, CHAT_PREVIEWS } from '../src/js/compilers/flavor-preview.js';
import { convert } from '../api/index.js';

const shown = (markdown, to, options) => chatPreview(convert(markdown, to, options), to);

test('bold, italic, strike, code and links show in every chat format', () => {
  const text = '**b** *i* ~~s~~ `c_d` [x](https://x.y/a_b)';
  for (const to of CHAT_PREVIEWS) {
    const html = shown(text, to);
    assert.match(html, /<strong>b<\/strong>/, to);
    assert.match(html, /<em>i<\/em>/, to);
    assert.match(html, /<s>s<\/s>/, to);
    assert.match(html, /<code>c_d<\/code>/, to);
    assert.match(html, /href="https:\/\/x\.y\/a_b"/, to);
  }
});

test('escapes and entities show as the characters they stand for', () => {
  for (const to of CHAT_PREVIEWS) {
    const html = shown('a < b & (c.d)! snake_case_name', to);
    assert.match(html, /a &lt; b &amp; \(c\.d\)! snake_case_name/, to);
  }
});

test('line breaks, code grids, quotes and spoilers', () => {
  assert.equal(
    chatPreview('one\ntwo\n\n> q\n', 'slack'),
    '<div class="chat"><div>one</div><div>two</div><div><br></div><blockquote><div>q</div></blockquote></div>'
  );
  assert.match(shown('| A | B |\n|---|---|\n| 1 | 2 |', 'whatsapp'), /<pre><code>A {3}\| B/);
  assert.match(shown('>!x!<', 'telegram'), /<span class="spoiler">x<\/span>/);
  assert.match(shown('## T', 'discord'), /<h2>T<\/h2>/);
});

test('Jira headings, tables, panels, lists and braced marks', () => {
  const html = shown('# T\n\n| A |\n|---|\n| [l](https://x.y) |\n\n> [!NOTE]\n> n\n\n- i', 'jira');
  assert.match(html, /<h1>T<\/h1>/);
  assert.match(html, /<th>A<\/th>/);
  assert.match(html, /<td><a href="https:\/\/x\.y"/);
  assert.match(html, /<strong>Note<\/strong>/);
  assert.match(html, /• i/);
  assert.match(shown('H<sub>2</sub>O', 'jira'), /H<sub>2<\/sub>O/);
});

test('no markup or script address from the message reaches the page', () => {
  const hostile = '<img src=x onerror=a()> [x](javascript:a) <javascript:a|y>\n```\n</pre><b>\n```';
  for (const to of CHAT_PREVIEWS) {
    const html = chatPreview(hostile, to);
    assert.doesNotMatch(html, /<img|<b>|href="javascript/i, to);
  }
});
