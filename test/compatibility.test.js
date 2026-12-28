import { toWhatsApp } from '../src/js/compilers/whatsapp.js';
import { toTelegram } from '../src/js/compilers/telegram.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/js/parser/block.js';
import { toMd } from '../src/js/compilers/markdown.js';
import { toSlack } from '../src/js/compilers/slack.js';
import { toJira } from '../src/js/compilers/jira.js';
import {
  RULES,
  FLAVORS,
  analyzeCompatibility,
  countFeatures,
} from '../src/js/compilers/compatibility.js';

const notesFor = (source) => analyzeCompatibility(parse(source));
const ids = (notes) => notes.map((note) => note.id);

/** Compile with the same compiler the app uses for a flavor (chat apps have their own, the rest are dialects). */
const CHAT_COMPILERS = { slack: toSlack, whatsapp: toWhatsApp, telegram: toTelegram, jira: toJira };
const compile = (ast, flavor) =>
  CHAT_COMPILERS[flavor]?.(ast) ?? toMd(ast, flavor, { strict: false });

/** The result for a document with nothing to report: every flavor has an empty list. */
const NOTHING = Object.fromEntries(FLAVORS.map((flavor) => [flavor, []]));

// ---------- the notes must tell the truth about the compiler ----------

for (const rule of RULES) {
  test(`${rule.id}: what each flavor writes matches what the note promises`, () => {
    for (const flavor of FLAVORS) {
      const output = compile(parse(rule.example), flavor);
      assert.match(output, rule.output[flavor], `${rule.id} in ${flavor} gave:\n${output}`);
    }
  });

  test(`${rule.id}: the example is found, and flagged exactly where a fallback is described`, () => {
    const notes = notesFor(rule.example);
    for (const flavor of FLAVORS) {
      const flagged = ids(notes[flavor]).includes(rule.id);
      assert.equal(flagged, flavor in rule.fallbacks, `${rule.id} / ${flavor}`);
    }
  });
}

// A flavor handles a feature natively exactly when the feature is still there after compiling
// to that flavor and reading the result back with the app's own parser. This catches a fallback
// that was invented (the feature survives) and a degradation nobody wrote a note for (it does not).
// Only for the flavors the parser can read: it does not read back Discord's grid tables and
// dividers or Slack's mrkdwn, so a round trip would call their native syntax "lost". Those two are
// held to their `output` signatures above instead.
const READABLE_FLAVORS = ['gfm', 'reddit', 'cm'];
for (const rule of RULES.filter((rule) => !rule.textOnly && !rule.githubOnly)) {
  test(`${rule.id}: has a fallback exactly where the feature does not survive a round trip`, () => {
    for (const flavor of READABLE_FLAVORS) {
      const output = compile(parse(rule.example), flavor);
      const survives = (countFeatures(parse(output))[rule.id] || 0) > 0;
      assert.equal(
        survives,
        !(flavor in rule.fallbacks),
        `${rule.id} in ${flavor}: feature ${survives ? 'survives' : 'is lost'} but the rule says ` +
          `${flavor in rule.fallbacks ? 'there is a fallback' : 'it is native'}`
      );
    }
  });
}

test('rule ids and labels are unique, and every fallback is a short sentence', () => {
  assert.equal(new Set(RULES.map((rule) => rule.id)).size, RULES.length);
  assert.equal(new Set(RULES.map((rule) => rule.label)).size, RULES.length);
  for (const rule of RULES) {
    for (const [flavor, { level, fallback }] of Object.entries(rule.fallbacks)) {
      assert.ok(FLAVORS.includes(flavor), `${rule.id}: unknown flavor ${flavor}`);
      assert.ok(['adapted', 'lost'].includes(level), `${rule.id}/${flavor}: level ${level}`);
      assert.ok(
        fallback.length > 10 && fallback.length <= 90,
        `${rule.id}/${flavor}: ${fallback.length} chars`
      );
    }
  }
});

// ---------- the examples from the feature request ----------

test('a GitHub alert and a Mermaid block are flagged everywhere except GitHub', () => {
  const source = '> [!WARNING]\n> Careful.\n\n```mermaid\ngraph TD\n  A-->B\n```\n';
  const notes = notesFor(source);
  assert.deepEqual(ids(notes.gfm), []);
  for (const flavor of ['reddit', 'discord', 'slack', 'cm']) {
    assert.deepEqual(ids(notes[flavor]).sort(), ['alert', 'mermaid']);
  }
  const mermaid = notes.reddit.find((note) => note.id === 'mermaid');
  assert.equal(mermaid.level, 'lost');
  assert.match(mermaid.fallback, /code block/);
  assert.equal(notes.cm.find((note) => note.id === 'alert').level, 'adapted');
});

// ---------- finding features anywhere in the document ----------

