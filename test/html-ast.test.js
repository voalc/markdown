import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';
import { toMd } from '../src/js/compilers/markdown.js';
import { toPlain } from '../src/js/compilers/plain.js';
import { toSlack } from '../src/js/compilers/slack.js';
import { blocksToHtml } from '../src/js/compilers/html.js';
import { collectWarnings } from '../src/js/compilers/warnings.js';
import { convert, convertDetailed, convertAll, analyze } from '../api/index.js';

const blocks = (source) => parse(source).c;
const gfm = (source, options = {}) => toMd(parse(source), 'gfm', options);
const html = (source, options = {}) => blocksToHtml(parse(source), options);

// ---------- the tree ----------

test('parse() returns a doc node, and lists keep their marker', () => {
  const doc = parse('* a\n* b');
  assert.equal(doc.t, 'doc');
  assert.equal(doc.c[0].t, 'list');
  assert.equal(doc.c[0].m, '*');
  assert.deepEqual(
    doc.c[0].c.map((item) => item.t),
    ['item', 'item']
  );
});

test('an element keeps its attributes in order, with values, quotes and valueless flags', () => {
  const [p] = blocks('x <input type="text" required data-x=\'1\' min=3> y');
  const input = p.c.find((n) => n.t === 'el');
  assert.equal(input.n, 'input');
  assert.equal(input.v, 1, 'a void tag');
  assert.deepEqual(
    input.a.map(({ n, v, q }) => [n, v, q]),
    [
      ['type', 'text', '"'],
      ['required', null, ''],
      ['data-x', '1', "'"],
      ['min', '3', ''],
    ]
  );
  assert.equal(input.o, '<input type="text" required data-x=\'1\' min=3>');
});

test('unknown tags are treated like known ones, and a tag spans lines', () => {
  const [p] = blocks('<custom-tag\n   a="1"\n   b>hello</custom-tag>');
  assert.equal(p.t, 'p');
  const el = p.c[0];
  assert.equal(el.n, 'custom-tag');
  assert.equal(el.a.length, 2);
  assert.equal(el.c[0].v, 'hello');
  assert.equal(
    gfm('<custom-tag\n   a="1"\n   b>hello</custom-tag>'),
    '<custom-tag\n   a="1"\n   b>hello</custom-tag>\n'
  );
});

test('Markdown inside an inline tag still works, and code is never paired with tags', () => {
  const [p] = blocks('<span>**bold** and `<b>`</span>');
  const span = p.c[0];
  assert.deepEqual(
    span.c.map((n) => n.t),
    ['strong', 'text', 'code']
  );
  assert.equal(span.c[2].v, '<b>');
});

test('unsafe tags and attributes are labelled, never removed from the tree', () => {
  const [, , p] = blocks(
    '<script>alert(1)</script>\n\n<img src="x" onerror="boom()">\n\n<a href="javascript:x">y</a>'
  );
  assert.equal(p.c[0].a[0].u, 'unsafe-url');
  const [script, img] = parse('<script>alert(1)</script>\n\n<img src="x" onerror="boom()">').c;
  assert.equal(script.c[0].unsafe, 1);
  assert.equal(script.c[0].c[0].v, 'alert(1)', 'the script text is still in the AST');
  assert.equal(img.c[0].a[1].u, 'event-handler');
  assert.equal(img.c[0].a[1].v, 'boom()', 'and so is the handler');
});

test('a multi-line comment swallows its lines, so a list-like line inside is not a list', () => {
  const source = 'a\n\n<!--\n    1. TEXT FORMATTING\n    - item\n-->\n\nb';
  const doc = parse(source);
  assert.deepEqual(
    doc.c.map((n) => n.t),
    ['p', 'htmlblock', 'p']
  );
  assert.equal(doc.c[1].raw, '<!--\n    1. TEXT FORMATTING\n    - item\n-->');
  const once = toMd(doc, 'gfm', {});
  assert.equal(once, source + '\n');
  assert.equal(toMd(parse(once), 'gfm', {}), once, 'a fixed point');
});

