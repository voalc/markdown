---
title: "Markdown flavors compared: GitHub, Reddit, Discord, Slack"
description: How GitHub, Reddit, Discord, Slack and CommonMark differ for tables, spoilers, headings and code, and how Markdown Studio converts between them.
order: 3
group: Exporting & Flavors
---

# GitHub, Reddit, Discord, Slack and CommonMark: how Markdown flavors differ

"Markdown" is not one language. The same text can look right on GitHub, lose its spoilers on Reddit, lose its tables on Discord and show raw symbols in a strict CommonMark renderer. Voalc Markdown Studio reads your text once and writes it back out in the flavor you pick, so you do not have to fix it by hand each time.

## What changes between flavors

This table shows what Markdown Studio writes for each flavor when your text uses a feature.

| Feature | GitHub | Reddit | Discord | Slack | CommonMark |
| --- | --- | --- | --- | --- | --- |
| Tables | Pipe table | Pipe table | Aligned grid in a code block | Aligned grid in a code block | Aligned grid in a code block |
| Task lists | `[ ]` and `[x]` | ☐ and ☑ | ☐ and ☑ | ☐ and ☑ | ☐ and ☑ |
| Strikethrough | `~~text~~` | `~~text~~` | `~~text~~` | `~text~` | Plain text, marker dropped |
| Superscript | `<sup>` tag | `^(text)` | Plain text | Plain text | Plain text |
| Subscript | `<sub>` tag | Plain text | Plain text | Plain text | Plain text |
| Spoilers | `<details>` block | `>!text!<` | `\|\|text\|\|` | Bold "Spoiler:" label | Bold "Spoiler:" label |
| Alerts (note, tip, warning) | `> [!NOTE]` quote | Quote with a bold label | Quote with a bold label | Quote with a bold label | Quote with a bold label |
| Headings | Levels 1 to 6 | Levels 1 to 6 | Levels 1 to 3 (deeper ones become level 3) | Bold line | Levels 1 to 6 |
| Images | `![alt](url)` | `![alt](url)` | Bare address | Link to the image | `![alt](url)` |
| Dividers | `---` | `---` | Line of ─ characters | Line of ─ characters | `---` |
| Mermaid diagrams | Drawn | Shown as a code block | Shown as a code block | Shown as a code block | Shown as a code block |
| HTML tags | Kept | Tags removed, text kept | Tags removed, text kept | Tags removed, text kept | Kept |

A few more differences:

- **Collapsible sections.** A `<details>` block stays as it is on GitHub. Reddit has no equivalent, so each paragraph becomes its own spoiler. CommonMark gets a block quote.
- **Code blocks.** Every flavor writes fenced code blocks (Slack drops the language name), except in Reddit's old-Reddit strict mode, which uses four-space indentation.
- **Lists.** Reddit output indents continuation lines by four spaces so they stay inside the list item on old Reddit.
- **Reddit names.** Mentions like `u/name` and `r/name` are plain text for Reddit, which links them itself, and become links to reddit.com for the other flavors.

### Discord

Discord reads most everyday Markdown: bold, italic, strikethrough, quotes, lists, links and fenced code. What differs:

- Spoilers are written `||like this||`. You can type them that way or as `>!like this!<`; the editor reads both. A collapsible section becomes one spoiler per paragraph.
- Headings work up to level 3. Levels 4 to 6 would show their `#` characters, so they become level 3.
- There are no tables, so a table becomes an aligned grid inside a code block.
- Link titles are dropped, because text after the address would break the link. An image becomes its bare address, which Discord shows as a preview.

### Slack (mrkdwn)

Slack's own format, called mrkdwn, is not Markdown with a few changes. The syntax is different:

- Bold is `*text*` and italic is `_text_`. Strikethrough is a single `~text~`.
- Links are written `<https://example.com|text>`. Images become links to the image.
- There are no headings (each becomes a bold line), no tables (an aligned grid in a code block) and no spoilers (shown openly, after a bold "Spoiler:" label). Bullets and numbers are typed out as text.
- Code blocks keep their text but lose their language name, which Slack would show as part of the code.
- `&`, `<` and `>` are written as `&amp;`, `&lt;` and `&gt;`, because Slack reads `<` as the start of a link or mention. Slack has no backslash escape, so `\*` is just `*`.

mrkdwn is the format for Slack apps, bots, incoming webhooks and Block Kit. Slack's own message box does not turn `<url|text>` into a link, so to paste formatted text there, use **Rich text** instead.

### HTML and safety

Slack and WhatsApp have no backslash escape. A `*`, `_`, `~` or backtick that you escaped is copied with invisible zero-width spaces around it, so it shows as typed. Remove them if you paste the result into code.

**GFM** output keeps your HTML tags and attributes as written. **GitHub** output leaves out what github.com removes when it shows a page, such as `style` and `class` attributes and `<form>` tags.

