/** The words of inline nodes, for heading anchors and for sizing table columns. */

import { visibility, decodeText } from '../html-nodes.js';

const SPACES = /[ \t\r\n\f]+/g;

/** @param {object} node an `auto` node @returns {string} the text the preview shows for it */
export const autoLabel = (node) =>
  node.kind === 'url' || node.kind === 'email'
    ? node.url
    : (node.slash ? '/' : '') + node.kind + '/' + node.name;

/**
 * @param {object[]} nodes inline nodes
 * @returns {string} their text; pictures and hidden things add nothing, `<br>` is a newline
 */
export function plainText(nodes) {
  return nodes
    .map((node) => {
      switch (node.t) {
        case 'text':
        case 'code':
          return node.v;
        case 'htext':
          return decodeText(node.v).replace(SPACES, ' ');
        case 'auto':
          return autoLabel(node);
        case 'br':
          return '\n';
        case 'el':
          if (node.close || visibility(node) === 'drop') return '';
          return node.n === 'br' ? '\n' : plainText(node.c ?? []);
        case 'comment':
          return '';
        default:
          return plainText(node.c ?? []);
      }
    })
    .join('');
}
