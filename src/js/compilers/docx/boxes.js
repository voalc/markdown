/**
 * Quotes, alerts, folds and code blocks. Each is a table with one cell: unlike paragraph
 * borders, a cell can hold paragraphs, lists and further boxes, so they nest.
 */

import { ALERT } from '../alerts.js';
import { inlineToDocx } from './inline.js';
import { paragraph, run } from './runs.js';
import { fitSize, drawingRun } from './drawing.js';
import { PAGE } from './package.js';

const PADDING = { top: 100, left: 200, bottom: 0, right: 160 };
/** Code lines have no space after them, so a code box needs its own below the last one. */
const CODE_BOTTOM = 100;
/** Narrower than this, a further box would leave no room for text. */
const MIN_INNER_WIDTH = 1800;
const SIDES = ['top', 'left', 'bottom', 'right'];

const spacer = () => paragraph('', { style: 'Spacer' });

function borders(sides) {
  const drawn = SIDES.filter((side) => sides[side]);
  if (!drawn.length) return '';
  const lines = drawn.map((side) => {
    const { size, color } = sides[side];
    return `<w:${side} w:val="single" w:sz="${size}" w:space="0" w:color="${color}"/>`;
  });
  return `<w:tcBorders>${lines.join('')}</w:tcBorders>`;
}

/**
 * @param {{width: number, indent: number}} container where the box goes, in twips
 * @param {{sides: object, fill?: string}} look
 * @param {(inner: {width: number}) => string} content XML for the inside of the cell
 * @returns {string} the table and the paragraph that must follow it
 */
function box(container, { sides, fill, bottom = PADDING.bottom }, content) {
  const width = container.width - container.indent;
  const inner = width - PADDING.left - PADDING.right;
  // Very deep nesting: keep the content, give up on further frames.
  if (inner < MIN_INNER_WIDTH) return content({ width: container.width });

  let body = content({ width: inner });
  // A cell has to end with a paragraph.
  if (!body.endsWith('</w:p>')) body += spacer();
  const padding = { ...PADDING, bottom };
  const margins = SIDES.map((s) => `<w:${s} w:w="${padding[s]}" w:type="dxa"/>`).join('');
  const indent = container.indent ? `<w:tblInd w:w="${container.indent}" w:type="dxa"/>` : '';
  const shade = fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : '';
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/>${indent}<w:tblLayout w:type="fixed"/>` +
    `<w:tblCellMar>${margins}</w:tblCellMar></w:tblPr>` +
    `<w:tblGrid><w:gridCol w:w="${width}"/></w:tblGrid><w:tr><w:tc>` +
    `<w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${borders(sides)}${shade}</w:tcPr>` +
    `${body}</w:tc></w:tr></w:tbl>${spacer()}`
  );
}

const frame = (color) => Object.fromEntries(SIDES.map((side) => [side, { size: 6, color }]));

/** @param {(blocks: object[], inner: object) => string} compile the block compiler */
export function quoteBox(node, context, container, compile) {
  const sides = { left: { size: 24, color: context.look.colors.border } };
  return box(container, { sides }, (inner) => compile(node.c, { ...inner, style: 'Quote' }));
}

export function alertBox(node, context, container, compile) {
  const [label] = ALERT[node.k];
  const color = context.look.alerts[node.k];
  const look = { sides: { left: { size: 24, color } }, fill: context.look.colors.code };
  return box(
    container,
    look,
    (inner) =>
      paragraph(run(label, { bold: true, color }), { keepNext: true }) + compile(node.c, inner)
  );
}

export function detailsBox(node, context, container, compile) {
  const look = { sides: frame(context.look.colors.border) };
  // Always open: paper cannot be clicked.
  return box(
    container,
    look,
    (inner) =>
      paragraph(inlineToDocx(node.sum, context, { bold: true }), { keepNext: true }) +
      compile(node.c, inner)
  );
}

function diagramParagraph(picture, context, container) {
  const width = container.width - container.indent;
  const size = fitSize(
    picture.width,
    picture.height,
    width,
    PAGE.height - 2 * PAGE.margin - 400 // leave room for the line the picture sits in
  );
  const { name, rId } = context.addPicture(picture.data, 'png');
  const drawing = drawingRun({
    rId,
    name,
    id: context.nextDrawingId(),
    alt: 'Mermaid diagram',
    ...size,
  });
  const indent = container.indent ? { left: container.indent } : undefined;
  return paragraph(drawing, { align: 'center', indent });
}

/** A code block: one paragraph per line, so that selecting and copying in Word behaves. */
export function codeBox(node, context, container) {
  const diagram = node.lang === 'mermaid' && context.diagram(node.v);
  if (diagram) return diagramParagraph(diagram, context, container);
  const { colors } = context.look;
  const look = { sides: frame(colors.border), fill: colors.code, bottom: CODE_BOTTOM };
  return box(container, look, () =>
    node.v
      .split('\n')
      .map((line) => paragraph(run(line), { style: 'CodeBlock' }))
      .join('')
  );
}
