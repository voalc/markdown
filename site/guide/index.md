---
title: "Voalc Markdown Studio guides: flavors, tables, paste"
description: Guides to the free Markdown Studio editor: paste from Word or Excel, convert GitHub, Reddit and CommonMark flavors, and export themed HTML or PDF.
order: 0
---

# Voalc Markdown Studio guides

Voalc Markdown Studio is a free Markdown editor that keeps one document and writes it out in the flavor each place needs: rich text, GitHub Markdown, Reddit Markdown, Discord Markdown, Slack mrkdwn, CommonMark, or a themed HTML page or PDF. Nothing you type leaves your browser.

These guides explain how it works and how to get the most out of it. Need JSON for an API? The [Slack Block Kit extension](/guide/extensions/) writes a ready payload.

[Open the editor](/) in another tab to follow along.
It is built by the [Voalc open source workshop](http://voalc.com/).

## Getting started

These guides are for anyone who writes Markdown in more than one place: developers keeping a README on GitHub, people posting on Reddit, writers moving text between Word, Google Docs, Notion and Slack, and anyone who has pasted a spreadsheet table into a document and ended up with a mess. You do not need to know Markdown first. The **Rich text** editor lets you format with a toolbar, and it edits the same document as the **Markdown** editor, so you can switch between them at any time.

The workflow is the same every time. Write or paste your text into either editor. The live preview updates as you type, and the **Output** tab next to **Preview** shows exactly what each format will contain. When it looks right, open the **Copy** menu to copy it as rich text, plain text, GitHub, Reddit, Discord or CommonMark Markdown, or Slack mrkdwn. To keep the document, use the **⋮** menu to save a `.md` file or export a themed HTML page or PDF.

Not sure where to begin? If your text lives in another app, start with [pasting from Word, Google Docs or a web page](/guide/paste-to-markdown/). If it has to look right on a specific site, read [how Markdown flavors differ](/guide/markdown-flavors/). Every guide ends with a link back to the editor, so you can try each step on your own text. To send someone a document, see [sharing it as a link](/guide/share-links/).

![Editor with Preview side by side](/guide/directory/assets/live-editor-preview.png)

## Guides by topic

{{guides}}

### Common tasks

- **Write a GitHub README:** draft it, check tables and task lists in the preview, then copy GitHub Markdown.
- **Post on Reddit:** write once and copy Reddit Markdown, using the strict mode for Old Reddit. See [flavor differences](/guide/markdown-flavors/).
- **Move a Word or Google Docs draft to Markdown:** [paste it in](/guide/paste-to-markdown/) and fix any headings.
- **Turn spreadsheet data into a table:** [copy the range and paste](/guide/excel-tables/).
- **Hand a document to someone:** [export HTML or PDF](/guide/export-html-pdf/), or [share a link](/guide/share-links/).
- **Convert many files in a script:** [use the library or command line](/guide/convert-markdown-in-code/).

## Frequently asked questions

### Is Markdown Studio free, and is my text private?

Yes to both. Markdown Studio is free and open source under the MIT license. Everything you type is processed in your browser and is never uploaded. Your drafts are kept in your browser's own storage on this device (see [drafts and autosave](/guide/drafts-autosave/)). Apart from loading the app itself, the only network request it can make is for Mermaid diagrams: the first time a diagram appears, the Mermaid library is downloaded from a CDN so it can be drawn. Your text is not sent with that request.

### Which Markdown flavors does Markdown Studio support?

You can copy your document as GitHub Markdown, Reddit Markdown (with an Old Reddit strict mode), Discord Markdown, Slack mrkdwn or CommonMark. You can also copy it as rich text for Docs, Notion, Gmail and Slack, or as plain text. Each flavor treats tables, task lists, spoilers and superscripts differently. The guide [GitHub, Reddit, Discord, Slack and CommonMark: how Markdown flavors differ](/guide/markdown-flavors/) has the full comparison.

### Are my drafts saved if I refresh or close the tab?

Yes. Each document is a draft in a tab above the editor, and Markdown Studio saves every draft in your browser while you type. After a refresh, a crash or a restart, the tabs and their text are back as you left them. Drafts stay in that browser on that device, so another browser or a private window does not see them, and clearing the site's data deletes them. The guide [Keep several drafts in tabs, saved as you type](/guide/drafts-autosave/) has the details and the limits.

### Can I use Markdown Studio offline?

Yes. Open Markdown Studio once with a connection and your browser keeps a copy of the editor and these guides, so they open offline from then on. Browsers such as Chrome, Edge and Safari can also install it as an app, from the install icon in the address bar or the browser menu. The editor is a single HTML file with no runtime dependencies, so you can also build it from the [source code](https://github.com/voalc/markdown) with `npm run build` (Node.js 20 or newer) and open `dist/index.html` from your computer. Mermaid diagrams need the internet the first time you draw one; after that they work offline too.


