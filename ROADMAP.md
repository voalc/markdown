# Voalc Markdown Studio roadmap

Checked against `main` in December 2026. Sizes are relative: S, M, L.

## Already in place

- Offline install (PWA): web app manifest and service worker.
- Mermaid: loaded only when a diagram is used, from a pinned file with an integrity check.

## Ground rules for every item

- No runtime dependency in the bundle, and the library never uses the network.
- Anything fetched in the app is loaded on demand, pinned and integrity-checked.
- Each step ships with tests, a guide section and a changelog entry.

## 1. Message length counter (S)

- [x] Show the length of the converted text against the target's limit.

| Target   | Limit to use                                          |
| -------- | ----------------------------------------------------- |
| Discord  | 2,000                                                  |
| Telegram | 4,096, counted after formatting is parsed              |
| Slack    | 4,000 recommended for `text`; truncated past 40,000    |

Confirm each against the platform's documentation when building. Slack Block Kit already splits
long sections and refuses more than 50 blocks.

**Done when:** the Output tab warns before a message is too long.

## 2. Thread splitter (M)

- [ ] Split between blocks first, then lines, then words.
- [ ] Close and reopen code fences across parts. Never cut a link or a Telegram escape.
- [ ] Copy each part separately, with optional `(1/3)` numbering counted in the limit.
- [ ] Offer it in the library and CLI.

**Done when:** every part is within its limit and valid on its own.

## 3. Table style for chat formats (S)

- [ ] A choice of code grid (default, as today) or list, for Discord, Slack, WhatsApp and Telegram.
- [ ] List form: the first column as the item title, the other cells as `Header: value`.
- [ ] Remember the choice and add the same option to the library and CLI.

**Done when:** both styles have tests for empty cells and wide tables.

## 4. Password-protected share links (M)

- [ ] AES-GCM with a PBKDF2 key (SHA-256, at least 600,000 iterations), random salt and IV.
- [ ] A new, versioned link format. Existing links keep working.
- [ ] Say plainly that a weak password can be guessed offline and a lost one cannot be recovered.
- [ ] Explain when Web Crypto is unavailable (it needs a secure context).

**Done when:** a wrong password and a damaged link fail safely. Ask for a security review.

## 5. Math (L)

- [ ] First decide the syntax. `$` also means money, so test prices and shell variables.
- [ ] Parse math in the parser or an extension, keeping the source for chat formats.
- [ ] Load KaTeX on demand and try MathML output, which avoids shipping its CSS and fonts.
- [ ] Check HTML and PDF export. DOCX needs separate work, so leave the source there at first.

**Done when:** a document without math downloads nothing extra, and exports work offline.

## 6. Local files (L)

The File System Access API picker works in Chromium browsers such as Chrome and Edge, not in
Firefox or Safari. The current open and download actions must stay.

- [ ] Step 1: open one file and save back to it.
- [ ] Step 2: warn when the file changed on disk, and never overwrite without asking.
- [ ] Step 3: only if people use step 1, add a folder list.

**Done when:** unsupported browsers behave as before and no edit can be lost silently.
