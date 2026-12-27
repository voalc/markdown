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
3. If a flavor cannot show it, add a rule to `compilers/compatibility.js` so the app warns about it
   (see [architecture.md](architecture.md#compatibility-notes)).
4. Add one test per dialect in `test/compilers.test.js`.

## Add an extension

Choose the kind first. New delimiters or `:::` blocks need only JSON; anything else needs JavaScript.

**JSON** (works on the website): copy `examples/extension-sample/`, then follow its README to
validate, publish and pin it.

**JavaScript** (library, or built into the website):

1. Write a function that returns `{ name, inline, block, render, notes }`. Copy
   `src/js/extensions/highlight.js` (inline) or `front-matter.js` (block). Use a new node type; the
   built-in ones are refused.
2. A parse rule returns `{ node, next }` or `null`, with `next` past the start. Keep it linear: it
   runs at every position.
3. Give a renderer for every format in `TARGETS` (`extensions/host.js`). Escape text put into HTML.
4. Add `notes` so `analyze()` and the website say what each flavor loses.
5. Export it from `api/index.js` and `api/index.d.ts`. To offer it on the website, add it to
   `BUILT_IN` in `src/js/ui/extensions.js`.
6. Add one test per format in `test/extensions.test.js`, and describe it in `api/README.md`,
   `site/guide/extensions.md` and `CHANGELOG.md`.

Never add `allow` or `allowUnsafe` to anything the website loads.

## Add a guide page

Guides are the pages under `/guide/` on the website. They are separate files, not part of the app.

1. Create `site/guide/your-topic.md`. It starts with a front-matter block:

   ```text
   ---
   title: Short page title, 60 characters at most
   description: One or two sentences for search results, 70 to 160 characters.
   order: 5
   group: Importing & Formatting
   ---
   ```

   If a value contains a colon, wrap it in double quotes. `order` decides the position in the list.
   `group` is the heading the guide is listed under on `/guide/`; reuse an existing group name or
   start a new one. Groups appear in the order of their first guide, and a guide with no `group`
   is listed last under "More guides" (the SEO test fails while that heading exists).
2. Write the page in Markdown, starting with a single `# Heading`. Link to other pages with a path from
   the site root, such as `/guide/excel-tables/`, and to the app with `/`.
3. Run `npm test`. `test/seo.test.js` fails if the title or description is the wrong length, the page has
   no single h1, a link goes nowhere or two pages share a title. The guide index lists new pages by itself.
4. Run `npm run build`, serve `dist/` from a static server (for example
   `python3 -m http.server --directory dist`) and open `/guide/your-topic/`.

Only describe what the app really does; check a claim against the code or try it in the editor.

## Work on the offline and install support

The app is a Progressive Web App: `site/public/manifest.webmanifest` and `site/public/icons/` describe it to the browser, `site/sw.js` is the service worker, and `src/js/pwa.js` registers it. `npm run build` (see `scripts/pwa.mjs`) writes `dist/sw.js` with the list of pages to keep offline and a version made from their content, so an update is installed exactly when something changed. You do not bump a version by hand.

The worker only runs in the production build served over https (or `http://localhost`). `npm run dev` never registers it, so you always see your latest edit.

To try it:

1. `npm run build`, then `python3 -m http.server --directory dist` and open `http://localhost:8000`.
2. In the browser's developer tools, open *Application -> Service workers*. After a reload the worker is active.
3. Tick *Offline* and reload: the app and the guides still open.
4. The manifest and its installability checks are under *Application -> Manifest*.

Add a new page to the offline list by adding it to `site/guide/` (guide pages are picked up by themselves). Files in `site/public/` are cached only if `scripts/pwa.mjs` lists them (the manifest and the PNG icons).

To change the icon, edit `site/public/icons/icon.svg` (rounded, for `any`) or `icon-maskable.svg` (full bleed, with the mark inside the centre 80%, for `maskable` and the iOS icon), then export the PNGs at 192 and 512 pixels (and 180 for `apple-touch-icon.png`) with any SVG tool. `test/pwa.test.js` checks that every PNG has the size the manifest claims.

## Change the site address

Edit `SITE_URL` in `scripts/site.config.mjs`, or build with `SITE_URL=https://example.com npm run build`.
The canonical link, social tags, structured data, sitemap, robots.txt and guide pages all follow it.

## Add an output format (for example "Telegram")

Pick the smaller of two shapes:

- **Markdown with small differences** (Discord): add a dialect to `compilers/markdown.js`. Search for
  `'discord'` there to see how little it takes: a few `dialect ===` branches.
- **Syntax of its own** (Slack mrkdwn): write `compilers/<name>.js` exporting `to<Name>(ast)`. Copy
  `compilers/slack.js` as a starting point.

Then wire it in. The key is the short name used everywhere (`discord`, `slack`).

1. In `ui/preview.js`, add an entry to `OUTPUT_FORMATS` (used by `generateOutput()`).
2. In `ui/toolbar.js`, add `['key', 'Label']` to `FM` (this creates the output chip).
3. Add a menu item with `data-act="copy-key"` in `src/index.html` (Copy menu) and the matching entry in
   `ACTIONS` in `ui/actions.js`: `'copy-key': copyAs('key', 'Label')`. `copyAs` copies what the Output
   tab shows, so the two cannot differ.
4. In `compilers/compatibility.js`, add the key to `FLAVORS`, give **every** rule an `output` signature
   for it, and add a fallback wherever the format cannot show the feature. If it loses something no rule
   covers yet (headings, images and dividers were added for Discord and Slack), add a rule.
5. In `ui/compatibility.js`, add its name to `NAMES`.
6. Add tests: compiler examples (`md(src, 'discord')` in `test/compilers.test.js`, or a file like
   `test/slack.test.js`). `test/compatibility.test.js` tells you which rules still need an entry, and
   `test/smoke.test.js` counts the chips.
7. Describe it in `site/guide/markdown-flavors.md`, `README.md` and `CHANGELOG.md`.

## Add an export theme

1. Add an entry to `THEMES` in `src/js/compilers/themes.js` (copy one and change the values). The Export dialog and the
   generated CSS pick it up with no other change.
2. Run `npm test`: `test/themes.test.js` checks that text, links and every alert colour stay readable on your colours
   (Contrast Ratio = 7:1 for text, 4.5:1 for the rest) and that `dark` matches the background.
3. Open the Export dialog and look at it; for a dark theme also print a PDF and check the page margins match.

## Change colours or spacing

Colours are CSS variables in `src/styles/base.css` (one set for light, one for dark). Prefer
changing a variable to adding a new colour.

## Fix a Reddit / GitHub rendering difference

1. Reproduce it with the smallest input and add it as a failing test.
2. Find the branch for that dialect in `compilers/markdown.js` (`dialect === 'reddit'`, ...).
3. Fix, run `npm test`, and mention the platform behaviour in a comment (links to docs help).

## Release the library and the app (maintainers)

Nothing is published by merging. When you want a release, open **Actions -> Publish library to npm ->
Run workflow** on `main`. You do not edit any version number. The workflow:

1. runs the tests and compares the built package with the latest one on npm (`scripts/release-api.mjs`),
   and stops if nothing in the library changed;
2. raises the patch number (choose `minor` or `major` for more), writes it to `package.json`,
   `api/package.json` and `package-lock.json`, and dates the `[Unreleased]` notes in `CHANGELOG.md`;
3. commits that to `main` with a `v` tag, publishes to npm and creates the GitHub Release with
   `markdown-studio.html`.

If `package.json` in `api/` holds a higher version than the computed one, it is used as written. If a
run fails after the commit, run it again. The workflow must be allowed to push to `main`; a branch
rule that requires pull requests stops it before anything is published.

One-time setup (package owner): on npmjs.com, open the package's **Settings -> Trusted Publisher**,
choose **GitHub Actions** and enter organisation `voalc`, repository `markdown` and workflow
`publish-api.yml`. No token or secret is needed.

For a release of the app alone, when the library did not change, push a tag such as `v3.3.1`; the
*Release* workflow attaches the file.
