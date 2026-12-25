import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';
import { toDocx } from '../src/js/compilers/docx/docx.js';
import { openDocx, all, val, textOf } from './docx-helpers.js';

const open = (source) => openDocx(toDocx(parse(source)));
const targets = (doc) =>
  all(doc.parts.get('word/_rels/document.xml.rels'), 'Relationship')
    .filter((el) => el.getAttribute('TargetMode') === 'External')
    .map((el) => el.getAttribute('Target'));
const links = (doc) => all(doc.body, 'w:hyperlink');

test('links, autolinks and HTML anchors are clickable', () => {
  const doc = open('<me@x.test> r/test <a href="http://y.test/?a=1&amp;b=2">h</a>');
  assert.deepEqual(links(doc).map(textOf), ['me@x.test', 'r/test', 'h']);
  assert.deepEqual(targets(doc), [
    'mailto:me@x.test',
    'https://www.reddit.com/r/test',
    'http://y.test/?a=1&b=2',
  ]);
  const titled = open('[a **b**](<https://x.test/p q> "tip")');
  assert.deepEqual(links(titled).map(textOf), ['a b']);
  assert.equal(links(titled)[0].getAttribute('w:tooltip'), 'tip');
  assert.equal(val(links(titled)[0], 'w:rStyle'), 'Hyperlink');
  assert.deepEqual(targets(titled), ['https://x.test/p%20q']);
});

test('other schemes, relative paths and broken addresses stay plain words', () => {
  const doc = open(
    '[a](javascript:alert(1)) [b](file:///etc/passwd) [c](docs/x.md) [d](//x.test) [e](http://) ' +
      '<a href="vbscript:x">f</a> [g](#nowhere)'
  );
  assert.equal(links(doc).length, 0);
  assert.deepEqual(targets(doc), []);
  assert.equal(textOf(doc.body), 'a b c d e f g');
});

test('#anchors jump to headings, repeated ones and named elements included', () => {
  const doc = open(
    '[one](#my-heading--more) [two](#twice-1) [three](#here) [four](#café)\n\n' +
      '## My Heading & *more*\n\n## Twice\n\n> ## Twice\n\n<a name="here"></a>text\n\n' +
      '<h3 id="caf&#233;">x</h3>'
  );
  const names = all(doc.body, 'w:bookmarkStart').map((el) => el.getAttribute('w:name'));
  const anchors = links(doc).map((el) => el.getAttribute('w:anchor'));
  assert.equal(anchors.length, 4);
  for (const anchor of anchors) assert.ok(names.includes(anchor), anchor);
  assert.equal(new Set(anchors).size, 4);
});

// 3 x 2 pixels; only the header is read.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFN';
const GIF = 'R0lGODlhAwACAAAAACw=';
const JPEG = '/9j/wAAHCAACAAMD';
const extents = (doc) =>
  all(doc.body, 'wp:extent').map((el) => [+el.getAttribute('cx'), +el.getAttribute('cy')]);

test('data: pictures are embedded at their size, once each', () => {
  const png = `data:image/png;base64,${PNG}`;
  const doc = open(
    `![one](${png}) ![again](${png})\n\n![g](data:image/gif;base64,${GIF})\n\n` +
      `<img src="data:image/jpeg;base64,${JPEG}" width="30">`
  );
  assert.deepEqual(
    [...doc.files.keys()].filter((name) => name.startsWith('word/media/')),
    ['word/media/image1.png', 'word/media/image2.gif', 'word/media/image3.jpeg']
  );
  assert.deepEqual(extents(doc), [
    [28575, 19050],
    [28575, 19050],
    [28575, 19050],
    [285750, 190500],
  ]);
  assert.deepEqual(targets(doc), []);
});

test('a picture is scaled to fit its place', () => {
  const doc = open(`<img src="data:image/png;base64,${PNG}" width="5000">`);
  const [[cx, cy]] = extents(doc);
  assert.ok(cx <= 9026 * 635);
  assert.ok(Math.abs(cx / cy - 1.5) < 0.01);
});

test('other pictures are named, and nothing outside the file is loaded', () => {
  const doc = open(
    '![cat](https://x.test/c.png) ![svg](data:image/svg+xml;base64,AAAA) ![bad](data:image/png;base64,@@) ' +
      '![rel](c.png)'
  );
  assert.equal(textOf(doc.body), '[Image: cat] [Image: svg] [Image: bad] [Image: rel]');
  assert.deepEqual(links(doc).map(textOf), ['[Image: cat]']);
  const rels = doc.files.get('word/_rels/document.xml.rels').text();
  assert.doesNotMatch(rels, /relationships\/image/);
});
