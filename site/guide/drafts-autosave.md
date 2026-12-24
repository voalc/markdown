---
title: Keep several drafts in tabs, saved as you type
description: Work on several Markdown documents in tabs. Markdown Studio saves every draft in your browser and restores it after a refresh, and nothing is uploaded.
order: 5
group: Drafts & Files
---

# Keep several drafts in tabs, saved as you type

Voalc Markdown Studio keeps each document you are working on as a **draft**, shown as a tab above the editor. Drafts are saved in your browser while you type, so a refresh, a crash or a closed tab does not lose your work. Open the editor again and every tab is where you left it.

## Work with tabs

- **New draft.** Press the **+** at the end of the tabs, or choose **New draft** in the **⋮** menu. The new tab starts empty and ready to type in.
- **Switch.** Click a tab, or focus the tabs and use the Left, Right, Home and End keys. Each draft keeps its own text. The editor, the preview and the output all follow the tab you open.
- **Name.** A tab is named after the first heading of its document, so `# Release notes` gives a tab called "Release notes". A draft with no heading is called "Untitled".
- **Rename.** Double-click a tab, press **F2** on it, or choose **Rename draft…** in the **⋮** menu. A name you type stays even when the heading changes. Clear the box to follow the heading again.
- **Close.** Press the **×** on a tab, or choose **Close draft** in the **⋮** menu. Closing deletes the draft from this device, so a draft with text in it asks first. Closing the last draft leaves one empty draft.

## Open files and the sample as drafts

**Open file…** puts the file in a draft of its own, named after the file, instead of replacing what you were writing. Opening a second file with the same name numbers it, as in `notes (2).md`. **Save as .md** (Ctrl/Cmd+S) saves the open draft under its name, or under a name taken from its first heading when it has none. **Load sample text** also opens in a new draft, so the document you were writing stays as it was.

**Clear editor** empties the open draft only, and Ctrl/Cmd+Z brings the text back. Undo only covers the draft you are on: switching tabs starts a fresh undo history.

## What is saved, and where

Drafts are saved in your browser's own storage on this device, a moment after you stop typing and again when you leave the page. They are never uploaded. Apart from the Mermaid library, the app makes no requests that carry your text.

- The editor shows **Saved on this device** next to the character count once a draft has been written.
- A visit that changes nothing stores nothing. The welcome text on a first visit is not saved until you edit, add a draft or rename one.
- Drafts belong to one browser on one device. Another browser, another computer or a private window does not see them. A private window forgets everything when it closes.
- Clearing the site's data in your browser's settings deletes your drafts.
- With the editor open in two windows, a window that you come back to picks up what the other one saved. If you were typing in both at once, the window you typed in last wins.
- Opened files and the **Save as .md** download are copies on your disk. Save one now and then for anything you cannot lose.

On a shared or public computer, close your drafts with the **×** when you are done, or use a private window.

## Limits

The tabs hold up to 30 drafts. Browsers give a site a few megabytes of storage for everything, and a very large document or many large drafts can fill it. When that happens the note changes to **Not saved: browser storage is full** and the tabs keep working, but nothing new is written. Close drafts you no longer need or save the important ones as `.md` files. If the browser blocks storage altogether, which some privacy settings do, the note says **blocked** and drafts last until you close the page.

## Ways to use several drafts

- **One document, two versions.** Keep the long README in one tab and the short announcement for Reddit or Discord in another.
- **Scratch space.** Open a new draft to clean up pasted text before moving it into your main document.
- **Reference while writing.** Open an existing `.md` file in its own tab and switch to it when you need to check something.

## Back up or move a draft

Drafts do not sync between devices. To move one, choose **Save as .md**, send the file to the other device, and use **Open file…** there. To send a copy to another person, see [share a document as a link](/guide/share-links/). Before clearing browser data or changing computers, save each draft you want to keep.

[Open the editor](/) and add a draft. If you work in more than one place, read [how Markdown flavors differ](/guide/markdown-flavors/) next.

## Common questions

### Can I recover a draft I closed?

Closing a draft deletes it from the device, which is why a draft with text asks first. If you saved it with **Save as .md**, open that file again.

### Why are my drafts missing?

Check that you are in the same browser, profile and device as before. Drafts are also gone if the site's data was cleared or if you wrote them in a private window that has since closed.

### Do drafts sync between my phone and computer?

No. Each browser keeps its own drafts.
