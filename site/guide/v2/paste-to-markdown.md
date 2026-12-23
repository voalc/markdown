---
title: "Paste from Word, Google Docs or a web page as Markdown (v2)"
description: 2.x: Paste formatted text from Word, Google Docs or a web page into Markdown Studio and get clean Markdown back, with headings, lists, links and tables kept.
order: 1
group: Importing & Formatting
---

# Paste from Word, Google Docs or a web page as Markdown

Copy formatted text from Word, Google Docs or a web page, paste it into Markdown Studio, and get Markdown back instead of a pile of styles.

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

Press Ctrl+Shift+V to paste without any conversion. To turn conversion off for good, open the **⋮** menu and clear **Convert pasted rich text**. You can switch it back on from the same menu.

## Spreadsheet cells

Cells copied from Excel or Google Sheets become a Markdown table. See [Copy and paste Markdown tables to and from Excel](/guide/v2/excel-tables/).

[Open the editor](/) and paste something you wrote elsewhere.
