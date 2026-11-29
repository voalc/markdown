/**
 * Plain-text compiler: AST -> text with no formatting at all.
 * Links become "text (url)", tables become tab-separated rows (paste into a
 * spreadsheet), lists use bullets. Entities are already decoded by the parser.
 */

import { ALERT } from './alerts.js';

function piP(ns) {
  return ns
    .map((n) => {
      const c = n.c ? piP(n.c) : '';
      switch (n.t) {
        case 'text':
          return n.v;
        case 'br':
          return '\n';
        case 'code':
          return n.v;
        case 'link':
          return n.url && c !== n.url ? `${c} (${n.url})` : c;
        case 'img':
          return n.alt;
        case 'html':
          return n.tag === 'br' ? '\n' : '';
        case 'auto':
          return n.kind === 'url' ? n.url : (n.slash ? '/' : '') + n.kind + '/' + n.name;
        default:
          return c;
      }
    })
    .join('');
}
function pbP(bs, tight) {
  return bs
    .map((n) => {
      switch (n.t) {
        case 'p':
        case 'h':
          return piP(n.c);
        case 'hr':
          return '--------';
        case 'code':
          return n.v;
        case 'quote':
          return pbP(n.c);
        case 'alert':
          return ALERT[n.k][0].toUpperCase() + ': ' + pbP(n.c);
        case 'details':
          return piP(n.sum) + '\n' + pbP(n.c);
        case 'table':
          return [n.head, ...n.rows]
            .map((r) => r.map((c) => piP(c).replace(/\s+/g, ' ')).join('\t'))
            .join('\n');
        case 'list':
          return n.items
            .map((it, k) => {
              const mk = n.ordered ? n.start + k + '.' : '•',
                box = it.task === null ? '' : it.task ? '☑ ' : '☐ ';
              const ls = pbP(it.c, !n.loose).split('\n');
              return [mk + ' ' + box + ls[0], ...ls.slice(1).map((l) => (l ? '  ' + l : l))].join(
                '\n'
              );
            })
            .join(n.loose ? '\n\n' : '\n');
      }
      return '';
    })
    .join(tight ? '\n' : '\n\n');
}
/**
 * Compile an AST to plain text (no formatting).
 * @param {object[]} ast
 * @returns {string}
 */
export const toPlain = (ast) =>
  pbP(ast, false)
    .replace(/\n{3,}/g, '\n\n')
    .trim() + '\n';
