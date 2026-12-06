---
title: Convert Markdown in code with the Markdown Studio library
description: Convert Markdown to GitHub, Reddit, Discord, Slack, CommonMark, plain text or HTML from JavaScript with the editor's own parser. One file, no dependencies.
order: 6
group: For Developers
---

# Convert Markdown in code with the Markdown Studio library

The editor's converter is also a library. If a bot posts to Slack and Discord, a script builds release notes, or a site needs the same text in several formats, you can call the same parser and compilers from JavaScript instead of pasting by hand. It is one file with no dependencies, and it runs anywhere modern JavaScript does: Node.js 20 or newer, a worker or a build step.

## Get the file

The library lives in the `api/` folder of the [source code](https://github.com/voalc/markdown). Build it once and copy the result into your project:

```bash
git clone https://github.com/voalc/markdown.git
cd markdown
npm install
npm run build:api
```

That writes `api/dist/markdown-studio.mjs`, a single readable ES module. Copy it next to your code and import it. The [library's own README](https://github.com/voalc/markdown/tree/main/api) lists every function and option.

## Convert Markdown

Pass the text and the format you want. Every flavor is read at once, so the same input can contain GitHub tables, Reddit spoilers and Discord spoilers together.

```js
import { convert } from './markdown-studio.mjs';

const text = 'Hello **world** >!the butler did it!<';

convert(text, 'discord'); // Hello **world** ||the butler did it||
convert(text, 'slack'); //   Hello *world* *Spoiler:* the butler did it
convert(text, 'reddit'); //  Hello **world** >!the butler did it!<
```

## Choose the output

The second argument picks the format:

| Format     | What you get                                                   |
| ---------- | -------------------------------------------------------------- |
| `gfm`      | GitHub Flavored Markdown                                       |
| `reddit`   | Reddit Markdown, with an Old Reddit option (`{ strict: true }`) |
| `discord`  | Discord Markdown                                               |
| `slack`    | Slack mrkdwn, for the Slack API, webhooks and Block Kit        |
| `cm`       | Strict CommonMark                                              |
| `txt`      | Plain text                                                     |
| `html`     | An HTML fragment                                               |
| `document` | A complete, themed HTML page                                   |

## Several formats at once

`convertAll` parses the text once and returns every format you ask for, which is faster than calling `convert` repeatedly:

```js
import { convertAll } from './markdown-studio.mjs';

const { discord, slack } = convertAll(text, ['discord', 'slack']);
```

## See what a flavor loses

Some features do not exist everywhere: Slack has no spoilers, and Discord has no tables. `analyze` lists what would change or disappear in each flavor, the same report the editor shows before you copy:

```js
import { analyze } from './markdown-studio.mjs';

analyze(text).slack;
// [{ id: 'spoiler', label: 'Spoiler', level: 'lost', count: 1,
//    fallback: 'Shown openly, after a bold "Spoiler:" label.' }]
```

A `level` of `adapted` means the feature is written another way, and `lost` means it cannot be shown at all. Use the report to warn an author before a spoiler is shown openly in a chat message.

## Make a complete HTML page

The `document` format returns a standalone page with the editor's export themes. Pass a `theme` and a `title`, and call `themes()` for the list of theme ids:

```js
import { convert, themes } from './markdown-studio.mjs';

const page = convert(text, 'document', { theme: themes()[0].id, title: 'Release notes' });
```

The HTML formats cannot run script from the input: text is escaped, unknown tags are dropped and `javascript:` links are neutralised.

## Handle errors

Problems with the input throw a `ConversionError` with a `code` you can check: `INVALID_INPUT`, `INPUT_TOO_LARGE`, `INPUT_TOO_COMPLEX`, `UNKNOWN_FORMAT` or `UNKNOWN_THEME`. Text longer than 200,000 characters is refused by default; raise it with the `maxLength` option.

## Convert text from strangers safely

A few unusual inputs, such as tens of thousands of unclosed `[` characters in a row, make the parser slow in proportion to the square of their length. Normal documents are not affected. If you convert text you do not trust, run the conversion in a worker or a separate process that you can stop, or keep `maxLength` low.

Want to see what each flavor looks like first? [Open the editor](/) and compare them, or read [how GitHub, Reddit, Discord, Slack and CommonMark differ](/guide/markdown-flavors/).
