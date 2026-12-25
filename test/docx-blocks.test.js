import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';
import { compileExtensions, parseWith } from '../src/js/extensions/host.js';
import { frontMatter } from '../src/js/extensions/front-matter.js';
import { toDocx } from '../src/js/compilers/docx/docx.js';
import { docxLook } from '../src/js/compilers/docx/styles.js';
import { openDocx, all, val, textOf } from './docx-helpers.js';

const open = (source, options) => openDocx(toDocx(parse(source), options));
const paragraphs = (source) => all(open(source).body, 'w:p');
/** [style, text] of every paragraph that is not a spacer. */
const outline = (source) =>
  paragraphs(source)
    .map((p) => [val(p, 'w:pStyle') ?? '', textOf(p)])
    .filter(([style]) => style !== 'Spacer');

/** A cell must end with a paragraph, and two tables must never touch. */
function assertBoxesAreSound(body) {
  for (const cell of all(body, 'w:tc')) assert.equal(cell.lastElementChild.tagName, 'w:p');
  for (const table of all(body, 'w:tbl'))
    assert.notEqual(table.nextElementSibling?.tagName, 'w:tbl');
}

test('headings use the built-in styles with outline levels', () => {
  const source = [1, 2, 3, 4, 5, 6].map((n) => `${'#'.repeat(n)} H${n}`).join('\n');
  assert.deepEqual(
    outline(source),
    [1, 2, 3, 4, 5, 6].map((n) => [`Heading${n}`, `H${n}`])
  );
  const styles = open(source).parts.get('word/styles.xml');
  assert.deepEqual(
    all(styles, 'w:outlineLvl').map((el) => el.getAttribute('w:val')),
    ['0', '1', '2', '3', '4', '5']
  );
});

test('a rule is a paragraph border', () => {
  const rules = paragraphs('a\n\n---\n\n---').filter((p) => all(p, 'w:pBdr').length);
  assert.equal(rules.length, 2);
  assert.equal(all(rules[0], 'w:between').length, 1); // two rules stay two lines
});

test('code blocks keep every line and its spacing', () => {
  const body = open('```js\nif (a) {\n\n    b();\t// <x>\n}\n```').body;
  assert.equal(all(body, 'w:tbl').length, 1);
  assert.deepEqual(all(body, 'w:tc')[0] && all(all(body, 'w:tc')[0], 'w:p').map(textOf), [
    'if (a) {',
    '',
    '    b();\t// <x>',
    '}',
  ]);
  assertBoxesAreSound(body);
});

test('quotes nest, and adjacent boxes stay apart', () => {
  const body = open('> a\n> > b\n> > > c\n\n```\nx\n```\n```\ny\n```').body;
  assert.equal(all(body, 'w:tbl').length, 5);
  assertBoxesAreSound(body);
});

test('very deep nesting stops framing but keeps the words', () => {
  const body = open('>'.repeat(60) + ' deep').body;
  assert.ok(all(body, 'w:tbl').length < 30);
  assert.match(textOf(body), /deep/);
});

test('each alert has a label, its colour and a shaded box', () => {
  const look = docxLook();
  for (const kind of ['note', 'tip', 'important', 'warning', 'caution']) {
    const body = open(`> [!${kind.toUpperCase()}]\n> words`).body;
    const label = all(body, 'w:p')[0];
    assert.equal(textOf(label).toLowerCase(), kind);
    assert.equal(val(label, 'w:color'), look.alerts[kind]);
    assert.equal(
      all(all(body, 'w:tcBorders')[0], 'w:left')[0].getAttribute('w:color'),
      look.alerts[kind]
    );
    assert.equal(all(body, 'w:shd')[0].getAttribute('w:fill'), look.colors.code);
  }
});

test('details is open, with its summary first', () => {
  const body = open('<details>\n<summary>More</summary>\n\nhidden **text**\n</details>').body;
  assert.equal(textOf(all(body, 'w:p')[0]), 'More');
  assert.match(textOf(body), /hidden text/);
});

const numbering = (p) => (all(p, 'w:numPr').length ? [val(p, 'w:numId'), val(p, 'w:ilvl')] : null);

test('nested lists use levels, and every list counts for itself', () => {
  const { body, parts } = open('- a\n  1. b\n     - c\n\ntext\n\n3. d\n4. e');
  assert.deepEqual(all(body, 'w:p').map(numbering), [
    ['1', '0'],
    ['2', '1'],
    ['3', '2'],
    null,
    ['4', '0'],
    ['4', '0'],
  ]);
  const starts = all(parts.get('word/numbering.xml'), 'w:startOverride');
  assert.deepEqual(
    starts.map((el) => el.getAttribute('w:val')),
    ['1', '3']
  );
});

