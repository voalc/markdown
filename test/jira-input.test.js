import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert, jiraInput } from '../api/index.js';

const read = (text, to = 'html') => convert(text, to, { extensions: [jiraInput()] });

test('Markdown survives a trip through Jira markup', () => {
  const source = [
    '## Title',
    '**bold** *italic* ~~gone~~ `a{b}` [link](https://e.com/a_b)',
    '- a\n  1. b\n  2. c\n- d',
    '| h | i |\n|---|---|\n| 1 | **2** |',
    '> quoted',
    '```javascript\nconst a = "*x* _y_";\n```',
    'snake_case, well-known - yes! {braces} [brackets] \\*stars\\*',
    '---',
  ].join('\n\n');
  assert.equal(read(convert(source, 'jira')), convert(source, 'html'));
});

test('Jira-only syntax is read', () => {
  assert.equal(read('+u+ H{~}2{~}O ??c??'), '<p><u>u</u> H<sub>2</sub>O <em>c</em></p>');
  assert.equal(
    read('{color:red}hi{color} [~amal] [https://e.com]', 'txt'),
    'hi @amal https://e.com\n'
  );
  assert.equal(read('a\nb'), '<p>a<br>b</p>');
  assert.equal(read('bq. q'), '<blockquote><p>q</p></blockquote>');
  assert.match(read('{panel:title=Note}\nbody\n{panel}'), /<strong>Note<\/strong>.*body/s);
  assert.match(read('|1|[a|https://e.com]|', 'gfm'), /\| 1 +\| \[a\]\(https:\/\/e\.com\)/);
});

test('code is unchanged and Markdown signs stay literal', () => {
  assert.equal(read('{noformat}\n*a* h1. {quote}\n{noformat}', 'txt'), '*a* h1. {quote}\n');
  assert.equal(read('1. one `two` <b>x</b> # y', 'txt'), '1. one `two` <b>x</b> # y\n');
});
