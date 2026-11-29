# Recipes: common changes, step by step

## Add a toolbar button

1. Pick an icon (or add one, see below).
2. Add a row to `TB` in `src/js/ui/toolbar.js`: `[key, iconName, 'Tooltip']`.
3. Handle `key` in `markdownFormat()` (`ui/markdown-editor.js`) **and** `richFormat()`
   (`ui/rich-editor.js`) so both editors support it.

## Add an icon

Add a `<symbol id="i-yourname" viewBox="0 0 24 24">...</symbol>` to the sprite at the top of
`src/index.html`. Use it with `ICON('yourname')` in JS or `<use href="#i-yourname"/>` in HTML.
Icons use a 24x24 grid, 2px strokes and `currentColor`.

## Add or change Markdown syntax

Example: a new inline syntax `==highlight==`.

1. In `parser/inline.js`, add a branch in `parseInline` (look at the `~~` strikethrough branch) that
   returns `{ t: 'mark', c: [...] }`.
2. Handle `mark` in `compilers/html.js` (`inlineToHtml`), `compilers/markdown.js` (`inlineToMd`, one case
   per dialect) and `compilers/plain.js` (`inlineToPlain`).
3. Add one test per dialect in `test/compilers.test.js`.

## Add an output format (for example "Slack mrkdwn")

1. Write `compilers/slack.js` exporting `toSlack(ast)`; copy `plain.js` as a starting point.
2. In `ui/preview.js`, add an entry to `OUTPUT_FORMATS` (used by `generateOutput()`).
3. In `ui/toolbar.js`, add `['slack', 'Slack']` to `FM` (this creates the output chip).
4. Add a menu item with `data-act="copy-slack"` in `src/index.html` (Copy menu) and the matching
   entry in `ACTIONS` in `ui/actions.js`.
5. Add tests.

## Change colours or spacing

Colours are CSS variables in `src/styles/base.css` (one set for light, one for dark). Prefer
changing a variable to adding a new colour.

## Fix a Reddit / GitHub rendering difference

1. Reproduce it with the smallest input and add it as a failing test.
2. Find the branch for that dialect in `compilers/markdown.js` (`dialect === 'reddit'`, ...).
3. Fix, run `npm test`, and mention the platform behaviour in a comment (links to docs help).

## Cut a release (maintainers)

1. Update `version` in `package.json` and move the `[Unreleased]` notes in `CHANGELOG.md`.
2. Commit, then `git tag v1.1.0 && git push --tags`.
3. The *Release* workflow attaches `markdown-studio.html` to a GitHub Release.
