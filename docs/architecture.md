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
  A --> P[compilers/plain.js]
  H --> V[Live preview]
  H --> R[Rich-text clipboard]
  M --> G[GFM / Reddit / CommonMark]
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
| `src/js/compilers/html.js`   | AST -> HTML (preview, HTML tab, rich-text clipboard)                |
| `src/js/compilers/markdown.js` | AST -> GFM / Reddit / CommonMark                                  |
| `src/js/compilers/plain.js`  | AST -> plain text                                                   |
| `src/js/compilers/document.js` | AST -> complete themed HTML page (export HTML / PDF)              |
| `src/js/compilers/themes.js` | Colours, fonts and widths of the export themes (data only)          |
| `src/js/ui/export.js`        | Export dialog: theme picker, HTML download, PDF through printing    |
| `src/js/importers/html-to-md.js` | Pasted or edited HTML -> Markdown                               |
| `src/js/ui/*`                | Screen behaviour; one module per area                               |
| `src/js/main.js`             | Boot sequence                                                       |
| `src/styles/*`               | CSS, imported in order by `main.css`                                |
| `scripts/*`                  | Build and dev server                                                |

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

- The **textarea value is the single source of truth**. In rich mode, the editable div is converted
  back to Markdown (`richToMd`) on each change, so every output stays consistent.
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
| Compilers differ by small `dialect ===` branches | A new node type is handled in one place, not three               |
| Rich text copy writes HTML **and** text   | Docs/Notion/Slack take HTML; plain editors take Markdown                 |
| Mermaid loaded from a CDN on demand       | Keeps the single file small; the app works offline until a diagram is used |
| execCommand for editing                   | Keeps native undo/redo; still the most reliable option for contenteditable |
| Zero runtime dependencies                 | One file anyone can open, audit and host anywhere                        |
| Dev server needs no build                 | Edit, refresh, see it. Low friction for first-time contributors          |

## Build

`npm run build` bundles `src/js/main.js` and `src/styles/main.css` with esbuild, minifies them and
inlines both into `src/index.html`, producing `dist/index.html`. See `scripts/build.mjs` (about 60
lines).
