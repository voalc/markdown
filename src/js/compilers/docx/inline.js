/**
 * Inline nodes -> runs.
 *
 * Two passes: first the tree is flattened into pieces of text with their formatting, then white
 * space is collapsed across the whole line the way a browser does it, so that a soft line break
 * or the indentation of an HTML tag never shows up as a gap in Word.
 */

import { visibility, decodeText } from '../html-nodes.js';
import { TAG_FORMATS, attribute } from './html.js';
import { run } from './runs.js';

const SPACES = /[ \t\r\n\f]+/g;

const autoLabel = (node) =>
  node.kind === 'url' || node.kind === 'email'
    ? node.url
    : (node.slash ? '/' : '') + node.kind + '/' + node.name;

/** Formatting of a built-in or extension node type, or null when it adds none. */
function formatOf(node, context) {
  switch (node.t) {
    case 'strong':
      return { bold: true };
    case 'em':
      return { italic: true };
    case 'del':
      return { strike: true };
    case 'sup':
      return { vertAlign: 'superscript' };
    case 'sub':
      return { vertAlign: 'subscript' };
    case 'spoiler':
      // Paper cannot be clicked, so the words are shown, lightly shaded (as in the PDF export).
      return { fill: context.look.colors.code };
    case 'highlight':
      return { highlight: true };
    default:
      // Extension nodes remember the HTML tag they would have been drawn as.
      return TAG_FORMATS[node.tag] ?? null;
  }
}

function collectElement(node, context, format, pieces) {
  const mode = visibility(node);
  if (mode === 'drop' || node.close) return;
  if (mode === 'unwrap') return collect(node.c ?? [], context, format, pieces);
  if (node.n === 'br') return pieces.push({ br: true });
  if (node.n === 'img') {
    const alt = decodeText(attribute(node, 'alt') ?? '');
    return pieces.push({ text: imageLabel(alt), format });
  }
  if (node.n === 'q') pieces.push({ text: '“', format });
  collect(node.c ?? [], context, { ...format, ...TAG_FORMATS[node.n] }, pieces);
  if (node.n === 'q') pieces.push({ text: '”', format });
}

const imageLabel = (alt) => `[Image${alt ? `: ${alt}` : ''}]`;

function collect(nodes, context, format, pieces) {
  for (const node of nodes) {
    switch (node.t) {
      case 'text':
        pieces.push({ text: node.v, format });
        break;
      case 'htext':
        pieces.push({ text: decodeText(node.v), format, keep: node.keep });
        break;
      case 'code':
        pieces.push({
          text: node.v,
          format: { ...format, charStyle: 'InlineCode' },
          keep: true,
        });
        break;
      case 'br':
        pieces.push({ br: true });
        break;
      case 'img':
        pieces.push({ text: imageLabel(node.alt), format });
        break;
      case 'auto':
        pieces.push({ text: autoLabel(node), format });
        break;
      case 'el':
        collectElement(node, context, format, pieces);
        break;
      case 'comment':
        break;
      default:
        // Anything else with children (links, extension nodes) keeps at least its words.
        collect(node.c ?? [], context, { ...format, ...formatOf(node, context) }, pieces);
    }
  }
  return pieces;
}

/** Collapse runs of white space and trim the ends of each line. */
function collapse(pieces) {
  let lineStart = true;
  let previous = null; // the last text piece of the line, which may end in a space
  const trimEnd = () => {
    if (previous && !previous.keep) previous.text = previous.text.replace(/ $/, '');
  };
  for (const piece of pieces) {
    if (piece.br) {
      trimEnd();
      lineStart = true;
      previous = null;
      continue;
    }
    if (!piece.keep) {
      piece.text = piece.text.replace(SPACES, ' ');
      if (lineStart || previous?.text.endsWith(' ')) piece.text = piece.text.replace(/^ /, '');
    }
    if (piece.text) {
      lineStart = false;
      previous = piece;
    }
  }
  trimEnd();
  return pieces;
}

/**
 * @param {object[]} nodes inline nodes
 * @param {ReturnType<import('./context.js').createContext>} context
 * @param {import('./runs.js').Format} [format] formatting every run starts with
 * @returns {string} runs for a `<w:p>`; '' when there is nothing to show
 */
export function inlineToDocx(nodes, context, format = {}) {
  return collapse(collect(nodes, context, format, []))
    .map((piece) => (piece.br ? '<w:r><w:br/></w:r>' : run(piece.text, piece.format)))
    .join('');
}
