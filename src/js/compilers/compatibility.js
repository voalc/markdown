/**
 * Which features of a document do not translate cleanly to a flavor (Markdown dialects, plus
 * Slack's mrkdwn, which is not Markdown but is copied the same way), and what each
 * one turns into. The app shows this next to the flavor so nobody is surprised after pasting.
 *
 * Each rule says how to spot a feature in the AST, and, only for the flavors where it does not
 * carry over as it is, a plain-language fallback:
 *   adapted  the meaning survives in another form (an alert becomes a quote with a bold label)
 *   lost     something stops working (a Mermaid diagram is no longer drawn)
 * A flavor with no entry in `fallbacks` handles the feature natively.
 *
 * The text promises what compilers/markdown.js and compilers/slack.js do, so `example` and `output`
 * pin it down: test/compatibility.test.js compiles every example with the real compiler and checks the
 * output against the signature given here. Change a compiler and the test says which note to fix.
 *
 * Pure functions only (no page needed), like the rest of compilers/.
 */

const UNSAFE_TAG = 'Filtered out of the output. It stays in your text.';
const UNSAFE_ATTR = 'The attribute is filtered out of the output. It stays in your text.';

const adapted = (fallback) => ({ level: 'adapted', fallback });
const lost = (fallback) => ({ level: 'lost', fallback });

import { githubRemoves } from './github.js';

/** @typedef {'gfm'|'github'|'reddit'|'discord'|'slack'|'whatsapp'|'telegram'|'jira'|'cm'} Flavor */

/**
 * @typedef {object} Rule
 * @property {string} id
 * @property {string} label shown to the user
 * @property {(node: object) => boolean} uses true for an AST node that is this feature
 * @property {Partial<Record<Flavor, {level: 'adapted'|'lost', fallback: string}>>} fallbacks
 * @property {string} example Markdown that uses the feature (for the test)
 * @property {Record<Flavor, RegExp>} output what the compiler writes for the example
 * @property {boolean} [textOnly] the compiled text is the same in every flavor; what differs is
 *   whether the place you paste it understands it (Mermaid). Exempt from the round-trip test.
 */

