---
title: "Markdown flavors compared: GitHub, Reddit, CommonMark"
description: How GitHub, Reddit and CommonMark Markdown differ for tables, task lists, spoilers, superscripts and code, and how Markdown Studio converts between them.
order: 3
group: Exporting & Flavors
---

# GitHub, Reddit and CommonMark: how Markdown flavors differ

"Markdown" is not one language. The same text can look right on GitHub, lose its spoilers on Reddit and show raw symbols in a strict CommonMark renderer. Markdown Studio reads your text once and writes it back out in the flavor you pick, so you do not have to fix it by hand each time.

## What changes between flavors

This table shows what Markdown Studio writes for each flavor when your text uses a feature.

| Feature | GitHub | Reddit | CommonMark |
| --- | --- | --- | --- |
| Tables | Pipe table | Pipe table | Aligned plain text |
| Task lists | `[ ]` and `[x]` | ☐ and ☑ | ☐ and ☑ |
| Strikethrough | `~~text~~` | `~~text~~` | Plain text, marker dropped |
| Superscript | `<sup>` tag | `^(text)` | Plain text |
| Subscript | `<sub>` tag | Plain text | Plain text |
| Spoilers | `<details>` block | `>!text!<` | Bold "Spoiler:" label |
| Alerts (note, tip, warning) | `> [!NOTE]` quote | Quote with a bold label | Quote with a bold label |
| Inline HTML tags | Kept | Removed | Kept |

A few more differences:

- **Collapsible sections.** A `<details>` block stays as it is on GitHub. Reddit has no equivalent, so each paragraph becomes its own spoiler. CommonMark gets a block quote.
- **Code blocks.** All three use fenced code blocks, except in Reddit's old-Reddit strict mode, which uses four-space indentation.
- **Lists.** Reddit output indents continuation lines by four spaces so they stay inside the list item on old Reddit.
- **Reddit names.** Mentions like `u/name` and `r/name` are plain text for Reddit, which links them itself, and become links to reddit.com for the other flavors.

Emoji shortcodes and HTML entities become real characters in every flavor, so the result works anywhere.

## Pick a flavor in Markdown Studio

1. Write or paste your text in the editor. The preview updates as you type.
2. Open the **Copy** menu at the top right.
3. Choose **GitHub Markdown**, **Reddit Markdown** or **CommonMark**. The converted text is on your clipboard.

For old Reddit, turn on **Old Reddit strict mode** in the same menu. The **Output** tab next to **Preview** shows the converted text for each format before you copy it.

The menu also has **Rich text**, which copies formatted text for Docs, Notion, Gmail and Slack, and **Plain text**, which copies the words without any formatting.

[Open the editor](/) and try your own text.
