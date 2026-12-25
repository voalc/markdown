/**
 * Ordered, bulleted and task lists. A list item is a container whose first paragraph carries the
 * bullet, number or task box; what follows in the item is indented to line up with it.
 */

import { LEVELS, INDENT_STEP, HANGING } from './numbering.js';
import { paragraph, run } from './runs.js';

const BOX = { true: '☑', false: '☐' };

/**
 * @param {object} node a `list` node
 * @param {object} context
 * @param {object} container where the list goes (blocks.js)
 * @param {(blocks: object[], inner: object) => string} compile the block compiler
 */
export function listToDocx(node, context, container, compile) {
  const level = Math.min(container.depth, LEVELS - 1);
  const left = INDENT_STEP * (level + 1);
  let numId = null;
  let out = '';
  node.c.forEach((item, index) => {
    const isTask = item.task !== null;
    let marker;
    if (isTask) {
      // A box instead of the bullet or number, as in the preview.
      marker = {
        props: { indent: { left, hanging: HANGING } },
        prefix: run(BOX[item.task], { font: 'Segoe UI Symbol' }) + run('\t'),
      };
      // Word would not count this item, so the next numbered one says its number itself.
      if (node.ordered) numId = null;
    } else {
      numId ??= context.numbering.add({
        ordered: node.ordered,
        start: node.start + index,
        level,
      });
      marker = { props: { numbering: { numId, level } }, prefix: '' };
    }
    const inner = {
      width: container.width,
      indent: left,
      depth: container.depth + 1,
      style: node.loose ? container.style : 'ListParagraph',
      marker,
    };
    out += compile(item.c, inner);
    // An empty item, or one that starts with a box, still needs its marker.
    if (inner.marker) out = placeMarker(out, inner);
  });
  return out;
}

/** An empty paragraph that carries a marker nothing else took. */
function placeMarker(out, inner) {
  const { props, prefix } = inner.marker;
  inner.marker = null;
  return out + paragraph(prefix, { style: inner.style, ...props });
}