/** @type {Rule[]} */
export const RULES = [
  {
    id: 'footnote',
    label: 'Footnote',
    uses: (node) => node.t === 'fnref',
    fallbacks: Object.fromEntries(
      ['reddit', 'discord', 'slack', 'cm'].map((flavor) => [
        flavor,
        adapted('Becomes [1] in the text, with the notes listed at the end.'),
      ])
    ),
    example: 'A[^1]\n\n[^1]: Note.',
    output: { gfm: /\[\^1\]/, reddit: /A\[1\]/, discord: /A\[1\]/, slack: /A\[1\]/, cm: /A\[1\]/ },
  },
  {
    id: 'alert',
    label: 'GitHub alert',
    uses: (node) => node.t === 'alert',
    fallbacks: {
      reddit: adapted('Becomes a quote with a bold label, such as Note.'),
      discord: adapted('Becomes a quote with a bold label, such as Note.'),
      slack: adapted('Becomes a quote with a bold label, such as Note.'),
      cm: adapted('Becomes a quote with a bold label, such as Note.'),
    },
    example: '> [!NOTE]\n> Careful.',
    output: {
      gfm: /\[!NOTE\]/,
      reddit: /> \*\*Note\*\*/,
      discord: /> \*\*Note\*\*/,
      slack: /> \*Note\*/,
      cm: /> \*\*Note\*\*/,
    },
  },
  {
    id: 'details',
    label: 'Collapsible section',
    uses: (node) => node.t === 'details',
    fallbacks: {
      reddit: adapted('Summary in bold, text in spoilers; lists, code and tables stay visible.'),
      discord: adapted('Summary in bold, text in spoilers; lists, code and tables stay visible.'),
      slack: lost('Becomes a quote headed by the summary. It no longer collapses.'),
      cm: lost('Becomes a quote headed by the summary. It no longer collapses.'),
    },
    example: '<details>\n<summary>More</summary>\n\nHidden text\n\n</details>',
    output: {
      gfm: /<details>/,
      reddit: />!Hidden text!</,
      discord: /\|\|Hidden text\|\|/,
      slack: /> \*More\*/,
      cm: /> \*\*More\*\*/,
    },
  },
  {
    id: 'spoiler',
    label: 'Spoiler',
    uses: (node) => node.t === 'spoiler',
    fallbacks: {
      gfm: adapted('Becomes a collapsible Spoiler section.'),
      slack: lost('Shown openly, after a bold "Spoiler:" label.'),
      cm: lost('Shown openly, after a bold "Spoiler:" label.'),
    },
    example: 'A >!secret!< word.',
    output: {
      gfm: /<details><summary>Spoiler<\/summary>secret/,
      reddit: />!secret!</,
      discord: /\|\|secret\|\|/,
      slack: /\*Spoiler:\* secret/,
      cm: /\*\*Spoiler:\*\* secret/,
    },
  },
  {
    id: 'mermaid',
    label: 'Mermaid diagram',
    // Same test the preview uses to decide whether to draw a diagram.
    uses: (node) => node.t === 'code' && node.lang === 'mermaid',
    fallbacks: {
      reddit: lost('Not drawn. Reddit shows the diagram source as a code block.'),
      discord: lost('Not drawn. Discord shows the diagram source as a code block.'),
      slack: lost('Not drawn. Slack shows the diagram source as a code block.'),
      cm: lost('Not drawn. CommonMark shows the diagram source as a code block.'),
    },
    textOnly: true, // the text is the same everywhere; GitHub draws it, the others do not
    example: '```mermaid\ngraph TD\n  A-->B\n```',
    output: {
      gfm: /```mermaid/,
      reddit: /```mermaid/,
      discord: /```mermaid/,
      slack: /```\ngraph TD/, // Slack shows a language name as text, so the compiler drops it
      cm: /```mermaid/,
    },
  },
  {
    id: 'table',
    label: 'Table',
    uses: (node) => node.t === 'table',
    fallbacks: {
      discord: adapted('Becomes an aligned text grid inside a code block.'),
      slack: adapted('Becomes an aligned text grid inside a code block.'),
      cm: adapted('Becomes an aligned text grid inside a code block.'),
    },
    example: '| A | B |\n| --- | --- |\n| 1 | 2 |',
    output: {
      gfm: /\| A \| B \|/,
      reddit: /\| A \| B \|/,
      discord: /```\nA {3}\| B\n/,
      slack: /```\nA {3}\| B\n/,
      cm: /```\nA {3}\| B\n/,
    },
  },
  {
    id: 'task',
    label: 'Task list',
    // Counts lists, not checkboxes: a list is a task list when any item has `task: true | false`
    // (ordinary items have `task: null`).
    uses: (node) =>
      node.t === 'list' && node.c.some((item) => item.task === true || item.task === false),
    fallbacks: {
      reddit: adapted('Boxes become ☐ and ☑ characters, so they cannot be ticked.'),
      discord: adapted('Boxes become ☐ and ☑ characters, so they cannot be ticked.'),
      slack: adapted('Boxes become ☐ and ☑ characters, so they cannot be ticked.'),
      cm: adapted('Boxes become ☐ and ☑ characters, so they cannot be ticked.'),
    },
    example: '- [x] done\n- [ ] todo',
    output: {
      gfm: /\[x\] done/,
      reddit: /☑ done/,
      discord: /☑ done/,
      slack: /• ☑ done/,
      cm: /☑ done/,
    },
  },
  {
    id: 'del',
    label: 'Strikethrough',
    uses: (node) => node.t === 'del',
    fallbacks: {
      cm: lost('Not part of CommonMark. The text stays, the strikethrough is dropped.'),
    },
    example: 'An ~~old~~ idea.',
    output: {
      gfm: /~~old~~/,
      reddit: /~~old~~/,
      discord: /~~old~~/,
      slack: /^An ~old~ idea\.$/m, // one tilde in mrkdwn
      cm: /^An old idea\.$/m,
    },
  },
  {
    id: 'sup',
    label: 'Superscript',
    uses: (node) => node.t === 'sup',
    fallbacks: {
      discord: lost('Shown as normal text, so mc^2 reads as mc2.'),
      slack: lost('Shown as normal text, so mc^2 reads as mc2.'),
      cm: lost('Shown as normal text, so mc^2 reads as mc2.'),
    },
    example: 'E = mc^2 here',
    output: {
      gfm: /mc<sup>2<\/sup>/,
      reddit: /mc\^\(2\)/,
      discord: /E = mc2 here/,
      slack: /E = mc2 here/,
      cm: /E = mc2 here/,
    },
  },
  {
    id: 'sub',
    label: 'Subscript',
    uses: (node) => node.t === 'sub',
    fallbacks: {
      reddit: lost('Reddit has no subscript. H<sub>2</sub>O reads as H2O.'),
      discord: lost('Shown as normal text, so H<sub>2</sub>O reads as H2O.'),
      slack: lost('Shown as normal text, so H<sub>2</sub>O reads as H2O.'),
      cm: lost('Shown as normal text, so H<sub>2</sub>O reads as H2O.'),
    },
    example: 'H<sub>2</sub>O',
    output: {
      gfm: /H<sub>2<\/sub>O/,
      reddit: /^H2O$/m,
      discord: /^H2O$/m,
      slack: /^H2O$/m,
      cm: /^H2O$/m,
    },
  },
  {
    id: 'html',
    label: 'HTML tags',
    // A tag with its closing partner is one node; a stray closing tag is not counted again.
    uses: (node) => node.t === 'el' && !node.close,
    fallbacks: {
      reddit: lost('Reddit ignores HTML. The tags are removed and their text stays.'),
      discord: lost('Discord ignores HTML. The tags are removed and their text stays.'),
      slack: lost('Slack ignores HTML. The tags are removed and their text stays.'),
    },
    example: 'Press <kbd>Ctrl</kbd> now',
    output: {
      gfm: /<kbd>Ctrl<\/kbd>/,
      reddit: /Press Ctrl now/,
      discord: /Press Ctrl now/,
      slack: /Press Ctrl now/,
      cm: /<kbd>Ctrl<\/kbd>/,
    },
  },
  {
    id: 'comment',
    label: 'HTML comment',
    uses: (node) => node.t === 'comment',
    fallbacks: {
      reddit: lost('Reddit ignores HTML. The comment is removed.'),
      discord: lost('Discord ignores HTML. The comment is removed.'),
      slack: lost('Slack ignores HTML. The comment is removed.'),
    },
    example: '<!-- note -->\n\ntext',
    output: {
      gfm: /<!-- note -->/,
      reddit: /^text$/m,
      discord: /^text$/m,
      slack: /^text$/m,
      cm: /<!-- note -->/,
    },
  },
  {
    id: 'unsafe-tag',
    label: 'Unsafe HTML tag',
    // Labelled by the parser (utils/html-policy.js): script, iframe, style and the like.
    uses: (node) => node.t === 'el' && !node.close && !!node.unsafe,
    fallbacks: {
      gfm: lost(UNSAFE_TAG),
      reddit: lost(UNSAFE_TAG),
      discord: lost(UNSAFE_TAG),
      slack: lost(UNSAFE_TAG),
      cm: lost(UNSAFE_TAG),
    },
    example: 'Hello <iframe src="https://x.y"></iframe> there',
    output: {
      gfm: /^Hello {2}there$/m,
      reddit: /^Hello {2}there$/m,
      discord: /^Hello {2}there$/m,
      slack: /^Hello {2}there$/m,
      cm: /^Hello {2}there$/m,
    },
  },
  {
    id: 'unsafe-attr',
    label: 'Unsafe HTML attribute',
    // on* handlers, srcdoc and javascript: addresses, on a tag or in a Markdown link or image.
    uses: (node) =>
      (node.t === 'el' && !node.close && node.a.some((attribute) => attribute.u)) ||
      ((node.t === 'link' || node.t === 'img') && !!node.unsafe),
    fallbacks: {
      gfm: lost(UNSAFE_ATTR),
      reddit: lost(UNSAFE_ATTR),
      discord: lost(UNSAFE_ATTR),
      slack: lost(UNSAFE_ATTR),
      cm: lost(UNSAFE_ATTR),
    },
    example: 'Click <b onclick="go()">here</b>',
    output: {
      gfm: /^Click <b>here<\/b>$/m,
      reddit: /^Click here$/m,
      discord: /^Click here$/m,
      slack: /^Click here$/m,
      cm: /^Click <b>here<\/b>$/m,
    },
  },
  {
    id: 'heading',
    label: 'Heading',
    uses: (node) => node.t === 'h',
    fallbacks: { slack: adapted('Slack has no headings. Each one becomes a bold line.') },
    example: '# Title',
    output: {
      gfm: /^# Title$/m,
      reddit: /^# Title$/m,
      discord: /^# Title$/m,
      slack: /^\*Title\*$/m,
      cm: /^# Title$/m,
    },
  },
  {
    id: 'deep-heading',
    label: 'Heading, level 4 to 6',
    uses: (node) => node.t === 'h' && node.n >= 4,
    // Slack is covered by the 'heading' rule above: every heading is a bold line there.
    fallbacks: { discord: adapted('Discord stops at level 3, so deeper headings become level 3.') },
    example: '#### Deep',
    output: {
      gfm: /^#### Deep$/m,
      reddit: /^#### Deep$/m,
      discord: /^### Deep$/m,
      slack: /^\*Deep\*$/m,
      cm: /^#### Deep$/m,
    },
  },
  {
    id: 'image',
    label: 'Image',
    uses: (node) => node.t === 'img',
    fallbacks: {
      discord: adapted('Becomes the bare image address, which Discord may preview.'),
      slack: adapted('Becomes a link to a web image, otherwise only its description.'),
    },
    example: '![Logo](https://x.y/logo.png)',
    output: {
      gfm: /!\[Logo\]\(https:\/\/x\.y\/logo\.png\)/,
      reddit: /!\[Logo\]\(https:\/\/x\.y\/logo\.png\)/,
      discord: /^https:\/\/x\.y\/logo\.png$/m,
      slack: /<https:\/\/x\.y\/logo\.png\|Logo>/,
      cm: /!\[Logo\]\(https:\/\/x\.y\/logo\.png\)/,
    },
  },
  {
    id: 'divider',
    label: 'Divider',
    uses: (node) => node.t === 'hr',
    fallbacks: {
      discord: adapted('Becomes a line of ─ characters. Discord has no divider.'),
      slack: adapted('Becomes a line of ─ characters. Slack has no divider.'),
    },
    example: 'Above\n\n---\n\nBelow',
    output: {
      gfm: /^---$/m,
      reddit: /^---$/m,
      discord: /^─{12}$/m,
      slack: /^─{12}$/m,
      cm: /^---$/m,
    },
  },
];