In both, entities such as `&copy;` stay as you typed them. The other flavors turn entities into the real characters, and emoji shortcodes become emoji everywhere.

Parts that could run code, such as `<script>`, `<iframe>`, `onclick` and `javascript:` addresses, are filtered out of every output. They stay in your text, and Markdown Studio lists what it filtered out and on which line.

### Extension syntax

`==highlighted text==`, front matter and custom syntax are not part of any flavor here until you switch them on. See [extensions](/guide/extensions/).

### Slack Block Kit (JSON)

Apps and webhooks can also take blocks. The [Slack Block Kit extension](/guide/extensions/) writes your document as header, section and divider blocks, so you do not build the JSON by hand.

## Preview each format

The format chips also work in the **Preview** tab. Choose **Slack** and Voalc Markdown Studio draws the Slack message it would copy: headings as bold lines, tables as a code grid or a list, spoilers in the open. **GFM** shows the full preview. The other views are a close likeness, not the platform's own renderer, so send a test message when the layout matters.

## Tables as a list

A code grid keeps columns lined up, but it wraps badly on a phone and shows no formatting. For Discord, Slack, WhatsApp and Telegram, Voalc Markdown Studio can write a list instead: choose **Tables as: List** in the **Output** tab. The app remembers your choice.

The first cell of each row becomes a bold title, and the other cells follow as `Header: value`. Formatting and links in cells are kept, as far as the chat app supports them, and empty cells are left out. A table with one column becomes its header over a bulleted list. Code grid is the default, and GitHub, Reddit, Jira and CommonMark output does not change.

## Jira wiki markup

Choose the **Jira** chip, or **Jira wiki markup** in the Copy menu, to turn release notes or a spec into `h1.` headings, `*bold*`, `||table||` rows and `{code}` blocks. Jira Server, Data Center and legacy text fields read it. Jira Cloud's editor does not, so use **Rich text** there.

## WhatsApp and Telegram

Both are output formats, in the Output tab, the Copy menu, the library and the command line.

| You write     | WhatsApp             | Telegram (MarkdownV2)  |
| ------------- | -------------------- | ---------------------- |
| `**bold**`    | `*bold*`             | `*bold*`               |
| `*italic*`    | `_italic_`           | `_italic_`             |
| `~~strike~~`  | `~strike~`           | `~strike~`             |
| `[text](url)` | `text (url)`         | `[text](url)`          |
| `\|\|hidden\|\|`  | shown, with a label  | `\|\|hidden\|\|`           |
| Heading       | bold line            | bold line              |
| Table         | text grid in a block | text grid in a block   |

Telegram output is for bots: send it with `parse_mode` set to `MarkdownV2`. Characters such as `.`, `!` and `-` are escaped with a backslash, which the Bot API requires.

## Footnotes

GitHub footnotes (`text[^1]` with `[^1]: the note`) stay as they are in GitHub output and become linked notes in HTML. Other formats show `[1]` and list the notes at the end. In the rich editor the notes are read-only; edit them in Markdown mode.

## See what will change before you copy

You do not have to remember the table. When your text uses something a flavor cannot show as it is, Markdown Studio tells you:

- The **GFM**, **Reddit**, **Discord**, **Slack** and **CommonMark** chips and the matching items in the **Copy** menu show a small number: how many features change for that flavor. The number is amber when something stops working, such as a Mermaid diagram that is no longer drawn, and grey when a feature only changes shape, such as an alert that becomes a quote. Hover or long-press for the list.
- In the **Output** tab, a thin strip above the text names the features for the flavor on screen. Open it to see one line for each, with what it becomes.
- The message after you copy says how many features changed.

The Markdown that is copied is the same with or without the warnings. They only explain it.

## Pick a flavor in Markdown Studio

1. Write or paste your text in the editor. The preview updates as you type.
2. Open the **Copy** menu at the top right.
3. Choose **GitHub Markdown**, **Reddit Markdown**, **Discord Markdown**, **Slack mrkdwn** or **CommonMark**. The converted text is on your clipboard.

For old Reddit, turn on **Old Reddit strict mode** in the same menu. The **Output** tab next to **Preview** shows the converted text for each format before you copy it. For Discord, Slack and Telegram, a line above the text compares its length with the limit (**Preview** shows the same line): 2,000 characters for a Discord message without Nitro, 4,096 for Telegram (not counting formatting signs), and 4,000 recommended for Slack. When a message is longer, **Split into parts** cuts it between blocks where it can, keeps code blocks and formatting valid in each part, and gives every part its own **Copy** button.
![Markdown Studio Copy menu showing Old Reddit strict mode toggle](/guide/markdown-flavors/assets/image.png)

The menu also has **Rich text**, which copies formatted text for Docs, Notion, Gmail and Slack, and **Plain text**, which copies the words without any formatting.

[Open the editor](/) and try your own text.
