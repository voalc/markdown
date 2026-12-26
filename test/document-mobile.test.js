import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert } from '../api/index.js';

test('an exported page keeps wide media inside a phone screen and clears a notch', () => {
  const page = convert('<video width="640" height="360"></video>', 'document');
  assert.match(page, /img,video,canvas,svg,iframe\{max-width:100%\}/);
  assert.match(page, /viewport-fit=cover/);
  assert.match(page, /env\(safe-area-inset-left\)/);
});
