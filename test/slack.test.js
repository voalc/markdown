import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toSlack } from '../src/js/compilers/slack.js';
import { slack } from './helpers.js';

test('Slack: bold, italic and strikethrough use single-character markers', () => {
  assert.equal(slack('**b** *i* ~~s~~'), '*b* _i_ ~s~\n');
  assert.equal(slack('**bold with *italic* inside**'), '*bold with _italic_ inside*\n');
});

test('Slack: a heading is a bold line, and bold inside it adds no second pair of markers', () => {
  assert.equal(slack('# Title\n\n## **Sub** part'), '*Title*\n\n*Sub part*\n');
  assert.equal(slack('#### Deep'), '*Deep*\n');
});

test('Slack: links are <url|label>, or <url> when the label is the address', () => {
  assert.equal(slack('[docs](https://a.b/c?x=1&y=2)'), '<https://a.b/c?x=1&y=2|docs>\n');
  assert.equal(slack('[https://a.b](https://a.b)'), '<https://a.b>\n');
  assert.equal(slack('see https://a.b now'), 'see <https://a.b> now\n');
});

test('Slack: a link label is plain text, because Slack does not format inside labels', () => {
  assert.equal(slack('[**bold** and `code`](https://a.b)'), '<https://a.b|bold and code>\n');
});

test('Slack: characters that would break a link are percent-encoded in the address', () => {
  const link = { t: 'link', url: 'https://a.b/a b|c>d', c: [{ t: 'text', v: 'x' }] };
  assert.equal(toSlack([{ t: 'p', c: [link] }]), '<https://a.b/a%20b%7Cc%3Ed|x>\n');
});

test('Slack: & < > are written as entities in text, code and quotes, but not the quote marker', () => {
  assert.equal(slack('a &lt; b &amp; c &gt; d'), 'a &lt; b &amp; c &gt; d\n');
  assert.equal(slack('`a<b`'), '`a&lt;b`\n');
  assert.equal(slack('> a &gt; b'), '> a &gt; b\n');
});

test('Slack: a code block drops its language name and escapes its text', () => {
  assert.equal(slack('```js\nif (a < b) {}\n```'), '```\nif (a &lt; b) {}\n```\n');
});

test('Slack has no backslash escape, so an escaped sign is fenced with zero-width spaces', () => {
  assert.equal(slack('\\*x\\*'), '\u200B*\u200Bx\u200B*\u200B\n');
});

test('Slack: lists use bullets and typed numbers, nested items are indented, tasks get boxes', () => {
  assert.equal(slack('- a\n- b'), '• a\n• b\n');
  assert.equal(slack('3. a\n4. b'), '3. a\n4. b\n');
  assert.equal(slack('- a\n  - b'), '• a\n    • b\n');
  assert.equal(slack('- [x] a\n- [ ] b'), '• ☑ a\n• ☐ b\n');
});

test('Slack: quotes, alerts and collapsible sections become quotes with a bold label', () => {
  assert.equal(slack('> a\n>\n> b'), '> a\n>\n> b\n');
  assert.equal(slack('> [!NOTE]\n> hi'), '> *Note*\n> hi\n');
  const details = '<details>\n<summary>More</summary>\n\nHidden\n\n</details>';
  assert.equal(slack(details), '> *More*\n> Hidden\n');
});

test('Slack: a spoiler is shown openly with a label', () => {
  assert.equal(slack('a >!s!< b'), 'a *Spoiler:* s b\n');
});

test('Slack: an image becomes a link to it, with the alt text as the label', () => {
  assert.equal(slack('![Logo](https://x.y/l.png)'), '<https://x.y/l.png|Logo>\n');
  assert.equal(slack('![](https://x.y/l.png)'), '<https://x.y/l.png>\n');
});

test('Slack: r/ and u/ mentions link to reddit.com', () => {
  assert.equal(
    slack('r/rust and /u/spez'),
    '<https://www.reddit.com/r/rust|r/rust> and <https://www.reddit.com/u/spez|/u/spez>\n'
  );
});

test('Slack: HTML tags go, sub and superscript become normal text, a divider becomes a line', () => {
  assert.equal(slack('a <b>b</b> x^2 H<sub>2</sub>O'), 'a b x2 H2O\n');
  assert.equal(slack('a\n\n---\n\nb'), 'a\n\n────────────\n\nb\n');
});

test('Slack: a hard line break is a newline', () => {
  assert.equal(slack('a\\\nb'), 'a\nb\n');
});

test('Slack: a table is an aligned grid in a code block, aligned before & < > are escaped', () => {
  assert.equal(slack('| a | b |\n|---|---|\n| 1 | 2 |'), '```\na   | b\n----|----\n1   | 2\n```\n');
  // "a<" is two characters wide on screen, so the column pads to three, not to the width of "a&lt;".
  assert.equal(
    slack('| a&lt; | b |\n|---|---|\n| 1 | 2 |'),
    '```\na&lt;  | b\n----|----\n1   | 2\n```\n'
  );
});

test('Slack: Setext headings are bold lines and a Discord spoiler is shown openly', () => {
  assert.equal(slack('Title\n=====\n\nSub\n---'), '*Title*\n\n*Sub*\n');
  assert.equal(slack('a ||s|| b'), 'a *Spoiler:* s b\n');
});
