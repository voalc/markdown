# Architecture

Read this once and you will know where everything lives. About 10 minutes.

## The big idea: parse once, write many

```mermaid
flowchart LR
  T[Markdown text] --> B[parser/block.js]
  B --> I[parser/inline.js]
  I --> A((AST))
  A --> H[compilers/html.js]
  A --> M[compilers/markdown.js]
  A --> S[compilers/slack.js]
  A --> P[compilers/plain.js]
  H --> V[Live preview]
  H --> R[Rich-text clipboard]
  M --> G[GFM / Reddit / Discord / CommonMark]
  S --> K[Slack mrkdwn]
  P --> X[Plain text]
  W[Pasted HTML] --> Q[importers/html-to-md.js] --> T
```

We never edit Markdown text with find-and-replace. Text is turned into a tree (the **AST**, see
[ast.md](ast.md)) and each output format is a small function that walks the tree. That is why code
blocks are safe: ``` `>!not a spoiler!<` ``` becomes one `code` node, and compilers never look
inside it.

## Folder map

| Path                         | Responsibility                                                      |
| ---------------------------- | ------------------------------------------------------------------- |
| `src/js/parser/block.js`     | Lines -> blocks (headings, lists, tables, quotes, code, details)    |
| `src/js/parser/inline.js`    | Text -> inline nodes (bold, links, spoilers, superscripts, ...)     |
| `src/js/parser/html.js`, `html-block.js`, `inline-html.js` | HTML tags, attributes and blocks |
| `src/js/utils/html-policy.js` | Which tags and attributes are unsafe (labelled, then filtered out)       |
| `src/js/compilers/warnings.js` | Lists what was filtered out                                             |
| `src/js/extensions/host.js`  | Checks extensions, runs their hooks, lowers their nodes for output  |
| `src/js/extensions/declarative.js`, `remote.js`, `approved.js` | JSON extensions; pinned downloads for the website |
| `src/js/ui/pipeline.js`      | The website's parser with the switched-on extensions                |
| `src/js/compilers/html.js`   | AST -> HTML (preview, HTML tab, rich-text clipboard)                |
| `src/js/compilers/markdown.js` | AST -> GFM / Reddit / Discord / CommonMark                      |
| `src/js/compilers/slack.js`  | AST -> Slack mrkdwn (its syntax differs too much for a dialect branch) |
| `src/js/compilers/plain.js`  | AST -> plain text                                                   |
| `src/js/compilers/compatibility.js` | Which features each flavor cannot show cleanly, and what they become |
| `src/js/compilers/flavor-preview.js` | Chat and Jira output -> HTML, for the preview of each format |
| `src/js/compilers/document.js` | AST -> complete themed HTML page (export HTML / PDF)              |
| `src/js/compilers/themes.js` | Colours, fonts and widths of the export themes (data only)          |
| `src/js/ui/scroll-sync.js`   | Keeps the Markdown pane and preview scrolled to the same place      |
| `src/js/utils/scroll-map.js` | Interpolation between the two panes' scroll positions (no page needed) |
| `src/js/ui/export.js`        | Export dialog: theme picker, HTML download, PDF through printing    |
| `src/js/importers/html-to-md.js` | Pasted or edited HTML -> Markdown                               |
| `src/js/importers/tsv-to-md.js`  | Pasted spreadsheet cells (tab-separated text) -> Markdown table |
| `src/js/utils/tsv.js`        | Tab-separated text <-> rows of cells (Excel quoting rules)          |
| `src/js/ui/table-cells.js`   | Cell ranges, cell text, clipboard HTML and growing a `<table>` (no page needed) |
| `src/js/ui/table-grid.js`    | Cell selection by drag, Shift+click and keys, in the preview and rich editor |
| `src/js/ui/table-clipboard.js` | Copy, cut, paste and delete for selected cells (TSV + HTML)       |
| `src/js/ui/table-bar.js`     | The Cell / Row / Column / Table / Copy bar above a table            |
| `src/js/ui/compatibility.js` | Counts, strip and toast for features that do not translate cleanly  |
| `src/js/utils/drafts.js`     | Drafts as data: add, close, rename, unique names, tab labels (no page needed) |
| `src/js/utils/draft-storage.js` | Saving and loading drafts in localStorage (storage passed in, no page needed) |
| `src/js/ui/drafts.js`        | The open draft, autosave, switching, closing, opening files into drafts |
| `src/js/ui/draft-tabs.js`    | The tab strip: drawing, rename box, mouse and keyboard             |
| `src/js/pwa.js`              | Registers the service worker (production build over https only)     |
| `src/js/utils/safe-url.js`   | Which link and image addresses could run script (no page needed)    |
| `src/js/utils/share-link.js` | Text <-> `#pre=` share payload, with size limits (no page needed)   |
| `src/js/ui/share.js`         | Asking before opening a share link on load, and **Copy share link** |
| `src/js/ui/*`                | Screen behaviour; one module per area                               |
| `src/js/main.js`             | Boot sequence                                                       |
| `src/styles/*`               | CSS, imported in order by `main.css`                                |
| `api/index.js`               | The compilers as a library: validated `convert()`, `convertAll()`, `analyze()` |
| `scripts/*`                  | Build, dev server, and the website builder (`site.mjs`, address in `site.config.mjs`) |
| `site/guide/*.md`            | Guide pages, written in Markdown with a small front-matter block    |
| `site/template.html`         | The layout every guide page is poured into                          |
| `site/public/*`              | Files copied to `dist/` unchanged: share image, `manifest.webmanifest`, `icons/` |
| `site/sw.js`                 | The service worker, a plain file; `scripts/pwa.mjs` fills in its page list and version |

