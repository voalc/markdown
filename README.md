# Voalc Markdown Studio

A tool by the [Voalc open source workshop](http://voalc.com/).

**One editor for every kind of Markdown.** Write once, preview live, and copy exactly the format
each place needs: rich text, plain text, GitHub Markdown, Reddit Markdown, Discord Markdown, Slack mrkdwn, Jira wiki markup or strict CommonMark.

[![CI](https://github.com/voalc/markdown/actions/workflows/ci.yml/badge.svg)](https://github.com/voalc/markdown/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Live app:** [https://markdown.voalc.com/](https://markdown.voalc.com/)
<!--- Update to new link after uploading v2.0 --->
**Guides:** [https://markdown.voalc.com/guide/](https://markdown.voalc.com/guide/) (flavor differences, Excel tables, pasting, export, extensions)

## Use it as a library (npm)

The converter behind the editor is also a package, with no runtime dependencies and TypeScript types:

```bash
npm i @voalc/markdown-studio
```

```js
import { convert } from '@voalc/markdown-studio';

convert('Hello **world** >!the butler did it!<', 'discord'); // 'Hello **world** ||the butler did it||\n'
convert('Hello **world**', 'slack'); // 'Hello *world*\n'
```

Or convert a file from the command line:

```bash
npx @voalc/markdown-studio slack release.md
```

It writes GitHub, Reddit, Discord, Slack, Jira and CommonMark markup, plain text, HTML fragments and
complete themed HTML pages. Every command flag, function, option and error is described in
[api/README.md](api/README.md).

## Why does this exist?

GitHub, Reddit, Discord, Slack and CommonMark each treat spoilers, superscripts, tables, task lists and code blocks differently.
Pasting the same text into each place means fixing it by hand every time.
Markdown Studio parses your text once into a clean structure (an AST) and writes it back out in whichever dialect you choose.

## Features

- Live preview with GitHub-style alerts, tables, task lists, `<details>` and Mermaid diagrams; headings in `#` or underlined (Setext) style, and spoilers typed as `>!x!<` or `||x||`
- Copy as **rich text** (HTML + plain text together, for Docs, Notion, Gmail, Slack), **plain text**,
  **GFM**, **Reddit Markdown** (old-Reddit safe 4-space code option), **Discord Markdown**,
  **Slack mrkdwn** (for bots, webhooks and Block Kit), **Jira wiki markup** (Server and Data Center) or **CommonMark**
- Raw HTML with its attributes is previewed and kept in GitHub output; parts that could run code are filtered out and reported, never deleted from your text
- [Extensions](https://markdown.voalc.com/guide/extensions/): `==highlight==`, front matter, and reviewed, checksum-pinned JSON extensions from repositories
- Emoji shortcodes (`:heart:`) and HTML entities (`&hearts;`, `&alpha;`) become real characters in
  every output, so the result works on GitHub, Reddit and anywhere else
- The Markdown editor and the live preview scroll together
- Two editors on the same text: a Markdown editor and a rich-text (WYSIWYG) editor
- Several documents in tabs (drafts), saved in your browser as you type, so a refresh loses nothing
- Open `.md` / `.txt` files from your device (each in its own draft) and save your text back as a `.md` file
- Export a themed, standalone **HTML** page, a **PDF** or a Word **DOCX** file (seven themes, light and dark; Mermaid diagrams included)
- A heads-up when something does not carry over: if your text uses a GitHub alert, a Mermaid diagram,
  a task list, a spoiler and so on, the flavors that cannot show it get a small count (amber when
  something stops working), and the Output tab explains what each feature becomes
- Paste from a web page, Google Docs or Word and get clean Markdown back
- Work with tables like a spreadsheet: select cells, rows or columns, then copy, cut and paste values to and from Excel, Google Sheets or LibreOffice
- Works on phones (bottom navigation, touch-sized buttons) and desktops (mouse, keyboard shortcuts)
- Light and dark themes, no tracking, nothing you type is sent anywhere (pictures and other media in a document load from the sites it names)
- Ships as **one HTML file** with no runtime dependencies
- **Installable and offline**: the hosted app is a Progressive Web App, so browsers can install it and it opens with no connection after the first visit

## Quick start

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/voalc/markdown.git
cd markdown
npm install
npm run dev      # http://localhost:5173 (guides at /guide/) - edit a file, refresh the browser
```

| Command                | What it does                                                    |
| ---------------------- | --------------------------------------------------------------- |
| `npm run dev`          | Serves `src/` with native ES modules and the guides at `/guide/` (no build step) |
| `npm test`             | Runs the unit tests and a smoke test of the built page          |
| `npm run build`        | Produces the single file `dist/index.html`, plus the guide pages, `sitemap.xml`, `robots.txt`, the web app manifest, its icons and the offline `sw.js` next to it |
| `npm run build:api`    | Bundles the library into `api/dist/`                            |
| `npm run format`       | Formats code with Prettier                                      |
| `npm run check`        | Everything CI runs: format check, tests, build                  |

Want to just use it offline? Run `npm run build` and double-click `dist/index.html`. The hosted site also works offline on its own: after one visit, a service worker keeps the app and the guides on your device, and browsers can install it as an app (see [docs/recipes.md](docs/recipes.md) for how to test that).

## Project layout

```text
src/
  index.html            page markup + icon sprite (build markers at top and bottom)
  styles/               base, layout, components, preview, responsive (imported by main.css)
  js/
    parser/             block.js, inline.js     Markdown text  -> AST
    extensions/         host.js, declarative.js  extra syntax, built in or from JSON
    compilers/          html, markdown, plain   AST            -> output text
                        document.js, themes.js  AST            -> themed standalone page (export)
    importers/          html-to-md.js           pasted HTML    -> Markdown
                        tsv-to-md.js            pasted cells   -> Markdown table
    utils/              entities.js (&amp; / &#x20; decoding), file-names.js (open / save / export file names)
    ui/                 one small module per screen area (editor, menus, clipboard, ...)
    main.js             entry point: what runs on page load
api/                    the converter as a library: convert(), analyze() (see api/README.md)
  cli/                  the markdown-studio command, built on the library
scripts/                build.mjs (bundler), build-api.mjs (library bundle), release-api.mjs (npm version check), dev.mjs (dev server), site.mjs (guides, sitemap), pwa.mjs (offline worker), site.config.mjs (site address)
site/                   guide/ (guide pages as Markdown), template.html (their layout), sw.js (service worker source), public/ (copied as-is: share image, web app manifest, icons)
test/                   node:test unit tests + smoke test
docs/                   architecture, AST reference, how-to recipes
```

New here? Read [docs/architecture.md](docs/architecture.md) (10 minutes) and then pick something from
[CONTRIBUTING.md](CONTRIBUTING.md).

## Deploying

- **GitHub Pages:** in your repo go to *Settings -> Pages -> Source* and choose **GitHub Actions**.
  Every push to `main` then publishes the built file.
  The guides, `sitemap.xml` and `robots.txt` are published with it. The site address used in the canonical
  link, social tags and sitemap is `https://markdown.voalc.com`; if you host a fork somewhere else, build with
  `SITE_URL=https://your.address npm run build` (set it in the workflow's `npm run build` step).
- **Release file:** push a tag such as `v1.0.0` and a workflow attaches `markdown-studio.html` to a
  GitHub Release.
- **npm library:** when a push to `main` changes what the package contains, a workflow publishes a new
  version of `@voalc/markdown-studio` (see [docs/recipes.md](docs/recipes.md#publish-the-library-to-npm)).

## Contributing

Bug reports, ideas, docs fixes and code are all welcome. Start with
[CONTRIBUTING.md](CONTRIBUTING.md). By participating you agree to the
[Code of Conduct](CODE_OF_CONDUCT.md).

## Author

Built by [amalbenny](https://github.com/amalbenny) with :heart:.

## License

[MIT](LICENSE)
