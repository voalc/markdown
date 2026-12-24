import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { escapeXml, textElement } from '../src/js/compilers/docx/xml.js';
import { REL, createRelationships } from '../src/js/compilers/docx/relationships.js';
import { buildPackage } from '../src/js/compilers/docx/package.js';
import { unzip } from './docx-helpers.js';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const styles = `<w:styles xmlns:w="${W}"/>`;
const { DOMParser } = new JSDOM('').window;

/** Every XML part must parse, or Word refuses the file. */
function assertWellFormed(files) {
  for (const [name, file] of files) {
    if (!/\.(xml|rels)$/.test(name)) continue;
    const doc = new DOMParser().parseFromString(file.text(), 'application/xml');
    assert.equal(doc.getElementsByTagName('parsererror').length, 0, name);
  }
}

test('escapeXml escapes markup and drops characters XML cannot hold', () => {
  assert.equal(escapeXml('<a b="&">'), '&lt;a b=&quot;&amp;&quot;&gt;');
  assert.equal(escapeXml('a\u0000b\u000Bc\uD800d😀\te'), 'abcd😀\te');
  assert.equal(textElement(' x '), '<w:t xml:space="preserve"> x </w:t>');
});

test('relationships reuse ids and make external targets valid URIs', () => {
  const rels = createRelationships();
  const link = 'https://x.test/a b?q=%20&r=100%';
  const id = rels.add(REL.hyperlink, link, { external: true });
  assert.equal(rels.add(REL.hyperlink, link, { external: true }), id);
  assert.equal(rels.size(), 1);
  assert.match(rels.toXml(), /Target="https:\/\/x.test\/a%20b\?q=%20&amp;r=100%25"/);
  assert.match(rels.toXml(), /TargetMode="External"/);
});

test('a minimal package holds only the parts it needs', () => {
  const files = unzip(buildPackage({ body: '<w:p/>', styles, title: 'A <title>' }));
  assert.deepEqual(
    [...files.keys()],
    [
      '[Content_Types].xml',
      '_rels/.rels',
      'docProps/core.xml',
      'word/document.xml',
      'word/_rels/document.xml.rels',
      'word/styles.xml',
    ]
  );
  assert.doesNotMatch(files.get('[Content_Types].xml').text(), /numbering|footnotes|image\//);
  assert.match(files.get('docProps/core.xml').text(), /A &lt;title&gt;/);
  assertWellFormed(files);
});

test('optional parts and pictures are declared and related', () => {
  const relationships = createRelationships();
  relationships.add(REL.image, 'media/image1.png');
  const footnoteRelationships = createRelationships();
  footnoteRelationships.add(REL.hyperlink, 'https://x.test/', { external: true });
  const files = unzip(
    buildPackage({
      body: '<w:p/>',
      styles,
      numbering: `<w:numbering xmlns:w="${W}"/>`,
      footnotes: `<w:footnotes xmlns:w="${W}"/>`,
      relationships,
      footnoteRelationships,
      media: [{ name: 'image1.png', data: new Uint8Array([1]) }],
    })
  );
  const types = files.get('[Content_Types].xml').text();
  assert.match(types, /Extension="png" ContentType="image\/png"/);
  assert.match(types, /\/word\/numbering\.xml/);
  assert.match(types, /\/word\/footnotes\.xml/);
  const rels = files.get('word/_rels/document.xml.rels').text();
  for (const target of ['media/image1.png', 'styles.xml', 'numbering.xml', 'footnotes.xml'])
    assert.ok(rels.includes(`Target="${target}"`), target);
  assert.ok(files.has('word/_rels/footnotes.xml.rels'));
  assert.ok(files.has('word/media/image1.png'));
  assertWellFormed(files);
});

test('an unknown picture type is refused', () => {
  const media = [{ name: 'image1.exe', data: new Uint8Array() }];
  assert.throws(() => buildPackage({ body: '', styles, media }), /unsupported picture/);
});
