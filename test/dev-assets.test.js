import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDevServer } from '../scripts/dev.mjs';

test('the dev server sends the pictures the guides use', async () => {
  const server = createDevServer();
  await new Promise((done) => server.listen(0, done));
  const base = `http://localhost:${server.address().port}`;
  try {
    const picture = await fetch(`${base}/guide/directory/assets/live-editor-preview.png`);
    assert.equal(picture.status, 200);
    assert.equal(picture.headers.get('content-type'), 'image/png');
    assert.equal((await fetch(`${base}/guide/..%2f..%2fpackage.json`)).status, 404);
  } finally {
    server.close();
  }
});
