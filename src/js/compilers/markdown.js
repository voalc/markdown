/**
 * Markdown compilers: AST -> Markdown text for three dialects.
 *
 *   'gfm'    GitHub Flavored Markdown (keeps tables, task lists, alerts; uses <details>/<sup>)
 *   'reddit' Reddit Markdown (>!spoiler!<, ^(sup), 4-space code on old Reddit, no raw HTML)
 *   'cm'     Strict CommonMark (downgrades everything non-standard)
 *
 * All three share one walker; differences are small `M === ...` branches so a new
 * node type only has to be handled in one place.  Text nodes carry an `esc` flag
 * (a character the author escaped) so `\*` survives a round trip.
 */

import { ALERT } from './alerts.js';

export const codeMd = (v) => {
  const r = (v.match(/`+/g) || []).reduce((a, b) => Math.max(a, b.length), 0),
    f = '`'.repeat(r ? r + 1 : 1);
  return f + (/^`|`$/.test(v) ? ' ' + v + ' ' : v) + f;
};
export const urlMd = (u) => (/[\s()]/.test(u) ? `<${u}>` : u);
const bq = (s) =>
  s
    .split('\n')
    .map((l) => (l ? '> ' + l : '>'))
    .join('\n');
function mdI(ns, M, O) {
  return ns
    .map((n) => {
      const c = n.c ? mdI(n.c, M, O) : '';
      switch (n.t) {
        case 'text':
          return n.esc ? '\\' + n.v : n.v;
        case 'br':
          return '  \n';
        case 'code':
          return codeMd(n.v);
        case 'strong':
          return `**${c}**`;
        case 'em':
          return `*${c}*`;
        case 'del':
          return M === 'cm' ? c : `~~${c}~~`;
        case 'sup':
          return M === 'gfm' ? `<sup>${c}</sup>` : M === 'reddit' ? `^(${c})` : c;
        case 'sub':
          return M === 'gfm' ? `<sub>${c}</sub>` : c;
        case 'spoiler':
          return M === 'gfm'
            ? `<details><summary>Spoiler</summary>${c}</details>`
            : M === 'reddit'
              ? `>!${c}!<`
              : `**Spoiler:** ${c}`;
        case 'link':
          return `[${c}](${urlMd(n.url)}${n.title ? ` "${n.title}"` : ''})`;
        case 'img':
          return `![${n.alt}](${urlMd(n.url)}${n.title ? ` "${n.title}"` : ''})`;
        case 'html':
          return M === 'reddit' ? '' : n.raw;
        case 'auto': {
          if (n.kind === 'url') return M === 'cm' ? `<${n.url}>` : n.url;
          const t = (n.slash ? '/' : '') + n.kind + '/' + n.name;
          return M === 'reddit' ? t : `[${t}](https://www.reddit.com/${n.kind}/${n.name})`;
        }
      }
      return '';
    })
    .join('');
}
function mdB(bs, M, O, tight) {
  return bs.map((n) => mdN(n, M, O)).join(tight ? '\n' : '\n\n');
}
function mdN(n, M, O) {
  switch (n.t) {
    case 'p':
      if (M === 'gfm' && n.c.length === 1 && n.c[0].t === 'spoiler')
        return `<details><summary>Spoiler</summary>\n\n${mdI(n.c[0].c, M, O)}\n\n</details>`;
      return mdI(n.c, M, O);
    case 'h':
      return '#'.repeat(n.n) + ' ' + mdI(n.c, M, O);
    case 'hr':
      return '---';
    case 'code':
      if (M === 'reddit' && O.strict)
        return n.v
          .split('\n')
          .map((x) => (x ? '    ' + x : ''))
          .join('\n');
      {
        const r = (n.v.match(/`+/g) || []).reduce((a, b) => Math.max(a, b.length), 0),
          f = '`'.repeat(Math.max(3, r + 1));
        return f + n.lang + '\n' + n.v + '\n' + f;
      }
    case 'quote':
      return bq(mdB(n.c, M, O));
    case 'alert': {
      const k = ALERT[n.k][0],
        body = mdB(n.c, M, O);
      return M === 'gfm'
        ? bq(`[!${k.toUpperCase()}]` + (body ? '\n' + body : ''))
        : bq(`**${k}**` + (body ? '\n\n' + body : ''));
    }
    case 'details':
      if (M === 'gfm')
        return `<details>\n<summary>${mdI(n.sum, M, O)}</summary>\n\n${mdB(n.c, M, O)}\n\n</details>`;
      if (M === 'reddit')
        return n.c
          .map((b) =>
            b.t === 'p' || b.t === 'h'
              ? `>!${mdN(b, M, O)
                  .replace(/^#+ /, '')
                  .replace(/\s*\n+\s*/g, ' ')}!<`
              : mdN(b, M, O)
          )
          .join('\n\n');
      return bq(`**${mdI(n.sum, M, O)}**\n\n${mdB(n.c, M, O)}`);
    case 'table': {
      const cell = (c) => mdI(c, M, O).replace(/\|/g, '\\|');
      if (M === 'cm') {
        const rows = [n.head, ...n.rows].map((r) =>
          r.map((c) => mdI(c, 'cm', O).replace(/\n/g, ' '))
        );
        const w = n.head.map((_, i) => Math.max(3, ...rows.map((r) => r[i].length)));
        const ln = (r) =>
          r
            .map((c, i) => c.padEnd(w[i]))
            .join(' | ')
            .trimEnd();
        return (
          '```\n' +
          [ln(rows[0]), w.map((x) => '-'.repeat(x)).join('-|-'), ...rows.slice(1).map(ln)].join(
            '\n'
          ) +
          '\n```'
        );
      }
      const d = n.al.map((a) =>
        a === 'center' ? ':---:' : a === 'left' ? ':---' : a === 'right' ? '---:' : '---'
      );
      return [n.head.map(cell), d, ...n.rows.map((r) => r.map(cell))]
        .map((r) => '| ' + r.join(' | ') + ' |')
        .join('\n');
    }
    case 'list':
      return n.items
        .map((it, k) => {
          const mk = n.ordered ? n.start + k + '.' : '-';
          const pad = M === 'reddit' ? 4 : mk.length + 1;
          const box =
            it.task === null
              ? ''
              : M === 'gfm'
                ? it.task
                  ? '[x] '
                  : '[ ] '
                : it.task
                  ? '☑ '
                  : '☐ ';
          const lines = mdB(it.c, M, O, !n.loose).split('\n');
          return [
            mk + ' ' + box + lines[0],
            ...lines.slice(1).map((l) => (l ? ' '.repeat(pad) + l : l)),
          ].join('\n');
        })
        .join(n.loose ? '\n\n' : '\n');
  }
  return '';
}
/**
 * Compile an AST to Markdown.
 * @param {object[]} ast
 * @param {"gfm"|"reddit"|"cm"} M target dialect
 * @param {{strict?: boolean}} O strict = Reddit: indent code blocks by 4 spaces (old Reddit)
 * @returns {string}
 */
export const toMd = (ast, M, O) => mdB(ast, M, O, false) + '\n';