test('features are found inside tables, list items, alerts and details summaries', () => {
  const source = [
    '| Cell |',
    '| --- |',
    '| >!hidden!< |',
    '',
    '> [!TIP]',
    '> - [ ] nested task',
    '',
    '<details>',
    '<summary>x^2 rules</summary>',
    '',
    'body',
    '',
    '</details>',
  ].join('\n');
  const cm = notesFor(source).cm;
  for (const id of ['spoiler', 'task', 'alert', 'sup', 'table', 'details']) {
    assert.ok(ids(cm).includes(id), `${id} not found; got ${ids(cm)}`);
  }
});

test('counts how often a feature is used, and counts an HTML element once, not per tag', () => {
  const source = '> [!NOTE]\n> a\n\n> [!TIP]\n> b\n\nPress <kbd>A</kbd> then <kbd>B</kbd>.';
  assert.equal(notesFor(source).reddit.find((note) => note.id === 'alert').count, 2);
  assert.equal(notesFor(source).reddit.find((note) => note.id === 'html').count, 2);
});

test('a task list counts once however many checkboxes it has', () => {
  const task = (source) => notesFor(source).cm.find((note) => note.id === 'task');
  assert.equal(task('- [x] a\n- [ ] b\n- [ ] c').count, 1);
  assert.equal(task('- [x] a\n\ntext between\n\n- [ ] b').count, 2);
  assert.equal(task('- plain\n- list'), undefined, 'a list without checkboxes is not a task list');
});

test('things that stop working are listed before things that only change shape', () => {
  const source = '> [!NOTE]\n> a\n\n```mermaid\ngraph TD\n```\n\n- [x] t';
  assert.deepEqual(
    notesFor(source).reddit.map((note) => note.level),
    ['lost', 'adapted', 'adapted']
  );
});

test('a document that uses only portable Markdown has nothing to report', () => {
  const source =
    'Some **bold** and *italic* text with `code` and a [link](https://x.y).\n\n- one\n- two\n\n> quoted\n';
  assert.deepEqual(notesFor(source), NOTHING);
  assert.deepEqual(analyzeCompatibility([]), NOTHING);
});

test('analysing does not change the document', () => {
  const ast = parse('> [!NOTE]\n> a\n\n```mermaid\nx\n```');
  const before = JSON.stringify(ast);
  analyzeCompatibility(ast);
  assert.equal(JSON.stringify(ast), before);
});

test('an inline code span is not mistaken for a Mermaid block', () => {
  assert.deepEqual(ids(notesFor('Use `mermaid` for diagrams.').cm), []);
  assert.deepEqual(ids(notesFor('```js\nconst x = 1;\n```').cm), []);
});

// ---------- newer features: emoji shortcodes, source lines, the sample documents ----------

test('emoji shortcodes and source line numbers do not count as features', () => {
  // Shortcodes become plain text in the parser, and `line` is a number on every block.
  assert.deepEqual(notesFor('Party :tada: time\n\n- one\n- two'), NOTHING);
});

test('the welcome text only needs its alert adapted, and the kitchen sink uses every rule', async () => {
  const { WELCOME } = await import('../src/js/sample.js');
  const { KITCHEN_SINK } = await import('../src/js/kitchen-sink.js');
  const welcome = notesFor(WELCOME);
  assert.deepEqual(ids(welcome.gfm), []);
  assert.deepEqual(ids(welcome.reddit), ['alert']);
  const used = countFeatures(parse(KITCHEN_SINK));
  // A rule the sample never exercises would be one nobody tries by hand either.
  for (const rule of RULES) assert.ok(used[rule.id] > 0, `${rule.id} is not in the kitchen sink`);
});

// ---------- Discord and Slack ----------

test('Discord keeps spoilers and strikethrough; Slack keeps strikethrough but loses spoilers', () => {
  const notes = notesFor('A >!secret!< and ~~old~~ word.');
  assert.deepEqual(ids(notes.discord), []);
  assert.deepEqual(ids(notes.slack), ['spoiler']);
  assert.equal(notes.slack[0].level, 'lost');
});

test('Slack has no headings, and Discord stops at level 3', () => {
  const notes = notesFor('# One\n\n### Three\n');
  assert.deepEqual(ids(notes.slack), ['heading']);
  assert.equal(notes.slack[0].count, 2, 'every heading is counted');
  assert.deepEqual(ids(notes.discord), []);
  assert.deepEqual(ids(notesFor('#### Four').discord), ['deep-heading']);
  assert.deepEqual(ids(notesFor('# One').gfm), [], 'GitHub draws all six levels');
});

test('an image and a divider are flagged only for the two chat apps', () => {
  const notes = notesFor('![A](https://x.y/a.png)\n\n---\n');
  for (const flavor of ['discord', 'slack']) {
    assert.deepEqual(ids(notes[flavor]).sort(), ['divider', 'image']);
  }
  for (const flavor of ['gfm', 'reddit', 'cm']) assert.deepEqual(ids(notes[flavor]), []);
});

test('things that stop working are listed first for Slack too', () => {
  const notes = notesFor('# Title\n\n- [x] t\n\nA >!secret!< word.');
  assert.deepEqual(
    notes.slack.map((note) => note.level),
    ['lost', 'adapted', 'adapted']
  );
});
