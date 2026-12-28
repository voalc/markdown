# AST reference

`parse(text)` returns one **doc** node: `{ "t": "doc", "c": [ ...block nodes ] }`. Every node is a plain
object with a `t` (type). Children are stored in `c`. Inline nodes live in `c` of paragraphs, headings
and similar blocks. (Version 2 returned the array of blocks itself; use `parse(text).c` for that.)

Seeing is easier than reading: open the app and choose **Output -> AST**.

## Source form: why nodes remember how they were written

GFM -> AST -> GFM gives back what you wrote. To do that, nodes keep the small details a compiler
would otherwise throw away: the list marker, the emphasis marker, the text of a rule, an entity as
typed, the table delimiter row, how many blank lines separated two blocks, and HTML tags with their
attributes. Only GFM uses these; Reddit, Discord, CommonMark, Slack and plain text normalize freely.

The only places GFM is **not** exact (each is idempotent, and `test/html-ast.test.js` pins them):

- Underlined headings (`Title` over `===`) are written as `# Title`.
- A numbered list counts up (`1. 1. 1.` becomes `1. 2. 3.`).
- A task box is lower case (`[X]` becomes `[x]`).
- A backslash line break is written as two spaces and a newline.
- Trailing blank lines at the end of the file become one newline.
- A loose list puts a blank line between every item, even if the source did not.
- Unsafe HTML is filtered out (see below), which is the only intended difference on a normal document.

## The `github` format

`toMd(ast, 'github')` is GFM without what github.com removes: tags and attributes outside its
allowlist (`compilers/github.js`), such as `style`, `class`, `<form>`, `<button>` and `<font>`, and
link or picture addresses with a scheme it does not allow. The text inside a removed tag stays.
`convertDetailed` reports each removal as a warning. `gfm` is not affected.

## Unsafe HTML: labelled, never removed

Tags and attributes that could run code are **labelled** by the parser, not deleted, so the AST and the
source keep everything and an extension can still use it. Every compiler leaves labelled things out of
its output unless `options.allowUnsafe` is set (only an extension such as the library's `rawHtml()`
sets it; the website never does). The rules live in one pure module, `utils/html-policy.js`:

- An element with `unsafe: 1` is a prohibited tag (script, style, iframe, frame, frameset, embed, object,
  applet, link, meta, base, svg, math, template, portal, noembed, noframes, or any `ns:tag`). The tag is
  filtered out; its text stays, except for script, style and template, whose contents are code and are filtered out too.
- An attribute with `u: <reason>` is filtered out. Reasons: `event-handler` (`on*`), `srcdoc`, `unsafe-url`
  (`javascript:` / `vbscript:` addresses, also written with entities, tabs or capitals, in `href`, `src`,
  `srcset`, `action`, `formaction`, `poster` and the like; `data:` only for picture sources), `unsafe-style`.
- A Markdown link or image with an unsafe address carries `unsafe: 1`; the address is filtered out.
- Everything else (`style`, `class`, `id`, `data-*`, `aria-*`, `target`, `rel`, `align`, `width`, ...) passes.

`compilers/warnings.js` turns the labels into warnings: `{ code: 'tag-stripped' | 'attr-stripped', tag,
attr?, line, message }`.

## The rich-text editor

The editor turns its HTML back into Markdown, so `blocksToHtml(ast, { editor: true })` adds markers
(`compilers/html-editor.js`): elements written as HTML are written back as HTML, and what is never
shown (comments, link definitions, unsafe HTML) travels as inert text. Pasted HTML is still flattened.
A document that was not edited is given back exactly. After an edit the whole document is converted,
so it follows the editor's Markdown style (`**`, `-`, `---`, inline links).

## Block nodes

Every block node and list item also has `line`: the 0-based source line it starts on, counted from
the top of the document even when nested. A block also has `gap` when the number of blank lines before
it is not one (the first block of a container has none).

| `t`         | Fields                                                | Notes                                         |
| ----------- | ----------------------------------------------------- | --------------------------------------------- |
| `doc`       | `c` blocks                                            | Root                                          |
| `p`         | `c` inline nodes                                      | Paragraph                                     |
| `h`         | `n` (1-6), `c` inline nodes                           | Heading, `#` style or underlined with `===` / `---` |
| `hr`        | `m` the rule as written (`---`, `***`, `- - -`)       | Horizontal rule                               |
| `code`      | `lang`, `v` raw text; `f` fence as written, `info` full info string, `ind: 1` indented | Fenced or indented; contents never parsed |
| `quote`     | `c` blocks                                            | `>` quote                                     |
| `alert`     | `k` (`note`, `tip`, `important`, `warning`, `caution`), `c` blocks | `> [!NOTE]` style             |
| `details`   | `sum` inline nodes, `c` blocks, `a` attributes, `o` opening tag, `raw` source | `<details>` fold; the body is Markdown again |
| `table`     | `al` per column (`left`, `center`, `right`, `null`), `dl` delimiter row as written, `head` (cells), `rows` (cells) | A cell is an array of inline nodes |
| `list`      | `m` marker (`-`, `*`, `+`, `.`, `)`), `ordered`, `start`, `loose`, `c` items | A different marker starts a new list |
| `item`      | `task` (`null`, `true`, `false`), `line`, `c` blocks  | List item                                     |
| `htmlblock` | `raw` source lines, `c` HTML nodes                    | HTML block (below); kept verbatim for GFM     |
| `def`       | `label`, `url`, `title`, `raw`                        | `[label]: url "title"`; draws nothing         |

