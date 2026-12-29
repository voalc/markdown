# Changelog

All notable changes are listed here. Format: [Keep a Changelog](https://keepachangelog.com/);
versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Fixed

- Unsafe HTML in a table cell inside `<details>` is now filtered out of GFM output.

### Changed

- Only one **Read …** extension works at a time. In the app, turning one on turns the other off; the library and the command line report an error for two.
- The library is minified and split: `/parse`, `/html`, `/markdown` and `/chat` entry points load only what they use. The main import is unchanged.
- While a **Read …** extension is on, pasting keeps the plain text and the **Paste rich text** button is hidden.

### Added

- A **GitHub** format (`github`): GFM without the HTML that github.com removes, such as `style` and `class` attributes and `<form>` tags. GFM output is unchanged.
- **Read Slack mrkdwn**, a built-in extension: convert a Slack message to any format, in the app, the library (`slackInput()`) and the CLI (`--extension slack-input`).
- The **Preview** tab follows the format chips: see the message as Discord, Slack, WhatsApp, Telegram, Jira, Reddit, CommonMark or plain text would show it. **Copy** then copies that format.
- Tables can be written as a list instead of a code grid for Discord, Slack, WhatsApp and Telegram: **Tables as** in the Output tab, the `tables` option in the library and `--tables` in the CLI.
- A long Discord, Slack or Telegram message can be split into parts that fit, in the Output tab, the library (`convertParts`) and the CLI (`--split`).
- The **Output** and **Preview** tabs show each message's length against the Discord, Slack and Telegram limits, and the block count for Slack Block Kit.
- A light/dark button on the guides; the editor and guides remember the choice.
- `npm run dev` now serves the guides' pictures and other files.
- The online guides are easier to read on phones and take their look from the export themes.
- A **Premium** export theme for reports and proposals.
- Better phone layout: larger tap targets, dialogs open from the bottom, 16px text fields so iOS does not zoom, and tighter spacing in exported HTML.
- **Jira wiki markup** output (`jira`), for Jira Server, Data Center and legacy text fields.
- A **Paste as plain text / Markdown** toolbar button, which skips rich-text conversion.
- **Read Discord messages** extension (`discordInput()` in the library, `discord-input` on the command line).
- **Read Jira markup** extension (`jiraInput()` in the library, `jira-input` on the command line).

### Changed

- Releases are started by hand and number themselves; merging to `main` no longer publishes to npm.

### Fixed

- Slack, WhatsApp and Telegram: relative, anchor and empty links are written as words, not as broken link syntax.
- Slack and WhatsApp: an escaped `*`, `_`, `~` or backtick stays literal instead of formatting the text.
- Slack and WhatsApp: an escaped `*`, `_`, `~` or backtick stays literal instead of formatting the text.
- A space at the edge of bold, italic or strikethrough no longer lands inside the markers.
- Backslash escapes and entities in a link address no longer end up in the address.
- Extensions: a dialect based on Telegram or WhatsApp, and a renderer's `children()` for those formats, now write that format instead of plain Markdown (which Telegram could reject).
- Slack Block Kit: a picture on its own line is now an image block instead of a text link.
- **Export tables to Excel** now includes HTML `<table>` elements, with their merged cells.
- Slack: a `data:` or relative picture keeps its description instead of becoming a broken link.

## [3.2.0] - 2026-12-26

### Added

- WhatsApp and Telegram (Bot API MarkdownV2) output formats.
- A clearer message when a document is too long for a JSON format.
- JSON output dialects: a declarative extension can describe formats such as Slack Block Kit or Discord embeds.
- The built-in `slack-blocks` extension, in the library (`slackBlocks()`), the Extensions menu and the CLI.
- `--extension` in the command-line tool.
- **Export tables to Excel** in the menu: an `.xlsx` file with one tab per table.
- **Save as DOCX** in the Export dialog: headings, lists, tables, alerts, code, links, embedded `data:` pictures and Mermaid diagrams (as pictures) in a Word document. It is built in your browser. Task list boxes can be ticked in the document.
- **Include web pictures** option for DOCX, off by default, and WebP `data:` pictures in DOCX. SVG pictures are not embedded.
- A picture that cannot be included in a DOCX is named in the Export dialog, where you can choose the downloaded file for it.

### Fixed

- GitHub footnotes were read as link definitions, so a note became an address.
- Bold text inside italics (`*a **b** c*`) no longer breaks the italics apart.
- Text tables line up when cells hold Korean, Chinese, Japanese, full-width or emoji characters.
- Reddit and Discord keep the summary of a `<details>` section, as a bold line, and hide the words
  of HTML blocks inside it.
- A Reddit or Discord link whose label was only HTML shows its address instead of disappearing.

## [3.1.1] - 2026-12-23

### Added

### Added

- Guides for 2.x at `/guide/v2/`, with a version switcher on every guide page.

### Changed

- The library guide covers the command-line tool, extensions, warnings and upgrading from 2.x.

### Fixed

- The library guide showed the 2.x form of `analyze()` and described HTML output as 2.x did.

## [3.1.0] - 2026-12-23

### Added

- A command-line tool in `@voalc/markdown-studio`: `npx @voalc/markdown-studio <format> [file.md]`, with `-o`, `--strict`, `--warnings`, `--help` and `--version`. It reads stdin when no file is given.

## [3.0.0] - 2026-12-23

### Changed (breaking)

- `parse()` returns `{ t: 'doc', c: [...] }`, not an array of blocks.
- List nodes hold their items in `c` (was `items`), each `{ t: 'item' }`, and keep their marker in `m`.
- `html` nodes are replaced by `el`, `htext`, `comment` and `htmlblock` nodes; reference links and their definitions are now read.
- The library's `analyze()` returns `{ flavors, warnings }` (was the flavors object).
- `html` and `document` output keep safe tags and attributes, including `style`, `id`, `class` and forms, that were dropped before.
- Unsafe HTML and addresses are now left out of Markdown output too. GitHub output otherwise keeps your source form (markers, entities, table rows, blank lines); the exceptions are listed in `docs/ast.md`.

Migrating:

```js
const blocks = parse(text).c; // was parse(text)
const items = list.c; // was list.items
const notes = analyze(text).flavors.slack; // was analyze(text).slack
```

### Added

- Any HTML tag and attribute is read, previewed and kept, including HTML blocks and comments. Filtered unsafe parts are listed on the website and reported by the library (`convertDetailed()`, `onWarning`, `analyze().warnings`).
- JSON extensions can set what each flavor writes (`as`) and define new output formats (`dialects`).
- A guide: *Markdown extensions in Markdown Studio*. `npm run extension -- validate|pin|verify` maintains the approved list.
- The library is documented as the npm package `@voalc/markdown-studio` (`npm i @voalc/markdown-studio`) in the README, the library README and the guide, with usage examples.
- A workflow publishes a new library version to npm when a push to `main` changes the package contents.
- **Share links.** **More -> Copy share link** puts the open document inside a link (after `#pre=`, so it is not sent to the server). Opening the link asks first, then adds the document as a new draft and leaves your other drafts alone. A link over 2,000 characters is still copied, with a warning that some apps cut long links. New guide: *Share a Markdown document as a link*.
- Library extensions: `extensions` on `convert()`, `convertDetailed()`, `convertAll()`, `analyze()` and `parse()`, and `createProcessor()`. Bundled: `frontMatter()`, `highlight()` (`==text==`) and `rawHtml()`, which turns the safety policy off.
- The rich-text editor keeps your Markdown as written. Blocks you do not touch are given back exactly, and an edit changes only the words it touched. Comments, link definitions and filtered unsafe HTML stay in the source, and copying from the editor leaves hidden source out.
- Declarative (JSON) extensions with `declarativeExtension()`, and an **Extensions** dialog on the website with highlighting, front matter and pinned, checksum-verified repository extensions.

### Fixed

- The Export dialog never opened.
- `<name@example.com>` was read as an HTML tag; it is now an email link.

### Security

- On the website, a document's HTML can no longer take over element ids, cover the app, or submit a form without asking.
- The Mermaid library from the CDN is now checked against an integrity hash.
- Slack and plain-text output, and link definitions in Markdown output, no longer carry `javascript:` and other unsafe addresses.
- Hardened link URL sanitization in the preview, HTML output and the rich-text editor.

## [2.0.0] - 2026-12-11

### Changed

- `npm run dev` now serves the guides (`/guide/` and every guide under it), `sitemap.xml` and `robots.txt`, made fresh on every request with the same `buildSite()` the build uses, so a guide edit shows on refresh with no build. A guide address without its trailing slash is redirected to the one with it, as on the hosted site, and a guide with broken front matter shows the error on the page. A malformed address (such as a bad `%` escape) is now a 404 instead of an unhandled error. `scripts/dev.mjs` exports `createDevServer()` and only listens when run directly; `test/dev-server.test.js` covers it.
- First visit now shows a short welcome text instead of the kitchen-sink test document, so the rendered page has no test content for search engines to index. **More -> Load sample text** still loads the kitchen sink, now a much fuller one (every heading level, nested and loose lists, tables with odd rows, five alert kinds, folded sections, long lines, unsafe HTML and links), kept in `src/js/kitchen-sink.js` and loaded only on request.
- `npm run build` now also writes the guide pages, `sitemap.xml`, `robots.txt` and the share image into `dist/`, and empties `dist/` first so no stale files are published. `dist/index.html` is still the one self-contained app file.
- Readability pass over the whole code base: descriptive names instead of abbreviations (for example `blocksToHtml`, `inlineToMd`, `dialect`, `options`), the block and inline parsers and the HTML importer split into small single-purpose functions, and the repeated Mermaid starter text shared. No behaviour changes.
- Repository links, clone instructions and the package name now point to `voalc/markdown` (previously `amalbenny/markdown-converter`).

### Added

- A library for converting Markdown from code, in `api/`: `convert()`, `convertAll()` and `analyze()` write GitHub, Reddit, Discord, Slack and CommonMark Markdown, plain text, an HTML fragment or a complete themed page, using the editor's own parser and compilers. Bad input throws a `ConversionError` with a `code`. `npm run build:api` bundles it into one dependency-free file, `api/dist/markdown-studio.mjs`; types are in `api/index.d.ts` and usage is in `api/README.md`. `npm run check` now builds it too.
- Discord spoilers typed as `||hidden||` are now read like Reddit's `>!hidden!<`: hidden in the preview and written in each flavor's own spoiler form (`<details>` for GitHub, `>!x!<` for Reddit, `||x||` for Discord, a bold "Spoiler:" label for Slack and CommonMark). The text must touch the bars, so an "or" such as `a || b || c`, code spans and escaped `\|\|` stay as written.
- **Copy as Discord Markdown or Slack mrkdwn.** Two new flavors next to GitHub, Reddit and CommonMark, each with a chip in the Output tab and an item in the Copy menu. Discord: `||spoilers||`, headings up to level 3, tables as an aligned grid in a code block, no link titles, images as a bare address. Slack mrkdwn, the format of Slack apps, webhooks and Block Kit (Slack's own message box does not read it, so use Rich text there): `*bold*`, `_italic_`, `~strike~`, `<url|text>` links, headings as bold lines, `&`, `<` and `>` written as entities, typed-out bullets, code blocks without a language name. The heads-up counts cover both, with new notes for headings, headings below level 3, images and dividers, which these two cannot show as written. Discord is a dialect in `src/js/compilers/markdown.js`; Slack has its own compiler in `src/js/compilers/slack.js`. What GitHub, Reddit and CommonMark produce is unchanged. The flavors guide, the architecture notes and the "Add an output format" recipe describe both.
- **Drafts in tabs, saved as you type.** Work on several documents at once: a tab strip above the editor holds one draft per document, and every draft is kept in the browser's `localStorage`, so a refresh, a crash or a closed tab loses nothing. Tabs are named after each document's first heading, or by double-click or **F2** (or **More -> Rename draft...**); the **+** and **More -> New draft** add one, the **x** and **More -> Close draft** delete one (after asking, when it has text). **Open file...** and **Load sample text** now open in a draft of their own instead of replacing the text, and **Save as .md** and the export use the draft's name. The status bar says whether the text is saved (or that storage is full or blocked, in which case the tabs still work for the session). A window you come back to picks up what another window saved. Up to 30 drafts. The first visit still shows the welcome text and stores nothing until something changes. Rules in `src/js/utils/drafts.js`, storage in `src/js/utils/draft-storage.js`, screen in `src/js/ui/drafts.js` and `src/js/ui/draft-tabs.js`. New guide: *Keep several drafts in tabs, saved as you type*.
- A heads-up when your text uses something a flavor cannot show cleanly, such as a GitHub alert or a Mermaid diagram when targeting Reddit or strict CommonMark. The GFM, Reddit and CommonMark chips and the Copy menu items get a small count (amber when something stops working), hover shows the details, and the Output tab has a quiet strip that expands to say what each feature becomes, with a link to the new section of the flavors guide. The Copy toast also says how many features changed. Covers alerts, Mermaid, collapsible sections, spoilers, tables, task lists, strikethrough, superscript, subscript and HTML tags. The Markdown that is produced is unchanged. The rules live in `src/js/compilers/compatibility.js`, and `test/compatibility.test.js` checks every note against the real compiler.
- **Installable, works offline.** The hosted app is now a Progressive Web App: browsers offer to install it as a desktop or phone app, and after one visit the editor and all guides open with no connection. Adds a web app manifest and icons (`site/public/`), a small service worker (`site/sw.js`, filled in by `scripts/pwa.mjs` with the page list and a content-based version so updates arrive automatically and old caches are removed) and `src/js/pwa.js`, which registers it only in the production build over https. The Mermaid library is kept after its first download so diagrams work offline too. `dist/index.html` is still one self-contained file that works from a double-click, and `npm run dev` never registers the worker. Paths are relative, so forks and sub-folder hosting work unchanged.
- Guide index (`/guide/`) now has a short **Getting started** overview, the guides grouped by topic (each guide's front matter has a new `group` line, and the index shows the groups in order), and a **Frequently asked questions** section (privacy, flavors, offline use). The questions are also published as `FAQPage` structured data, generated from the same Markdown so the two cannot drift. The index title and description were rewritten to name what the guides cover.
- Synchronized scrolling: scrolling the Markdown editor moves the live preview to the same place, and the other way round. On phones, switching between Edit and Preview keeps your place. AST blocks and list items now record their source `line`. (The rich-text editor is not synchronized.)
- Basic on-page SEO for the app: a descriptive title and meta description, canonical link, Open Graph and Twitter card tags (with a 1200x630 share image), theme-color and structured data, plus a short text for visitors without JavaScript. The brand text is now the page's `<h1>` (it was a `<span>`); the page looks exactly the same.
- Guide pages as separate files next to the app: how GitHub, Reddit and CommonMark differ, copying tables to and from Excel, pasting from Word and Docs, and exporting HTML or PDF. They are written in Markdown in `site/guide/`, rendered by the app's own parser, and linked from the About dialog. `sitemap.xml` and `robots.txt` are generated with them. None of this is part of `dist/index.html`.
- The site address is set in one place, `scripts/site.config.mjs`, and can be overridden with `SITE_URL` when building a fork.
- Tables work like a spreadsheet, in the preview and in the rich-text editor. Drag across cells or Shift+click to select a block, or use the new bar above a table (**Cell, Row, Column, Table, Copy**; it also works by touch). Ctrl/Cmd+C and Ctrl/Cmd+X put tab-separated text and an HTML table on the clipboard, so the cells paste into Excel, Google Sheets and LibreOffice one value per cell. Paste into the rich editor starts at the active cell and the table grows to fit, one value pasted over a selected block fills the whole block, and Delete empties the selected cells. One Ctrl+Z undoes a paste, cut or delete.
- Pasting tab-separated text (Google Sheets, a terminal, a text file) into either editor now makes a Markdown table. Cells are escaped, so `|`, `*` and `_` in values stay literal. Everyday text with tabs, such as indented code, is left alone.
- Export as HTML or PDF: **More -> Export as HTML or PDF...** opens a dialog with a live preview and six themes (GitHub, GitHub Dark, Paper, Sepia, Midnight, Mono). **Download HTML** saves one standalone page (styles inlined, no outside files; spoilers still click open, folded sections open when printed). **Save as PDF** opens the browser's print window with margins, page breaks and dark backgrounds already set up, so the PDF keeps selectable text and working links. Mermaid diagrams are embedded as pictures. Add a theme in `src/js/compilers/themes.js`.
- Emoji shortcodes: `:heart:`, `:tada:`, `:+1:` and about 350 other names used by GitHub and Slack become the real emoji in every output (GFM, Reddit, CommonMark, plain text, rich text). Unknown names, code and escaped text such as `\:heart:` are left alone. Add more in `src/js/utils/emoji.js`.
- Many more HTML entities work in tests and Node as well as in the browser (arrows, math symbols, Greek letters, fractions, quotes and more), so output no longer depends on the environment.
- Open and save files: **More -> Open file...** (Ctrl/Cmd+O) loads a `.md`, `.markdown` or `.txt` file into the editor, and **Save as .md** (Ctrl/Cmd+S) downloads the editor text, named after the opened file or the first heading. Works in both editors and on phones.
- Rich-text editor: edit or remove an existing link. A bar with the address, Edit and Remove appears when the caret is in a link, and the link button now edits the link under the caret.

### Fixed

- Removed a duplicated word ("the  the") in the welcome text's link to the Markdown Studio Guide, in `src/js/sample.js`. Thanks to [@spacehubglobal](https://github.com/spacehubglobal) for the fix ([#10](https://github.com/voalc/markdown/pull/10), commit `a8db710`).
- A long paragraph of short lines no longer takes quadratic time to parse: 100,000 lines took about 13 seconds and now take about 150 milliseconds. The cost was rebuilding the growing paragraph text at every line break.
- The Markdown flavors guide now says CommonMark tables become an aligned grid inside a code block (it said plain text), and that every flavor writes fenced code blocks except Reddit's old-Reddit strict mode (it said "all three", from before Discord and Slack were added).
- Underlined (Setext) headings (`Title` followed by a line of `===` or `---`) were read as a paragraph and a divider. They are now level 1 and level 2 headings in the preview and every output, as in CommonMark. A title wrapped over several lines becomes one line. A `---` after a blank line, a list or a code block is still a divider.
- A long web address or other unbroken word in the preview no longer makes the preview scroll sideways on phones.
- Copying one cell from a spreadsheet and pasting it no longer creates a one-cell table; it pastes the value as text.
- Typing an entity-like word such as `&constructor;` or `&toString;` crashed the parser, because entity names were looked up in a plain object that inherits those properties.

## Initial Version Forked

### Added

- Markdown parser producing an AST, with block and inline syntax for CommonMark, GFM and Reddit
- Output as rich text (HTML + plain text clipboard), plain text, GFM, Reddit Markdown, CommonMark
- Old Reddit strict mode (4-space code blocks)
- Live preview with Mermaid diagrams, GitHub alerts, tables, task lists and `<details>`
- Markdown editor and rich-text (WYSIWYG) editor on the same document
- Paste from web pages, Google Docs and Word converted to Markdown
- HTML entity decoding (`&#x20;`, `&amp;`, ...)
- Touch-friendly phone layout, desktop layout, light/dark themes
- Modular source, minified single-file build and GitHub Actions workflows
