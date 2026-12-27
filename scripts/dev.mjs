/**
 * Zero-dependency dev server: serves src/ as-is (native ES modules, no build step) and the
 * guide pages next to it.
 *
 *   npm run dev        ->  http://localhost:5173        the editor
 *                          http://localhost:5173/guide/  the guides
 *
 * Edit a file, refresh the browser. That is the whole workflow. Guides are Markdown in
 * site/guide/; they are rendered again on every request, so an edit to a guide or to
 * site/template.html shows on the next refresh. The guides use the app's own parser and HTML
 * compiler, which Node loads once, so restart the server after changing those two.
 */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { SITE_URL, ORG } from './site.config.mjs';
import { buildSite } from './site.mjs';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.join(project, 'src');
const publicRoot = path.join(project, 'site', 'public'); // manifest and icons, copied as-is by the build
const port = Number(process.env.PORT) || 5173;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

/** The paths the website builder (scripts/site.mjs) makes: the guides, sitemap.xml, robots.txt. */
const isSitePath = (pathname) =>
  pathname === '/guide' ||
  pathname.startsWith('/guide/') ||
  pathname === '/sitemap.xml' ||
  pathname === '/robots.txt';

function send(res, status, type, body) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

/**
 * Serve a guide page, sitemap.xml or robots.txt. After a build these are files in dist/; here
 * they are made fresh for each request, so there is nothing to build first. A guide without its
 * trailing slash is sent to the one with it, as the hosted site does, so the page's links work.
 */
async function serveSite(url, res) {
  const { pathname, search } = url;
  const wanted = pathname.slice(1) + (pathname.endsWith('/') ? 'index.html' : '');
  let files;
  try {
    files = await buildSite();
  } catch (error) {
    // A guide with broken front matter: say so on the page instead of a bare "Not found".
    return send(res, 500, types['.txt'], `Could not build the guides: ${error.message}\n`);
  }
  if (files.has(wanted)) return send(res, 200, types[path.extname(wanted)], files.get(wanted));
  if (!pathname.endsWith('/') && files.has(`${wanted}/index.html`)) {
    res.writeHead(308, { Location: `${pathname}/${search}`, 'Cache-Control': 'no-store' });
    return res.end();
  }
  // Pictures and other files that belong to a guide are copied as they are from site/public/.
  const file = path.join(publicRoot, decodeURIComponent(wanted));
  const asset = file.startsWith(publicRoot + path.sep) && (await readFile(file).catch(() => null));
  if (asset)
    return send(
      res,
      200,
      types[path.extname(file).toLowerCase()] || 'application/octet-stream',
      asset
    );
  return send(res, 404, types['.txt'], 'Not found');
}

/** The dev server, not yet listening (so tests can start it on any free port). */
export function createDevServer() {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (isSitePath(url.pathname)) return await serveSite(url, res);
      const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
      const file = path.join(root, rel);
      if (!file.startsWith(root)) return res.writeHead(403).end('Forbidden');
      // src/ first, then the files the build copies from site/public/.
      let body = await readFile(file).catch(async () => {
        const fallback = path.join(publicRoot, rel);
        if (!fallback.startsWith(publicRoot)) throw new Error('outside public');
        return readFile(fallback);
      });
      // The page has the site address as a token; fill it in like the build does.
      if (rel === 'index.html')
        body = body.toString().replaceAll('@@SITE_URL@@', SITE_URL).replaceAll('@@ORG@@', ORG);
      send(res, 200, types[path.extname(file)] || 'application/octet-stream', body);
    } catch {
      send(res, 404, types['.txt'], 'Not found');
    }
  });
}

// Run only when executed directly (`npm run dev`), not when imported by tests.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  createDevServer().listen(port, () => {
    console.log(`Markdown Studio dev server: http://localhost:${port}`);
    console.log(`Guides:                     http://localhost:${port}/guide/`);
  });
}
