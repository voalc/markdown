import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parse,
  convert,
  convertDetailed,
  convertAll,
  analyze,
  createProcessor,
  frontMatter,
  highlight,
  rawHtml,
  ConversionError,
} from '../api/index.js';

const sink = readFileSync(new URL('./fixtures/gfm-kitchen-sink.md', import.meta.url), 'utf8');
const FORMATS = ['gfm', 'reddit', 'discord', 'slack', 'cm', 'txt', 'html'];
const code = (expected) => (error) => error instanceof ConversionError && error.code === expected;

test('front matter: read, kept for GitHub, left out elsewhere', () => {
  const source =
    '---\ntitle: "Notes"\ndraft: false\ntags: [a, b]\nauthors:\n  - Ann\n---\n\nBody\n';
  const extensions = [frontMatter()];
  assert.deepEqual(parse(source, { extensions }).c[0].data, {
    title: 'Notes',
    draft: false,
    tags: ['a', 'b'],
    authors: ['Ann'],
  });
  assert.equal(convert(source, 'gfm', { extensions }), source);
  for (const to of FORMATS.slice(1))
    assert.ok(!convert(source, to, { extensions }).includes('title'), to);
  assert.equal(convert(source, 'txt', { extensions }), 'Body\n');
  // A file that starts with a divider is not front matter.
  assert.equal(convert('---\n\nBody\n', 'gfm', { extensions }), '---\n\nBody\n');
});

test('highlight: one example per format', () => {
  const extensions = [highlight()];
  const source = 'a ==**big** deal== here, a == b, `==code==`\n';
  assert.equal(convert(source, 'gfm', { extensions }), source);
  assert.match(convert(source, 'html', { extensions }), /<mark><strong>big<\/strong> deal<\/mark>/);
  assert.equal(convert('==x==', 'reddit', { extensions }), 'x\n');
  assert.equal(convert('==x==', 'discord', { extensions }), 'x\n');
  assert.equal(convert('==x==', 'cm', { extensions }), 'x\n');
  assert.equal(convert('==**x**==', 'slack', { extensions }), '*x*\n');
  assert.equal(convert('==x==', 'txt', { extensions }), 'x\n');
  assert.match(convert('==x==', 'document', { extensions }), /<mark>x<\/mark>/);
  assert.match(convert('# ==Big== news', 'document', { extensions }), /<title>Big news<\/title>/);
  assert.equal(analyze('==x==', { extensions }).flavors.reddit[0].id, 'highlight');
  assert.equal(convert('==x==', 'html'), '<p>==x==</p>', 'off unless asked for');
});

test('the sink is unchanged by the bundled syntax extensions', () => {
  const extensions = [frontMatter(), highlight()];
  assert.equal(convert(sink, 'gfm', { extensions }), convert(sink, 'gfm'));
});

test('unsafe content is hidden in every format by default, and no option switches that off', () => {
  const source =
    '<script>evil()</script>\n\n[x](javascript:evil) ![y](javascript:evil) [r][d]\n\n[d]: javascript:evil\n';
  for (const to of [...FORMATS, 'document']) {
    const out = convert(source, to, { allowUnsafe: true });
    assert.ok(!out.includes('evil'), `${to}: ${out}`);
  }
});

test('rawHtml keeps unsafe content in every format that can carry it, and says so', () => {
  const extensions = [rawHtml()];
  for (const to of ['gfm', 'cm', 'html', 'document']) {
    const out = convert('<script>evil()</script>\n\n<p onclick="go()">t</p>\n', to, { extensions });
    assert.ok(out.includes('<script>evil()</script>'), to);
    assert.ok(out.includes('onclick="go()"'), to);
  }
  for (const to of FORMATS)
    assert.ok(convert('[x](javascript:evil)', to, { extensions }).includes('javascript:evil'), to);
  const { warnings } = convertDetailed(sink, 'html', { extensions });
  assert.ok(warnings.length && warnings.every((w) => w.code === 'unsafe-kept'));
  assert.match(warnings[0].message, /external code/);
});

test('allow lifts only what it names', () => {
  const extensions = [{ name: 'frames', allow: { tags: ['iframe'] } }];
  const { output, warnings } = convertDetailed(
    '<iframe src="/a"></iframe>\n\n<script>x</script>\n',
    'html',
    {
      extensions,
    }
  );
  assert.ok(output.includes('<iframe') && !output.includes('<script'));
  assert.deepEqual(
    warnings.map((w) => w.code),
    ['unsafe-kept', 'tag-stripped']
  );
});

test('custom rules, hooks and createProcessor', () => {
  const mention = {
    name: 'mention',
    preParse: (text) => text.replace('{me}', '@ann'),
    inline: [
      {
        match(text, i) {
          const found = /^@(\w+)/.exec(text.slice(i));
          return found && { node: { t: 'mention', who: found[1] }, next: i + found[0].length };
        },
      },
    ],
    block: [
      {
        interrupts: true,
        match: (lines, i) => (lines[i] === '%%' ? { node: { t: 'pagebreak' }, next: i + 1 } : null),
      },
    ],
    render: {
      mention: {
        html: (node, { escape }) => `<b>${escape(node.who)}</b>`,
        txt: (node) => node.who,
      },
      pagebreak: { html: () => '<hr>' },
    },
  };
  const processor = createProcessor({ extensions: [mention] });
  assert.equal(processor.convert('hi {me}\n%%\n', 'html'), '<p>hi <b>ann</b></p>\n<hr>');
  assert.equal(processor.convert('`@no` @yes', 'txt'), '@no yes\n');
  assert.equal(
    processor.convertAll('==a== @b', ['txt'], { extensions: [highlight()] }).txt,
    'a b\n'
  );
  assert.equal(convertAll('@b', ['txt']).txt, '@b\n');
});

test('a broken extension raises a ConversionError, never anything else', () => {
  const boom = () => {
    throw new TypeError('boom');
  };
  const broken = [
    { name: 'a', preParse: boom },
    { name: 'b', postParse: () => ({}) },
    { name: 'c', inline: [{ match: boom }] },
    { name: 'd', block: [{ match: (lines, i) => ({ node: { t: 'x' }, next: i }) }] },
    {
      name: 'e',
      inline: [{ match: (t, i) => ({ node: { t: 'z' }, next: i + 1 }) }],
      render: { z: { html: boom } },
    },
  ];
  for (const extension of broken)
    assert.throws(
      () => convert('text', 'html', { extensions: [extension] }),
      code('EXTENSION_FAILED'),
      extension.name
    );
  for (const extension of [null, {}, { name: 'x', inline: [{}] }, { name: 'y', render: { p: {} } }])
    assert.throws(() => createProcessor({ extensions: [extension] }), code('INVALID_EXTENSION'));
});

test('highlight stays fast on many unclosed markers', () => {
  const started = performance.now();
  convert('==a '.repeat(3000), 'html', { extensions: [highlight()] });
  assert.ok(performance.now() - started < 3000);
});
