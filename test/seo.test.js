import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { buildHtml } from '../scripts/build.mjs';
import { buildSite, parseFrontMatter } from '../scripts/site.mjs';
import { SITE_URL } from '../scripts/site.config.mjs';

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
  assert.equal(doc.querySelector('h1').textContent, 'Markdown Studio');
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

test('the guide index links to every guide, so each one can be found', () => {
  const links = [...dom(site.get('guide/index.html')).querySelectorAll('.cards a')].map((a) =>
    a.getAttribute('href')
  );
  for (const [file] of pages.filter(([file]) => file !== 'guide/index.html')) {
    assert.ok(links.includes('/' + file.replace(/index\.html$/, '')), `${file} is not linked`);
  }
});

test('the sitemap lists the app and every page, and robots.txt points to it', () => {
  const urls = [...site.get('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.ok(urls.includes(SITE_URL + '/'), 'the app itself is listed');
  for (const [file] of pages)
    assert.ok(urls.includes(`${SITE_URL}/${file.replace(/index\.html$/, '')}`), file);
  assert.equal(urls.length, pages.length + 1);
  const robots = site.get('robots.txt');
  assert.match(robots, new RegExp(`^Sitemap: ${SITE_URL}/sitemap\\.xml$`, 'm'));
  assert.doesNotMatch(robots, /^Disallow: \/\s*$/m, 'robots.txt must not block the whole site');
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
