---
title: Markdown extensions in Markdown Studio
description: Turn on highlighting and front matter, or write a JSON extension that adds your own Markdown syntax, pinned to one commit and checked by checksum.
order: 8
group: For Developers
---

# Extensions: add your own Markdown syntax

Extensions add syntax that GitHub, Reddit and the other flavors do not share. Open the **⋮** menu and choose **Extensions…**. What you switch on applies to the preview, the **Output** tab, **Copy** and export, and your browser remembers it. The rich text editor ignores extensions on purpose: it shows the syntax as you typed it, so an edit cannot lose it.

## Built in

| Extension | What it does |
| --- | --- |
| Read Slack mrkdwn | Treats your text as a Slack message, so you can copy it as any format. `*bold*`, `~strike~`, `<url\|label>`, mentions, `•` bullets and line breaks are understood. |
| Read Discord messages | Treats your text as a Discord message. `__underline__`, `-#` small text, mentions, custom emoji, timestamps, quotes and line breaks are understood. |
| Read Jira markup | Treats your text as Jira wiki markup: headings, formatting, links, lists, tables, quotes, panels and code. Colours are dropped. Turn it off for ordinary Markdown. |
| Highlighted text | `==text==` is highlighted in the preview and HTML. GitHub output keeps the `==` signs; other formats keep the words. |
| Front matter | The `---` settings block at the very top is hidden. GitHub output keeps it as written; other formats leave it out. |

### Convert a Slack message to another format

In Voalc Markdown Studio, open **Extensions**, turn on **Read Slack mrkdwn**, paste the message into the **Markdown** editor and pick a format chip. While it is on, `*one asterisk*` means bold, so turn it off for ordinary Markdown, and do not edit in **Rich text** mode, which writes ordinary Markdown.

On the command line: `npx @voalc/markdown-studio gfm message.txt --extension slack-input`.

### Convert a Discord message to another format

Turn on **Read Discord messages** and paste into the **Markdown** editor. Some things cannot be carried over:

- A message holds ids, not names, so mentions become `@user`, `@role` and `#channel`.
- Custom emoji become `:name:`, and timestamps become a date in UTC.
- Small text is written as `<sub>`, and underline as `<u>`. Formats without them keep only the words.

Turn it off for ordinary Markdown, where `__text__` means bold.

Only one **Read …** extension can be on at a time, because their rules contradict each other: turning one on turns the other off.

While a **Read …** extension is on, rich-text paste is switched off: the **Paste rich text** button is hidden and pasting keeps the plain text, so the signs the extension reads are not escaped.

## Extensions from a repository

The website offers only extensions that its maintainer has reviewed and approved. The list is empty for now.

When you switch one on, Voalc Markdown Studio first shows the address it will download from and waits for you to agree. The host (GitHub or GitLab) sees your IP address; your drafts are not sent. Each approved extension is pinned to one commit and the SHA-256 checksum of its file, checked on download and on every load. A change in the repository does not reach you until the maintainer approves it, and then you are asked again.

## Write one

An extension for the website is a single JSON file. It is data, not code: it cannot run scripts, read your drafts or show HTML that the safety policy filters out.

```json
{
  "format": 1,
  "name": "sample",
  "version": "1.0.0",
  "title": "Sample: inserts and notes",
  "about": "++text++ is underlined; :::note makes a side note",
  "inline": [{ "name": "ins", "open": "++", "close": "++", "tag": "ins" }],
  "blocks": [{ "name": "note", "marker": "note", "tag": "aside" }]
}
```

