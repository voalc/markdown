import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';
import { loadPictures } from '../src/js/ui/export-pictures.js';

const PIXEL =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const png = new Uint8Array(Buffer.from(PIXEL, 'base64'));

/** Run with a `fetch` that answers from a table of address -> body. */
async function withFetch(bodies, run) {
  const real = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (url) => {
    asked.push(url);
    return new Response(bodies[url] ?? '', { status: url in bodies ? 200 : 404 });
  };
  try {
    return { result: await run(), asked };
  } finally {
    globalThis.fetch = real;
  }
}

const source = '![a](https://x.test/a.png) ![b](https://x.test/b.svg)';

test('no web picture is requested unless asked for', async () => {
  const { result, asked } = await withFetch({}, () => loadPictures(parse(source)));
  assert.deepEqual(asked, []);
  assert.equal(result.pictures.size, 0);
});

test('web pictures are used by their bytes, so an SVG is left out', async () => {
  const bodies = { 'https://x.test/a.png': png, 'https://x.test/b.svg': '<svg onload="x()"/>' };
  const { result } = await withFetch(bodies, () => loadPictures(parse(source), { web: true }));
  assert.deepEqual([...result.pictures.keys()], ['https://x.test/a.png']);
  assert.deepEqual(result.missing, ['https://x.test/b.svg']);
});

test('a WebP data picture is converted', async () => {
  const webp = Buffer.from('RIFF0000WEBPVP8 ').toString('base64');
  const ast = parse(`![w](data:image/webp;base64,${webp})`);
  const { pictures } = await loadPictures(ast, { convert: async () => png });
  assert.equal(pictures.size, 1);
});

test('a picked file stands in for the picture of the same name, without a request', async () => {
  const files = [{ name: 'A (1).png', data: png }];
  const { result, asked } = await withFetch({}, () => loadPictures(parse(source), { files }));
  assert.deepEqual(asked, []);
  assert.deepEqual([...result.pictures.keys()], ['https://x.test/a.png']);
});

test('a picked file may differ from the address in its extension only', async () => {
  const files = [{ name: 'a.webp', data: png }];
  const { result } = await withFetch({}, () => loadPictures(parse(source), { files }));
  assert.deepEqual([...result.pictures.keys()], ['https://x.test/a.png']);
});
