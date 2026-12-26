---
title: Share a Markdown document as a link
description: Copy a link that carries your Markdown document inside it. Whoever opens it can add it as a new draft in Markdown Studio, with no account or upload.
order: 7
group: Drafts & Files
---

# Share a Markdown document as a link

Voalc Markdown Studio can pack the open draft into a link. There is no account and nothing is uploaded: the text itself is part of the address.

## Copy a link

Open the **⋮** menu and choose **Copy share link**, then paste the link into a chat or an email. The link is a snapshot. Later edits do not change it, so copy a new one to share them.

## Open a link

Open the link and Markdown Studio asks whether to open the shared document. Choose **Open in new draft** and it appears in a draft called "Shared document". Your other drafts stay as they were. Choose **Don't open**, press Escape or click outside the question and nothing is added. Either way the link is removed from the address bar, so refreshing the page does not ask again. If you already have 30 drafts, close one and open the link again.

Only open a link from someone you trust. The document is shown as a preview straight away, and its pictures load from the sites that host them.

If the editor is already open, open the link in a new tab. Pasting it into the address bar of the open editor does not load it.

## Long links

Share links have no length limit of their own. A document of up to 200 KB can be shared, because a larger one could not be opened again. But many apps cut or refuse long addresses, and a link that was cut opens as a damaged document.

When the link you copy is longer than 2,000 characters, it is still copied, and Markdown Studio warns you. How long a link can be depends on where you post it: chat apps, mail clients, social sites and link shorteners each have their own limit, so check the platform's limit before you post. How much text fits in 2,000 characters depends on how well it compresses; a few paragraphs of ordinary text usually fits. For a longer document, **Save as .md** and send the file.

## Privacy

The text sits after the `#` in the address, which browsers do not send to the web server. It is compressed or encoded, not encrypted:

- Anyone who has the link can read the document.
- The app you send it through, and your browser history, may keep a copy of the link.
- A shared link cannot be taken back.
- Pictures in a document load from the sites that host them, so those sites can see that someone opened it.

## Share link, file or export?

| Situation                                    | Best choice                                               |
| -------------------------------------------- | --------------------------------------------------------- |
| A short note someone else should edit        | Share link                                                |
| A long document, or one you must keep        | **Save as .md**                                           |
| A reader who only needs the finished page    | [HTML, PDF or DOCX export](/guide/export-html-pdf/)       |
| Text going into Slack, Discord or Reddit     | [Copy in that flavor](/guide/markdown-flavors/)           |

## Common questions

### Why does my share link say it is damaged?

The address was probably cut short on the way. Copy the link again and send it somewhere that keeps long addresses, or send the `.md` file.

### Does editing my draft change a link I already sent?

No. A link holds the text as it was when you copied it.

### Can I take a shared link back?

No. Anyone who has the link can read the document, so do not put passwords or private data in one.

[Open the editor](/) to try it, or read about [drafts and autosave](/guide/drafts-autosave/).
