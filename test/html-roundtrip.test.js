// GFM -> AST -> GFM on the big HTML test document (test/fixtures/gfm-kitchen-sink.md).
//
// The promise: the result is byte-identical, except where unsafe content is hidden (section 16:
// script, iframe, style, event handlers, javascript: addresses) and the one documented allowlist
// below. The result is also a fixed point: parsing and writing it again changes nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from '../src/js/parser/block.js';
import { toMd } from '../src/js/compilers/markdown.js';
import { blocksToHtml } from '../src/js/compilers/html.js';
import { collectWarnings } from '../src/js/compilers/warnings.js';

const SOURCE = readFileSync(new URL('./fixtures/gfm-kitchen-sink.md', import.meta.url), 'utf8');

/**
 * The only normalizations allowed on this document, each one documented in docs/ast.md:
 *   - the file ends with exactly one newline (any number of trailing blank lines become one)
 */
const normalize = (text) => text.replace(/\n+$/, '\n');

const write = (source, options = {}) => toMd(parse(source), 'gfm', options);

const SECTION_16 = /## 16\. Security and Sanitization Tests[\s\S]*?(?=## 17\.)/;

test('the document is the 723-line sink with all 17 sections and the new HTML cases', () => {
  assert.equal(SOURCE.split('\n').length - 1, 723);
  for (let n = 1; n <= 17; n++)
    assert.ok(new RegExp(`^## ${n}\\. `, 'm').test(SOURCE), 'section ' + n);
  assert.ok(SOURCE.includes('# Newly suggested HTML Test Cases'));
});

test('everything except the security section comes back byte-identical', () => {
  const source = normalize(SOURCE);
  const output = write(source);
  assert.equal(output.replace(SECTION_16, ''), source.replace(SECTION_16, ''));
});

test('only unsafe content differs: the safe parts of the security section survive as written', () => {
  const output = write(normalize(SOURCE));
  const section = SECTION_16.exec(output)[0];
  assert.ok(section.includes('<img src="x">'), 'the image stays, its handler is hidden');
  assert.ok(section.includes('<a>Unsafe link</a>'), 'the link text stays, its address is hidden');
  assert.ok(section.includes('<div>\n    Event handler test.\n</div>'));
  assert.ok(
    !/script|onerror|onclick|javascript:|iframe|<style|display: none|XSS test/i.test(
      section.replace(/Security and Sanitization Tests|'XSS'/g, '')
    ),
    section
  );
});

test('the result is a fixed point', () => {
  const once = write(normalize(SOURCE));
  assert.equal(write(once), once);
});

test('with the bypass on, nothing at all is hidden and the document is byte-identical', () => {
  const source = normalize(SOURCE);
  assert.equal(write(source, { allowUnsafe: true }), source);
});

test('the warnings list exactly what was hidden in section 16', () => {
  const warnings = collectWarnings(parse(SOURCE));
  assert.deepEqual(
    warnings.map(({ code, tag, attr }) => [code, tag, attr].filter(Boolean).join(':')),
    [
      'tag-stripped:script',
      'attr-stripped:img:onerror',
      'attr-stripped:a:href',
      'attr-stripped:div:onclick',
      'tag-stripped:iframe',
      'tag-stripped:style',
    ]
  );
  const lines = warnings.map((w) => w.line + 1); // 1-based, as an editor shows them
  assert.deepEqual(lines, [549, 551, 553, 555, 559, 561]);
});

test('the preview draws the document without the old gaps', () => {
  const html = blocksToHtml(parse(SOURCE), {});
  for (const piece of [
    '<details open>',
    '<progress value="70" max="100">',
    '<meter value="0.6" min="0" max="1">',
    '<dialog open>',
    '<dl>',
    '<picture>',
    '<td rowspan="2" align="left">',
    '<form action="/submit" method="post">',
    '<abbr title="HyperText Markup Language">',
    '<time datetime="2026-12-20">',
    '<ol start="5" type="A">',
    '<li value="10">',
    '<blockquote cite="https://example.com">',
    '<h1 align="center">',
    'target="_blank" rel="noopener noreferrer nofollow ugc"',
    '<a href="mailto:developer@example.com">developer@example.com</a>',
    '<a href="https://example.com/docs" title="Documentation">Reference link</a>',
  ]) {
    assert.ok(html.includes(piece), 'missing ' + piece);
  }
  assert.ok(!html.includes('This is an HTML comment'), 'comments are never shown');
  // As on GitHub, the form's body in the document is indented by 4 spaces after a blank line: code.
  assert.ok(html.includes('&lt;textarea'), 'indented HTML is a code block, never markup');
  // Every tag the document opens is balanced in the output.
  const opened = (html.match(/<(div|table|ul|ol|details|form|picture|video|section|main)\b/g) || [])
    .length;
  const closed = (
    html.match(/<\/(div|table|ul|ol|details|form|picture|video|section|main)>/g) || []
  ).length;
  assert.equal(opened, closed);
});
