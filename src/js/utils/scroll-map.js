/**
 * Maths for synchronized scrolling, with no page needed. A "map" is a list of [x, y] points that
 * rises in both columns; positions between two points are interpolated in a straight line, so the
 * following pane moves smoothly instead of jumping from block to block.
 */

/**
 * Build a map from [0, 0] to [endX, endY]. Points that would make either side stand still or go
 * backwards are dropped, as are points past an end (a pane cannot scroll there), so reaching the
 * end of one side always reaches the end of the other.
 * @param {number[][]} points [x, y] pairs in document order
 * @param {number} endX
 * @param {number} endY
 * @returns {number[][]}
 */
export function buildScrollMap(points, endX, endY) {
  const map = [[0, 0]];
  for (const [x, y] of points) {
    const [lastX, lastY] = map[map.length - 1];
    if (x > lastX && y > lastY && x < endX && y < endY) map.push([x, y]);
  }
  map.push([Math.max(endX, 0), Math.max(endY, 0)]);
  return map;
}

/**
 * Look a position up in a map.
 * @param {number[][]} map from buildScrollMap
 * @param {number} value a position on the `from` side
 * @param {0|1} [from] which column `value` is in; the result comes from the other one
 */
export function mapPosition(map, value, from = 0) {
  const to = 1 - from;
  const last = map[map.length - 1];
  if (value <= 0) return 0;
  if (value >= last[from]) return last[to];
  // Binary search for the first point beyond `value`.
  let low = 1;
  let high = map.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (map[middle][from] > value) high = middle;
    else low = middle + 1;
  }
  const a = map[low - 1];
  const b = map[low];
  return a[to] + ((value - a[from]) / (b[from] - a[from])) * (b[to] - a[to]);
}
