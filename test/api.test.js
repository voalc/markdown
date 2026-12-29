import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  convert,
  convertAll,
  analyze,
  parse,
  formats,
  themes,
  flavors,
  ConversionError,
  DEFAULT_MAX_LENGTH,
} from '../api/index.js';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildApi } from '../scripts/build-api.mjs';

const SOURCE = '# Hi\n\n**bold** >!secret!< and ^(sup)\n\n| a | b |\n|---|---|\n| 1 | 2 |\n';

/** The error a call throws, so tests can look at its code. */
function failure(call) {
  try {
    call();
  } catch (error) {
    return error;
  }
  assert.fail('expected an error');
}

test('convert writes each flavor the way the editor does', () => {
  assert.equal(convert('>!secret!<', 'reddit'), '>!secret!<\n');
  assert.equal(convert('>!secret!<', 'discord'), '||secret||\n');
  assert.equal(convert('**b** *i*', 'slack'), '*b* _i_\n');
  assert.equal(convert('**b**', 'cm'), '**b**\n');
  assert.equal(convert('**b** `c`', 'txt'), 'b c\n');
  assert.equal(convert('# Hi', 'html'), '<h1>Hi</h1>');
  assert.match(convert('^(x)', 'gfm'), /<sup>x<\/sup>/);
});

test('convert gives the same text as the compilers the editor calls', async () => {
  const { toMd } = await import('../src/js/compilers/markdown.js');
  for (const dialect of ['gfm', 'reddit', 'discord', 'cm']) {
    assert.equal(convert(SOURCE, dialect), toMd(parse(SOURCE), dialect, undefined), dialect);
  }
});

