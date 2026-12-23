/**
 * Small diff and three-way merge, pure (no DOM). Used to put a rich-text edit into the Markdown
 * the author wrote without rewriting the rest of it (importers/keep-source.js).
 */

/** Past this many differences two texts are not worth aligning. */
const MAX_DIFFERENCES = 3000;

/**
 * Myers' diff: the pairs of equal items, in order.
 * @param {string[]} a
 * @param {string[]} b
 * @returns {[number, number][]} [index in a, index in b]; empty when the two are too different
 */
export function matchPairs(a, b) {
  const head = [];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    head.push([start, start]);
    start++;
  }
  let endA = a.length;
  let endB = b.length;
  const tail = [];
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) tail.push([--endA, --endB]);
  tail.reverse();

  const n = endA - start;
  const m = endB - start;
  // v[k] = furthest x reached on diagonal k; `trace` keeps the live part of v before each round.
  const max = Math.min(n + m, MAX_DIFFERENCES);
  const v = new Int32Array(2 * max + 3);
  const at = (k) => k + max + 1;
  const trace = [];
  const goesDown = (row, k, d) => k === -d || (k !== d && row(k - 1) < row(k + 1));
  let distance = -1;
  for (let d = 0; d <= max && distance < 0; d++) {
    trace.push(v.slice(at(-d), at(d) + 1));
    for (let k = -d; k <= d; k += 2) {
      let x = goesDown((i) => v[at(i)], k, d) ? v[at(k + 1)] : v[at(k - 1)] + 1;
      let y = x - k;
      while (x < n && y < m && a[start + x] === b[start + y]) {
        x++;
        y++;
      }
      v[at(k)] = x;
      if (x >= n && y >= m) {
        distance = d;
        break;
      }
    }
  }
  if (distance < 0) return [...head, ...tail];
  const middle = [];
  let x = n;
  let y = m;
  for (let d = distance; d > 0; d--) {
    const row = (k) => trace[d][k + d];
    const k = x - y;
    const previousK = goesDown(row, k, d) ? k + 1 : k - 1;
    const previousX = row(previousK);
    const previousY = previousX - previousK;
    while (x > previousX && y > previousY && x - previousX + (previousK - k) > 0) {
      if (a[start + x - 1] !== b[start + y - 1]) break;
      middle.push([start + --x, start + --y]);
    }
    x = previousX;
    y = previousY;
  }
  while (x > 0 && y > 0) middle.push([start + --x, start + --y]);
  return [...head, ...middle.reverse(), ...tail];
}

/** Words, runs of spaces, and single punctuation marks (so `**` can pair with `__`). */
const tokens = (text) => text.match(/[\p{L}\p{N}]+|[^\S\n]+|[^]/gu) || [];

/**
 * For each base token, the position of its counterpart in the original: an equal token, or, where
 * the two differ by the same number of tokens (`**` / `__`, `-` / `*`), the one in the same place.
 */
function counterparts(base, original) {
  const map = new Map();
  let lastBase = -1;
  let lastOriginal = -1;
  for (const [i, j] of [...matchPairs(base, original), [base.length, original.length]]) {
    if (i - lastBase === j - lastOriginal)
      for (let k = 1; k < i - lastBase; k++) map.set(lastBase + k, lastOriginal + k);
    if (i < base.length) map.set(i, j);
    lastBase = i;
    lastOriginal = j;
  }
  return map;
}

/**
 * Apply the change from `base` to `edited` onto `original`. Where the edit left something alone the
 * original's spelling wins; where it changed something the edited text wins.
 */
export function merge3(original, base, edited) {
  const o = tokens(original);
  const b = tokens(base);
  const e = tokens(edited);
  const inOriginal = counterparts(b, o);
  const anchors = matchPairs(b, e).filter(([i]) => inOriginal.has(i));
  let out = '';
  let last = [-1, -1, -1]; // base, original, edited
  for (const [i, j, k] of [
    ...anchors.map(([i, k]) => [i, inOriginal.get(i), k]),
    [b.length, o.length, e.length],
  ]) {
    const before = b.slice(last[0] + 1, i).join('');
    const after = e.slice(last[2] + 1, k).join('');
    out += before === after ? o.slice(last[1] + 1, j).join('') : after;
    if (i < b.length) out += o[j];
    last = [i, j, k];
  }
  return out;
}
