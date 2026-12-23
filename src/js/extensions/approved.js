/**
 * The remote extensions the website offers, each pinned to one commit and the SHA-256 of its
 * file. Do not edit by hand: `npm run extension -- pin owner/repo <commit> --write` adds or
 * upgrades an entry (see examples/extension-sample/README.md).
 */
export const APPROVED = Object.freeze([
  {
    id: 'amalbenny/md-studio-ext-sample',
    host: 'github',
    commit: '4dce5b3204e9c569cbe32728f48662a62f5c4cdf',
    file: 'extension.json',
    sha256: '4e42216d9f96c36d4086e38b861e4d80a2d3a386b07c93545cdf449e8fdd8cc6',
    version: '1.0.0',
    title: 'Sample: inserts and notes',
    about: '++text++ is underlined; :::note makes a side note',
  },
]);
