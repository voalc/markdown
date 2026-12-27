import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { buildHtml } from '../scripts/build.mjs';
import {
  buildSite,
  faqStructuredData,
  guideSections,
  parseFrontMatter,
  readFaq,
} from '../scripts/site.mjs';
import { SITE_URL, ORG } from '../scripts/site.config.mjs';

const dom = (html) => new JSDOM(html).window.document;
const meta = (doc, selector) => doc.querySelector(selector)?.getAttribute('content');

/** Search engines cut titles at about 60 characters and descriptions at about 160. */
function assertSnippetLengths(title, description, where) {
  assert.ok(title.length >= 10 && title.length <= 60, `${where}: title is ${title.length} chars`);
  assert.ok(
    description.length >= 70 && description.length <= 160,
    `${where}: description is ${description.length} chars`
  );
}

// ---------- the app page ----------

test('the app page has a title, description and canonical link', async () => {
  const doc = dom(await buildHtml());
  assertSnippetLengths(doc.title, meta(doc, 'meta[name=description]'), 'index.html');
  assert.equal(doc.querySelector('link[rel=canonical]').href, SITE_URL + '/');
});

test('the app page has Open Graph and Twitter card tags that agree with the title', async () => {
  const doc = dom(await buildHtml());
  assert.equal(meta(doc, 'meta[property="og:title"]'), doc.title);
  assert.equal(meta(doc, 'meta[property="og:description"]'), meta(doc, 'meta[name=description]'));
  assert.equal(meta(doc, 'meta[property="og:url"]'), SITE_URL + '/');
  assert.equal(meta(doc, 'meta[property="og:image"]'), SITE_URL + '/og-image.png');
  assert.equal(meta(doc, 'meta[name="twitter:card"]'), 'summary_large_image');
});

test('the structured data is valid JSON that describes the app', async () => {
  const doc = dom(await buildHtml());
  const data = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent);
  assert.equal(data['@type'], 'WebApplication');
  assert.equal(data.url, SITE_URL + '/');
});

test('the app page has exactly one h1, and phones do not hide it with display:none', async () => {
  const html = await buildHtml();
  const doc = dom(html);
  assert.equal(doc.querySelectorAll('h1').length, 1);
  assert.equal(doc.querySelector('h1').textContent, `${ORG} Markdown Studio`);
  assert.doesNotMatch(
    html,
    /\.title\{[^}]*display:none/,
    'a display:none h1 is invisible to crawlers'
  );
});

test('no @@TOKEN@@ placeholder survives the build', async () => {
  assert.doesNotMatch(await buildHtml(), /@@[A-Z_]+@@/);
});

test('visitors without JavaScript get a sentence and a link to the guides', async () => {
  const doc = dom(await buildHtml());
  const noscript = doc.querySelector('noscript').textContent;
  assert.match(noscript, /Markdown editor/);
  assert.ok(doc.querySelector('a[href$="/guide/"]'), 'the About dialog links to the guides');
});

test('the share image is a 1200x630 PNG', async () => {
  const png = await readFile(new URL('../site/public/og-image.png', import.meta.url));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
});

// ---------- the guides ----------

const site = await buildSite();
const pages = [...site].filter(([file]) => file.endsWith('.html'));

test('the site has guide pages, a sitemap and robots.txt', () => {
  assert.ok(pages.length >= 2, 'at least a guide index and one guide');
  assert.ok(site.has('guide/index.html') && site.has('sitemap.xml') && site.has('robots.txt'));
});

test('every guide has one h1, a snippet-sized title and description, and its own canonical URL', () => {
  const titles = new Set();
  const descriptions = new Set();
  for (const [file, html] of pages) {
    const doc = dom(html);
    const description = meta(doc, 'meta[name=description]');
    assertSnippetLengths(doc.title, description, file);
    assert.equal(doc.querySelectorAll('h1').length, 1, `${file} needs exactly one h1`);
    const path = file.replace(/index\.html$/, '');
    assert.equal(doc.querySelector('link[rel=canonical]').href, `${SITE_URL}/${path}`);
    assert.equal(meta(doc, 'meta[property="og:url"]'), `${SITE_URL}/${path}`);
    assert.equal(meta(doc, 'meta[property="og:image"]'), SITE_URL + '/og-image.png');
    assert.doesNotMatch(html, /@@[A-Z_]+@@/, `${file} has an unfilled placeholder`);
    assert.ok(!titles.has(doc.title), `${file}: duplicate title`);
    assert.ok(!descriptions.has(description), `${file}: duplicate description`);
    titles.add(doc.title);
    descriptions.add(description);
    const ids = [...doc.querySelectorAll('[id]')].map((el) => el.id);
    assert.equal(new Set(ids).size, ids.length, `${file}: heading ids must be unique`);
  }
});

