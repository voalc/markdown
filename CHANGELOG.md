# Changelog

All notable changes are listed here. Format: [Keep a Changelog](https://keepachangelog.com/);
versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- Readability pass over the whole code base: descriptive names instead of abbreviations (for example `blocksToHtml`, `inlineToMd`, `dialect`, `options`), the block and inline parsers and the HTML importer split into small single-purpose functions, and the repeated Mermaid starter text shared. No behaviour changes.
- Repository links, clone instructions and the package name now point to `voalc/markdown` (previously `amalbenny/markdown-converter`).

### Added

- Emoji shortcodes: `:heart:`, `:tada:`, `:+1:` and about 350 other names used by GitHub and Slack become the real emoji in every output (GFM, Reddit, CommonMark, plain text, rich text). Unknown names, code and escaped text such as `\:heart:` are left alone. Add more in `src/js/utils/emoji.js`.
- Many more HTML entities work in tests and Node as well as in the browser (arrows, math symbols, Greek letters, fractions, quotes and more), so output no longer depends on the environment.
- Open and save files: **More -> Open file...** (Ctrl/Cmd+O) loads a `.md`, `.markdown` or `.txt` file into the editor, and **Save as .md** (Ctrl/Cmd+S) downloads the editor text, named after the opened file or the first heading. Works in both editors and on phones.
- Rich-text editor: edit or remove an existing link. A bar with the address, Edit and Remove appears when the caret is in a link, and the link button now edits the link under the caret.

### Fixed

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
