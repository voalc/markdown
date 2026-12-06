# AST reference

`parse(text)` returns an array of **block nodes**. Every node is a plain object with a `t` (type).
Children are stored in `c`. Inline nodes live in `c` of paragraphs, headings and similar blocks.

## Block nodes

Every block node and list item also has `line`: the 0-based source line it starts on, counted from
the top of the document even when nested.

| `t`       | Fields                                                | Notes                                         |
| --------- | ----------------------------------------------------- | --------------------------------------------- |
| `p`       | `c` inline nodes                                      | Paragraph                                     |
| `h`       | `n` (1-6), `c` inline nodes                           | Heading, `#` style or underlined with `===` / `---` |
| `hr`      |                                                       | Horizontal rule                               |
| `code`    | `lang` string, `v` raw text                           | Fenced or indented; contents never parsed     |
| `quote`   | `c` blocks                                            | `>` quote                                     |
| `alert`   | `k` (`note`, `tip`, `important`, `warning`, `caution`), `c` blocks | `> [!NOTE]` style             |
| `details` | `sum` inline nodes, `c` blocks                        | `<details>` / spoiler block                   |
| `table`   | `al` per column (`left`, `center`, `right`, `null`), `head` (cells), `rows` (cells) | A cell is an array of inline nodes |
| `list`    | `ordered`, `start`, `loose`, `items`                  | Item = `{ task: null \| true \| false, line, c: blocks }` |

## Inline nodes

| `t`       | Fields                                  | Example                  |
| --------- | --------------------------------------- | ------------------------ |
| `text`    | `v`, optional `esc: true`               | `esc` = escaped char (`\*`) or a decoded entity |
| `br`      |                                         | hard line break          |
| `code`    | `v`                                     | `` `x` ``                |
| `strong`  | `c`                                     | `**x**`                  |
| `em`      | `c`                                     | `*x*`                    |
| `del`     | `c`                                     | `~~x~~`                  |
| `sup`     | `c`                                     | `^word`, `^(a b)`, `<sup>` |
| `sub`     | `c`                                     | `<sub>`                  |
| `spoiler` | `c`                                     | `>!x!<` or `||x||`       |
| `link`    | `url`, `title`, `c`                     | `[x](url "title")`       |
| `img`     | `alt`, `url`, `title`                   | `![alt](url)`            |
| `auto`    | `kind` (`url`, `r`, `u`), `url` or `name`, `slash` | `https://...`, `r/name`, `u/name` |
| `html`    | `tag`, `close`, `raw`                   | Other raw HTML tags (kept only by GFM/CommonMark) |

HTML entities (`&hearts;`, `&#x20;`) and emoji shortcodes (`:heart:`) are decoded by the parser into
plain `text` nodes holding the real character, so no compiler needs a special case and every output
(GFM, Reddit, CommonMark, plain text, HTML) gets the same character. Entities live in
`utils/entities.js`, shortcodes in `utils/emoji.js`.

Seeing is easier than reading: open the app and choose **Output -> AST**.

## Adding a node type

1. Produce it in `parser/inline.js` (or `block.js`).
2. Handle it in `compilers/html.js`, `compilers/markdown.js` (all three dialects) and
   `compilers/plain.js`. Missing a case silently drops the node, so check all three.
3. If a flavor cannot show it as it is (it is lost, or turns into something else), add a rule to
   `compilers/compatibility.js`. That is what makes the app warn about it. The rule's example and
   expected output are checked against the real compiler, and the test also fails if a flavor changes
   the feature but no fallback is listed.
4. If pasted HTML should map to it, update `importers/html-to-md.js`.
5. Add tests in `test/`, and describe it in this file.
