---
title: Convert Markdown in code with the Markdown Studio library
description: Convert Markdown to GitHub, Reddit, Discord, Slack, CommonMark, plain text or HTML from JavaScript with the editor's own parser. Install it from npm.
order: 6
group: For Developers
---

# Convert Markdown in code with the Markdown Studio library

The editor's converter is also a library. If a bot posts to Slack and Discord, a script builds release notes, or a site needs the same text in several formats, you can call the same parser and compilers from JavaScript instead of pasting by hand. It is one file with no dependencies, and it runs anywhere modern JavaScript does: Node.js 20 or newer, a worker or a build step.

## Install the library

Install it from npm:

```bash
npm i @voalc/markdown-studio
```

It is an ES module with TypeScript types. Import what you need by the package name:

```js
import { convert } from '@voalc/markdown-studio';
```

In CommonJS code, use `await import('@voalc/markdown-studio')` inside an async function. The [library's own README](https://github.com/voalc/markdown/tree/main/api) lists every function and option, with examples for browsers, files and chat webhooks.

## Upgrading from 2.x

In 3.x, `parse()` returns `{ t: 'doc', c: [...] }` instead of a list of blocks, list items are in `c` instead of `items`, and `analyze()` returns `{ flavors, warnings }`. HTML output also keeps more tags and attributes. Still on 2.x? Read the [2.x version of this guide](/guide/v2/convert-markdown-in-code/).

## Convert Markdown

Pass the text and the format you want. Every flavor is read at once, so the same input can contain GitHub tables, Reddit spoilers and Discord spoilers together.

```js
import { convert } from '@voalc/markdown-studio';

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
import { convertAll } from '@voalc/markdown-studio';

const { discord, slack } = convertAll(text, ['discord', 'slack']);
```

## See what a flavor loses

Some features do not exist everywhere: Slack has no spoilers, and Discord has no tables. `analyze` lists what would change or disappear in each flavor, the same report the editor shows before you copy:

```js
import { analyze } from '@voalc/markdown-studio';

analyze(text).flavors.slack;
// [{ id: 'spoiler', label: 'Spoiler', level: 'lost', count: 1,
//    fallback: 'Shown openly, after a bold "Spoiler:" label.' }]
```

A `level` of `adapted` means the feature is written another way, and `lost` means it cannot be shown at all. Use the report to warn an author before a spoiler is shown openly in a chat message.

`analyze` also returns `warnings`: the unsafe HTML that every output filters out. To get the converted text and those warnings in one call, use `convertDetailed`:

```js
import { convertDetailed } from '@voalc/markdown-studio';

const { output, warnings } = convertDetailed('<script>x</script>', 'html');
```

## Use it from the command line

Version 3.1.0 and later can convert a file without any code:

```bash
npx @voalc/markdown-studio slack release.md
npx @voalc/markdown-studio reddit post.md --strict -o post.reddit.md
git log -1 --format=%B | npx @voalc/markdown-studio discord --warnings
```

The first argument is a format from the table above. Without a file, or with `-`, the text is read from stdin. `-o` writes to a file, `--strict` indents code for Old Reddit, `--warnings` prints what is adapted, lost or filtered out to stderr, and `--help` and `--version` do what they say. `--extension` loads `slack-blocks`, `highlight`, `front-matter` or a JSON manifest file. No flag switches off the safety policy.

## Add extensions

Pass `extensions` to add syntax, such as `==highlight==` or front matter:

```js
import { convert, highlight } from '@voalc/markdown-studio';

convert('==important==', 'html', { extensions: [highlight()] }); // <p><mark>important</mark></p>
```

See [extensions](/guide/extensions/) for custom syntax written in JSON.

## Send Markdown to the Slack API

`slackBlocks()` adds a `slack-blocks` format that returns a Block Kit payload as a JSON string:

```js
import { convert, slackBlocks } from '@voalc/markdown-studio';

const body = convert('# Release\n\nFixed the bug.', 'slack-blocks', {
  extensions: [slackBlocks()],
});
await fetch(process.env.SLACK_WEBHOOK_URL, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body,
});
```

On the command line, add `--extension slack-blocks`. Other JSON formats can be [described in a manifest](/guide/extensions/).

## Make a complete HTML page

The `document` format returns a standalone page with the editor's export themes. Pass a `theme` and a `title`, and call `themes()` for the list of theme ids:

```js
import { convert, themes } from '@voalc/markdown-studio';

const page = convert(text, 'document', { theme: themes()[0].id, title: 'Release notes' });
```

The HTML formats run no script from the input unless an extension allows it: tags such as `<script>` and `<iframe>`, `on*` attributes and `javascript:` addresses are filtered out. Other tags and attributes, including `style` and forms, are kept, so sanitize or sandbox HTML made from strangers' text.

## Handle errors

Problems with the input throw a `ConversionError` with a `code` you can check: `INVALID_INPUT`, `INPUT_TOO_LARGE`, `INPUT_TOO_COMPLEX`, `UNKNOWN_FORMAT`, `UNKNOWN_THEME`, `INVALID_EXTENSION` or `EXTENSION_FAILED`. Text longer than 200,000 characters is refused by default; raise it with the `maxLength` option.

## Convert text from strangers safely

A few unusual inputs, such as tens of thousands of unclosed `[` characters in a row, make the parser slow in proportion to the square of their length. Normal documents are not affected. If you convert text you do not trust, run the conversion in a worker or a separate process that you can stop, or keep `maxLength` low.

Want to see what each flavor looks like first? [Open the editor](/) and compare them, or read [how GitHub, Reddit, Discord, Slack and CommonMark differ](/guide/markdown-flavors/).
