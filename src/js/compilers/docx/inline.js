/**
 * Inline nodes -> runs.
 *
 * Two passes: first the tree is flattened into pieces (text with its formatting, pictures, line
 * breaks), then white space is collapsed across the whole line the way a browser does it, so that
 * a soft line break or the indentation of an HTML tag never shows up as a gap in Word.
 */

import { visibility, decodeText } from '../html-nodes.js';
import { TAG_FORMATS, attribute } from './html.js';
import { run } from './runs.js';
import { autoLabel } from './text.js';
import { linkTo, linkFormat, hyperlink, autoAddress, webAddress } from './links.js';
import { pictureRun } from './images.js';
import { TEXT_WIDTH } from './package.js';

const SPACES = /[ \t\r\n\f]+/g;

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

/**
 * A walk carries `out` (the pieces, the context and the width) and `style` (the formatting and the
 * link the words are inside).
 */
const text = (out, style, value, extra) =>
  out.pieces.push({ text: value, format: style.format, link: style.link, ...extra });

/** A picture, or `[Image: alt]` when it is not in the document itself. */
function image(out, style, picture) {
  const xml = pictureRun(picture, out.context, out.width);
  if (xml) return out.pieces.push({ xml, link: style.link });
  // A picture on the web is not fetched; its label leads there.
  const address = !style.link && /^\s*https?:/i.test(picture.url) && webAddress(picture.url);
  const link = address ? linkTo(address, undefined, out.context) : style.link;
  text(out, { ...style, link }, `[Image${picture.alt ? `: ${picture.alt}` : ''}]`);
}

/** The style inside a link; an address that may not be linked leaves the words as they were. */
function inside(out, style, url, title) {
  return { ...style, link: linkTo(url, title, out.context) ?? style.link };
}

function collectElement(node, out, style) {
  const mode = visibility(node);
  if (mode === 'drop' || node.close) return;
  if (mode === 'unwrap') return collect(node.c ?? [], out, style);
  if (node.n === 'br') return out.pieces.push({ br: true, link: style.link });
  const value = (name) => {
    const written = attribute(node, name);
    return written === undefined ? undefined : decodeText(written);
  };
  const marks = out.context.anchors.open(node);
  if (marks) out.pieces.push({ xml: marks, mark: true, link: style.link });
  if (node.n === 'img') {
    const picture = { url: value('src') ?? '', alt: value('alt') ?? '' };
    return image(out, style, { ...picture, width: value('width'), height: value('height') });
  }
  let next = { ...style, format: { ...style.format, ...TAG_FORMATS[node.n] } };
  if (node.n === 'a') next = inside(out, next, value('href'), value('title'));
  if (node.n === 'q') text(out, style, '“');
  collect(node.c ?? [], out, next);
  if (node.n === 'q') text(out, style, '”');
}

function collect(nodes, out, style) {
  for (const node of nodes) {
    switch (node.t) {
      case 'text':
        text(out, style, node.v);
        break;
      case 'htext':
        text(out, style, decodeText(node.v), { keep: node.keep });
        break;
      case 'code':
        text(out, style, node.v, {
          format: { ...style.format, charStyle: 'InlineCode' },
          keep: true,
        });
        break;
      case 'br':
        out.pieces.push({ br: true, link: style.link });
        break;
      case 'img':
        image(out, style, { url: node.url, alt: node.alt });
        break;
      case 'auto':
        text(out, inside(out, style, autoAddress(node)), autoLabel(node));
        break;
      case 'link':
        collect(node.c, out, inside(out, style, node.url, node.title));
        break;
      case 'el':
        collectElement(node, out, style);
        break;
      case 'comment':
        break;
      default:
        // Extension nodes and formatting keep their words.
        collect(node.c ?? [], out, {
          ...style,
          format: { ...style.format, ...formatOf(node, out.context) },
        });
    }
  }
  return out.pieces;
}

/** Collapse runs of white space and trim the ends of each line. A picture counts as a word. */
function collapse(pieces) {
  let lineStart = true;
  let previous = null; // the last visible piece of the line, which may be text ending in a space
  const trimEnd = () => {
    if (previous?.text && !previous.keep) previous.text = previous.text.replace(/ $/, '');
  };
  for (const piece of pieces) {
    if (piece.mark) continue;
    if (piece.br) {
      trimEnd();
      lineStart = true;
      previous = null;
      continue;
    }
    if (piece.text !== undefined && !piece.keep) {
      piece.text = piece.text.replace(SPACES, ' ');
      if (lineStart || previous?.text?.endsWith(' ')) piece.text = piece.text.replace(/^ /, '');
    }
    if (piece.text !== '') {
      lineStart = false;
      previous = piece;
    }
  }
  trimEnd();
  return pieces;
}

/** Neighbouring pieces of one link share one `<w:hyperlink>`. */
function write(pieces, context) {
  let out = '';
  let link = null;
  let linked = '';
  const close = () => {
    if (linked) out += hyperlink(link, linked);
    linked = '';
  };
  for (const piece of pieces) {
    if (piece.link !== link) {
      close();
      link = piece.link;
    }
    let xml = piece.xml;
    if (piece.br) xml = '<w:r><w:br/></w:r>';
    else if (xml === undefined) {
      const format = link ? linkFormat(piece.format, context.look.colors) : piece.format;
      xml = run(piece.text, format);
    }
    if (link) linked += xml;
    else out += xml;
  }
  close();
  return out;
}

/**
 * @param {object[]} nodes inline nodes
 * @param {ReturnType<import('./context.js').createContext>} context
 * @param {import('./runs.js').Format} [format] formatting every run starts with
 * @param {number} [width] the room there is for a picture, in twips
 * @returns {string} runs and links for a `<w:p>`; '' when there is nothing to show
 */
export function inlineToDocx(nodes, context, format = {}, width = TEXT_WIDTH) {
  const out = { pieces: [], context, width };
  return write(collapse(collect(nodes, out, { format, link: null })), context);
}
