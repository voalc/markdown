# Voalc Markdown Studio roadmap

Checked against `main` in December 2026. Sizes are relative: S, M, L.

## Already in place

- Offline install (PWA): web app manifest and service worker.
- Mermaid: loaded only when a diagram is used, from a pinned file with an integrity check. It is
  always on, so no Extensions toggle is planned.
- Pasted rich text becomes Markdown, and the **Read Slack mrkdwn** extension reads Slack syntax.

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

- [ ] Show the same warning in the Preview tab of Discord, Slack and Telegram. Today `update()`
      in `ui/preview.js` hides it there.
- [ ] In Preview, keep the preview on screen. Splitting into parts stays in the Output tab, because
      `ui/parts.js` replaces the output text with the parts.

**Done when:** the Output and Preview tabs both warn before a message is too long.

## 2. Thread splitter (M)

- [x] Split between blocks first, then lines, then words.
- [x] Close and reopen code fences across parts. Never cut a link or a Telegram escape.
- [x] Copy each part separately, with optional `(1/3)` numbering counted in the limit.
- [x] Offer it in the library and CLI.

**Done when:** every part is within its limit and valid on its own.

## 3. Table style for chat formats (S)

- [x] A choice of code grid (default, as today) or list, for Discord, Slack, WhatsApp and Telegram.
- [x] List form: the first column as the item title, the other cells as `Header: value`.
- [x] Remember the choice and add the same option to the library and CLI.

**Done when:** both styles have tests for empty cells and wide tables.

## 4. Password-protected share links (M)

Feasible with the browser's Web Crypto and `CompressionStream`, with no new dependency.

- [ ] Compress first, then encrypt. Encrypted bytes look random and do not compress.
- [ ] A "Protect with password" option when copying a link, and a password prompt when opening one.
- [ ] AES-GCM with a PBKDF2 key (SHA-256, at least 600,000 iterations), random salt and IV.
- [ ] A new, versioned link format. Existing links keep working.
- [ ] Say plainly that a weak password can be guessed offline and a lost one cannot be recovered.
- [ ] Explain when Web Crypto is unavailable (it needs a secure context).

**Done when:** a wrong password and a damaged link fail safely. Ask for a security review.

## 5. Math (L)

Feasible, but KaTeX is large and the syntax is the main risk. MathJax is not planned: one math
library is enough.

- [ ] First decide the syntax. `$` also means money, so test prices and shell variables.
- [ ] Parse math in the parser or an extension, keeping the source for chat formats.
- [ ] Load KaTeX on demand and try MathML output, which avoids shipping its CSS and fonts.
- [ ] Check HTML and PDF export. DOCX needs separate work, so leave the source there at first.

**Done when:** a document without math downloads nothing extra, and exports work offline.

## 6. Local files (L)

Partly feasible: Chromium only, so browser drafts stay as the default everywhere. This is not a
replacement for an IDE, and a folder can hold more files than there are draft tabs (30).

The File System Access API picker works in Chromium browsers such as Chrome and Edge, not in
Firefox or Safari. The current open and download actions must stay.

- [ ] Step 1: open one file and save back to it.
- [ ] Step 2: warn when the file changed on disk, and never overwrite without asking.
- [ ] Step 3: only if people use step 1, add a folder list.

**Done when:** unsupported browsers behave as before and no edit can be lost silently.

## 7. Front matter form (M for YAML, TOML extra)

A collapsible bar above the editor with fields such as title, tags, date and slug. Feasible for
simple YAML. The **Front matter** extension reads only flat values and lists, and leaves nested
YAML to the raw text. It does not read TOML (`+++`, used by Hugo).

- [ ] Step 1: edit flat YAML values and lists. Rewrite only the changed lines, so comments, key
      order, quoting and nested settings stay as written.
- [ ] Keep anything the form cannot edit safely read-only.
- [ ] Keep Undo working, and make the bar usable on phones.
- [ ] Step 2, only if asked for: read and edit simple TOML. No parser dependency.

**Done when:** opening and closing the form changes nothing, and editing one field changes only
that field.

## 8. Convert Discord and Jira text to Markdown (M)

Feasible, as more readers like the Slack one. The result can then be copied as CommonMark or GFM.

- [ ] Add a one-time "Convert to Markdown" action that rewrites the draft and can be undone. Start
      with Slack, which is already read by an extension.
- [ ] Discord: most of it is Markdown already. Handle `__underline__`, `||spoilers||`, `-#` small
      text and `<@id>` mentions, and say what Markdown cannot keep.
- [ ] Jira wiki markup: a new importer for headings, lists, links, tables and code blocks.
- [ ] Let the person choose the source. The syntaxes clash (`*text*` is bold in Slack and Jira,
      italic in Markdown), so do not guess on paste.

**Done when:** each source has tests, and code blocks come through unchanged.