test('levels past the ninth stay at the ninth', () => {
  const source = Array.from({ length: 12 }, (_, i) => `${'  '.repeat(i)}- x`).join('\n');
  assert.equal(Math.max(...paragraphs(source).map((p) => Number(val(p, 'w:ilvl')))), 8);
});

test('task items show a box instead of a bullet, and numbering counts them', () => {
  const { body, parts } = open('1. a\n2. [x] done\n3. [ ] todo\n4. d');
  const items = all(body, 'w:p');
  assert.deepEqual(items.map(textOf), ['a', '☑\tdone', '☐\ttodo', 'd']);
  assert.deepEqual(items.map(numbering), [['1', '0'], null, null, ['2', '0']]);
  const starts = all(parts.get('word/numbering.xml'), 'w:startOverride');
  assert.equal(starts[1].getAttribute('w:val'), '4');
});

test('a list item holds several blocks under one marker', () => {
  const { body } = open('- first\n\n  second\n\n  > quoted\n\n- ```\n  code\n  ```\n-');
  const marked = all(body, 'w:p').filter(numbering);
  assert.deepEqual(marked.map(textOf), ['first', '', '']);
  assert.equal(all(body, 'w:tblInd')[0].getAttribute('w:w'), '720');
  assertBoxesAreSound(body);
});

test('HTML blocks become headings, lists, quotes and code', () => {
  const source =
    '<h2>Title</h2>\n<ul>\n<li>one</li>\n<li><input type="checkbox" checked> two</li>\n</ul>\n' +
    '<blockquote>said</blockquote>\n<pre>\n  kept   spaces\n</pre>';
  assert.deepEqual(outline(source), [
    ['Heading2', 'Title'],
    ['ListParagraph', 'one'],
    ['ListParagraph', '☑\ttwo'],
    ['Quote', 'said'],
    ['CodeBlock', '  kept   spaces'],
  ]);
});

test('an HTML table keeps its words until tables are drawn', () => {
  const source = '<table>\n<tr><th>a</th><th>b</th></tr>\n<tr><td>c</td><td>d</td></tr>\n</table>';
  assert.deepEqual(paragraphs(source).map(textOf), ['a\tb', 'c\td']);
  assert.equal(textOf(open('<td>lone</td>').body), 'lone');
});

test('a Markdown table keeps its words until tables are drawn', () => {
  assert.deepEqual(paragraphs('| a | b |\n|---|---|\n| c | d |').map(textOf), ['a\tb', 'c\td']);
});

test('align="center" reaches Markdown between the opening and closing tag', () => {
  const source = '<div align="center">\n\n# Title\n\ntext\n\n</div>\n\nafter';
  assert.deepEqual(
    paragraphs(source).map((p) => val(p, 'w:jc')),
    ['center', 'center', undefined]
  );
});

test('front matter and link definitions draw nothing', () => {
  const host = compileExtensions([frontMatter()]);
  const ast = parseWith(host, '---\ntitle: x\n---\n\nbody\n\n[a]: https://x.test', parse);
  assert.equal(textOf(openDocx(toDocx(ast)).body), 'body');
});

test('Mermaid stays code unless a PNG is given, as a map or in order', () => {
  const source = '```mermaid\ngraph TD;A-->B\n```';
  assert.equal(open(source).files.has('word/media/image1.png'), false);
  const data = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const picture = { data, width: 2000, height: 1000 };
  for (const mermaidImages of [new Map([['graph TD;A-->B', picture]]), [picture]]) {
    const { body, files } = open(source, { mermaidImages });
    assert.ok(files.has('word/media/image1.png'));
    const size = all(body, 'wp:extent')[0];
    assert.equal(Number(size.getAttribute('cx')), 9026 * 635); // scaled to the text width
    assert.equal(Number(size.getAttribute('cy')), (9026 * 635) / 2);
  }
  const bad = { data: new Uint8Array([1, 2, 3]), width: 10, height: 10 };
  assert.equal(all(open(source, { mermaidImages: [bad] }).body, 'w:tbl').length, 1);
});

test('dark themes are written with the light GitHub colours', () => {
  assert.deepEqual(
    toDocx(parse('# a'), { theme: 'midnight' }),
    toDocx(parse('# a'), { theme: 'github' })
  );
});

test('an empty document is still a document, and settings name a compatibility mode', () => {
  const { body, parts } = open('');
  assert.equal(all(body, 'w:p').length, 1);
  assert.equal(val(parts.get('word/settings.xml'), 'w:compatSetting'), '15');
});
