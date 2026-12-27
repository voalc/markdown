---
title: Paste from Word, Google Docs or a web page as Markdown
description: Paste formatted text from Word, Google Docs or a web page into Markdown Studio and get clean Markdown back, with headings, lists, links and tables kept.
order: 1
group: Importing & Formatting
---

# Paste from Word, Google Docs or a web page as Markdown

Copy formatted text from Word, Google Docs or a web page, paste it into Voalc Markdown Studio, and get Markdown back instead of a pile of styles.

## What gets converted

Markdown Studio reads the formatting on the clipboard and writes the matching Markdown:

- Headings, levels 1 to 6
- Bold, italic and strikethrough, whether the source marks them with tags or with styles (Docs and Word use styles)
- Links and images
- Bulleted and numbered lists
- Tables
- Block quotes, code blocks and inline code
- Superscript, subscript and horizontal rules

Text that arrives without any formatting is pasted exactly as it is.

## Paste into either editor

In the **Markdown** editor, Ctrl+V (Cmd+V on a Mac) inserts the converted Markdown. In the **Rich text** editor it inserts the formatted result. Both editors work on the same text, so you can switch between them at any time.

## Paste plain text instead

Press Ctrl+Shift+V to paste without any conversion. To turn conversion off for good, open the **⋮** menu and clear **Convert pasted rich text**. You can switch it back on from the same menu. The **Paste as plain text / Markdown** toolbar button does the same without a shortcut; in the rich-text editor it reads the text as Markdown.

## Spreadsheet cells

Cells copied from Excel or Google Sheets become a Markdown table. See [Copy and paste Markdown tables to and from Excel](/guide/excel-tables/).

## Example

Say you copy a heading, a sentence with a bold word and a link, and a two-item list from a document. The Markdown editor receives something like this:

```markdown
## Release plan

The beta opens **Monday**. See the [schedule](https://example.com/schedule).

- Invite testers
- Collect feedback
```

The fonts, colors and spacing of the source are left behind. Markdown describes structure, and the page or app that displays it chooses the look.
![Voalc Markdown Studio Editor With input and output panels side by side](/guide/directory/assets/gfm-discord-screenshot.png)

## Check the result after pasting

- **Headings.** Text that was only made large and bold, without a heading style, may not become a heading. Add `#` marks where you want one.
- **Images.** An image becomes a link to its address. If that address is private or temporary, others will not see the picture, so replace it with a public one.
- **Tables.** Merged cells have no Markdown equivalent. Unmerge them in the source for a predictable grid.
- **Links.** Click through the important ones in the preview. Some sites copy tracking or redirect addresses.

## Where to send it next

Open the **Output** tab to see the exact text for GitHub, Reddit, Discord, Slack or CommonMark before you copy it. [How Markdown flavors differ](/guide/markdown-flavors/) explains what each one keeps.

[Open the editor](/) and paste something you wrote elsewhere.

## A typical clean-up pass

1. Paste, then read the heading levels: word processors often start at a lower level than you want.
2. Check tables with merged cells, which Markdown tables cannot express.
3. Check links and pictures, especially pictures that only existed inside the source file.
4. Open the **Output** tab for the place you are sending the text.

## Common questions

### Why did my text paste without any formatting?

The source probably put only plain text on the clipboard, which happens with terminals and many code editors. It can also happen if you pressed Ctrl+Shift+V or cleared **Convert pasted rich text** in the **⋮** menu.

### How do I convert a Word document to Markdown?

Open the document in Word, select the text you need, copy it, and paste it into the Markdown editor. Then use **Save as .md** in the **⋮** menu to keep the result.

### Is pasted content uploaded anywhere?

No. The conversion runs in your browser.
