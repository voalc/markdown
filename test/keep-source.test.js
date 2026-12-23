import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const { window } = new JSDOM('<!doctype html><body>');
globalThis.DOMParser = window.DOMParser;
const { htmlToMd } = await import('../src/js/importers/html-to-md.js');
const { splitSource, rebuildSource } = await import('../src/js/importers/keep-source.js');
const { matchPairs, merge3 } = await import('../src/js/utils/diff.js');

/** Draw `markdown` as the editor does, change the DOM, and read the Markdown back. */
function edit(markdown, change) {
  const { document } = window;
  const root = document.createElement('div');
  const items = (nodes) =>
    [...nodes]
      .filter((node) => node.textContent.trim() || node.nodeType === 1)
      .map((node) => ({ lead: '', html: node.outerHTML ?? node.textContent }));
  const split = splitSource(markdown);
  const groups = split.segments.map((segment) => {
    const holder = document.createElement('template');
    holder.innerHTML = segment.html;
    const added = items(holder.content.childNodes).map((item) => item.html);
    root.append(holder.content);
    return added;
  });
  change?.(root);
  return rebuildSource(split, groups, items(root.childNodes), (html) => htmlToMd(html, true) || '');
}

/** Replace one word in the first text node that holds it, as typing would. */
const retype = (from, to) => (root) => {
  const walker = window.document.createTreeWalker(root, window.NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode())
    if (node.nodeValue.includes(from)) return (node.nodeValue = node.nodeValue.replace(from, to));
  assert.fail(`"${from}" is not in the editor`);
};

const sink = readFileSync(new URL('./fixtures/gfm-kitchen-sink.md', import.meta.url), 'utf8');

test('no edit gives the source back byte for byte', () => {
  assert.equal(edit(sink), sink);
});

test('one edit in the sink changes one line', () => {
  for (const [from, to] of [
    ['Bold using underscores', 'Bold with underscores'],
    ['Alternative bullet', 'Different bullet'],
    ['Engineering', 'Research'],
    ['Copyright:', 'Rights:'],
    ['Event handler test.', 'Handler test.'],
    ['Centered block container', 'Middle block container'],
    ['Simplicity', 'Clarity'],
    ['Expanded Accordion', 'Open Accordion'],
  ]) {
    const out = edit(sink, retype(from, to)).split('\n');
    const before = sink.split('\n');
    assert.equal(out.length, before.length, from);
    const changed = out.filter((line, i) => line !== before[i]);
    assert.equal(changed.length, 1, `${from}: ${changed.join(' / ')}`);
    assert.ok(changed[0].includes(to), changed[0]);
  }
});

test('markers, rules and entities stay as written around an edit', () => {
  const source = '__Bold__ and _it_ &copy; here\n\n* one\n* two\n\n***\n';
  assert.equal(edit(source, retype('Bold', 'Brave')), source.replace('Bold', 'Brave'));
  assert.equal(edit(source, retype('two', 'three')), source.replace('two', 'three'));
});

test('a new list item uses the list bullet', () => {
  const out = edit('* one\n* two\n', (root) =>
    root.querySelector('ul').insertAdjacentHTML('beforeend', '<li>three</li>')
  );
  assert.equal(out, '* one\n* two\n* three\n');
});

test('hidden unsafe source survives edits and deletions', () => {
  const source = 'Intro\n\n<script>alert(1)</script>\n\n<p onclick="x()">Click</p>\n\nEnd\n';
  assert.equal(edit(source, retype('Click', 'Tap')), source.replace('Click', 'Tap'));
  const out = edit(source, (root) =>
    root.querySelectorAll('template').forEach((template) => template.remove())
  );
  assert.equal(out, source);
});

test('adding and removing blocks leaves the others alone', () => {
  const source = '__a__\n\n_b_\n\n__c__\n';
  const added = edit(source, (root) =>
    root.children[1].insertAdjacentHTML('afterend', '<p>new</p>')
  );
  assert.equal(added, '__a__\n\n_b_\n\nnew\n\n__c__\n');
  assert.equal(
    edit(source, (root) => root.children[1].remove()),
    '__a__\n\n__c__\n'
  );
  assert.equal(
    edit(source, (root) => (root.textContent = '')),
    ''
  );
});

test('reference links are not inlined by an edit elsewhere', () => {
  const source = 'See [docs][d] now.\n\nOther\n\n[d]: https://example.com "T"\n';
  assert.equal(edit(source, retype('Other', 'Another')), source.replace('Other', 'Another'));
  assert.equal(edit(source, retype('now', 'today')), source.replace('now', 'today'));
});

test('diff pairs equal items and merge keeps the original spelling', () => {
  assert.deepEqual(matchPairs(['a', 'b', 'c'], ['a', 'x', 'c']), [
    [0, 0],
    [2, 2],
  ]);
  assert.equal(merge3('__a b__', '**a b**', '**a c**'), '__a c__');
});