/** The flavors a document can be copied as, in the order the app lists them. */
/**
 * WhatsApp and Telegram, rule by rule: the note (null when the feature survives) and what the
 * compiler writes for the rule's example.
 */
const CHAT = {
  footnote: [
    '~Becomes [1], with the notes at the end.',
    /A\[1\]/,
    '~Becomes [1], with the notes at the end.',
    /A\\\[1\\\]/,
  ],
  alert: [
    '~Becomes a quote with a bold label.',
    /> \*Note\*/,
    '~Becomes a quote with a bold label.',
    />\*Note\*/,
  ],
  details: [
    '~Shown open, as a quote with a bold summary.',
    /Hidden text/,
    '~Shown open, as a quote with a bold summary.',
    /Hidden text/,
  ],
  spoiler: [
    '!Shown openly, after a bold "Spoiler:" label.',
    /\*Spoiler:\* secret/,
    null,
    /\|\|secret\|\|/,
  ],
  mermaid: [
    '!Not drawn. The diagram source shows as a code block.',
    /graph TD/,
    '!Not drawn. The diagram source shows as a code block.',
    /```mermaid/,
  ],
  table: [
    '~Becomes an aligned text grid in a code block.',
    /A {3}\| B/,
    '~Becomes an aligned text grid in a code block.',
    /A {3}\| B/,
  ],
  task: [
    '~Boxes become characters, so they cannot be ticked.',
    /☑ done/,
    '~Boxes become characters, so they cannot be ticked.',
    /☑ done/,
  ],
  del: [null, /~old~/, null, /~old~/],
  sup: ['!Shown as normal text.', /mc2 here/, '!Shown as normal text.', /mc2 here/],
  sub: ['!Shown as normal text.', /^H2O$/m, '!Shown as normal text.', /^H2O$/m],
  html: [
    '!HTML is ignored; its text stays.',
    /Press Ctrl now/,
    '!HTML is ignored; its text stays.',
    /Press Ctrl now/,
  ],
  comment: ['!The comment is removed.', /^text$/m, '!The comment is removed.', /^text$/m],
  'unsafe-tag': ['!' + UNSAFE_TAG, /^Hello {2}there$/m, '!' + UNSAFE_TAG, /^Hello {2}there$/m],
  'unsafe-attr': ['!' + UNSAFE_ATTR, /^Click here$/m, '!' + UNSAFE_ATTR, /^Click here$/m],
  heading: ['~Becomes a bold line.', /^\*Title\*$/m, '~Becomes a bold line.', /^\*Title\*$/m],
  'deep-heading': [
    '~All heading levels become a bold line.',
    /^\*Deep\*$/m,
    '~All heading levels become a bold line.',
    /^\*Deep\*$/m,
  ],
  image: [
    '~Becomes the description and address.',
    /Logo \(https/,
    '~Becomes a link to the picture.',
    /^\[Logo\]/m,
  ],
  divider: [
    '~Becomes a line of characters.',
    /^─{12}$/m,
    '~Becomes a line of characters.',
    /^─{12}$/m,
  ],
};
const chatNote = (note) => (note[0] === '!' ? lost : adapted)(note.slice(1));
for (const rule of RULES) {
  const [waNote, waOutput, tgNote, tgOutput] = CHAT[rule.id];
  if (waNote) rule.fallbacks.whatsapp = chatNote(waNote);
  if (tgNote) rule.fallbacks.telegram = chatNote(tgNote);
  Object.assign(rule.output, { whatsapp: waOutput, telegram: tgOutput });
}

/** Jira wiki markup, rule by rule, in the same shape as CHAT above. */
const JIRA = {
  footnote: ['~Becomes [1], with the notes at the end.', /A\\\[1\\\]/],
  alert: ['~Becomes a titled panel.', /\{panel:title=Note\}/],
  details: ['!Becomes a panel titled by the summary. It no longer collapses.', /title=More\}/],
  spoiler: ['!Shown openly, after a bold "Spoiler:" label.', /\*Spoiler:\* secret/],
  mermaid: ['!Not drawn. The diagram source shows as plain code.', /\{noformat\}\ngraph TD/],
  table: [null, /\|\|A\|\|B\|\|/],
  task: ['~Boxes become characters, so they cannot be ticked.', /\* ☑ done/],
  del: [null, /-old-/],
  sup: [null, /mc\{\^\}2\{\^\}/],
  sub: [null, /H\{~\}2\{~\}O/],
  html: ['!HTML is ignored; its text stays.', /Press Ctrl now/],
  comment: ['!The comment is removed.', /^text$/m],
  'unsafe-tag': ['!' + UNSAFE_TAG, /^Hello {2}there$/m],
  'unsafe-attr': ['!' + UNSAFE_ATTR, /^Click here$/m],
  heading: [null, /^h1\. Title$/m],
  'deep-heading': [null, /^h4\. Deep$/m],
  image: ['~Web images lose their description; others keep only that.', /^!https:.*logo\.png!$/m],
  divider: [null, /^----$/m],
};
for (const rule of RULES) {
  const [note, output] = JIRA[rule.id];
  if (note) rule.fallbacks.jira = chatNote(note);
  rule.output.jira = output;
}

/** GitHub is GFM, so it shares every note, and it also removes some HTML. */
for (const rule of RULES) {
  if (rule.fallbacks.gfm) rule.fallbacks.github = rule.fallbacks.gfm;
  rule.output.github = rule.output.gfm;
}
RULES.push({
  id: 'github-html',
  githubOnly: true, // the other flavors' notes for HTML are in the 'html' rule
  label: 'HTML GitHub removes',
  uses: (node) => node.t === 'el' && !node.close && !node.unsafe && githubRemoves(node),
  fallbacks: { github: lost('Removed, as GitHub does. The text stays.') },
  example: 'A <span style="color:red">red</span> word.',
  output: {
    gfm: /style="color:red"/,
    github: /<span>red<\/span>/,
    reddit: /^A red word\.$/m,
    discord: /^A red word\.$/m,
    slack: /^A red word\.$/m,
    whatsapp: /^A red word\.$/m,
    telegram: /^A red word\\\.$/m,
    jira: /^A red word\.$/m,
    cm: /style="color:red"/,
  },
});

export const FLAVORS = [
  'gfm',
  'github',
  'reddit',
  'discord',
  'slack',
  'whatsapp',
  'telegram',
  'jira',
  'cm',
];

/** How many times each rule's feature appears in the document: { alert: 2, table: 1, ... }. */
export function countFeatures(ast, rules = RULES) {
  const counts = {};
  const visit = (value) => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== 'object') return; // text, numbers: nothing to find
    for (const rule of rules) if (rule.uses(value)) counts[rule.id] = (counts[rule.id] || 0) + 1;
    Object.values(value).forEach(visit); // block children, list items, table cells, summaries
  };
  visit(ast);
  return counts;
}

/**
 * @typedef {object} Note
 * @property {string} id
 * @property {string} label
 * @property {'adapted'|'lost'} level
 * @property {number} count how many times the document uses the feature
 * @property {string} fallback what it becomes in this flavor
 */

/** The flavors where `tables: 'list'` changes what a table becomes. */
export const TABLE_STYLE_FLAVORS = ['discord', 'slack', 'whatsapp', 'telegram'];

const TABLE_AS_LIST = adapted('Becomes a list: each row is titled by its first cell.');

/**
 * Features the document uses that do not carry over cleanly, for each flavor.
 * Things that go wrong come first, then things that merely change shape.
 * @param {object[]} ast
 * @param {{type: string, label: string, fallbacks: object}[]} [notes] from extensions
 * @param {{tables?: 'grid'|'list'}} [options] how tables are written for chat apps
 * @returns {Record<Flavor, Note[]>}
 */
export function analyzeCompatibility(ast, notes = [], { tables } = {}) {
  const rules = [
    ...RULES,
    ...notes.map(({ type, label, fallbacks }) => ({
      id: type,
      label,
      fallbacks,
      uses: (node) => node.t === type,
    })),
  ];
  const counts = countFeatures(ast, rules);
  const byFlavor = {};
  for (const flavor of FLAVORS) {
    byFlavor[flavor] = rules
      .filter((rule) => counts[rule.id] && rule.fallbacks[flavor])
      .map((rule) => ({
        id: rule.id,
        label: rule.label,
        count: counts[rule.id],
        ...(rule.id === 'table' && tables === 'list' && TABLE_STYLE_FLAVORS.includes(flavor)
          ? TABLE_AS_LIST
          : rule.fallbacks[flavor]),
      }))
      .sort((a, b) => (a.level === b.level ? 0 : a.level === 'lost' ? -1 : 1));
  }
  return byFlavor;
}