test('every internal link in the guides goes somewhere that exists', () => {
  for (const [file, html] of pages) {
    for (const a of dom(html).querySelectorAll('a[href^="/"]')) {
      const href = a.getAttribute('href').split('#')[0];
      const target = href === '/' ? 'the app' : href.slice(1) + 'index.html';
      assert.ok(href === '/' || site.has(target), `${file} links to ${href}, which is not built`);
    }
  }
});

/** "guide/v2/x/index.html" is in version "v2"; the latest guides are version "". */
const versionOf = (file) => /^guide\/(v\d+)\//.exec(file)?.[1] ?? '';
const isLatest = ([file]) => versionOf(file) === '';

test('each version has an index that links to every guide of that version', () => {
  for (const [file] of pages) {
    const version = versionOf(file);
    const index = ['guide', version, 'index.html'].filter(Boolean).join('/');
    if (file === index) continue;
    const links = [...dom(site.get(index)).querySelectorAll('.cards a')].map((a) =>
      a.getAttribute('href')
    );
    assert.ok(links.includes('/' + file.replace(/index\.html$/, '')), `${file} is not linked`);
  }
});

test('every guide page offers every version and marks the one shown', () => {
  for (const [file, html] of pages) {
    const links = [...dom(html).querySelectorAll('.versions a')];
    assert.deepEqual(
      links.map((a) => versionOf(a.getAttribute('href').slice(1))),
      ['', 'v2'],
      file
    );
    const current = links.filter((a) => a.hasAttribute('aria-current'));
    assert.equal(current.length, 1, file);
    assert.equal(versionOf(current[0].getAttribute('href').slice(1)), versionOf(file), file);
  }
});

test('old versions are kept out of search results', () => {
  for (const [file, html] of pages) {
    const robots = dom(html).querySelector('meta[name=robots]');
    assert.equal(robots?.content, versionOf(file) ? 'noindex, follow' : undefined, file);
  }
});

