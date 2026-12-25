/**
 * Block nodes -> paragraphs and tables.
 *
 * A `container` says where the blocks go: `width` of the page or cell and `indent` from its left
 * edge (twips), list `depth`, the paragraph `style` to use, and `marker`, the bullet or task box
 * that the next paragraph of a list item still has to carry.
 */

import { inlineToDocx } from './inline.js';
import { paragraph } from './runs.js';
import { bottomRule } from './styles.js';
import { quoteBox, alertBox, detailsBox, codeBox } from './boxes.js';
import { listToDocx } from './lists.js';
import { htmlToBlocks, alignmentOf } from './html.js';

/** A paragraph in this container; the first one in a list item takes the item's marker. */
function emit(content, container, props = {}) {
  const { marker } = container;
  if (marker) {
    container.marker = null;
    return paragraph(marker.prefix + content, {
      style: container.style,
      ...props,
      ...marker.props,
    });
  }
  const indent = container.indent ? { left: container.indent } : undefined;
  return paragraph(content, { style: container.style, indent, ...props });
}

/** Put the list marker on a line of its own before a block that cannot carry it. */
function markerLine(container) {
  return container.marker ? emit('', container) : '';
}

function textBlock(node, context, container) {
  const content = inlineToDocx(node.c, context);
  // Nothing to show (a lone comment, say) leaves no empty line behind.
  if (!content) return '';
  const align = node.align ?? container.align;
  const style = node.t === 'h' ? `Heading${node.n}` : container.style;
  return emit(content, container, { align, style });
}

/**
 * A table's words, one line per row, until the table writer draws it as a table.
 * Kept here so that no content is lost in the meantime.
 */
function tableRows(node, context, container) {
  return [node.head, ...node.rows]
    .map((row, r) =>
      emit(
        row
          .map((cell) => inlineToDocx(cell, context, { bold: r === 0 }))
          .join('<w:r><w:tab/></w:r>'),
        container
      )
    )
    .join('');
}

/** A JSON extension's block: a quote for `<blockquote>`, otherwise what is inside it. */
function extensionBlock(node, context, container, compile) {
  if (node.tag === 'blockquote')
    return markerLine(container) + quoteBox(node, context, container, compile);
  // The container itself is passed on, so that a list marker taken inside is seen as taken.
  if (node.c?.every((child) => child.t === 'p')) return blocksToDocx(node.c, context, container);
  return node.c ? textBlock({ t: 'p', c: node.c }, context, container) : '';
}

function blockToDocx(node, context, container) {
  const compile = (blocks, inner) =>
    blocksToDocx(blocks, context, { indent: 0, depth: 0, ...inner });
  const boxed = (write) => markerLine(container) + write(node, context, container, compile);

  switch (node.t) {
    case 'p':
    case 'h':
      return textBlock(node, context, container);
    case 'hr':
      return emit('', container, { border: bottomRule(context.look.colors.border) });
    case 'code':
      return boxed(codeBox);
    case 'quote':
      return boxed(quoteBox);
    case 'alert':
      return boxed(alertBox);
    case 'details':
      return boxed(detailsBox);
    case 'list':
      return listToDocx(node, context, container, (blocks, inner) =>
        // The item's own container is passed through, so that its marker can be seen as taken.
        blocksToDocx(blocks, context, inner)
      );
    case 'table':
      return markerLine(container) + tableRows(node, context, container);
    case 'htmlblock':
      return htmlToBlocks(node.c, node.align)
        .map((block) => blockToDocx(block, context, container))
        .join('');
    case 'def':
    case 'frontmatter':
      // Neither draws anything in the preview.
      return '';
    default:
      return extensionBlock(node, context, container, compile);
  }
}

/**
 * The alignment left open for the blocks that follow: `<div align="center">` may be opened in one
 * HTML block and closed in a later one, with Markdown in between.
 */
function trackAlignment(node, open) {
  for (const el of node.c) {
    if (el.t !== 'el') continue;
    if (el.close) {
      const index = open.map((entry) => entry.name).lastIndexOf(el.n);
      if (index >= 0) open.length = index;
    } else if (el.x === undefined && !el.v && ['div', 'p', 'center'].includes(el.n)) {
      const align = alignmentOf(el);
      if (align) open.push({ name: el.n, align });
    }
  }
}

/**
 * @param {object[]} blocks
 * @param {ReturnType<import('./context.js').createContext>} context
 * @param {{width: number, indent: number, depth: number, style?: string, marker?: object}} container
 * @returns {string} XML for `<w:body>` or a table cell
 */
export function blocksToDocx(blocks, context, container) {
  const open = [];
  const inherited = container.align;
  let out = '';
  for (const node of blocks) {
    container.align = open.at(-1)?.align ?? inherited;
    out += blockToDocx(node, context, container);
    if (node.t === 'htmlblock') trackAlignment(node, open);
  }
  container.align = inherited;
  return out;
}
