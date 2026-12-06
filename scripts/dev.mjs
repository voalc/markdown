/**
 * Zero-dependency dev server: serves src/ as-is (native ES modules, no build step).
 *
 *   npm run dev        ->  http://localhost:5173
 *
 * Edit a file, refresh the browser. That is the whole workflow.
 */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { SITE_URL } from './site.config.mjs';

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
  '.webmanifest': 'application/manifest+json',
};

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    const file = path.join(root, rel);
    if (!file.startsWith(root)) return res.writeHead(403).end('Forbidden');
    try {
      // src/ first, then the files the build copies from site/public/.
      let body = await readFile(file).catch(async () => {
        const fallback = path.join(publicRoot, rel);
        if (!fallback.startsWith(publicRoot)) throw new Error('outside public');
        return readFile(fallback);
      });
      // The page has the site address as a token; fill it in like the build does.
      if (rel === 'index.html') body = body.toString().replaceAll('@@SITE_URL@@', SITE_URL);
      res.writeHead(200, {
        'Content-Type': types[path.extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(body);
    } catch {
      res.writeHead(404).end('Not found');
    }
  })
  .listen(port, () => console.log(`Markdown Studio dev server: http://localhost:${port}`));