[Example Repo](https://github.com/amalbenny/md-studio-ext-sample)

| Field | Rule |
| --- | --- |
| `format` | Always `1`. |
| `name`, and each rule's `name` | 1 to 30 lower-case letters, digits or hyphens, starting with a letter. Rule names must differ. |
| `version`, `title`, `about` | Shown in the dialog. Raise `version` on every change. |
| `inline` rules | `open` and `close` are 2 to 4 punctuation characters. Quotes, underscores, backticks and backslashes are not allowed. |
| Inline `tag` | `mark`, `ins`, `del`, `sub`, `sup`, `kbd`, `samp`, `var`, `abbr`, `small`, `u`, `s`, `strong`, `em` or `span`. |
| `blocks` rules | `marker` is a word. A line `:::marker` opens the block and `:::` closes it, within 2,000 lines. |
| Block `tag` | `div`, `aside`, `section` or `blockquote`. |

## Choose what each flavor writes

Without instructions, GitHub output keeps your source and the other flavors keep the words. Add `as` to a rule to change that:

```json
"as": { "gfm": "tag", "reddit": { "open": "*", "close": "*" } }
```

| Value | Writes |
| --- | --- |
| `"tag"` | The rule's HTML tag, such as `<ins>text</ins>`. GitHub and CommonMark only. |
| `"keep"` | Your source, unchanged. |
| `"text"` | The words only. |
| `"quote"` | A block as a quote. |
| `{ "open": "~~", "close": "~~" }` | The words between these markers. |

A flavor that cannot show your syntax as it is gets a warning in Markdown Studio, and `validate` lists them.

## Add a dialect

A dialect is a new output format with its own chip and **Copy** item. `base` is the format it starts from: `gfm`, `reddit`, `discord`, `slack`, `cm`, or `txt` to build from plain text. `styles` then sets how `strong`, `em`, `del`, `sup`, `sub`, `spoiler`, `heading`, `link` and `quote` are written. In a link, `{url}` becomes the address.

```json
"dialects": [
  {
    "name": "bbcode",
    "label": "BBCode",
    "base": "txt",
    "styles": {
      "strong": { "open": "[b]", "close": "[/b]" },
      "link": { "open": "[url={url}]", "close": "[/url]" }
    }
  }
]
```

Rules can name a dialect in `as`. Markers are up to 40 characters, without `<`, `](` or line breaks.

A file holds 1 to 20 rules and at most 32 KB. Inside a block, text is read as paragraphs: bold and links work, but lists and headings stay as typed. In HTML the tag gets the class `x-` plus the rule name. GitHub output keeps your source, and Reddit, Discord, Slack, CommonMark and plain text keep the words.

## Publish and pin

Extension owner:

1. From a clone of [Markdown Studio](https://github.com/voalc/markdown), check the file: `npm run extension -- validate path/to/extension.json`
2. Put it in a public GitHub or GitLab repository, commit and push.
3. Send the maintainer the repository name and the full 40-character commit (`git rev-parse HEAD`).

Maintainer, to add or upgrade:

1. Download and review, changing nothing: `npm run extension -- pin owner/repo <full commit>`
2. Check that the commit is on the owner's own branch. GitHub also serves a fork's commits under the original address.
3. Record it: run the same command with `--write`.
4. Run `npm run check`, commit `src/js/extensions/approved.js` and deploy.

For a new entry, add `--host gitlab` or `--file path/to/extension.json` if needed; an upgrade remembers both. `npm run extension -- verify` downloads every approved file again and checks it.

## In your own code

The [library](/guide/convert-markdown-in-code/) takes the same JSON through `declarativeExtension()`, and also accepts extensions written in JavaScript. It downloads nothing: you read the file and pass it in.

[Open the editor](/) and switch one on.

## JSON output: Slack Block Kit and more

Many platforms take JSON instead of text. Switch on **Slack Block Kit** in the Extensions menu, or use the library or command line, to get a payload for the Slack API:

```bash
npx @voalc/markdown-studio slack-blocks release.md --extension slack-blocks
```

For the input `# Release` followed by a paragraph `**Fixed** the bug.`, the result is:

```json
{
  "blocks": [
    { "type": "header", "text": { "type": "plain_text", "text": "Release" } },
    { "type": "section", "text": { "type": "mrkdwn", "text": "*Fixed* the bug." } }
  ]
}
```

Headings become header blocks, `---` becomes a divider, a picture on its own line becomes an image block and everything else a section. Slack downloads pictures itself, so only `http` and `https` addresses work: a `data:` or relative picture keeps just its description. A picture inside a sentence or a link stays a link. A section longer than 3,000 characters is split, and more than 50 blocks is an error. The **Preview** and **Output** tabs show the block count. Tables arrive as aligned text in a code block.

### Describe your own JSON format

A dialect with a `json` object needs no code. This one writes a Discord webhook body:

```json
{
  "format": 1,
  "name": "discord-embeds",
  "dialects": [
    {
      "name": "discord-embeds",
      "label": "Discord embeds",
      "base": "discord",
      "json": {
        "root": { "embeds": "{items}" },
        "default": { "description": "{text}" },
        "maxText": 4096,
        "maxItems": 10
      }
    }
  ]
}
```

| Key         | Meaning                                                       |
| ----------- | ------------------------------------------------------------- |
| `root`      | The whole document; the string `"{items}"` becomes the list   |
| `default`   | Template for each top-level block                             |
| `heading`, `divider`, `code`, `quote`, `list`, `table` | Optional templates for that kind of block |
| `image`     | Template for each web picture on its own, using `{url}` and `{alt}` |
| `maxText`   | Longer text is split into more items (default 3000)           |
| `maxPlain`  | Longer `{plain}` text uses `default` instead (default 150)    |
| `maxItems`  | More items than this is an error (default 50)                 |

`{text}` is the block in the `base` format and `{plain}` is its words only. Save the manifest as a file and load it with `--extension discord-embeds.json`.

