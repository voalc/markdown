---
title: "Copy and paste Markdown tables to and from Excel (v2)"
description: 2.x: Select cells, rows or columns in a Markdown table, copy them to Excel or Google Sheets, or paste spreadsheet cells in and get a Markdown table.
order: 2
group: Importing & Formatting
---

# Copy and paste Markdown tables to and from Excel

Tables in Markdown Studio work like a small spreadsheet, in both the preview and the rich text editor. You can select cells, copy them into Excel, Google Sheets or LibreOffice, and paste spreadsheet cells back in.

## Paste from a spreadsheet

Copy a range in Excel, Google Sheets or LibreOffice and paste it into the editor. Markdown Studio turns it into a Markdown table.

- In the **Markdown** editor the cells arrive as table text. In the **Rich text** editor they arrive as a table you can keep editing.
- The first row becomes the header row.
- Characters that mean something in Markdown, such as `|`, `*` and `_`, are escaped so they stay literal.
- One copied cell is pasted as plain text, not as a one-cell table.

Plain tab-separated text, for example from a text file or a terminal, is recognized too, as long as every line has the same number of columns and the first line has no empty cells. Ordinary text that contains tabs, such as indented code, is left alone.

This conversion is on by default. Press Ctrl+Shift+V to paste plain text instead, or switch **Convert pasted rich text** off in the **⋮** menu.

## Select cells, rows and columns

In the preview and in the rich text editor:

- **Click and drag** across cells to select a block.
- **Shift+click** extends the selection. **Shift+arrow keys** extend a selection that is already active.
- Click a cell, then use the bar above the table: **Cell**, **Row**, **Column** or **Table** selects that part of the table around the active cell. This works on touch screens too.
- Press **Esc** to clear the selection.

The active cell is outlined and the rest of the selection is shaded.

## Copy and cut

With cells selected, press Ctrl+C (Cmd+C on a Mac), or use **Copy** on the bar. The clipboard gets two versions at once: tab-separated text, which spreadsheets paste one value per cell, and an HTML table, which Docs, Word and email keep formatted.

In the rich text editor, Ctrl+X cuts the selected cells and Delete empties them. Ctrl+Z undoes either in one step.

## Paste into a table

In the **Rich text** editor, click a cell or select a block, then paste spreadsheet cells.

- The values start at the active cell and replace what was there.
- If they run past the edge, the table grows with new rows and columns.
- If you copied a single value and have a block selected, the value fills the whole block, as in Excel.
- One Ctrl+Z undoes the whole paste.

The preview is read only, so it supports selecting and copying.

## What to expect

Markdown tables are plain grids, so there are no merged cells. Copying out gives the cell text, not formulas or number formats.

[Open the editor](/) and paste a range from your spreadsheet.
