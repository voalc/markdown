/**
 * Block parser: Markdown text -> array of block nodes (headings, lists, tables, ...).
 *
 * How it works: the text is split into lines and consumed top to bottom. At each
 * line we ask "what block starts here?" in a fixed order (fence, details, rule,
 * heading, quote, table, indented code, list, paragraph). Containers (quote, list
 * item, <details>) strip their own prefix and call parseBlocks again - that is
 * what makes nesting work.
 *
 * Inline syntax (bold, links, spoilers...) is NOT handled here; paragraph and
 * heading text is handed to parseInline.  Node shapes are documented in docs/ast.md.
 */

import { parseInline } from './inline.js';

const FENCE = /^( {0,3})(`{3,}|~{3,})\s*([^`\s]*)[^`]*$/;
const LIST = /^( {0,3})([-*+]|\d{1,9}[.)])( +|$)/;
const HR = /^ {0,3}([-*_])(?: *\1){2,} *$/;
const HEAD = /^ {0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+)?\s*$/;
const TDELIM = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
const BQ = /^ {0,3}>(?!!)/;
const indentOf = (l) => /^ */.exec(l)[0].length;
function lstI(l) {
  const m = LIST.exec(l);
  return !!m && l.trim().length > m[2].length && (!/\d/.test(m[2][0]) || parseInt(m[2], 10) === 1);
}
const isS = (l) =>
  FENCE.test(l) || HEAD.test(l) || HR.test(l) || BQ.test(l) || /^\s*<details/i.test(l) || lstI(l);
function splitRow(r) {
  r = r
    .trim()
    .replace(/^\|/, '')
    .replace(/([^\\])\|$/, '$1');
  const cells = [];
  let b = '';
  for (let i = 0; i < r.length; i++) {
    const c = r[i];
    if (c === '\\' && r[i + 1] === '|') {
      b += '|';
      i++;
    } else if (c === '|') {
      cells.push(b.trim());
      b = '';
    } else b += c;
  }
  cells.push(b.trim());
  return cells;
}

/**
 * Parse an array of lines into block nodes. Recursive: quotes, list items and <details> call it again.
 * @param {string[]} L
 */
export function parseBlocks(L) {
  const out = [];
  let i = 0,
    m;
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) {
      i++;
      continue;
    }
    if ((m = FENCE.exec(l))) {
      const ind = m[1].length,
        ch = m[2][0],
        len = m[2].length,
        body = [];
      i++;
      const close = new RegExp('^ {0,3}' + ch + '{' + len + ',}\\s*$'),
        strip = new RegExp('^ {0,' + ind + '}');
      while (i < L.length && !close.test(L[i])) {
        body.push(L[i].replace(strip, ''));
        i++;
      }
      i++;
      out.push({ t: 'code', lang: m[3], v: body.join('\n') });
      continue;
    }
    if (/^\s*<details/i.test(l)) {
      let depth = 0;
      const buf = [];
      for (; i < L.length; i++) {
        const x = L[i];
        depth += (x.match(/<details/gi) || []).length - (x.match(/<\/details>/gi) || []).length;
        buf.push(x);
        if (depth <= 0) {
          i++;
          break;
        }
      }
      let t = buf.join('\n');
      const sm = /<summary[^>]*>([\s\S]*?)<\/summary>/i.exec(t);
      t = t
        .replace(/^\s*<details[^>]*>/i, '')
        .replace(/<summary[^>]*>[\s\S]*?<\/summary>/i, '')
        .replace(/<\/details>\s*$/i, '');
      out.push({
        t: 'details',
        sum: parseInline((sm ? sm[1] : 'Details').trim()),
        c: parseBlocks(t.split('\n')),
      });
      continue;
    }
    if (HR.test(l)) {
      out.push({ t: 'hr' });
      i++;
      continue;
    }
    if ((m = HEAD.exec(l))) {
      out.push({ t: 'h', n: m[1].length, c: parseInline((m[2] || '').trim()) });
      i++;
      continue;
    }
    if (BQ.test(l)) {
      const q = [];
      while (i < L.length && BQ.test(L[i])) {
        q.push(L[i].replace(/^ {0,3}> ?/, ''));
        i++;
      }
      const a = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i.exec(q[0]);
      out.push(
        a
          ? { t: 'alert', k: a[1].toLowerCase(), c: parseBlocks(q.slice(1)) }
          : { t: 'quote', c: parseBlocks(q) }
      );
      continue;
    }
    if (
      l.includes('|') &&
      i + 1 < L.length &&
      TDELIM.test(L[i + 1]) &&
      splitRow(l).length === splitRow(L[i + 1]).length
    ) {
      const head = splitRow(l),
        n = head.length;
      const al = splitRow(L[i + 1]).map((c) =>
        /^:-+:$/.test(c) ? 'center' : /^:/.test(c) ? 'left' : /:$/.test(c) ? 'right' : null
      );
      i += 2;
      const rows = [];
      while (i < L.length && L[i].trim() && !isS(L[i])) {
        const r = splitRow(L[i]);
        while (r.length < n) r.push('');
        rows.push(r.slice(0, n).map((c) => parseInline(c)));
        i++;
      }
      out.push({ t: 'table', al, head: head.map((c) => parseInline(c)), rows });
      continue;
    }
    if (/^( {4}|\t)/.test(l)) {
      const b = [];
      while (i < L.length && (!L[i].trim() || /^( {4}|\t)/.test(L[i]))) {
        b.push(L[i].replace(/^( {4}|\t)/, ''));
        i++;
      }
      while (b.length && !b[b.length - 1].trim()) b.pop();
      out.push({ t: 'code', lang: '', v: b.join('\n') });
      continue;
    }
    if ((m = LIST.exec(l))) {
      const ordered = /\d/.test(m[2][0]),
        items = [];
      let loose = false;
      const start = ordered ? parseInt(m[2], 10) : 1;
      while (i < L.length) {
        if (items.length) {
          let j = i;
          while (j < L.length && !L[j].trim()) j++;
          if (j > i && j < L.length && LIST.test(L[j]) && !HR.test(L[j])) {
            loose = true;
            i = j;
          }
        }
        const mm = LIST.exec(L[i]);
        if (!mm || HR.test(L[i]) || /\d/.test(mm[2][0]) !== ordered) break;
        const cw = mm[1].length + mm[2].length + 1;
        const body = [L[i].slice(mm[0].length > cw + 3 ? cw : mm[0].length)];
        i++;
        while (i < L.length) {
          const x = L[i];
          if (!x.trim()) {
            let j = i;
            while (j < L.length && !L[j].trim()) j++;
            if (j < L.length && indentOf(L[j]) >= cw) {
              for (; i < j; i++) body.push('');
              loose = true;
              continue;
            }
            break;
          }
          if (indentOf(x) >= cw) {
            body.push(x.slice(cw));
            i++;
            continue;
          }
          if (LIST.test(x) || isS(x)) break;
          body.push(x.trim());
          i++;
        }
        let task = null;
        const tm = /^\[( |x|X)\]\s+/.exec(body[0]);
        if (tm) {
          task = tm[1] !== ' ';
          body[0] = body[0].slice(tm[0].length);
        }
        items.push({ task, c: parseBlocks(body) });
      }
      out.push({ t: 'list', ordered, start, loose, items });
      continue;
    }
    const p = [l];
    i++;
    while (i < L.length && L[i].trim() && !isS(L[i])) {
      p.push(L[i]);
      i++;
    }
    out.push({
      t: 'p',
      c: parseInline(
        p
          .map((x, k) => (k ? x.replace(/^\s+/, '') : x.replace(/^\s+/, '')))
          .join('\n')
          .trimEnd()
      ),
    });
  }
  return out;
}
/**
 * Parse Markdown into an AST (array of block nodes). Entry point of the pipeline; node shapes are in docs/ast.md.
 * @param {string} src
 * @returns {object[]}
 */
export const parse = (src) =>
  parseBlocks(
    src
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((l) => l.replace(/^\t+/, (t) => '    '.repeat(t.length)))
  );
