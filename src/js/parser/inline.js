/**
 * Inline parser: a string of text -> array of inline nodes (text, strong, link...).
 *
 * How it works: a single left-to-right scan. At each position we try one construct
 * (escape, code span, link, spoiler, superscript, html tag, strikethrough, emphasis,
 * autolink, newline) and fall back to plain text. Code spans are tried first and
 * consumed whole, so their contents can never be re-interpreted as spoilers,
 * superscripts or bold - this is the core guarantee of the parser.
 */

import { decodeEntity } from '../utils/entities.js';

const PUN = /[!-\/:-@\[-`{-~]/;
function findRun(s, from, len) {
  const re = /`+/g;
  re.lastIndex = from;
  let m;
  while ((m = re.exec(s))) if (m[0].length === len) return m.index;
  return -1;
}
function skipCode(s, i) {
  const r = /^`+/.exec(s.slice(i))[0],
    e = findRun(s, i + r.length, r.length);
  return e >= 0 ? e + r.length - 1 : i + r.length - 1;
}
function mb(s, st) {
  let d = 0;
  for (let i = st; i < s.length; i++) {
    const c = s[i];
    if (c === '\\') {
      i++;
      continue;
    }
    if (c === '`') {
      i = skipCode(s, i);
      continue;
    }
    if (c === '[') d++;
    else if (c === ']' && --d === 0) return i;
  }
  return -1;
}
function findClose(s, from, mk, wb) {
  for (let i = from; i < s.length; i++) {
    const c = s[i];
    if (c === '\\') {
      i++;
      continue;
    }
    if (c === '`') {
      i = skipCode(s, i);
      continue;
    }
    if (s.startsWith(mk, i) && i > from && !/\s/.test(s[i - 1])) {
      const nx = s[i + mk.length];
      if (mk.length === 1 && nx === mk[0]) {
        i++;
        continue;
      }
      if (mk.length === 2 && nx === mk[0]) {
        continue;
      }
      if (wb && nx && /\w/.test(nx)) continue;
      return i;
    }
  }
  return -1;
}
/**
 * Parse inline Markdown into inline nodes.
 * @param {string} s
 * @param {{link?: boolean}} [ctx] link=true while inside link text (no nested links/autolinks)
 */
