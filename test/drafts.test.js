import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_NAME_LENGTH,
  addDraft,
  cleanName,
  createStore,
  draftLabels,
  findDraft,
  isBlank,
  makeDraft,
  removeDraft,
  renameDraft,
  setActiveDraft,
  setDraftText,
  uniqueName,
} from '../src/js/utils/drafts.js';

/** A store with drafts a, b, c (a is open). */
const threeDrafts = () => {
  let store = createStore(makeDraft('a', '', '# Alpha'));
  store = addDraft(store, makeDraft('b', 'beta.md', 'text'));
  store = addDraft(store, makeDraft('c', '', ''));
  return setActiveDraft(store, 'a');
};
const ids = (store) => store.drafts.map((draft) => draft.id);

test('a draft takes its title from the first heading, and ignores # inside code', () => {
  assert.equal(makeDraft('x', '', 'intro\n\n## Plan\n').title, 'Plan');
  assert.equal(makeDraft('x', '', '```\n# not a heading\n```').title, '');
  assert.equal(makeDraft('x', '', '').title, '');
});

test('adding a draft appends it and makes it the open one', () => {
  const store = addDraft(createStore(makeDraft('a')), makeDraft('b'));
  assert.deepEqual(ids(store), ['a', 'b']);
  assert.equal(store.activeId, 'b');
});

test('closing the open draft opens its right neighbour, or the left one for the last tab', () => {
  assert.equal(removeDraft(threeDrafts(), 'a').activeId, 'b');
  assert.equal(removeDraft(setActiveDraft(threeDrafts(), 'b'), 'b').activeId, 'c');
  assert.equal(removeDraft(setActiveDraft(threeDrafts(), 'c'), 'c').activeId, 'b');
});

test('closing another draft keeps the open one, and closing the last one leaves none', () => {
  const store = removeDraft(threeDrafts(), 'c');
  assert.deepEqual(ids(store), ['a', 'b']);
  assert.equal(store.activeId, 'a');
  const empty = removeDraft(createStore(makeDraft('a')), 'a');
  assert.deepEqual(empty, { drafts: [], activeId: '' });
  assert.equal(removeDraft(threeDrafts(), 'nope').drafts.length, 3);
});

test('functions return new stores and leave the old one alone', () => {
  const store = threeDrafts();
  const before = JSON.stringify(store);
  renameDraft(store, 'a', 'x');
  setDraftText(store, 'a', 'new', 'T');
  removeDraft(store, 'a');
  addDraft(store, makeDraft('d'));
  assert.equal(JSON.stringify(store), before);
});

test('rename tidies the name, cuts it to length, and an empty name means "follow the title"', () => {
  assert.equal(cleanName('  My   plan \n'), 'My plan');
  assert.equal(cleanName('x'.repeat(200)).length, MAX_NAME_LENGTH);
  assert.equal(findDraft(renameDraft(threeDrafts(), 'a', ' Notes '), 'a').name, 'Notes');
  assert.equal(findDraft(renameDraft(threeDrafts(), 'b', ''), 'b').name, '');
});

test('setting the text keeps the name and records the new title', () => {
  const draft = findDraft(setDraftText(threeDrafts(), 'b', '# New', 'New'), 'b');
  assert.deepEqual([draft.name, draft.text, draft.title], ['beta.md', '# New', 'New']);
});

test('opening a second draft of the same name numbers it before the extension', () => {
  const store = threeDrafts();
  assert.equal(uniqueName(store, 'fresh.md'), 'fresh.md');
  assert.equal(uniqueName(store, 'Beta.md'), 'Beta (2).md', 'names compare without case');
  const more = addDraft(store, makeDraft('d', 'beta (2).md'));
  assert.equal(uniqueName(more, 'beta.md'), 'beta (3).md');
  assert.equal(uniqueName(addDraft(store, makeDraft('e', 'Sample')), 'Sample'), 'Sample (2)');
});

test('tab labels: own name, else heading, else numbered Untitled', () => {
  let store = threeDrafts(); // "# Alpha", beta.md, empty
  assert.deepEqual(draftLabels(store), ['Alpha', 'beta.md', 'Untitled']);
  store = addDraft(store, makeDraft('d', '', 'no heading here'));
  store = addDraft(store, makeDraft('e'));
  assert.deepEqual(draftLabels(store), [
    'Alpha',
    'beta.md',
    'Untitled',
    'Untitled 2',
    'Untitled 3',
  ]);
  assert.deepEqual(draftLabels(renameDraft(store, 'c', 'Mine')).slice(2, 4), ['Mine', 'Untitled']);
});

test('blank text is nothing but whitespace', () => {
  assert.ok(isBlank('') && isBlank(' \n\t'));
  assert.ok(!isBlank(' a '));
});
