/**
 * Rich text -> Markdown. Powers "paste from a web page / Google Docs / Word" and the
 * WYSIWYG editor (the editor's HTML is converted back to Markdown on every edit, so
 * Markdown stays the single source of truth).
 *
 * Browsers describe bold with styles as often as with <b>, so we look at both tags
 * and inline styles. Adjacent elements that touch without whitespace get a space
 * (Chrome pastes table-like layouts that way). Needs a DOM: DOMParser.
 */

import { codeMd, urlMd } from '../compilers/markdown.js';

const BLK = new Set([
  'p',
  'div',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'table',
  'hr',
  'section',
  'article',
  'header',
  'footer',
  'main',
  'aside',
  'figure',
  'details',
  'dl',
  'dt',
  'dd',
  'center',
]);
const BLKSEL = 'p,div,h1,h2,h3,h4,h5,h6,ul,ol,li,blockquote,pre,table,hr,section,article,details';
const escH = (t) => t.replace(/([\\`*_\[\]<>~|^])/g, '\\$1');
const wrapM = (m, s) => {
  if (!s.trim()) return s;
  const l = /^\s*/.exec(s)[0],
    r = /\s*$/.exec(s)[0];
  return l + m + s.trim() + m + r;
};
function jn(nodes, f) {
  const a = [...nodes],
    skip = /^(br|sup|sub|code|kbd|samp)$/;
  let out = '';
  for (let k = 0; k < a.length; k++) {
    const n = a[k],
      s = inl(n, f);
    if (!s) continue;
    if (
      k &&
      out &&
      n.nodeType === 1 &&
      a[k - 1].nodeType === 1 &&
      !skip.test(n.tagName.toLowerCase()) &&
      !skip.test(a[k - 1].tagName.toLowerCase())
    ) {
      const p = a[k - 1].textContent || '',
        q = n.textContent || '';
      if (
        /[^\s(\[{"'\/-]$/.test(p) &&
        /^[^\s)\]}.,;:!?"'%]/.test(q) &&
        !/\s$/.test(out) &&
        !/^\s/.test(s)
      )
        out += ' ';
    }
    out += s;
  }
  return out.replace(/([^\s*`])\*\*\*\*([^\s*`])/g, '$1$2');
}
function inl(n, f) {
  f = f || {};
  if (n.nodeType === 3) return escH(n.nodeValue.replace(/[\s\u00a0]+/g, ' '));
  if (n.nodeType !== 1) return '';
  const tg = n.tagName.toLowerCase(),
    sty = (n.getAttribute('style') || '').toLowerCase();
  if (/display:\s*none/.test(sty)) return '';
  switch (tg) {
    case 'br':
      return '  \n';
    case 'script':
    case 'style':
    case 'input':
    case 'button':
    case 'svg':
      return '';
    case 'code':
    case 'kbd':
    case 'samp':
      return codeMd(n.textContent);
    case 'img': {
      const src = n.getAttribute('src') || '';
      return src && !/^data:/i.test(src)
        ? `![${(n.getAttribute('alt') || '').replace(/[\[\]]/g, '')}](${urlMd(src)})`
        : '';
    }
    case 'a': {
      const s = jn(n.childNodes, f),
        h = n.getAttribute('href') || '';
      if (!h || /^\s*javascript:/i.test(h) || !s.trim()) return s;
      return `[${s.trim()}](${urlMd(h)})`;
    }
    case 'sup':
      return `<sup>${jn(n.childNodes, f)}</sup>`;
    case 'sub':
      return `<sub>${jn(n.childNodes, f)}</sub>`;
  }
  if (tg === 'span' && n.classList.contains('spoiler')) return '>!' + jn(n.childNodes, f) + '!<';
  const b =
    tg === 'strong' || tg === 'b'
      ? !/font-weight:\s*(normal|400)/.test(sty)
      : /font-weight:\s*(bold|[6-9]00)/.test(sty);
  const i = tg === 'em' || tg === 'i' || /font-style:\s*italic/.test(sty);
  const d = tg === 's' || tg === 'del' || tg === 'strike' || /line-through/.test(sty);
  let s = jn(n.childNodes, { b: f.b || b, i: f.i || i, d: f.d || d });
  if (d && !f.d) s = wrapM('~~', s);
  if (i && !f.i) s = wrapM('*', s);
  if (b && !f.b) s = wrapM('**', s);
  return s;
}
const isBlk = (n) => {
  const t = n.tagName.toLowerCase();
  return (
    BLK.has(t) ||
    (t === 'span' &&
      /display:\s*(block|flex|grid|table|list-item)/.test(
        (n.getAttribute('style') || '').toLowerCase()
      )) ||
    !!n.querySelector(BLKSEL)
  );
};
const ia = (n) => jn(n.childNodes, {});
const lead = (s) =>
  s
    .split('\n')
    .map((l) => l.replace(/^(\s*)(#{1,6}\s|[-+]\s|\d+[.)]\s|>)/, '$1\\$2'))
    .join('\n');
function blocks(par, sep) {
  const out = [];
  let run = [];
  const flush = () => {
    const t = jn(run, {}).trim();
    if (t) out.push(lead(t));
    run = [];
  };
  for (const n of par.childNodes) {
    if (n.nodeType === 1 && isBlk(n)) {
      flush();
      const b = block(n);
      if (b) out.push(b);
    } else run.push(n);
  }
  flush();
  return out.join(sep || '\n\n');
}
function block(n) {
  const tg = n.tagName.toLowerCase();
  if (/^h[1-6]$/.test(tg)) {
    const t = ia(n)
      .replace(/\s*\n\s*/g, ' ')
      .trim();
    return t ? '#'.repeat(+tg[1]) + ' ' + t : '';
  }
  if (tg === 'p') {
    const t = ia(n).trim();
    return t ? lead(t) : '';
  }
  if (tg === 'div' && n.classList.contains('alert')) {
    const p = n.firstElementChild,
      k = (p ? p.textContent : 'note').trim().toUpperCase() || 'NOTE';
    if (p) p.remove();
    const t = blocks(n);
    return (
      '> [!' +
      k +
      ']' +
      (t
        ? '\n' +
          t
            .split('\n')
            .map((l) => (l ? '> ' + l : '>'))
            .join('\n')
        : '')
    );
  }
  if (tg === 'hr') return '---';
  if (tg === 'pre') {
    const c = n.querySelector('code'),
      m = /language-([\w+#-]+)/.exec((c && c.className) || n.className || ''),
      v = n.textContent.replace(/\n$/, '');
    const r = (v.match(/`+/g) || []).reduce((a, x) => Math.max(a, x.length), 0),
      f = '`'.repeat(Math.max(3, r + 1));
    return f + (m ? m[1] : '') + '\n' + v + '\n' + f;
  }
  if (tg === 'blockquote') {
    const t = blocks(n);
    return t
      ? t
          .split('\n')
          .map((l) => (l ? '> ' + l : '>'))
          .join('\n')
      : '';
  }
  if (tg === 'ul' || tg === 'ol') return mdList(n);
  if (tg === 'table') return mdTbl(n);
  if (tg === 'details') {
    const sm = n.querySelector(':scope > summary'),
      sum = sm ? ia(sm).trim() : 'Details';
    if (sm) sm.remove();
    return `<details>\n<summary>${sum}</summary>\n\n${blocks(n)}\n\n</details>`;
  }
  return blocks(n);
}
function mdList(n) {
  const ord = n.tagName === 'OL';
  let k = parseInt(n.getAttribute('start') || '1', 10);
  return [...n.children]
    .filter((c) => c.tagName === 'LI')
    .map((li) => {
      const mk = ord ? k++ + '.' : '-',
        cb = li.querySelector('input[type=checkbox]');
      const ls = (blocks(li, '\n') || '').split('\n');
      return [
        mk + ' ' + (cb ? (cb.checked ? '[x] ' : '[ ] ') : '') + ls[0],
        ...ls.slice(1).map((l) => (l ? ' '.repeat(mk.length + 1) + l : l)),
      ].join('\n');
    })
    .join('\n');
}
function mdTbl(n) {
  const rows = [...n.querySelectorAll('tr')]
    .filter((r) => r.closest('table') === n)
    .map((r) =>
      [...r.children]
        .filter((c) => /^t[dh]$/i.test(c.tagName))
        .map((c) =>
          ia(c)
            .replace(/\s*\n\s*/g, ' ')
            .trim()
        )
    )
    .filter((r) => r.length);
  if (!rows.length) return '';
  const w = Math.max(...rows.map((r) => r.length)),
    f = (r) => '| ' + Array.from({ length: w }, (_, i) => r[i] || '').join(' | ') + ' |';
  return [f(rows[0]), '|' + ' --- |'.repeat(w), ...rows.slice(1).map(f)].join('\n');
}
/**
 * Convert HTML (clipboard or editor content) to Markdown.
 * @param {string} html
 * @param {boolean} [force] convert even when the HTML has no formatting (used by the WYSIWYG editor)
 * @returns {string|null} null when the HTML is effectively plain text
 */
export function htmlToMd(html, force) {
  const b = new DOMParser().parseFromString(html, 'text/html').body;
  if (
    !force &&
    !b.querySelector(
      'b,strong,i,em,a,h1,h2,h3,h4,h5,h6,ul,ol,li,table,blockquote,pre,img,code,sup,sub,s,del,strike,hr,[style*=font-weight],[style*=font-style],[style*=line-through]'
    )
  )
    return null;
  return blocks(b)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
