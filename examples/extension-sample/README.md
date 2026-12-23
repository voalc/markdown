# Sample extension

`extension.json` adds `++inserted text++` and a side note:

```
:::note
Remember to save.
:::
```

It is plain data. It cannot run code, read drafts or show HTML the safety policy hides. To start
your own, copy it into a public GitHub or GitLab repository and change the rules (the allowed tags
are listed in `src/js/extensions/declarative.js`).

## Extension owner

1. Check the file, from a clone of Markdown Studio:
   `npm run extension -- validate path/to/extension.json`
2. Commit and push it. Raise `version` on every change.
3. Send the Markdown Studio maintainer the repository and the full commit (`git rev-parse HEAD`).

## Maintainer: register or upgrade

```
npm run extension -- pin owner/repo <full commit>           # download and show, change nothing
npm run extension -- pin owner/repo <full commit> --write   # record it
npm run extension -- verify                                 # re-check every entry
```

Add `--host gitlab` or `--file path/to/extension.json` for a new entry that needs them; an upgrade
remembers both. Read the printed rules first, and check that the commit is on the owner's own
branch (GitHub also serves a fork's commits under the original address). Then run `npm run check`,
commit `src/js/extensions/approved.js` and deploy. Until you deploy, everyone stays on the old pin.
People who had the extension on are asked before the new version is downloaded.
