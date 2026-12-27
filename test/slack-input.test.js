import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert, slackInput } from '../api/index.js';

const read = (text, to = 'gfm') => convert(text, to, { extensions: [slackInput()] }).trimEnd();

test('bold, italic, strike and links become the target format', () => {
  const text = '*bold* _it_ ~gone~ <https://x.y/a_b|the docs>';
  assert.equal(read(text), '**bold** _it_ ~~gone~~ [the docs](https://x.y/a_b)');
  assert.match(read(text, 'html'), /<strong>bold<\/strong> <em>it<\/em> <del>gone<\/del>/);
  assert.match(read(text, 'discord'), /\*\*bold\*\*/);
  assert.match(read(text, 'jira'), /\[the docs\|https:\/\/x\.y\/a_b\]/);
});

test('mentions and special commands read as words', () => {
  const text = '<@U1|ann> <@U2> <#C1|general> <!here> <!subteam^S1|@ops>';
  assert.equal(read(text, 'txt'), '@ann @U2 #general @here @ops');
});

test('every line break shows, and lists, quotes and dividers end where Slack ends them', () => {
  assert.match(read('one\ntwo', 'html'), /one<br>\s*two/);
  const html = read('• a\n• b\nafter\n&gt; q\nnext\n────\nend', 'html');
  assert.match(html, /<li>b<\/li>\s*<\/ul>\s*<p>after<\/p>/);
  assert.match(html, /<blockquote>\s*<p>q<\/p>\s*<\/blockquote>\s*<p>next<\/p>\s*<hr>/);
});

test('code is left alone, apart from the entities Slack adds', () => {
  assert.equal(read('```if (a &lt; b) *x*```'), '```\nif (a < b) *x*\n```');
  assert.equal(read('`*a* &amp;`'), '`*a* &`');
  assert.equal(read('see ```\nc ~d~\n``` now', 'txt').includes('c ~d~'), true);
});

test('Markdown signs that Slack shows as typed stay as typed', () => {
  assert.match(read('# 1 rule', 'html'), /<p># 1 rule<\/p>/);
  assert.match(read('2*3*4 and a_b_c', 'html'), /2\*3\*4 and a_b_c/);
});

test('entities and unsafe addresses never become markup', () => {
  const html = read('&lt;script&gt;a()&lt;/script&gt; <javascript:a()|x>', 'html');
  assert.doesNotMatch(html, /<script|href="javascript/i);
});

test('Slack output read back and written again is the same', () => {
  const slack = [
    '*Title*',
    '',
    '*bold* _it_ ~old~ <https://x.y|link> &amp; more',
    '',
    '• ☑ done',
    '• ☐ todo',
    '',
    '&gt; not a quote',
    '',
    '```',
    'a &lt; b',
    '```',
  ].join('\n');
  assert.equal(
    read(slack.replace('&gt; not a quote', '> quoted'), 'slack'),
    slack.replace('&gt; not a quote', '> quoted')
  );
});