export function parseInline(s, ctx) {
  ctx = ctx || {};
  const out = [];
  let buf = '';
  const n = s.length;
  let i = 0;
  const flush = () => {
    if (buf) {
      out.push({ t: 'text', v: buf });
      buf = '';
    }
  };
  const push = (x) => {
    flush();
    out.push(x);
  };
  while (i < n) {
    const c = s[i],
      rest = s.slice(i);
    let m;
    if (c === '\\') {
      if (s[i + 1] === '\n') {
        push({ t: 'br' });
        i += 2;
        continue;
      }
      if (i + 1 < n && PUN.test(s[i + 1])) {
        push({ t: 'text', v: s[i + 1], esc: true });
        i += 2;
        continue;
      }
    }
    if (c === '`') {
      const run = /^`+/.exec(rest)[0],
        e = findRun(s, i + run.length, run.length);
      if (e >= 0) {
        let code = s.slice(i + run.length, e).replace(/\n/g, ' ');
        if (/^ .* $/.test(code) && code.trim()) code = code.slice(1, -1);
        push({ t: 'code', v: code });
        i = e + run.length;
        continue;
      }
      buf += run;
      i += run.length;
      continue;
    }
    if ((c === '[' && !ctx.link) || (c === '!' && s[i + 1] === '[')) {
      const img = c === '!',
        st = i + (img ? 1 : 0),
        e = mb(s, st);
      if (e > 0 && s[e + 1] === '(') {
        const d = /^\(\s*(<[^>]*>|[^\s()]*(?:\([^\s()]*\)[^\s()]*)*)(?:\s+"([^"]*)")?\s*\)/.exec(
          s.slice(e + 1)
        );
        if (d) {
          const url = d[1].replace(/^<|>$/g, ''),
            label = s.slice(st + 1, e);
          push(
            img
              ? { t: 'img', alt: label, url, title: d[2] }
              : { t: 'link', url, title: d[2], c: parseInline(label, { link: 1 }) }
          );
          i = e + 1 + d[0].length;
          continue;
        }
      }
    }
    if (c === '&' && (m = /^&(#[xX][0-9a-fA-F]+|#\d+|[A-Za-z][A-Za-z0-9]{1,31});/.exec(rest))) {
      let ch = decodeEntity(m[0]);
      if (ch !== m[0]) {
        ch = ch.replace(/\u00a0/g, ' ');
        push({ t: 'text', v: ch, esc: ch.length === 1 && /[\\`*_\[\]<>~^|]/.test(ch) });
        i += m[0].length;
        continue;
      }
    }
    if (c === '>' && s[i + 1] === '!') {
      const e = s.indexOf('!<', i + 2);
      if (e > i + 2) {
        push({ t: 'spoiler', c: parseInline(s.slice(i + 2, e), ctx) });
        i = e + 2;
        continue;
      }
    }
    if (c === '^') {
      if (s[i + 1] === '(') {
        let d = 0,
          j = i + 1;
        for (; j < n; j++) {
          if (s[j] === '(') d++;
          else if (s[j] === ')' && --d === 0) break;
        }
        if (j < n) {
          push({ t: 'sup', c: parseInline(s.slice(i + 2, j), ctx) });
          i = j + 1;
          continue;
        }
      } else if ((m = /^\^([^\s^]+)/.exec(rest))) {
        push({ t: 'sup', c: parseInline(m[1], ctx) });
        i += m[0].length;
        continue;
      }
    }
    if (c === '<') {
      if ((m = /^<(https?:\/\/[^\s<>]+)>/.exec(rest))) {
        push({ t: 'auto', kind: 'url', url: m[1] });
        i += m[0].length;
        continue;
      }
      if ((m = /^<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/.exec(rest))) {
        const tg = m[2].toLowerCase();
        if (!m[1] && (tg === 'sup' || tg === 'sub')) {
          const e = s.toLowerCase().indexOf('</' + tg + '>', i + m[0].length);
          if (e > 0) {
            push({ t: tg, c: parseInline(s.slice(i + m[0].length, e), ctx) });
            i = e + tg.length + 3;
            continue;
          }
        }
        push({ t: 'html', tag: tg, close: !!m[1], raw: m[0] });
        i += m[0].length;
        continue;
      }
    }
    if (c === '~' && s[i + 1] === '~' && !/\s/.test(s[i + 2] || ' ')) {
      const e = findClose(s, i + 2, '~~');
      if (e > 0) {
        push({ t: 'del', c: parseInline(s.slice(i + 2, e), ctx) });
        i = e + 2;
        continue;
      }
    }
    if (c === '*' || c === '_') {
      const r = new RegExp('^\\' + c + '+').exec(rest)[0],
        k = Math.min(r.length, 3),
        prev = s[i - 1];
      if (!/\s/.test(s[i + k] || ' ') && !(c === '_' && prev && /\w/.test(prev))) {
        const mk = c.repeat(k),
          e = findClose(s, i + k, mk, c === '_');
        if (e > 0) {
          const inner = parseInline(s.slice(i + k, e), ctx);
          push(
            k === 3
              ? { t: 'em', c: [{ t: 'strong', c: inner }] }
              : { t: k === 2 ? 'strong' : 'em', c: inner }
          );
          i = e + k;
          continue;
        }
      }
      buf += r;
      i += r.length;
      continue;
    }
    if (
      c === 'h' &&
      !ctx.link &&
      (i === 0 || !/\w/.test(s[i - 1])) &&
      (m = /^https?:\/\/[^\s<>\[\]]+/.exec(rest))
    ) {
      let u = m[0].replace(/[.,;:!?'"*_~]+$/, '');
      while (u.endsWith(')') && (u.match(/\(/g) || []).length < (u.match(/\)/g) || []).length)
        u = u.slice(0, -1);
      push({ t: 'auto', kind: 'url', url: u });
      i += u.length;
      continue;
    }
    if (
      (c === 'r' || c === 'u' || c === '/') &&
      !ctx.link &&
      (i === 0 || !/[\w\/.:]/.test(s[i - 1])) &&
      (m = /^\/?(r|u)\/([A-Za-z0-9_-]{2,21})(?!\w)/.exec(rest))
    ) {
      push({ t: 'auto', kind: m[1], name: m[2], slash: rest[0] === '/' });
      i += m[0].length;
      continue;
    }
    if (c === '\n') {
      if (/ {2,}$/.test(buf)) {
        buf = buf.replace(/ +$/, '');
        push({ t: 'br' });
      } else {
        buf = buf.replace(/ +$/, '') + '\n';
      }
      i++;
      continue;
    }
    buf += c;
    i++;
  }
  flush();
  return out;
}
