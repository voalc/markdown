import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert } from '../api/index.js';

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