test('HTML blocks: a wrapper, Markdown after a blank line, and a table', () => {
  const doc = parse(
    '<div class="x">\n\n**md**\n\n</div>\n\n<table>\n<tr><td>1</td></tr>\n</table>'
  );
  assert.deepEqual(
    doc.c.map((n) => n.t),
    ['htmlblock', 'p', 'htmlblock', 'htmlblock']
  );
  assert.equal(doc.c[1].c[0].t, 'strong');
});

test('<details> keeps open and any other attribute', () => {
  const source = '<details open class="a">\n  <summary>S</summary>\n\n  body\n\n</details>';
  const node = parse(source).c[0];
  assert.equal(node.t, 'details');
  assert.deepEqual(
    node.a.map((a) => a.n),
    ['open', 'class']
  );
  assert.equal(gfm(source), source + '\n');
  assert.match(
    html(source),
    /<details open class="a"><summary>S<\/summary><p>body<\/p><\/details>/
  );
});

test('an email in angle brackets is an autolink, not a tag called "developer"', () => {
  const [p] = blocks('<developer@example.com>');
  assert.deepEqual(p.c, [{ t: 'auto', kind: 'email', url: 'developer@example.com', angle: true }]);
  assert.equal(
    html('<developer@example.com>'),
    '<p><a href="mailto:developer@example.com">developer@example.com</a></p>'
  );
  assert.equal(gfm('<developer@example.com>'), '<developer@example.com>\n');
  assert.equal(toPlain(parse('<developer@example.com>')), 'developer@example.com\n');
  assert.match(
    toSlack(parse('<developer@example.com>')),
    /<mailto:developer@example\.com\|developer@example\.com>/
  );
});

test('reference links and images resolve, and GFM writes them back as written', () => {
  const source =
    'See [the docs][docs], [docs][] and ![logo][docs].\n\n[docs]: https://example.com/docs "Documentation"';
  const [p] = blocks(source);
  const link = p.c.find((n) => n.t === 'link');
  assert.equal(link.url, 'https://example.com/docs');
  assert.equal(link.title, 'Documentation');
  assert.equal(gfm(source), source + '\n');
  assert.match(
    toMd(parse(source), 'reddit', {}),
    /\[the docs\]\(https:\/\/example\.com\/docs "Documentation"\)/
  );
  assert.equal(
    toMd(parse(source), 'reddit', {}).includes('[docs]:'),
    false,
    'no definition line outside GFM'
  );
  assert.match(
    html(source),
    /<a href="https:\/\/example\.com\/docs" title="Documentation">the docs<\/a>/
  );
  assert.equal(blocks('[nothing][missing]')[0].c[0].t, 'text', 'an undefined reference stays text');
});

// ---------- fidelity: GFM -> AST -> GFM ----------

test('GFM writes back what was written', () => {
  for (const source of [
    '__bold__ and _italic_ and ***both***',
    '* a\n* b\n\n+ c\n+ d',
    '1) one\n2) two',
    '***\n\n___\n\n- - -\n\n* * *',
    '| a | b |\n|:--|--:|\n| 1 | 2 |',
    '<https://example.com> and https://example.com',
    '&copy; &amp; &lt; &quot; &#39; &hearts;',
    '#\n\ntext',
    '~~~js\nlet a\n~~~',
    '    indented\n\ntext',
    'one\n- two',
    '> quote\n> > nested\n>\n> after',
    'a\n\n\n\nb',
  ]) {
    assert.equal(gfm(source), source + '\n', JSON.stringify(source));
  }
});

test('the documented normalizations are the only ones, and each is a fixed point', () => {
  // docs/ast.md lists these; anything else changing would be a fidelity bug.
  const normalized = [
    ['Title\n=====', '# Title\n'], // underlined headings become "#" headings
    ['1. a\n1. b\n1. c', '1. a\n2. b\n3. c\n'], // list numbers count up
    ['- [X] done', '- [x] done\n'], // task boxes are lower case
    ['a\\\nb', 'a  \nb\n'], // a backslash line break becomes two spaces
  ];
  for (const [source, expected] of normalized) {
    const once = gfm(source);
    assert.equal(once, expected, JSON.stringify(source));
    assert.equal(gfm(once), once, 'idempotent: ' + JSON.stringify(source));
  }
});

