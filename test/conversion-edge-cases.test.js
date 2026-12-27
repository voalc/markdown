import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert } from '../api/index.js';
import { chatPreview } from '../src/js/compilers/flavor-preview.js';

test('link addresses lose their backslash escapes and entities', () => {
  const link = '[u](https://e.com/a_\\(b\\)?x=1\\&y=2&amp;z=3)';
  const url = 'https://e.com/a_(b)?x=1&y=2&z=3';
  assert.equal(convert(link, 'slack'), `<${url}|u>\n`);
  assert.equal(convert(link, 'whatsapp'), `u (${url})\n`);
  assert.equal(convert('[u][r]\n\n[r]: https://e.com/?a\\&b', 'slack'), '<https://e.com/?a&b|u>\n');
});

test('spaces at the edge of bold, italic and strikethrough move outside the markers', () => {
  const text = '**bold&#x20;**`c` *it&#x20;*x ~~no&#x20;~~y';
  assert.equal(convert(text, 'slack'), '*bold* `c` _it_ x ~no~ y\n');
  assert.equal(convert(text, 'discord'), '**bold** `c` *it* x ~~no~~ y\n');
});

test('an escaped sign cannot start formatting in Slack or WhatsApp', () => {
  for (const to of ['slack', 'whatsapp']) {
    assert.equal(convert('\\*no\\*', to), '\u200B*\u200Bno\u200B*\u200B\n', to);
    assert.equal(convert('snake\\_case', to), 'snake_case\n', to);
  }
});

test('relative, anchor and empty links are written as words in chat formats', () => {
  const text = '[a](/docs) [b](#part) [c]()';
  assert.equal(convert(text, 'slack'), 'a (/docs) b (#part) c\n');
  assert.equal(convert(text, 'whatsapp'), 'a (/docs) b (#part) c\n');
  assert.equal(convert(text, 'telegram'), 'a \\(/docs\\) b \\(\\#part\\) c\n');
});

test('the Slack and WhatsApp previews show a guarded sign as typed', () => {
  for (const to of ['slack', 'whatsapp']) {
    const html = chatPreview(convert('\\*a\\* \\`b\\` **\\*c**', to), to);
    assert.doesNotMatch(html, /<(em|s|code)>/, to);
    assert.equal(html.match(/<strong>/g).length, 1, to);
    assert.equal(html.replace(/<[^>]*>|\u200B/g, ''), '*a* `b` *c', to);
  }
});
