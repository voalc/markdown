import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browserStorage, createDraftStorage } from '../src/js/utils/draft-storage.js';
import { addDraft, createStore, makeDraft, setActiveDraft } from '../src/js/utils/drafts.js';

/** A stand-in for localStorage that can be made to run out of room. */
function fakeStorage({ quota = Infinity } = {}) {
  const data = new Map();
  const size = () => [...data].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  return {
    data,
    get length() {
      return data.size;
    },
    key: (position) => [...data.keys()][position] ?? null,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem(key, value) {
      const previous = data.get(key);
      data.set(key, String(value));
      if (size() > quota) {
        if (previous === undefined) data.delete(key);
        else data.set(key, previous);
        throw new DOMException('full', 'QuotaExceededError');
      }
    },
    removeItem: (key) => data.delete(key),
  };
}

const sampleStore = () =>
  setActiveDraft(
    addDraft(createStore(makeDraft('a', '', '# One')), makeDraft('b', 'two.md', 'second\n')),
    'b'
  );

function saveAll(storage, store) {
  store.drafts.forEach((draft) => storage.saveText(draft));
  return storage.saveIndex(store);
}

test('drafts survive a reload: order, names, texts and the open draft', () => {
  const backend = fakeStorage();
  const store = sampleStore();
  assert.ok(saveAll(createDraftStorage(backend), store));
  const loaded = createDraftStorage(backend).load();
  assert.deepEqual(loaded, store);
  assert.equal(loaded.drafts[0].title, 'One', 'titles are worked out again from the text');
});

test('nothing saved, or a different format, means "start fresh"', () => {
  const backend = fakeStorage();
  assert.equal(createDraftStorage(backend).load(), null);
  backend.setItem('markdown-studio:drafts', '{"v":99,"drafts":[]}');
  assert.equal(createDraftStorage(backend).load(), null);
});

test('damaged data does not break loading', () => {
  const backend = fakeStorage();
  backend.setItem('markdown-studio:drafts', '{not json');
  assert.equal(createDraftStorage(backend).load(), null);
  backend.setItem('markdown-studio:drafts', 'null');
  assert.equal(createDraftStorage(backend).load(), null);
});

test('a draft whose text is missing is skipped, the others still load', () => {
  const backend = fakeStorage();
  saveAll(createDraftStorage(backend), sampleStore());
  backend.removeItem('markdown-studio:draft:a');
  const loaded = createDraftStorage(backend).load();
  assert.deepEqual(
    loaded.drafts.map((draft) => draft.id),
    ['b']
  );
  backend.removeItem('markdown-studio:draft:b');
  assert.equal(createDraftStorage(backend).load(), null);
});

test('if the open draft is gone, the first one opens', () => {
  const backend = fakeStorage();
  const storage = createDraftStorage(backend);
  saveAll(storage, sampleStore());
  backend.removeItem('markdown-studio:draft:b');
  assert.equal(storage.load().activeId, 'a');
});

test('a full storage is reported, not hidden, and keeps what was already saved', () => {
  const backend = fakeStorage({ quota: 120 });
  const storage = createDraftStorage(backend);
  const small = makeDraft('a', '', 'small');
  assert.equal(storage.saveText(small), true);
  assert.equal(storage.saveText({ ...small, text: 'x'.repeat(500) }), false);
  assert.equal(backend.getItem('markdown-studio:draft:a'), 'small');
});

test('without storage nothing saves and nothing throws', () => {
  const storage = createDraftStorage(null);
  const store = sampleStore();
  assert.equal(storage.available, false);
  assert.equal(storage.load(), null);
  assert.equal(storage.saveIndex(store), false);
  assert.equal(storage.saveText(store.drafts[0]), false);
  assert.equal(storage.removeText('a'), false);
  assert.doesNotThrow(() => storage.removeOrphans(store));
});

test('removing a text, and cleaning up texts that no draft points to', () => {
  const backend = fakeStorage();
  const storage = createDraftStorage(backend);
  const store = sampleStore();
  saveAll(storage, store);
  backend.setItem('markdown-studio:draft:ghost', 'left over');
  backend.setItem('other-app:key', 'not ours');
  storage.removeOrphans(store);
  assert.equal(backend.getItem('markdown-studio:draft:ghost'), null);
  assert.equal(backend.getItem('other-app:key'), 'not ours', 'other data is never touched');
  assert.equal(backend.getItem('markdown-studio:draft:a'), '# One');
  storage.removeText('a');
  assert.equal(backend.getItem('markdown-studio:draft:a'), null);
});

test('browserStorage gives null instead of throwing where there is no localStorage', () => {
  assert.doesNotThrow(() => browserStorage());
});