// ---------- the HTML output ----------

test('HTML output draws a wide set of tags and attributes from the tree', () => {
  const out = html(
    '<div id="a" class="b c" style="color:red" data-x="1" aria-label="L" hidden>\n\n' +
      'x <span lang="en" title="t">y</span> <abbr title="A">B</abbr> <time datetime="2026-12-20">d</time> <q cite="https://x.y">q</q>\n\n</div>\n\n' +
      '<form action="/s" method="post"><label for="u">U</label><input type="text" id="u" required minlength="3"><textarea rows="4"></textarea><button type="submit">Go</button></form>\n\n' +
      '<picture><source media="(prefers-color-scheme: dark)" srcset="a.png"><img src="b.png" alt="B" width="10" loading="lazy"></picture>\n\n' +
      '<video controls poster="p.png"><source src="v.mp4" type="video/mp4"></video>\n\n' +
      '<table align="center"><caption>C</caption><tr><td colspan="2" align="right">1</td></tr></table>'
  );
  for (const piece of [
    '<div id="a" class="b c" style="color:red" data-x="1" aria-label="L" hidden>',
    '<span lang="en" title="t">y</span>',
    '<abbr title="A">B</abbr>',
    '<time datetime="2026-12-20">d</time>',
    '<q cite="https://x.y">q</q>',
    '<form action="/s" method="post">',
    '<input type="text" id="u" required minlength="3">',
    '<textarea rows="4"></textarea>',
    '<source media="(prefers-color-scheme: dark)" srcset="a.png">',
    '<img src="b.png" alt="B" width="10" loading="lazy">',
    '<video controls poster="p.png">',
    '<caption>C</caption>',
    '<td colspan="2" align="right">1</td>',
  ]) {
    assert.ok(out.includes(piece), `missing ${piece} in:\n${out}`);
  }
});

test('HTML output hides unsafe tags, their code, and unsafe attributes', () => {
  const out = html(
    '<script>alert(1)</script>\n\n<style>body{display:none}</style>\n\n<iframe src="https://x.y">fallback</iframe>\n\n' +
      '<img src="x" onerror="alert(1)">\n\n<a href="javascript:alert(1)" onclick="y()" target="_blank">link</a>\n\n' +
      '<div onmouseover="z()" class="ok">text</div>\n\n[md](javascript:alert(1))'
  );
  assert.ok(
    !/<script|<style|<iframe|onerror|onclick|onmouseover|javascript:|alert|display:none/i.test(out),
    out
  );
  assert.ok(out.includes('fallback'), 'the text of a non-code unsafe tag stays');
  assert.ok(
    out.includes('<img src="x">') && out.includes('target="_blank"') && out.includes('class="ok"')
  );
});

test('HTML output is balanced even when tags are opened and closed in different blocks', () => {
  assert.equal(html('<div>\n\ntext\n\n</div>'), '<div>\n<p>text</p>\n</div>');
  assert.equal(html('<div>\n\nnever closed'), '<div>\n<p>never closed</p></div>');
  assert.equal(html('</div>\n\nstray close'), '<p>stray close</p>');
  assert.equal(html('a <i>open'), '<p>a <i>open</i></p>', 'an open tag ends with its paragraph');
});

test('data-line goes on the top-level elements of an HTML block', () => {
  assert.match(
    html('text\n\n<div class="x">\nhi\n</div>', { lines: true }),
    /<div data-line="2" class="x">/
  );
});

test('text from HTML source keeps its entities, and a stray < or & is escaped', () => {
  assert.equal(html('<p>&copy; a < b & c</p>'), '<p>&copy; a &lt; b &amp; c</p>');
});