test('the strict option gives old Reddit 4-space code blocks', () => {
  const code = '```js\nx\n```';
  assert.match(convert(code, 'reddit', { strict: true }), /^ {4}x$/m);
  assert.match(convert(code, 'reddit'), /```/);
});

test('document makes a full page, with a theme and a title', () => {
  const page = convert('# Hello', 'document', { theme: 'github-dark', title: 'My <page>' });
  assert.match(page, /^<!doctype html>/);
  assert.match(page, /<title>My &lt;page&gt;<\/title>/);
  assert.match(page, /color-scheme" content="dark"/);
  assert.match(convert('# From heading', 'document'), /<title>From heading<\/title>/);
  assert.ok(!convert('>!s!<', 'document', { forPrint: true }).includes('<script'));
});

test('convertAll parses once and returns every format but document by default', () => {
  const all = convertAll(SOURCE);
  assert.deepEqual(Object.keys(all).sort(), [
    'cm',
    'discord',
    'gfm',
    'github',
    'html',
    'jira',
    'reddit',
    'slack',
    'telegram',
    'txt',
    'whatsapp',
  ]);
  assert.equal(all.reddit, convert(SOURCE, 'reddit'));
  assert.deepEqual(Object.keys(convertAll(SOURCE, ['slack', 'document'])), ['slack', 'document']);
});

test('analyze lists what a flavor changes or loses', () => {
  const { flavors: report, warnings } = analyze(SOURCE);
  assert.deepEqual(Object.keys(report).sort(), [...flavors()].sort());
  assert.deepEqual(warnings, []);
  assert.ok(
    report.discord.some((note) => note.id === 'table'),
    'Discord has no tables'
  );
  for (const note of report.discord) {
    assert.ok(['adapted', 'lost'].includes(note.level) && note.count > 0 && note.fallback);
  }
  assert.deepEqual(analyze('plain words').flavors.gfm, []);
});

test('formats, themes and flavors describe what is available', () => {
  assert.deepEqual(
    formats().map((f) => f.id),
    [
      'gfm',
      'github',
      'reddit',
      'discord',
      'slack',
      'whatsapp',
      'telegram',
      'jira',
      'cm',
      'txt',
      'html',
      'document',
    ]
  );
  assert.ok(formats().every((f) => f.label));
  assert.ok(themes().some((t) => t.id === 'github' && t.dark === false));
  assert.ok(themes().some((t) => t.dark));
  for (const { id } of formats()) assert.equal(typeof convert('x', id), 'string', id);
  for (const { id } of themes()) assert.match(convert('x', 'document', { theme: id }), /<style>/);
});

test('bad input is a ConversionError with a code to switch on', () => {
  assert.equal(failure(() => convert(42, 'gfm')).code, 'INVALID_INPUT');
  assert.equal(failure(() => convert(null, 'gfm')).code, 'INVALID_INPUT');
  assert.equal(failure(() => convert('x', 'pdf')).code, 'UNKNOWN_FORMAT');
  assert.equal(failure(() => convert('x', '__proto__')).code, 'UNKNOWN_FORMAT');
  assert.equal(failure(() => convert('x', 'toString')).code, 'UNKNOWN_FORMAT');
  assert.equal(failure(() => convert('x', undefined)).code, 'UNKNOWN_FORMAT');
  assert.equal(failure(() => convert('x', 'document', { theme: 'neon' })).code, 'UNKNOWN_THEME');
  assert.equal(failure(() => convertAll('x', ['gfm', 'nope'])).code, 'UNKNOWN_FORMAT');
  assert.equal(failure(() => analyze({})).code, 'INVALID_INPUT');
  const error = failure(() => convert('x', 'pdf'));
  assert.ok(error instanceof ConversionError && error instanceof Error);
  assert.match(error.message, /gfm, github, reddit/, 'the message lists the valid formats');
});

test('input over the size limit is refused before any parsing', () => {
  assert.equal(DEFAULT_MAX_LENGTH, 200_000);
  assert.equal(failure(() => convert('a'.repeat(200_001), 'gfm')).code, 'INPUT_TOO_LARGE');
  const error = failure(() => convert('a'.repeat(11), 'gfm', { maxLength: 10 }));
  assert.equal(error.code, 'INPUT_TOO_LARGE');
  assert.equal(convert('a'.repeat(10), 'txt', { maxLength: 10 }), 'aaaaaaaaaa\n');
  assert.equal(failure(() => convert('x', 'gfm', { maxLength: 0 })).code, 'INVALID_INPUT');
  assert.equal(failure(() => analyze('a'.repeat(5), { maxLength: 4 })).code, 'INPUT_TOO_LARGE');
});

test('text nested too deeply is a ConversionError, not a stack overflow', () => {
  const deepQuote = '> '.repeat(50_000) + 'x';
  assert.equal(failure(() => convert(deepQuote, 'gfm')).code, 'INPUT_TOO_COMPLEX');
  assert.equal(failure(() => convertAll(deepQuote)).code, 'INPUT_TOO_COMPLEX');
  assert.equal(failure(() => analyze(deepQuote)).code, 'INPUT_TOO_COMPLEX');
  assert.equal(
    failure(() => convert('<details>'.repeat(20_000), 'html')).code,
    'INPUT_TOO_COMPLEX'
  );
  assert.equal(convert('> '.repeat(20) + 'x', 'txt'), 'x\n', 'ordinary nesting is fine');
});

test('a byte-order mark and Windows line endings do not change the result', () => {
  assert.equal(convert('﻿# Hi\r\n\r\ntext', 'gfm'), convert('# Hi\n\ntext', 'gfm'));
  assert.equal(convert('', 'gfm').trim(), '');
});

test('hostile input cannot add script to the HTML outputs', () => {
  const evil =
    '<script>alert(1)</script>\n\n[x](javascript:alert(1))\n\n<img src=x onerror=alert(1)>';
  // On one line, GitHub reads the whole line as one HTML block, so "[x](javascript:...)" is then
  // literal text: harmless, but not a link either.
  const oneLine = '<script>alert(1)</script> [x](javascript:alert(1)) <img src=x onerror=alert(1)>';
  for (const to of ['html', 'document']) {
    const html = convert(evil, to);
    assert.ok(!/<script>alert/i.test(html) && !/javascript:/i.test(html), to);
    assert.ok(!/<img[^>]*onerror/i.test(html), to);
    const flat = convert(oneLine, to);
    assert.ok(!/<script>alert/i.test(flat) && !/<[^>]* onerror/i.test(flat), to);
    assert.ok(!/href="javascript:/i.test(flat), to);
  }
});

test('converting does not change what the call was given, and calls do not affect each other', () => {
  const options = Object.freeze({ strict: true });
  const first = convert(SOURCE, 'reddit', options);
  convert('# something else', 'slack');
  assert.equal(convert(SOURCE, 'reddit', options), first);
});

test('the built package works on its own, and the small entries match convert()', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'markdown-studio-dist-'));
  try {
    for (const [name, code] of await buildApi()) {
      // Only its own chunks may be imported.
      for (const [, from] of code.matchAll(/from\s*"([^"]+)"/g)) assert.match(from, /^\.\//);
      await writeFile(path.join(dir, name), code);
    }
    const load = (name) => import(pathToFileURL(path.join(dir, name)).href);
    const full = await load('markdown-studio.mjs');
    for (const { id } of formats()) assert.equal(full.convert(SOURCE, id), convert(SOURCE, id), id);
    assert.deepEqual(full.analyze(SOURCE), analyze(SOURCE));
    assert.equal((await load('html.mjs')).toHtml(SOURCE), convert(SOURCE, 'html'));
    assert.equal(
      (await load('markdown.mjs')).toMarkdown(SOURCE, 'reddit'),
      convert(SOURCE, 'reddit')
    );
    const { toChat } = await load('chat.mjs');
    for (const app of ['discord', 'slack', 'whatsapp', 'telegram', 'jira'])
      assert.equal(toChat(SOURCE, app), convert(SOURCE, app), app);
    assert.deepEqual((await load('parse.mjs')).parse(SOURCE), parse(SOURCE));
    assert.throws(() => toChat('x', 'pdf'), { code: 'UNKNOWN_FORMAT' });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
