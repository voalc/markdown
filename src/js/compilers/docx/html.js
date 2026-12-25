/**
 * HTML written in the document (`el`, `htext`, `comment` nodes). Inline tags become character
 * formatting; the block tags of an HTML block become the same nodes Markdown would have made, so
 * lists, quotes and folds are drawn by one piece of code.
 *
 * Unsafe tags and attributes follow the HTML compiler: the tag is dropped and its words stay,
 * except for code tags (script, style) whose content goes too.
 */

import { visibility, decodeText } from '../html-nodes.js';
import { htmlTableBlocks } from './html-table.js';

/** What each inline tag does to the text inside it. */
export const TAG_FORMATS = {
  strong: { bold: true },
  b: { bold: true },
  th: { bold: true },
  dt: { bold: true },
  summary: { bold: true },
  em: { italic: true },
  i: { italic: true },
  cite: { italic: true },
  dfn: { italic: true },
  var: { italic: true },
  address: { italic: true },
  del: { strike: true },
  s: { strike: true },
  strike: { strike: true },
  u: { underline: true },
  ins: { underline: true },
  mark: { highlight: true },
  code: { charStyle: 'InlineCode' },
  samp: { charStyle: 'InlineCode' },
  tt: { charStyle: 'InlineCode' },
  kbd: { charStyle: 'Kbd' },
  sub: { vertAlign: 'subscript' },
  sup: { vertAlign: 'superscript' },
  small: { small: true },
};

export const BLOCK_TAGS = new Set(
  (
    'address article aside blockquote caption center dd details dialog div dl dt fieldset figcaption ' +
    'figure footer form h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section summary table ' +
    'tbody td tfoot th thead tr ul'
  ).split(' ')
);

/** The value of an element's attribute (safe ones only), or undefined. */
export const attribute = (node, name) =>
  node.a?.find((a) => !a.u && a.n.toLowerCase() === name)?.v ?? undefined;

/** The alignment an element asks for (`align="center"`, `<center>`), or undefined. */
export function alignmentOf(node) {
  if (node.n === 'center') return 'center';
  const value = attribute(node, 'align')?.toLowerCase();
  return ['left', 'center', 'right'].includes(value) ? value : undefined;
}

const isElement = (node, ...names) => node.t === 'el' && !node.close && names.includes(node.n);

/** The text of a `<pre>`, with its spacing kept. */
function preformatted(nodes) {
  return nodes
    .map((node) => {
      if (node.t === 'htext') return decodeText(node.v);
      if (node.t !== 'el' || visibility(node) === 'drop') return '';
      return node.n === 'br' ? '\n' : preformatted(node.c ?? []);
    })
    .join('');
}

const htmlBlock = (nodes, align) => ({ t: 'htmlblock', c: nodes ?? [], align });

/** An `<li>`: a leading checkbox makes it a task, as in the preview. */
function listItem(node, align) {
  let task = null;
  const rest = (node.c ?? []).filter((child) => {
    if (task !== null || !isElement(child, 'input')) return true;
    if (attribute(child, 'type')?.toLowerCase() !== 'checkbox') return true;
    task = child.a.some((a) => a.n.toLowerCase() === 'checked');
    return false;
  });
  return { t: 'item', task, c: [htmlBlock(rest, align)] };
}

function listNode(node, align) {
  const ordered = node.n === 'ol';
  const start = Number.parseInt(attribute(node, 'start') ?? '1', 10);
  return {
    t: 'list',
    ordered,
    start: Number.isNaN(start) || start < 0 ? 1 : start,
    loose: false,
    c: (node.c ?? []).filter((child) => isElement(child, 'li')).map((li) => listItem(li, align)),
  };
}

/** The block nodes for one block-level element. */
function elementBlocks(node, align) {
  const inner = node.c ?? [];
  const own = alignmentOf(node) ?? align;
  const level = /^h([1-6])$/.exec(node.n)?.[1];
  if (level) return [{ t: 'h', n: Number(level), c: inner, align: own }];
  switch (node.n) {
    case 'hr':
      return [{ t: 'hr' }];
    case 'pre':
      return [{ t: 'code', lang: '', v: preformatted(inner).replace(/^\n|\n$/g, '') }];
    case 'ul':
    case 'ol':
      return [listNode(node, own)];
    case 'li':
      return [{ t: 'list', ordered: false, start: 1, loose: false, c: [listItem(node, own)] }];
    case 'blockquote':
      return [{ t: 'quote', c: [htmlBlock(inner, own)] }];
    case 'details': {
      const summary = inner.find((child) => isElement(child, 'summary'));
      return [
        {
          t: 'details',
          sum: summary?.c ?? [{ t: 'text', v: 'Details' }],
          c: [
            htmlBlock(
              inner.filter((child) => child !== summary),
              own
            ),
          ],
        },
      ];
    }
    // Without rows of its own (split over several HTML blocks), what is there is drawn as it comes.
    case 'table':
      return htmlTableBlocks(node, align) ?? htmlToBlocks(inner, own);
    // A row outside any table: one line.
    case 'tr': {
      const cells = inner.filter((child) => isElement(child, 'td', 'th'));
      const content = cells.flatMap((cell, i) => [
        ...(i ? [{ t: 'htext', v: '\t', keep: true }] : []),
        { ...cell, n: cell.n === 'th' ? 'th' : 'span' },
      ]);
      return [{ t: 'p', c: content, align: own }];
    }
    case 'dt':
      return [{ t: 'p', c: [{ ...node, n: 'dt' }], align: own }];
    default:
      return htmlToBlocks(inner, own);
  }
}

/**
 * The tree of an HTML block as block nodes. Runs of text and inline tags become paragraphs.
 * @param {object[]} nodes `el`, `htext` and `comment` nodes
 * @param {string} [align] inherited from the elements around them
 * @returns {object[]}
 */
export function htmlToBlocks(nodes, align) {
  const blocks = [];
  let inline = [];
  const flush = () => {
    if (inline.length) blocks.push({ t: 'p', c: inline, align });
    inline = [];
  };
  for (const node of nodes) {
    if (node.t === 'el' && BLOCK_TAGS.has(node.n)) {
      const mode = visibility(node);
      flush();
      if (mode === 'drop' || node.close) continue;
      if (mode === 'unwrap') blocks.push(...htmlToBlocks(node.c ?? [], align));
      else blocks.push(...elementBlocks(node, align));
    } else if (node.t === 'el' && node.c?.some((c) => c.t === 'el' && BLOCK_TAGS.has(c.n))) {
      // A wrapper such as <a> or <span> around block elements: draw what is inside.
      flush();
      if (visibility(node) !== 'drop') blocks.push(...htmlToBlocks(node.c, align));
    } else {
      inline.push(node);
    }
  }
  flush();
  return blocks;
}
