import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert } from '../api/index.js';

const jira = (md) => convert(md, 'jira').trimEnd();

test('headings, marks, links and code use Jira syntax', () => {
  assert.equal(jira('## A **b** *c* ~~d~~'), 'h2. A *b* _c_ -d-');
  assert.equal(jira('[x](https://x.com) and `a{b}`'), '[x|https://x.com] and {{a\\{b\\}}}');
  assert.equal(jira('```js\nlet a;\n```'), '{code:javascript}\nlet a;\n{code}');
  assert.equal(jira('```nope\nx\n```'), '{noformat}\nx\n{noformat}');
});

test('nested lists, tables and quotes', () => {
  assert.equal(jira('- a\n  1. b\n- c'), '* a\n*# b\n* c');
  assert.equal(jira('| a | b |\n|---|---|\n| 1 | |'), '||a||b||\n|1| |');
  assert.equal(jira('> a\n> > b'), '{quote}\na\n\nb\n{quote}');
});

test('text that looks like markup is escaped, ordinary words are not', () => {
  assert.equal(jira('snake_case, well-known - yes!'), 'snake_case, well-known - yes!');
  assert.equal(jira('{code} [x] \\*y\\*'), '\\{code\\} \\[x\\] \\*y\\*');
  assert.equal(jira('h1. not a heading'), '\\h1. not a heading');
});
