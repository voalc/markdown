# Markdown Studio as a library

Part of Voalc Markdown Studio, a tool by the [Voalc open source workshop](http://voalc.com/).

Convert Markdown between GitHub, Reddit, Discord, Slack and CommonMark flavors, plain text and HTML,
using the same parser and compilers as the [Markdown Studio editor](https://markdown.voalc.com/).
One file, no dependencies, no DOM, no network: it runs in Node 20+, a worker, a build script or a
test.

## Import only what you need

```js
import { toHtml } from '@voalc/markdown-studio/html';
import { toMarkdown } from '@voalc/markdown-studio/markdown'; // gfm, reddit, discord, cm
import { toChat } from '@voalc/markdown-studio/chat'; // discord, slack, whatsapp, telegram, jira
import { parse } from '@voalc/markdown-studio/parse';
```

These take no extensions and report no warnings; use the main import for those. Unsafe HTML is still filtered.

## Upgrading from 2.x

```js
// 2.x
const blocks = parse(text);
const items = list.items;
const flavorNotes = analyze(text).slack;

// 3.x
const blocks = parse(text).c; // parse() returns { t: 'doc', c: [...] }
const listItems = list.c; // each is { t: 'item', ... }
const slackNotes = analyze(text).flavors.slack; // also: .warnings
```

- Raw tags are no longer `{ t: 'html', tag, close, raw }` nodes. They are `el` nodes with
  attributes and children, `comment` nodes, and `htmlblock` blocks ([AST reference](../docs/ast.md)).
- `html` and `document` output now keep safe tags and attributes, including `style`, `id`, `class`
  and forms. If you show text from strangers, read [Safety](#safety).

## Install

```bash
npm i @voalc/markdown-studio
```

It needs Node.js 20 or newer (or any modern bundler, browser or worker). TypeScript types are
included.

## Quick start

```js
import { convert } from '@voalc/markdown-studio';

convert('Hello **world** >!spoiler!<', 'discord'); // 'Hello **world** ||spoiler||\n'
convert('Hello **world**', 'slack'); // 'Hello *world*\n'
convert('# Title', 'document', { theme: 'sepia' }); // a complete HTML page
```

## Command line

No install needed:

```bash
npx @voalc/markdown-studio slack release.md          # print the result
npx @voalc/markdown-studio reddit post.md --strict -o post.reddit.md
git log -1 --format=%B | npx @voalc/markdown-studio discord --warnings
```

```text
npx @voalc/markdown-studio <format> [file.md] [options]
```

`<format>` is one of `gfm`, `github`, `reddit`, `discord`, `slack`, `whatsapp`, `telegram`, `jira`, `cm`, `txt`, `html` or `document` (see the
table under [`convert()`](#convertmarkdown-to-options---string)). Without a file, or with `-`, the
text is read from stdin. After `npm i -g @voalc/markdown-studio` the command is `markdown-studio`.

| Flag                  | Meaning                                                            |
| --------------------- | ------------------------------------------------------------------ |
| `-o, --output <file>` | Write to a file instead of stdout                                  |
| `--strict`            | Old Reddit: indent code blocks by 4 spaces. Ignored by other formats |
| `--tables <style>`    | `grid` (default) or `list`, for `discord`, `slack`, `whatsapp` and `telegram` |
| `--warnings`          | Print what is adapted, lost or filtered out to stderr              |
| `--extension <x>`     | `slack-input`, `discord-input`, `jira-input`, `slack-blocks`, `highlight`, `front-matter` or a JSON manifest; repeatable |
| `--help`              | Show the usage                                                     |
| `--version`           | Show the version                                                   |

`--warnings` lists compatibility notes for `gfm`, `github`, `reddit`, `discord`, `slack` and `cm`, and
filtered HTML for every format. It does not change the output or the exit code.

The exit code is `0` on success. A bad call, an unreadable or unwritable file or a conversion error
prints one line to stderr and exits with `1`; the `-o` file is then left as it was.

Extensions are built in or plain JSON, and no flag turns the safety policy off. `slackBlocks()` (or `--extension slack-blocks`) adds the `slack-blocks` format, a Slack Block Kit payload; see the [extensions guide](https://markdown.voalc.com/guide/extensions/) for JSON output manifests. The library's
200,000-character limit applies. A file literally named `-` is read as `./-`.

## How to load it

The package is an ES module.

```js
// ES modules and TypeScript
import { convert, analyze } from '@voalc/markdown-studio';

// CommonJS: a dynamic import works on every supported Node version
const { convert } = await import('@voalc/markdown-studio'); // inside an async function
```

In a browser without a build step, load it from a CDN that serves npm packages:

```html
<script type="module">
  import { convert } from 'https://cdn.jsdelivr.net/npm/@voalc/markdown-studio@3/dist/markdown-studio.mjs';
  document.querySelector('#out').innerHTML = convert('# Hello', 'html');
</script>
<div id="out"></div>
```

## Examples

### Convert a file

```js
import { readFile, writeFile } from 'node:fs/promises';
import { convert } from '@voalc/markdown-studio';

const source = await readFile('notes.md', 'utf8');
await writeFile('notes.html', convert(source, 'document', { theme: 'sepia', title: 'Notes' }));
```

### Post to Slack and Discord

Each service gets its own format from the same text. The webhook addresses are yours.

```js
import { convertAll } from '@voalc/markdown-studio';

const { slack, discord } = convertAll('**Build passed** on `main`', ['slack', 'discord']);
const post = (url, body) =>
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

await post(process.env.SLACK_WEBHOOK_URL, { text: slack });
await post(process.env.DISCORD_WEBHOOK_URL, { content: discord }); // Discord allows 2,000 characters
```

### Warn before something is lost

```js
import { analyze } from '@voalc/markdown-studio';

const lost = analyze('Ending: >!the butler did it!<').flavors.slack.filter((note) => note.level === 'lost');
for (const note of lost) console.warn(`${note.label}: ${note.fallback}`);
```

### Handle bad input

```js
import { convert, ConversionError } from '@voalc/markdown-studio';

function toDiscord(text) {
  try {
    return convert(text, 'discord', { maxLength: 4000 });
  } catch (error) {
    if (error instanceof ConversionError && error.code === 'INPUT_TOO_LARGE') return null;
    throw error;
  }
}
```

## Read Slack mrkdwn

Use only one of `slackInput()`, `discordInput()` and `jiraInput()` at a time, because their rules
contradict each other. Two together throw `INVALID_EXTENSION`.

```js
import { convert, slackInput } from '@voalc/markdown-studio';

convert('*Hi* <https://voalc.com|Voalc>', 'gfm', { extensions: [slackInput()] });
// '**Hi** [Voalc](https://voalc.com)\n'
```

## Read a Discord message

```js
import { convert, discordInput } from '@voalc/markdown-studio';

convert('__note__ from <@123>', 'slack', { extensions: [discordInput()] });
// 'note from @user\n'
```

## Split a long chat message

```js
import { convertParts } from '@voalc/markdown-studio';

const parts = convertParts(markdown, 'discord', { number: true });
```

On the command line, `markdown-studio discord notes.md --split --number` prints the parts as a JSON array.

## Functions

### `convert(markdown, to, options?)` -> `string`

Parses `markdown` (every supported flavor is read at once) and writes it as one format.

| `to`       | Output                                                                  |
| ---------- | ----------------------------------------------------------------------- |
| `gfm`      | GitHub Flavored Markdown (tables, task lists, alerts, `<details>`)      |
| `github`   | GFM without the HTML github.com removes (`style`, `class`, `<form>`)    |
| `reddit`   | Reddit Markdown (`>!spoilers!<`, `^(superscript)`)                      |
| `discord`  | Discord (`\|\|spoilers\|\|`, headings up to level 3, no tables)         |
| `slack`    | Slack mrkdwn (for the Slack API, webhooks and Block Kit)                |
| `whatsapp` | WhatsApp formatting |
| `telegram` | Telegram Bot API MarkdownV2 |
| `jira` | Jira wiki markup (Server, Data Center) |
| `cm`       | Strict CommonMark (everything non-standard is downgraded)               |
| `txt`      | Plain text                                                              |
| `html`     | An HTML fragment (no `<html>` wrapper)                                  |
| `document` | A complete, themed, standalone HTML page                                |

| Option      | Applies to | Meaning                                                      |
| ----------- | ---------- | ------------------------------------------------------------ |
| `strict`    | `reddit`   | Indent code blocks by 4 spaces (old Reddit)                  |
| `tables`    | `discord`, `slack`, `whatsapp`, `telegram` | `grid` (default): a table in a code block. `list`: the first cell as a title, the others as `Header: value` |
| `theme`     | `document` | A theme id from `themes()`; default `github`                 |
| `title`     | `document` | Page title; default: the first heading                       |
| `forPrint`  | `document` | No script; spoilers shown and folds opened                   |
| `maxLength` | all        | Longest accepted input in characters; default `200000`       |
| `onWarning` | all        | Called for each filtered (or extension-kept) tag or attribute  |
| `extensions` | all       | See [Extensions](#extensions)                                |

### `convertAll(markdown, to?, options?)` -> `{ [format]: string }`

Several formats from one parse. `to` is a list of format ids; the default is every format except
`document`.

### `convertDetailed(markdown, to, options?)` -> `{ output, warnings }`

Like `convert()`, and also lists the unsafe HTML that was filtered out. Each warning has `code`
(`tag-stripped`, `attr-stripped`, or `unsafe-kept` when an extension let it through), `tag`, `attr`
for attributes, the 0-based `line` and a `message`. `convert()` and `convertAll()` report the same
through the `onWarning(warning)` option.

### `analyze(markdown, options?)` -> `{ flavors, warnings }`

What would not survive intact in each flavor: features the text uses that a flavor must rewrite
(`level: 'adapted'`) or cannot show (`level: 'lost'`), with a count and what it becomes. The same
report the editor shows before you copy. `warnings` lists the unsafe HTML that is filtered out.

```js
analyze('| a |\n|---|\n| 1 |').flavors.discord;
// [{ id: 'table', label: 'Tables', level: 'adapted', count: 1, fallback: '...' }]
```

### Also exported

`parse(markdown)` returns the syntax tree (see [docs/ast.md](../docs/ast.md)). `formats()`,
`themes()` and `flavors()` list what is available. `DEFAULT_MAX_LENGTH` and `ConversionError` are
described below. Types ship in `index.d.ts`.

## Extensions

Extensions add syntax or change how it is written. Pass them per call, or once to
`createProcessor()`.

```js
import { createProcessor, frontMatter, highlight } from '@voalc/markdown-studio';

const processor = createProcessor({ extensions: [frontMatter(), highlight()] });
const source = '---\ntitle: Notes\n---\n\nThis is ==important==.';

processor.convert(source, 'html'); // '<p>This is <mark>important</mark>.</p>'
processor.parse(source).c[0].data; // { title: 'Notes' }
```

| Bundled         | What it does                                                                     |
| --------------- | -------------------------------------------------------------------------------- |
| `frontMatter()` | Reads the `---` block at the top. GitHub output keeps it; other outputs omit it. |
| `highlight()`   | `==text==` becomes `<mark>` in HTML, stays as written for GitHub, else plain.    |
| `rawHtml()`     | Turns the safety policy off. Read the warning below first.                       |

> **`rawHtml()` is dangerous.** Every output, HTML included, can then carry scripts, iframes, event
> handlers and `javascript:` addresses that **run external code** wherever it is opened. Use it only
> on text you wrote or fully trust. It prints a console warning, and each item kept is reported as an
> `unsafe-kept` warning.

Your own extension is a plain object. Extensions are JavaScript you run yourself and are not
sandboxed, so use only code you trust.

```js
const mention = {
  name: 'mention',
  inline: [
    {
      match(text, i) {
        const found = /^@(\w+)/.exec(text.slice(i));
        return found && { node: { t: 'mention', who: found[1] }, next: i + found[0].length };
      },
    },
  ],
  render: {
    mention: {
      html: (node, { escape }) => `<b>@${escape(node.who)}</b>`,
      gfm: (node) => `@${node.who}`,
      txt: (node) => node.who,
    },
  },
};
```

An extension can also list `dialects` (see the [extensions guide](../site/guide/extensions.md)); pass a dialect's name as `to`.

Give a renderer for every format you care about: a format without one writes the node's children,
or nothing. Escape text you put into HTML.

### Extensions from JSON

`declarativeExtension(manifest)` builds an extension from plain data. It cannot run code or allow
unsafe HTML. The library does not download anything: read the JSON yourself and pass it in.

```js
const inserts = declarativeExtension({
  format: 1,
  name: 'inserts',
  inline: [{ name: 'ins', open: '++', close: '++', tag: 'ins' }],
  blocks: [{ name: 'note', marker: 'note', tag: 'aside' }], // :::note ... :::
});
convert('++new++', 'html', { extensions: [inserts] });
```

## Errors

Every problem the caller can cause throws a `ConversionError` with a `code` to switch on:

| `code`              | Cause                                                              |
| ------------------- | ------------------------------------------------------------------ |
| `INVALID_INPUT`     | `markdown` is not a string, or `maxLength` is not positive         |
| `INPUT_TOO_LARGE`   | The text is longer than `maxLength`                                |
| `INPUT_TOO_COMPLEX` | Nested so deeply (thousands of levels) that it overflows the stack |
| `UNKNOWN_FORMAT`    | `to` is not in `formats()`; the message lists the valid ones       |
| `UNKNOWN_THEME`     | `theme` is not in `themes()`                                       |
| `INVALID_EXTENSION` | An extension or JSON manifest is not valid                         |
| `EXTENSION_FAILED`  | An extension's hook, rule or renderer threw                        |

## Safety

- **HTML output is built to run no script**, unless you pass an extension with `allow` or
  `allowUnsafe` (such as `rawHtml()`). Unsafe tags (`script`, `iframe`, `style`, ...), `on*`
  attributes and `javascript:` addresses are left out. The tests check this.
- **It is not a full sanitizer for strangers' pages.** Everything else passes through: `style`,
  `id`, `class`, forms with password fields that post to another site, and remote pictures. Text
  can therefore imitate or cover your page. If that matters, sanitize the output with your own
  allowlist, or show it in a sandboxed iframe.
- **Input size is capped** (200,000 characters by default). A cap bounds memory, not time.
- **Untrusted input needs a timeout.** A few strange inputs make the parser slow in proportion to
  the square of their length (for example tens of thousands of unclosed `[` or `>!` in a row: about
  10 seconds at 80,000 characters). Ordinary documents are not affected, and a call cannot be
  interrupted from inside JavaScript. If you convert text from strangers, run it in a worker or a
  child process that you can stop, or lower `maxLength`.

## Not included

The editor's paste converter (HTML -> Markdown) needs a browser DOM and is not part of the
library.

## Versions

New versions are published from the `main` branch of the
[repository](https://github.com/voalc/markdown) whenever the package contents change. Automatic
releases are patch versions; larger changes get a new minor or major number, set by a maintainer.

## Building

To build the bundle yourself:

```bash
npm run build:api   # writes api/dist/markdown-studio.mjs: one readable ES module
```

The library imports the editor's source directly, so the two can never disagree. A test builds the
bundle, loads it with no DOM and checks every format against the source.