`parser/`, `compilers/` and `utils/` do not touch the page, so they run in Node and are unit tested
directly. Only `importers/` (needs `DOMParser`) and `ui/` need a browser.

## Data flow in the UI

```mermaid
sequenceDiagram
  participant U as You
  participant E as Editor (textarea or WYSIWYG)
  participant P as preview.js
  U->>E: type
  E->>P: scheduleUpdate() (debounced)
  P->>P: buildAst() = parse(text)
  P->>P: update() draws preview or output
```

- The **textarea value is the single source of truth** (for the open draft, see [Drafts](#drafts)). In rich mode, the editable div is converted
  back to Markdown (`richToMd`) on each change, so every output stays consistent.
  Only what changed is rewritten: `importers/keep-source.js` cuts the source into segments, gives an
  untouched segment back byte for byte, and merges an edit into the original lines (`utils/diff.js`).
- `ui/state.js` holds the only shared mutable state (pane, right-pane view, output format, editor
  mode). Everything else is derived.
- Markup opts into behaviour with attributes (`data-act`, `data-f`, `data-m`, `data-p`,
  `data-fmt`) handled by one click listener in `ui/actions.js`. Adding a button is usually "add
  markup + add a case".

## Design decisions (and why)

| Decision                                  | Reason                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------ |
| AST instead of regex replacement          | Code blocks and escapes stay intact; one parser feeds every output       |
| Text nodes carry an `esc` flag            | `\*` must survive conversion between dialects                            |
| Compilers differ by small `dialect ===` branches | A new node type is handled in one place, not three. Slack mrkdwn is the exception: `*bold*`, `<url\|text>` and entity escaping touch every case, so it has its own compiler |
| Rich text copy writes HTML **and** text   | Docs/Notion/Slack take HTML; plain editors take Markdown                 |
| Mermaid loaded from a CDN on demand       | Keeps the single file small; the app works offline until a diagram is used |
| execCommand for editing                   | Keeps native undo/redo; still the most reliable option for contenteditable |
| Zero runtime dependencies                 | One file anyone can open, audit and host anywhere                        |
| Dev server needs no build                 | Edit, refresh, see it. Low friction for first-time contributors          |

## Extensions

An extension is a plain object: parse rules, `preParse` / `postParse` hooks, one renderer per output
format, and compatibility notes. Compilers never learn about new node types. Before compiling,
`lower()` in `extensions/host.js` copies the tree and replaces each extension node with the string
its renderer wrote, so the built-in `frontMatter()` and `highlight()` work like anyone else's.

| Decision | Reason |
| -------- | ------ |
| The website downloads JSON only | Data cannot run code, read drafts or weaken the HTML policy |
| Only reviewed entries, pinned to a commit and SHA-256 | A repository that changes cannot change what users run |
| The library never downloads | It stays usable offline and the caller decides what to trust |
| The rich text editor parses without extensions | Syntax it does not understand stays as typed |

## Synchronized scrolling

The parser records `line` on every block and list item, and the live preview (only) asks the HTML
compiler to write it out as `data-line`. `ui/scroll-sync.js` measures where each of those lines sits in
both panes (the textarea through a hidden copy with the same font and width, because long lines wrap)
and `utils/scroll-map.js` interpolates between the measurements. On phones, where one pane shows at a
time, the source line at the top is remembered and restored when you switch.

## Compatibility notes

`compilers/compatibility.js` holds one rule per feature that some flavor cannot show as it is: how to
spot it in the AST, and for each flavor that falls short, what it becomes and whether it is only
*adapted* (an alert turns into a quote with a bold label) or *lost* (a Mermaid diagram is no longer
drawn). `ui/compatibility.js` turns the result into the counts on the chips and Copy menu, the strip
above the Output text and the Copy toast. It runs on the AST that `update()` already has, and never
changes the Markdown that is produced.

The notes are promises about the compiler, so `test/compatibility.test.js` holds them to it. Each rule
carries an example, and the test compiles it with the real compiler. A flavor handles a feature natively
exactly when the feature is still there after compiling to that flavor and parsing the result back. A
fallback that was invented, or a degradation nobody described, fails the build. That round trip needs the
app's parser to read the flavor, which it can for GitHub, Reddit and CommonMark but not for Discord
(its tables and dividers are drawn as text the parser does not read back) or Slack (mrkdwn), so those two are held to each rule's `output` signature instead. Mermaid is the one marked
exception: its text is the same everywhere, and only the place you paste it decides whether it is drawn.

## Drafts

Several documents live in tabs above the editor. The textarea is still the single source of truth for
the **open** draft; `ui/drafts.js` keeps a copy of every draft's text beside it. `update()` calls
`noteTextChange()` after each parse, which copies the editor's text into the open draft and, half a
second after the last change, writes only that draft's text. Switching tabs saves, then `loadText()`
puts the other draft in the editor with a fresh Undo history (using `setText` there would let Ctrl+Z
bring the previous draft back into this one).

| Decision                                   | Reason                                                                  |
| ------------------------------------------ | ----------------------------------------------------------------------- |
| `localStorage`, not IndexedDB              | Synchronous: the last keystrokes can be written as the page closes, and the text is there before the first screen is drawn. Plain text fits easily in its limit, and a failed write is shown in the status bar |
| One entry per draft plus a small index     | Typing rewrites one draft's text, never the others; texts are written before the index so it never points at nothing |
| Nothing stored on a first visit            | The welcome text is not a document worth keeping; the first change stores everything  |
| Titles are worked out, never stored        | One less thing to get out of step with the text                         |
| A window that gains focus reloads storage  | Two windows cannot overwrite each other silently; unsaved changes in this window win |
| Pure rules in `utils/`, storage passed in  | The rules and the storage format are unit tested in Node without a page |

## The library

`api/index.js` is a thin front door to the same parser and compilers: it checks the input (type, size),
picks the compiler for the requested format and turns failures into a `ConversionError` with a `code`.
It adds no conversion logic of its own, so the editor and the library cannot disagree.
`scripts/build-api.mjs` bundles it into one dependency-free ES module. It is published to npm as `@voalc/markdown-studio` (see [recipes.md](recipes.md#release-the-library-and-the-app-maintainers)).
See [api/README.md](../api/README.md).

## Build

`npm run build` bundles `src/js/main.js` and `src/styles/main.css` with esbuild, minifies them and
inlines both into `src/index.html`, producing `dist/index.html`. See `scripts/build.mjs` (about 70
lines). It then writes the website files described below next to it.

## Website files (SEO and guides)

The app is one self-contained file, so anything a search engine or a visitor should be able to read
without running it lives in separate files in `dist/`, which the Pages workflow publishes as a whole:

- The head of `src/index.html` carries the title, description, canonical link, Open Graph / Twitter tags
  and structured data. The site address in them is the token `@@SITE_URL@@`, filled in by the build
  (and by `scripts/dev.mjs`) from `scripts/site.config.mjs`.
- `scripts/site.mjs` turns `site/guide/*.md` into pages with the app's own parser and HTML compiler,
  and writes `sitemap.xml` and `robots.txt`. Like `buildHtml()`, `buildSite()` returns the files in
  memory so `test/seo.test.js` can check them (snippet lengths, one h1, canonical URLs, every internal
  link resolving, every guide reachable from the index).
- Guides cost the app nothing: they are not part of `dist/index.html`.
- `npm run dev` serves the guides, `sitemap.xml` and `robots.txt` too: `scripts/dev.mjs` calls `buildSite()` on
  every request, so editing a guide or `site/template.html` and refreshing is enough. Node loads the
  parser and HTML compiler once, so restart the server after changing those.

## Table selection and the clipboard

Selecting cells never changes the Markdown: the selection is only CSS classes on the cells of the
rendered `<table>`, and `html-to-md` ignores them. Copy writes two versions to the clipboard, tab-separated
text (what Excel and Sheets read cell by cell) and an HTML table. Paste reads the same two, prefers the text,
and grows the table when the values run past its edge. Edits in the rich editor swap in a changed copy of the
table with `insertHTML` rather than changing cells directly, because that is what keeps one Ctrl+Z undoing one
paste. Pasting tab-separated text outside a table (or into the Markdown textarea) goes through
`importers/tsv-to-md.js` and becomes a Markdown table.
