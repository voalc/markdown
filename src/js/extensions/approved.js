/**
 * The remote extensions the website offers. Adding one is a reviewed change to this file:
 * read the manifest, then pin the full commit and the SHA-256 of the file's bytes
 * (`sha256sum extension.json`). A branch or tag is refused because it can move.
 *
 * { id: 'owner/repo', host: 'github' | 'gitlab', commit: '<40 hex>', file: 'extension.json',
 *   sha256: '<64 hex>', title: 'Inserted text', about: '++text++ becomes underlined' }
 */
export const APPROVED = Object.freeze([]);
