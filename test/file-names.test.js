// Helpers behind Open / Save. They need no browser, so these run in plain Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  suggestFileName,
  toMarkdownFileName,
  stripByteOrderMark,
  looksBinary,
  withTrailingNewline,
} from '../src/js/utils/file-names.js';

test('suggestFileName: named after the first heading', () => {
  assert.equal(suggestFileName('# Hello, World!\n\ntext'), 'hello-world.md');
  assert.equal(suggestFileName('intro\n\n## **Bold** and `code`\n'), 'bold-and-code.md');
  assert.equal(suggestFileName('# Café résumé'), 'café-résumé.md');
});

test('suggestFileName: no heading, empty text or a heading of only symbols gives document.md', () => {
  assert.equal(suggestFileName('just a paragraph'), 'document.md');
  assert.equal(suggestFileName(''), 'document.md');
  assert.equal(suggestFileName('# ???'), 'document.md');
});

test('suggestFileName: "#" inside a code block is not a heading', () => {
  assert.equal(suggestFileName('```sh\n# not a title\n```\n\n# Real title'), 'real-title.md');
});

test('suggestFileName: very long headings are shortened without a trailing dash', () => {
  const name = suggestFileName('# ' + 'word '.repeat(40));
  assert.ok(name.length <= 60 + '.md'.length);
  assert.ok(!name.includes('-.md'));
});

test('toMarkdownFileName keeps Markdown extensions and turns the rest into .md', () => {
  assert.equal(toMarkdownFileName('README.md'), 'README.md');
  assert.equal(toMarkdownFileName('notes.MARKDOWN'), 'notes.MARKDOWN');
  assert.equal(toMarkdownFileName('notes.txt'), 'notes.md');
  assert.equal(toMarkdownFileName('notes'), 'notes.md');
  assert.equal(toMarkdownFileName('v1.2 plan'), 'v1.2 plan.md');
});

test('stripByteOrderMark removes only a leading BOM', () => {
  assert.equal(stripByteOrderMark('﻿# Title'), '# Title');
  assert.equal(stripByteOrderMark('a﻿b'), 'a﻿b');
});

test('looksBinary spots NUL characters', () => {
  assert.equal(looksBinary('PK\u0003\u0004\u0000\u0000'), true);
  assert.equal(looksBinary('# plain text\n'), false);
});

test('withTrailingNewline adds one newline only when missing', () => {
  assert.equal(withTrailingNewline('a'), 'a\n');
  assert.equal(withTrailingNewline('a\n'), 'a\n');
});
