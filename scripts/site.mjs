/**
 * The website around the app: guide pages, sitemap.xml and robots.txt.
 *
 * The app stays one self-contained HTML file. Everything made here is a separate file in
 * dist/, so the guides give search engines and people something to read without adding a
 * byte to the app. Guides are written in Markdown (site/guide/*.md) and rendered with the
 * app's own parser and HTML compiler, so they also exercise them.
 *
 * buildSite() returns the files in memory (like buildHtml() does) so tests can inspect them;
 * scripts/build.mjs writes them to dist/.
 */
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parse } from '../src/js/parser/block.js';
import { blocksToHtml, escapeHtml } from '../src/js/compilers/html.js';
import { toPlain } from '../src/js/compilers/plain.js';
import { SITE_URL } from './site.config.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(root, ...p);

/** Split "---\nkey: value\n---\nbody" into its settings and the Markdown body. */
export function parseFrontMatter(source, name = 'page') {
  const match = source.replace(/\r\n?/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) throw new Error(`${name}: missing the "---" front matter block at the top`);
  const meta = {};
  for (const line of match[1].split('\n')) {
    const colon = line.indexOf(':');
    // A value may be wrapped in double quotes, which lets it contain a colon-heavy title.
    if (colon > 0)
      meta[line.slice(0, colon).trim()] = line
        .slice(colon + 1)
        .trim()
        .replace(/^"(.*)"$/, '$1');
  }
  for (const key of ['title', 'description']) {
    if (!meta[key]) throw new Error(`${name}: front matter needs a "${key}"`);
  }
  return { meta, body: match[2] };
}

/** "Copy & paste" -> "copy-paste": a stable id for a heading, so it can be linked to. */
const slugify = (html) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z#0-9]+;/gi, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Markdown -> HTML with the app's own compiler, plus an id on every h2 and h3. */
export function renderMarkdown(markdown) {
  return blocksToHtml(parse(markdown), { nomm: true }).replace(
    /<h([23])>([\s\S]*?)<\/h\1>/g,
    (_, level, inner) => `<h${level} id="${slugify(inner)}">${inner}</h${level}>`
  );
}

/** Fill @@NAME@@ tokens. A function replacement keeps "$" in values literal. */
const fill = (template, values) =>
  template.replace(/@@(\w+)@@/g, (token, key) => (key in values ? values[key] : token));

const guideUrl = (slug) => (slug === 'index' ? '/guide/' : `/guide/${slug}/`);
const guideFile = (slug) => (slug === 'index' ? 'guide/index.html' : `guide/${slug}/index.html`);

/** Every guide in site/guide/, in front-matter "order" (the index first). */
async function readGuides() {
  const files = (await readdir(at('site/guide'))).filter((file) => file.endsWith('.md')).sort();
  const guides = await Promise.all(
    files.map(async (file) => {
      const { meta, body } = parseFrontMatter(await readFile(at('site/guide', file), 'utf8'), file);
      return { slug: file.replace(/\.md$/, ''), order: Number(meta.order) || 0, meta, body };
    })
  );
  return guides.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
}

/** One list of links, in the shape the stylesheet's ".cards" rules expect. */
const cardList = (guides) =>
  '<ul class="cards">' +
  guides
    .map(
      (guide) =>
        `<li><a href="${guideUrl(guide.slug)}"><b>${escapeHtml(guide.meta.title)}</b>` +
        `<span>${escapeHtml(guide.meta.description)}</span></a></li>`
    )
    .join('') +
  '</ul>';

/** The token a guide index uses (on a line of its own) to say where the guide links go. */
const GUIDES_TOKEN = '<p>{{guides}}</p>';

/**
 * The links to the other guides, for the guide index page. A guide's front matter "group"
 * puts it under an h3 of that name, so the page keeps making sense as guides are added. The
 * groups appear in the order of their first guide; guides without a group come last. When no
 * guide has a group, a single plain list is written.
 */
export function guideSections(guides) {
  const others = guides.filter((guide) => guide.slug !== 'index');
  const groups = new Map();
  for (const guide of others) {
    const name = guide.meta.group || '';
    groups.set(name, [...(groups.get(name) || []), guide]);
  }
  if (groups.size === 1 && groups.has('')) return cardList(others);
  const named = [...groups].filter(([name]) => name);
  const rest = groups.get('');
  if (rest) named.push(['More guides', rest]);
  return named
    .map(
      ([name, members]) =>
        `<h3 id="${slugify(escapeHtml(name))}">${escapeHtml(name)}</h3>${cardList(members)}`
    )
    .join('');
}

/** Put the guide links where the index asked for them (see GUIDES_TOKEN), else at the end. */
const withGuideLinks = (html, guides) =>
  html.includes(GUIDES_TOKEN)
    ? html.replace(GUIDES_TOKEN, () => guideSections(guides))
    : html + guideSections(guides);

/**
 * Question and answer pairs from a "## Frequently asked questions" (or "## FAQ") section:
 * every "### Question" under it, with the text up to the next heading as its answer. The same
 * Markdown is shown on the page and turned into search-engine data, so the two cannot drift.
 * @returns {{question: string, answer: string}[]}
 */
export function readFaq(markdown) {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const start = lines.findIndex((line) => /^## (FAQ|Frequently asked questions)\s*$/i.test(line));
  if (start < 0) return [];
  const after = lines.slice(start + 1);
  const end = after.findIndex((line) => /^## /.test(line));
  const section = (end < 0 ? after : after.slice(0, end)).join('\n');
  return section
    .split(/^### +/m)
    .slice(1)
    .map((part) => {
      const [question, ...answer] = part.split('\n');
      return { question: question.trim(), answer: toPlain(parse(answer.join('\n'))).trim() };
    })
    .filter((item) => item.question && item.answer);
}

/** schema.org FAQPage data for a <script> tag, or nothing when there are no questions. */
export function faqStructuredData(faq) {
  if (!faq.length) return '';
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(({ question, answer }) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: { '@type': 'Answer', text: answer },
    })),
  };
  // "<" is escaped so no answer can ever close the script tag early.
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return `<script type="application/ld+json">${json}</script>`;
}

const sitemap = (urls) =>
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map((url) => `  <url><loc>${escapeHtml(url)}</loc></url>`).join('\n') +
  '\n</urlset>\n';

/**
 * Build the guide pages, sitemap.xml and robots.txt.
 * @returns {Promise<Map<string, string>>} file path inside dist/ -> file contents
 */
export async function buildSite({ siteUrl = SITE_URL } = {}) {
  const [template, guides] = await Promise.all([
    readFile(at('site/template.html'), 'utf8'),
    readGuides(),
  ]);
  const files = new Map();
  for (const guide of guides) {
    const isIndex = guide.slug === 'index';
    const url = siteUrl + guideUrl(guide.slug);
    files.set(
      guideFile(guide.slug),
      fill(template, {
        TITLE: escapeHtml(guide.meta.title),
        DESCRIPTION: escapeHtml(guide.meta.description),
        URL: url,
        SITE_URL: siteUrl,
        OG_TYPE: isIndex ? 'website' : 'article',
        JSONLD: faqStructuredData(readFaq(guide.body)),
        BODY: isIndex
          ? withGuideLinks(renderMarkdown(guide.body), guides)
          : renderMarkdown(guide.body),
      })
    );
  }
  files.set(
    'sitemap.xml',
    sitemap([siteUrl + '/', ...guides.map((guide) => siteUrl + guideUrl(guide.slug))])
  );
  files.set('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`);
  return files;
}
