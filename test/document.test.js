// Standalone HTML pages for export (HTML file and PDF).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';
import { toHtmlDocument, findMermaidCodes } from '../src/js/compilers/document.js';
import { blocksToHtml } from '../src/js/compilers/html.js';
import { THEMES } from '../src/js/compilers/themes.js';

const SOURCE =
  '# My *Title*\n\nHello **world** :tada:\n\n- [x] done\n\n| a | b |\n|---|---|\n| 1 | 2 |\n';

test('a complete, self-contained page: doctype, title from the first heading, styles, content', () => {
  const html = toHtmlDocument(parse(SOURCE));
  assert.match(html, /^<!doctype html>\n<html lang="en">/);
  assert.match(html, /<meta charset="utf-8">/);
  assert.match(html, /<title>My Title<\/title>/);
  assert.match(html, /<style>[\s\S]*<\/style>/);
  assert.match(html, /<h1>My <em>Title<\/em><\/h1>/);
  assert.match(html, /<strong>world<\/strong> 🎉/);
  assert.match(html, /<table>/);
  assert.ok(
    !/<link|<script|src="http|@import|url\(http/.test(html),
    'no outside requests, no script'
  );
});

test('title: an explicit title wins, the default is "Document", and it is escaped', () => {
  assert.match(
    toHtmlDocument(parse(SOURCE), { title: 'Report <1>' }),
    /<title>Report &lt;1&gt;<\/title>/
  );
  assert.match(toHtmlDocument(parse('just text')), /<title>Document<\/title>/);
});

test('every theme gives its own colours and the matching colour scheme', () => {
  const pages = new Map();
  for (const theme of THEMES) {
    const html = toHtmlDocument(parse(SOURCE), { theme: theme.id });
    assert.ok(html.includes(`--bg:${theme.colors.bg}`), theme.id);
    assert.ok(html.includes(`--text:${theme.colors.text}`), theme.id);
    assert.ok(html.includes(`color-scheme:${theme.dark ? 'dark' : 'light'}`), theme.id);
    assert.ok(
      html.includes(`font-size:${theme.size}`) || html.includes(`${theme.size}/1.65`),
      theme.id
    );
    pages.set(theme.id, html);
  }
  assert.equal(new Set(pages.values()).size, THEMES.length, 'all pages differ');
});

test('an unknown theme falls back to the default instead of failing', () => {
  assert.equal(toHtmlDocument(parse(SOURCE), { theme: 'nope' }), toHtmlDocument(parse(SOURCE)));
});

test('heading rules follow the theme setting', () => {
  const rule = 'h1,h2{padding-bottom:.3em;border-bottom:1px solid var(--border)}';
  assert.ok(toHtmlDocument(parse(SOURCE), { theme: 'github' }).includes(rule));
  assert.ok(!toHtmlDocument(parse(SOURCE), { theme: 'paper' }).includes(rule));
});

test('the page has print rules: margins, exact colours, no breaks inside code or tables rows', () => {
  const html = toHtmlDocument(parse(SOURCE), { theme: 'midnight' });
  assert.match(html, /@page\{margin:18mm 16mm;background:#0b1020\}/); // margins match the page
  assert.match(html, /@media print\{/);
  assert.match(html, /print-color-adjust:exact/); // dark pages stay dark on paper
  assert.match(html, /pre,blockquote,\.alert,\.mmd,img,details,tr\{break-inside:avoid\}/);
});

test('spoilers: clickable on the web page, shown in print; the script only exists when needed', () => {
  const ast = parse('a >!secret!< b');
  const web = toHtmlDocument(ast);
  assert.match(web, /<span class="spoiler">secret<\/span>/);
  assert.match(web, /<script>[^<]*toggle\('on'\)[^<]*<\/script>/);
  assert.ok(!toHtmlDocument(parse('no spoilers or folds')).includes('<script'));
  const print = toHtmlDocument(ast, { forPrint: true });
  assert.ok(!print.includes('<script'));
  assert.match(print, /\.spoiler\{background:var\(--code\);color:inherit\}/);
});

test('print: folded sections are opened so their text reaches the PDF', () => {
  const ast = parse('<details>\n<summary>More</summary>\n\nhidden text\n\n</details>');
  const web = toHtmlDocument(ast);
  assert.ok(web.includes('<details>'));
  // Pressing Ctrl+P on the downloaded file opens the folds through a small script...
  assert.match(web, /addEventListener\('beforeprint'/);
  assert.match(web, /addEventListener\('afterprint'/);
  // ...and the PDF copy has them open already and needs no script.
  const print = toHtmlDocument(ast, { forPrint: true });
  assert.ok(print.includes('<details open>'));
  assert.ok(!print.includes('<script'));
});

test('typed HTML cannot add scripts or break out of the page', () => {
  const html = toHtmlDocument(
    parse(
      '<script>alert(1)</script>\n\n[x](javascript:alert(1)) </article><img src=x onerror=alert(1)>'
    )
  );
  assert.ok(!/<script/i.test(html));
  assert.ok(!html.includes('onerror'));
  assert.match(html, /href="#"/);
  assert.equal(html.match(/<\/article>/g).length, 1);
});

test('Mermaid: findMermaidCodes looks inside quotes, lists, alerts and folded sections', () => {
  const src = [
    '```mermaid\nA-->B\n```',
    '> ```mermaid\n> C-->D\n> ```',
    '- item\n\n  ```mermaid\n  E-->F\n  ```',
    '```js\nnot a diagram\n```',
    '```mermaid\nA-->B\n```',
  ].join('\n\n');
  assert.deepEqual(findMermaidCodes(parse(src)).sort(), ['A-->B', 'C-->D', 'E-->F']);
});

test('Mermaid: drawn diagrams are embedded as SVG, undrawn ones stay readable code', () => {
  const ast = parse('```mermaid\nA-->B\n```\n\n```mermaid\nC-->D\n```');
  const html = toHtmlDocument(ast, { diagrams: new Map([['A-->B', '<svg id="d1"></svg>']]) });
  assert.ok(html.includes('<div class="mmd"><svg id="d1"></svg></div>'));
  assert.match(html, /<pre><code class="language-mermaid">C--&gt;D<\/code><\/pre>/);
  assert.ok(!html.includes('data-code'), 'no placeholder that needs the script');
});

test('alerts use the theme colours; the preview and copied HTML keep the standard ones', () => {
  const ast = parse('> [!WARNING]\n> careful');
  assert.ok(
    toHtmlDocument(ast, { theme: 'github-dark' }).includes('border-left:4px solid #d29922')
  );
  assert.ok(toHtmlDocument(ast, { theme: 'github' }).includes('border-left:4px solid #8a5a00'));
  assert.ok(blocksToHtml(ast, {}).includes('border-left:4px solid #9a6700'));
  assert.ok(blocksToHtml(ast, { inline: true }).includes('border-left:4px solid #9a6700'));
});