test('the allowUnsafe option keeps what is labelled unsafe (only an extension may set it)', () => {
  const source = '<script>x()</script>\n\n<b onclick="y()">z</b>';
  assert.equal(gfm(source, { allowUnsafe: true }), source + '\n');
  assert.equal(
    html(source, { allowUnsafe: true }),
    '<script>x()</script>\n<p><b onclick="y()">z</b></p>'
  );
  assert.ok(!gfm(source).includes('script'));
});

test('Reddit, Discord, Slack and plain text drop the tags and keep the words', () => {
  const source =
    'A <b class="x">bold</b> word<br>next\n\n<div>\n<p>Block text</p>\n</div>\n\n<!-- hidden -->';
  for (const dialect of ['reddit', 'discord']) {
    const out = toMd(parse(source), dialect, {});
    assert.ok(out.includes('A bold wordnext') && out.includes('Block text'), dialect + ': ' + out);
    assert.ok(!out.includes('<') && !out.includes('hidden'), dialect);
  }
  assert.ok(toPlain(parse(source)).includes('Block text') && !toPlain(parse(source)).includes('<'));
  assert.ok(
    toSlack(parse(source)).includes('Block text') && !toSlack(parse(source)).includes('<b')
  );
});

// ---------- warnings ----------

test('warnings name the tag, the attribute and the line', () => {
  const source = 'ok\n\n<script>a()</script>\n\n<img src="x" onerror="b()">\n\n[x](javascript:c())';
  assert.deepEqual(
    collectWarnings(parse(source)).map(({ code, tag, attr, line }) => ({ code, tag, attr, line })),
    [
      { code: 'tag-stripped', tag: 'script', attr: undefined, line: 2 },
      { code: 'attr-stripped', tag: 'img', attr: 'onerror', line: 4 },
      { code: 'attr-stripped', tag: 'a', attr: 'href', line: 6 },
    ]
  );
  assert.ok(collectWarnings(parse(source)).every((w) => w.message.length > 20));
  assert.deepEqual(collectWarnings(parse('<div class="fine" style="color:red">x</div>')), []);
});

test('the library reports warnings through onWarning, convertDetailed and analyze', () => {
  const source = '<b onclick="x()">a</b> <iframe src="https://x.y"></iframe>';
  const seen = [];
  assert.equal(convert(source, 'gfm', { onWarning: (w) => seen.push(w.code) }), '<b>a</b> \n');
  assert.deepEqual(seen, ['attr-stripped', 'tag-stripped']);
  const detailed = convertDetailed(source, 'html');
  assert.equal(detailed.warnings.length, 2);
  assert.ok(!/onclick|iframe/.test(detailed.output));
  assert.equal(analyze(source).warnings.length, 2);
  assert.ok(analyze(source).flavors.gfm.some((note) => note.id === 'unsafe-attr'));
  const all = [];
  convertAll(source, ['gfm', 'txt'], { onWarning: (w) => all.push(w) });
  assert.equal(all.length, 2, 'once for the document, not once per format');
  assert.deepEqual(convertDetailed('plain', 'gfm').warnings, []);
});

// ---------- speed: hostile input stays linear ----------

test('hostile HTML does not take quadratic time', () => {
  const cases = {
    'unclosed inline tags': '<b>x\n'.repeat(30_000),
    'nested spans on one line': '<span>'.repeat(15_000) + 'x',
    'attribute-less angle brackets': '< '.repeat(40_000),
    'unterminated tags': '<div a="1" b\n'.repeat(15_000),
    'unclosed script tags in one block': '<script>\n'.repeat(15_000),
    'deep nesting of divs': '<div>'.repeat(5_000),
    'many comments': 'a <!-- x --> '.repeat(10_000),
  };
  for (const [name, source] of Object.entries(cases)) {
    const started = performance.now();
    const doc = parse(source);
    toMd(doc, 'gfm', {});
    blocksToHtml(doc, {});
    const took = performance.now() - started;
    assert.ok(took < 2000, `${name} took ${Math.round(took)} ms`);
  }
});
