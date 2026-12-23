/**
 * The remote extensions the website offers, each pinned to one commit and the SHA-256 of its
 * file. Do not edit by hand: `npm run extension -- pin owner/repo <commit> --write` adds or
 * upgrades an entry (see examples/extension-sample/README.md).
 */
export const APPROVED = Object.freeze([
  {
    id: 'amalbenny/md-studio-ext-sample',
    host: 'github',
    commit: '1472ad983e47da053d565af8e8491ceaf8a80081',
    file: 'extension.json',
    sha256: '8e43bca9f1ed5f98da24879b2661b6734ceaa5d840e0a7c3bde2fa4f65f0c816',
    version: '1.1.0',
    title: 'Sample: inserts and notes',
    about: '++text++ is underlined; :::note makes a side note',
  },
]);