test('the sitemap lists the app and every latest page, and robots.txt points to it', () => {
  const urls = [...site.get('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.ok(urls.includes(SITE_URL + '/'), 'the app itself is listed');
  const latest = pages.filter(isLatest);
  for (const [file] of latest)
    assert.ok(urls.includes(`${SITE_URL}/${file.replace(/index\.html$/, '')}`), file);
  assert.equal(urls.length, latest.length + 1);
  const robots = site.get('robots.txt');
  assert.match(robots, new RegExp(`^Sitemap: ${SITE_URL}/sitemap\\.xml$`, 'm'));
  assert.doesNotMatch(robots, /^Disallow: \/\s*$/m, 'robots.txt must not block the whole site');
});

// ---------- the guide index: overview, groups, FAQ ----------

const indexDoc = dom(site.get('guide/index.html'));

test('the guide index opens with a getting-started overview, then guides by topic, then an FAQ', () => {
  const ids = [...indexDoc.querySelectorAll('main h2')].map((h) => h.id);
  assert.deepEqual(ids, ['getting-started', 'guides-by-topic', 'frequently-asked-questions']);
  let paragraphs = 0;
  for (let el = indexDoc.getElementById('getting-started').nextElementSibling; el;) {
    if (el.tagName === 'H2') break;
    if (el.tagName === 'P') paragraphs++;
    el = el.nextElementSibling;
  }
  assert.ok(paragraphs >= 2, 'the overview should be a few paragraphs');
});

test('the guide index groups its links under h3 headings, and every guide is in a group', () => {
  const lists = [...indexDoc.querySelectorAll('main ul.cards')];
  assert.ok(lists.length >= 2, 'at least two groups');
  for (const list of lists) {
    assert.equal(list.previousElementSibling.tagName, 'H3', 'each list sits under a group heading');
  }
  assert.doesNotMatch(
    [...indexDoc.querySelectorAll('main h3')].map((h) => h.textContent).join('|'),
    /More guides/,
    'a guide is missing its "group" front matter'
  );
});

test('the FAQ on the guide index is also published as FAQPage structured data', () => {
  const visible = [...indexDoc.querySelectorAll('#frequently-asked-questions ~ h3')].map(
    (h) => h.textContent
  );
  assert.ok(visible.length >= 2, 'at least two questions');
  const data = JSON.parse(indexDoc.querySelector('script[type="application/ld+json"]').textContent);
  assert.equal(data['@type'], 'FAQPage');
  assert.deepEqual(
    data.mainEntity.map((item) => item.name),
    visible
  );
  for (const item of data.mainEntity) assert.ok(item.acceptedAnswer.text.length > 40, item.name);
});

test('only the guide index carries FAQ structured data', () => {
  for (const [file, html] of pages.filter(([file]) => file !== 'guide/index.html')) {
    assert.doesNotMatch(html, /FAQPage/, file);
  }
});

test('readFaq reads questions and answers, and stops at the next section', () => {
  const faq = readFaq(
    '# T\n\n## Frequently asked questions\n\n### Q one?\n\nAnswer **one**.\n\n### Q two?\n\nAnswer two.\n\n## Later\n\n### Not a question\n\nNope.\n'
  );
  assert.deepEqual(faq, [
    { question: 'Q one?', answer: 'Answer one.' },
    { question: 'Q two?', answer: 'Answer two.' },
  ]);
  assert.deepEqual(readFaq('# T\n\n## Other\n\n### Q?\n\nA.\n'), []);
});

test('FAQ structured data cannot close its script tag', () => {
  const html = faqStructuredData([{ question: 'Q?', answer: 'a </script><b>' }]);
  assert.equal(html.match(/<\/script>/g).length, 1, 'only the real closing tag');
  assert.equal(faqStructuredData([]), '');
});

test('guide links are grouped by front matter; ungrouped guides come last, or alone', () => {
  const guide = (slug, group) => ({ slug, meta: { title: slug, description: slug, group } });
  const grouped = guideSections([
    guide('a', 'One'),
    guide('b'),
    guide('c', 'Two'),
    guide('d', 'One'),
  ]);
  const headings = [...grouped.matchAll(/<h3 id="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(headings, ['one', 'two', 'more-guides']);
  assert.equal(guideSections([guide('a'), guide('b')]).includes('<h3'), false);
});

test('a fork can publish under its own address', async () => {
  const forked = await buildSite({ siteUrl: 'https://example.test' });
  for (const [file, content] of forked) {
    assert.doesNotMatch(content, /markdown\.voalc\.com/, `${file} still names the original site`);
  }
  assert.match(forked.get('guide/index.html'), /href="https:\/\/example\.test\/guide\/"/);
});

test('SITE_URL can be overridden and loses any trailing slashes', async () => {
  const before = process.env.SITE_URL;
  process.env.SITE_URL = 'https://example.test///';
  try {
    const url = new URL('../scripts/site.config.mjs?fresh=1', import.meta.url).href;
    assert.equal((await import(url)).SITE_URL, 'https://example.test');
  } finally {
    if (before === undefined) delete process.env.SITE_URL;
    else process.env.SITE_URL = before;
  }
});

// ---------- front matter ----------

test('front matter: quotes are stripped, colons are allowed, CRLF is fine', () => {
  const source = '---\r\ntitle: "A: B"\r\ndescription: Short guide: how\r\n---\r\n# Body\r\n';
  const { meta: parsed, body } = parseFrontMatter(source);
  assert.equal(parsed.title, 'A: B');
  assert.equal(parsed.description, 'Short guide: how');
  assert.equal(body.trim(), '# Body');
});

test('front matter: a missing title, description or block is an error that names the file', () => {
  assert.throws(() => parseFrontMatter('# no block', 'x.md'), /x\.md.*front matter/);
  assert.throws(() => parseFrontMatter('---\ndescription: d\n---\n', 'x.md'), /"title"/);
  assert.throws(() => parseFrontMatter('---\ntitle: t\n---\n', 'x.md'), /"description"/);
});

test('guides are styled by the export themes, with every template token filled', () => {
  const page = site.get('guide/index.html');
  assert.ok(!page.includes('@@'));
  assert.match(page, /--measure:\d+px/);
  assert.match(page, /prefers-color-scheme:dark/);
});
