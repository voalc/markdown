---
title: Export Markdown as a themed HTML page, PDF or DOCX
description: Export your Markdown as a standalone HTML page, a PDF or a Word file in one of six light and dark themes, with Mermaid diagrams included.
order: 4
group: Exporting & Flavors
---

# Export Markdown as a themed HTML page, PDF or DOCX

Voalc Markdown Studio can turn your document into a finished page: a standalone HTML file, a PDF or a Word document.

## Export a page

1. Open the **⋮** menu and choose **Export as HTML, PDF, DOCX or XLSX…**.
2. Pick a theme. The preview updates as you choose.
3. Click **Download HTML**, **Save as PDF** or **Save as DOCX**.

## Themes

There are six themes, light and dark: GitHub, GitHub Dark, Paper, Sepia, Midnight and Mono. Mermaid diagrams in your document are included in the export.

## HTML

The HTML file is one page with no other files, so you can email it, host it anywhere or open it straight from your computer.

## PDF

**Save as PDF** opens your browser's print window. Choose "Save as PDF" as the printer, then save. The exact wording differs between browsers.

## Word (DOCX)

PNG, JPEG, GIF and WebP pictures written as `data:` addresses are included. To include pictures from the web, tick **Include web pictures in DOCX**: your browser then downloads them from their sites. A picture stays as a link if its site does not allow this, or if it is over 10 MB. When a picture cannot be included, the dialog names it: download it, choose the file in the dialog, and save again. The file name must match the end of the address, though the extension may differ (a `.webp` download for a `.png` address). This also works for relative paths such as `./photo.png`. SVG pictures are not included.

**Save as DOCX** downloads a document for Word and other editors that open `.docx` files. Headings are real Word headings, so the Navigation pane works, and links stay clickable.

- Dark themes use light colours, because Word pages are white.
- A picture that is not included shows as `[Image: description]` with a link.
- Mermaid diagrams become pictures. If one cannot be drawn, its source is shown as code.
- Spoilers are shown, lightly shaded, and folded sections are opened.

## Excel (XLSX)

**Save as XLSX** makes a workbook with one tab for each level 1 or level 2 heading. Tables become real cells, and other content is written as plain text in column A. Pictures, colours and themes are not carried over. Text is never treated as a formula.

## Save your text as Markdown

To keep the Markdown itself, choose **Save as .md** in the **⋮** menu (Ctrl+S). **Open file…** (Ctrl+O) loads a `.md` or `.txt` file back into the editor.

## Which format should you choose?

| You want to                              | Use  | Why                                              |
| ---------------------------------------- | ---- | ------------------------------------------------ |
| Publish or email a page that keeps links | HTML | One file that opens in any browser               |
| Send something that should not reflow    | PDF  | Fixed pages, ready to print                      |
| Let someone else keep editing            | DOCX | Real headings, lists and tables in a Word editor |

## Common questions

### Are my documents uploaded when I export?

No. The files are built in your browser. With **Include web pictures in DOCX** ticked, your browser also requests those pictures from the sites that host them.

### Why is a picture missing from my Word file?

Its site may not allow the download, it may be over 10 MB, or it may be an SVG, which is not included. The dialog names each missing picture so you can choose the downloaded file for it.

[Open the editor](/) and export your first page.
