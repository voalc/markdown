# Contributing to Markdown Studio

Thanks for being here. You do not need to be an expert: typo fixes, clearer wording, a failing
example you found, or a one-line bug fix are all real contributions.

## Pick your starting point

| I want to...                         | Start here                                                          |
| ------------------------------------ | ------------------------------------------------------------------- |
| Report a bug or odd output           | Open an issue with the **Bug report** form. Paste the input text.   |
| Suggest an idea                      | Open an issue with the **Feature request** form.                    |
| Fix wording or docs                  | Edit the file on GitHub and open a pull request. No setup needed.   |
| Fix a bug in how Markdown is read    | `src/js/parser/` (see [docs/recipes.md](docs/recipes.md))           |
| Fix a bug in one output format       | `src/js/compilers/` (HTML, Markdown dialects, Slack, plain text)    |
| Fix pasted-text conversion           | `src/js/importers/html-to-md.js`                                    |
| Change how the app looks             | `src/styles/` (colours live in `base.css`)                          |
| Add a button, menu item or icon      | `src/js/ui/` and `src/index.html`                                   |
| Change the npm library               | `api/` (see [api/README.md](api/README.md))                         |
| Change install or offline behaviour  | `site/sw.js`, `scripts/pwa.mjs` (see [docs/recipes.md](docs/recipes.md)) |

Looking for a first task? Issues labelled **good first issue** are small and well described. If you
want to work on something, comment on the issue so nobody duplicates effort. Silence for two weeks
means it is free again.

## Your first change in about 10 minutes

```bash
# 1. Fork the repo on GitHub, then:
git clone https://github.com/<your-username>/markdown.git
cd markdown
npm install

# 2. Create a branch with a short descriptive name
git checkout -b fix-reddit-nested-list

# 3. Run the app and make your change
npm run dev            # http://localhost:5173 (the guides are at /guide/)

# 4. Check everything CI will check
npm run format         # tidy code style
npm run check          # format check + tests + build

# 5. Commit and push, then open a pull request
git commit -am "Fix nested list indent for Reddit"
git push origin fix-reddit-nested-list
```

## How we write code here

The goal is that a newcomer can understand a file in one sitting. In practice:

- **Readable over clever.** Prefer a plain `if` over a one-line trick. Name things for what they
  mean, not how they work.
- **Small modules, one job each.** If a file passes about 300 lines or needs "and" to describe it,
  consider splitting it.
- **Explain the why.** A short comment about *why* something is done (a browser quirk, a Reddit
  rule) is worth more than a comment about *what* the next line does.
- **No runtime dependencies.** The app must stay one self-contained file. Build and test tools go
  in `devDependencies` only. The single exception is Mermaid, loaded lazily from a CDN, since it is not recommended to use for most markdown types - we prefer not spend too much time with it.
  
  Dev tools must also support every Node version in the CI matrix (currently 20 and 22), so check a
  package's `engines` before adding or upgrading it (`jsdom` is pinned to 26.x for this reason).
  
- **Vanilla JavaScript.** No framework. Plain ES modules, JSDoc comments on public functions.
- **Parser first.** Behaviour belongs in the AST pipeline (parse once, compile many). Avoid
  regex-replacing raw text; it breaks on code blocks.

Formatting is automatic: run `npm run format` and do not argue about style.

## Tests

- Run them with `npm test`. They finish in a couple of seconds.
- Fixing a bug? Add a test that fails before your fix and passes after. A two-line test is fine.
- Adding syntax or an output rule? Add one example per dialect you touched.
- Tests live in `test/`. `test/helpers.js` has `md(src, 'gfm' | 'reddit' | 'cm')` for one-line
  examples. The smoke test builds the single file and boots it, so wiring mistakes show up too.

## Pull requests

- Keep them small and focused: one idea per pull request is far easier to review.
- Explain *what* changed and *why* in the description; the template will prompt you.
- Include a screenshot for visual changes (phone and desktop if relevant).
- CI must pass. If it fails and you are stuck, say so in the pull request: we will help.

## What to expect from reviews

- We review the code, not the person. Comments are suggestions with reasons.
- This is a volunteer project, so replies can take a few days. A friendly nudge after a week is
  welcome.
- You may be asked for changes. That is normal and not a rejection.
- Contributors are credited in release notes.

## Asking questions

Not sure where something belongs or how it works? Open a discussion or an issue titled "Question:
...". Questions that reveal unclear docs are valuable: we will fix the docs.

## Project rules in short

- Be kind: [Code of Conduct](CODE_OF_CONDUCT.md).
- Security problems: see [SECURITY.md](SECURITY.md); please do not open a public issue.
- By contributing you agree your work is released under the [MIT License](LICENSE).
