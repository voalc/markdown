// `npm run dev` serves the editor from src/ and the guides from site/guide/, with no build step.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createDevServer } from '../scripts/dev.mjs';

const server = createDevServer();
await new Promise((resolve) => server.listen(0, resolve));
const base = `http://localhost:${server.address().port}`;
after(() => {
  server.closeAllConnections();
  server.close();
});

const get = (url) => fetch(base + url, { redirect: 'manual' });

test('dev server: the editor page and its modules', async () => {
  const page = await get('/');
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('<h1') && !html.includes('@@SITE_URL@@'), 'site address filled in');
  const script = await get('/js/main.js');
  assert.equal(script.status, 200);
  assert.match(script.headers.get('content-type'), /javascript/);
});

test('dev server: the guide index and a guide page are rendered on request', async () => {
  const index = await get('/guide/');
  assert.equal(index.status, 200);
  assert.match(index.headers.get('content-type'), /text\/html/);
  const indexHtml = await index.text();
  assert.ok(indexHtml.includes('href="/guide/markdown-flavors/"'), 'the index links to a guide');
  const guide = await get('/guide/markdown-flavors/');
  assert.equal(guide.status, 200);
  assert.ok((await guide.text()).includes('<link rel="canonical"'));
});

test('dev server: a guide address without its slash is sent to the one with it', async () => {
  const guide = await get('/guide/markdown-flavors?x=1');
  assert.equal(guide.status, 308);
  assert.equal(guide.headers.get('location'), '/guide/markdown-flavors/?x=1');
  assert.equal((await get('/guide')).headers.get('location'), '/guide/');
});

test('dev server: sitemap.xml, robots.txt, and an unknown guide', async () => {
  const sitemap = await get('/sitemap.xml');
  assert.match(sitemap.headers.get('content-type'), /xml/);
  assert.ok((await sitemap.text()).includes('/guide/markdown-flavors/'));
  assert.match(await (await get('/robots.txt')).text(), /Sitemap:/);
  assert.equal((await get('/guide/no-such-guide/')).status, 404);
});

test('dev server: a bad address is a 404, not a crash', async () => {
  assert.equal((await get('/%E0%A4%A')).status, 404);
  assert.equal((await get('/')).status, 200, 'still serving afterwards');
});