### HTML blocks

An HTML block starts and ends by CommonMark's rules (the ones GitHub uses): a comment runs to `-->`;
`<script>`, `<style>`, `<pre>` and `<textarea>` run to their closing tag; a block tag such as `<div>` or
`<table>` (also `<video>`, `<audio>`, `<picture>`) runs to the next blank line; any other complete tag
alone on a line does too, but cannot interrupt a paragraph. Markdown after a blank line is Markdown
again, so `<div>`, blank line, `**bold**`, blank line, `</div>` works as on GitHub. Four spaces of
indentation after a blank line is code, as everywhere. A block's raw lines are swallowed whole, so
nothing inside a comment is ever read as a list or heading.

## Inline nodes

| `t`       | Fields                                  | Example                  |
| --------- | --------------------------------------- | ------------------------ |
| `text`    | `v`, optional `esc: true`, optional `src` | `esc` = escaped char (`\*`) or a decoded entity; `src` = the entity as typed (`&copy;`) |
| `br`      |                                         | hard line break          |
| `code`    | `v`                                     | `` `x` ``                |
| `strong`  | `c`, `m` marker as written              | `**x**` or `__x__`       |
| `em`      | `c`, `m` marker as written              | `*x*` or `_x_`           |
| `del`     | `c`                                     | `~~x~~`                  |
| `sup`     | `c`                                     | `^word`, `^(a b)`, `<sup>` |
| `sub`     | `c`                                     | `<sub>`                  |
| `spoiler` | `c`                                     | `>!x!<` or `\|\|x\|\|`   |
| `link`    | `url`, `title`, `c`; `ref`, `rk` for a reference link | `[x](url "title")`, `[x][ref]` |
| `img`     | `alt`, `url`, `title`; `ref`, `rk`      | `![alt](url)`            |
| `auto`    | `kind` (`url`, `email`, `r`, `u`), `url` or `name`, `slash`, `angle` | `https://...`, `<me@x.org>`, `r/name` |
| `el`      | see below                               | any HTML tag             |
| `htext`   | `v` text as written                     | text inside an HTML block (entities are not decoded) |
| `comment` | `raw`                                   | `<!-- ... -->`           |

`rk` is how a reference was written: `full` (`[x][ref]`), `collapsed` (`[x][]`) or `shortcut` (`[x]`).

### Elements (`el`)

```json
{ "t": "el", "n": "img", "a": [{ "n": "src", "v": "x.png", "q": "\"", "r": " src=\"x.png\"" }],
  "o": "<img src=\"x.png\">", "tl": ">", "v": 1 }
```

`n` lower-case name (any name works: `<custom-tag>` is treated like `<div>`). `a` attributes in source
order: `n` name, `v` value or `null` (`required`), `q` quote used, `r` the text as written including the
whitespace before it, `u` why it is unsafe. `o` the opening tag as written (it may span lines), `tl` what
follows the last attribute. `v: 1` a void tag (`<br>`, `<img>`, `<div/>`); on an `el`, `v` means "void",
on `text` it means "value". `x` the closing tag as written. `c` children, absent on void and unclosed
tags; `close: 1` marks a stray closing tag; `unsafe: 1` a prohibited tag. In text, `<b>**x**</b>` has the
Markdown inside as children. In an HTML block the children are `el`, `htext` and `comment` nodes.
A tag opened in one block and closed in another is written out balanced by the HTML compiler.

HTML entities (`&hearts;`, `&#x20;`) and emoji shortcodes (`:heart:`) are decoded by the parser into
plain `text` nodes holding the real character, so no compiler needs a special case and every output
(except GFM, which writes `src`) gets the same character. Entities live in `utils/entities.js`,
shortcodes in `utils/emoji.js`.

## Extension nodes

Extensions add their own `t` values, which appear only when the extension is passed in: `highlight`
(`c`) from `highlight()`, `frontmatter` (`raw`, `data`) from `frontMatter()`, and
`<name>/<rule>` (`c` and the rule's `tag`, plus `raw` on blocks) from a JSON extension. No compiler handles them: the
extension's renderer does (see [architecture.md](architecture.md#extensions)).

## Adding a node type

1. Produce it in `parser/inline.js` (or `block.js`).
2. Handle it in `compilers/html.js`, `compilers/markdown.js` (all four dialects), `compilers/slack.js`
   and `compilers/plain.js`. Missing a case silently drops the node, so check all of them.
3. If a flavor cannot show it as it is (it is lost, or turns into something else), add a rule to
   `compilers/compatibility.js`. That is what makes the app warn about it. The rule's example and
   expected output are checked against the real compiler, and the test also fails if a flavor changes
   the feature but no fallback is listed.
4. If pasted HTML should map to it, update `importers/html-to-md.js`.
5. Add tests in `test/`, describe it in this file, and show it in `src/js/kitchen-sink.js` (the test
   in `test/kitchen-sink.test.js` lists every node type and fails if the sample misses one).
