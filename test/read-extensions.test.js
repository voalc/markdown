// Slack, Discord and Jira read the same signs differently, so only one may be used at a time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert, slackInput, discordInput, jiraInput, highlight } from '../api/index.js';

const READERS = [slackInput, discordInput, jiraInput];

test('two different Read extensions are refused, in either order', () => {
  for (const a of READERS)
    for (const b of READERS.filter((other) => other !== a))
      assert.throws(() => convert('*x*', 'gfm', { extensions: [a(), b()] }), {
        code: 'INVALID_EXTENSION',
        message: /use only one/,
      });
});

test('one Read extension works with others, and given twice counts once', () => {
  for (const reader of READERS)
    assert.ok(convert('x', 'gfm', { extensions: [reader(), reader(), highlight()] }));
});
