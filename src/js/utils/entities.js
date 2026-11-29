/**
 * HTML entity decoding (&amp; &#x20; &copy; ...) without needing a DOM, so the
 * parser can run in Node for tests. Common named entities live in a small table;
 * numeric entities are decoded arithmetically; any other named entity falls back
 * to the browser when one is available.
 */
const NAMED = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  copy: '\u00a9',
  reg: '\u00ae',
  trade: '\u2122',
  hellip: '\u2026',
  mdash: '\u2014',
  ndash: '\u2013',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ldquo: '\u201c',
  rdquo: '\u201d',
  bull: '\u2022',
  middot: '\u00b7',
  euro: '\u20ac',
  pound: '\u00a3',
  yen: '\u00a5',
  cent: '\u00a2',
  deg: '\u00b0',
  times: '\u00d7',
  hearts: '\u2665',
  larr: '\u2190',
  rarr: '\u2192',
  check: '\u2713',
};

/**
 * Decode ONE entity such as "&amp;" or "&#x20;".
 * @param {string} entity text starting with & and ending with ;
 * @returns {string} the decoded character, or `entity` unchanged if unknown
 */
export function decodeEntity(entity) {
  const m = /^&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([A-Za-z][A-Za-z0-9]*));$/.exec(entity);
  if (!m) return entity;
  if (m[3]) {
    if (NAMED[m[3]]) return NAMED[m[3]];
    if (typeof document === 'undefined') return entity;
    const t = document.createElement('textarea');
    t.innerHTML = entity;
    return t.value;
  }
  const code = m[1] ? parseInt(m[1], 10) : parseInt(m[2], 16);
  const invalid = code < 1 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff);
  return invalid ? entity : String.fromCodePoint(code);
}
