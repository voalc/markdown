/**
 * HTML entity decoding (&amp; &#x20; &copy; ...) without needing a DOM, so the
 * parser can run in Node for tests. Common named entities live in the table below;
 * numeric entities are decoded arithmetically; any other named entity (accented
 * letters, for example) falls back to the browser when one is available.
 *
 * To support one more named entity, add it to the group it belongs to.
 */

/**
 * Named entities by group. A Map, not a plain object: with an object, a name such as
 * "constructor" would find a property inherited from Object and break the parser.
 */
const NAMED = new Map(
  Object.entries({
    // Markup characters and spaces
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',

    // Symbols and punctuation
    iexcl: '¡',
    cent: '¢',
    pound: '£',
    curren: '¤',
    yen: '¥',
    brvbar: '¦',
    sect: '§',
    uml: '¨',
    copy: '©',
    ordf: 'ª',
    laquo: '«',
    not: '¬',
    reg: '®',
    macr: '¯',
    deg: '°',
    plusmn: '±',
    sup2: '²',
    sup3: '³',
    acute: '´',
    micro: 'µ',
    para: '¶',
    middot: '·',
    cedil: '¸',
    sup1: '¹',
    ordm: 'º',
    raquo: '»',
    frac14: '¼',
    frac12: '½',
    frac34: '¾',
    iquest: '¿',
    times: '×',
    divide: '÷',
    ndash: '–',
    mdash: '—',
    lsquo: '‘',
    rsquo: '’',
    sbquo: '‚',
    ldquo: '“',
    rdquo: '”',
    bdquo: '„',
    dagger: '†',
    Dagger: '‡',
    bull: '•',
    hellip: '…',
    permil: '‰',
    prime: '′',
    Prime: '″',
    lsaquo: '‹',
    rsaquo: '›',
    oline: '‾',
    frasl: '⁄',
    euro: '€',
    trade: '™',
    check: '✓',

    // Arrows
    larr: '←',
    uarr: '↑',
    rarr: '→',
    darr: '↓',
    harr: '↔',
    lArr: '⇐',
    uArr: '⇑',
    rArr: '⇒',
    dArr: '⇓',
    hArr: '⇔',

    // Math
    forall: '∀',
    part: '∂',
    exist: '∃',
    empty: '∅',
    nabla: '∇',
    isin: '∈',
    notin: '∉',
    ni: '∋',
    prod: '∏',
    sum: '∑',
    minus: '−',
    lowast: '∗',
    radic: '√',
    prop: '∝',
    infin: '∞',
    ang: '∠',
    and: '∧',
    or: '∨',
    cap: '∩',
    cup: '∪',
    int: '∫',
    there4: '∴',
    sim: '∼',
    cong: '≅',
    asymp: '≈',
    ne: '≠',
    equiv: '≡',
    le: '≤',
    ge: '≥',
    sub: '⊂',
    sup: '⊃',
    nsub: '⊄',
    sube: '⊆',
    supe: '⊇',
    oplus: '⊕',
    otimes: '⊗',
    perp: '⊥',
    sdot: '⋅',

    // Shapes and card suits
    loz: '◊',
    spades: '♠',
    clubs: '♣',
    hearts: '♥',
    diams: '♦',

    // Greek letters (the capitals that look like Latin letters are left to the browser)
    alpha: 'α',
    beta: 'β',
    gamma: 'γ',
    delta: 'δ',
    epsilon: 'ε',
    zeta: 'ζ',
    eta: 'η',
    theta: 'θ',
    iota: 'ι',
    kappa: 'κ',
    lambda: 'λ',
    mu: 'μ',
    nu: 'ν',
    xi: 'ξ',
    omicron: 'ο',
    pi: 'π',
    rho: 'ρ',
    sigmaf: 'ς',
    sigma: 'σ',
    tau: 'τ',
    upsilon: 'υ',
    phi: 'φ',
    chi: 'χ',
    psi: 'ψ',
    omega: 'ω',
    Gamma: 'Γ',
    Delta: 'Δ',
    Theta: 'Θ',
    Lambda: 'Λ',
    Xi: 'Ξ',
    Pi: 'Π',
    Sigma: 'Σ',
    Phi: 'Φ',
    Psi: 'Ψ',
    Omega: 'Ω',
  })
);

/**
 * Decode ONE entity such as "&amp;" or "&#x20;".
 * @param {string} entity text starting with & and ending with ;
 * @returns {string} the decoded character, or `entity` unchanged if unknown
 */
export function decodeEntity(entity) {
  const m = /^&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([A-Za-z][A-Za-z0-9]*));$/.exec(entity);
  if (!m) return entity;
  if (m[3]) {
    if (NAMED.has(m[3])) return NAMED.get(m[3]);
    if (typeof document === 'undefined') return entity;
    const t = document.createElement('textarea');
    t.innerHTML = entity;
    return t.value;
  }
  const code = m[1] ? parseInt(m[1], 10) : parseInt(m[2], 16);
  const invalid = code < 1 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff);
  return invalid ? entity : String.fromCodePoint(code);
}
