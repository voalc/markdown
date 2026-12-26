/**
 * Plain-text compiler: AST -> text with no formatting at all.
 * Links become "text (url)", tables become tab-separated rows (paste into a
 * spreadsheet), lists use bullets. Entities are already decoded by the parser.
 */

import { expandFootnotes } from '../parser/footnotes.js';
import { ALERT } from './alerts.js';
import { blocksOf } from './ast.js';
import { visibility, htmlTreeToText } from './html-nodes.js';

/** Inline nodes -> text with no markup. Also used by compilers/slack.js for link labels and table cells. */
export function inlineToPlain(nodes) {
  return nodes
    .map((node) => {
      const children = node.c ? inlineToPlain(node.c) : '';
      switch (node.t) {
        case 'raw':
          return node.v;
        case 'text':
          return node.v;
        case 'br':
          return '\n';
        case 'code':
          return node.v;
        case 'link':
          // Show the URL unless the link text already is the URL.
          return !node.unsafe && node.url && children !== node.url
            ? `${children} (${node.url})`
            : children;
        case 'img':
          return node.alt;
        case 'comment':
          return '';
        case 'el':
          // No HTML in plain text: the tag goes, its words stay (code tags such as script go whole).
          if (visibility(node) === 'drop') return '';
          return node.v && node.n === 'br' ? '\n' : children;
        case 'auto':
          return node.kind === 'url' || node.kind === 'email'
            ? node.url
            : (node.slash ? '/' : '') + node.kind + '/' + node.name;
        default:
          // strong, em, del, sup, sub, spoiler: keep the words, drop the markup.
          return children;
      }
    })
    .join('');
}

function listToPlain(node) {
  const items = node.c.map((item, index) => {
    const marker = node.ordered ? node.start + index + '.' : '•';
    const checkbox = item.task === null ? '' : item.task ? '☑ ' : '☐ ';
    const [first, ...rest] = blocksToPlain(item.c, !node.loose).split('\n');
    return [
      marker + ' ' + checkbox + first,
      ...rest.map((line) => (line ? '  ' + line : line)),
    ].join('\n');
  });
  return items.join(node.loose ? '\n\n' : '\n');
}

function tableToPlain(node) {
  return [node.head, ...node.rows]
    .map((row) => row.map((cell) => inlineToPlain(cell).replace(/\s+/g, ' ')).join('\t'))
    .join('\n');
}

/** Compile a list of blocks. `tight` joins them with one newline instead of a blank line. */
function blocksToPlain(blocks, tight) {
  return blocks
    .map((node) => {
      switch (node.t) {
        case 'raw':
          return node.v;
        case 'p':
        case 'h':
          return inlineToPlain(node.c);
        case 'hr':
          return '--------';
        case 'code':
          return node.v;
        case 'quote':
          return blocksToPlain(node.c);
        case 'alert':
          return ALERT[node.k][0].toUpperCase() + ': ' + blocksToPlain(node.c);
        case 'details':
          return inlineToPlain(node.sum) + '\n' + blocksToPlain(node.c);
        case 'table':
          return tableToPlain(node);
        case 'list':
          return listToPlain(node);
        case 'htmlblock':
          return htmlTreeToText(node.c);
      }
      return '';
    })
    .filter((text, index) => text !== '' || !['htmlblock', 'def'].includes(blocks[index].t))
    .join(tight ? '\n' : '\n\n');
}

/**
 * Compile an AST to plain text (no formatting).
 * @param {object|object[]} ast a `doc` node (from parse) or an array of blocks
 * @returns {string}
 */
export const toPlain = (ast) =>
  blocksToPlain(expandFootnotes(blocksOf(ast)), false)
    .replace(/\n{3,}/g, '\n\n')
    .trim() + '\n';
