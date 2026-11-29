/**
 * HTML compiler: AST -> HTML string.
 *
 * Used for the live preview, the "HTML" output tab and the rich-text clipboard.
 * Safety: we build HTML from the AST (never from raw input), escape all text, drop
 * unknown raw tags and neutralise javascript: URLs, so the preview cannot run
 * scripts from pasted content.
 */

import { ALERT } from './alerts.js';

export const E = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]
  );
const safe = (u, img) =>
  /^\s*(javascript|vbscript):/i.test(u) || (!img && /^\s*data:/i.test(u)) ? '#' : u;
const OKTAGS = new Set([
  'b',
  'i',
  'u',
  's',
  'em',
  'strong',
  'kbd',
  'mark',
  'small',
  'del',
  'ins',
  'br',
]);
const S = {
  code: 'background:#f0f2f5;padding:1px 5px;border-radius:4px;font-family:Consolas,Menlo,monospace;font-size:90%;',
  sp: 'background:#2b2f36;color:#fff;border-radius:3px;padding:0 4px;',
  pre: 'background:#f6f8fa;border:1px solid #d0d7de;border-radius:6px;padding:10px;font-family:Consolas,Menlo,monospace;font-size:13px;white-space:pre-wrap;',
  tbl: 'border-collapse:collapse;margin:8px 0;',
  th: 'border:1px solid #bbb;padding:6px 10px;background:#f0f2f5;font-weight:bold;',
  td: 'border:1px solid #bbb;padding:6px 10px;',
  bq: 'border-left:4px solid #bbb;margin:8px 0;padding:2px 14px;color:#555;',
  hr: 'border:0;border-top:1px solid #bbb;',
  al: 'margin:8px 0;padding:4px 14px;background:#f6f8fa;',
};
const st = (o, k, x) => {
  const s = (o.inline ? S[k] || '' : '') + (x || '');
  return s ? ` style="${s}"` : '';
};
/**
 * Compile inline nodes to HTML (same options as rbH).
 */
export function riH(ns, o) {
  return ns
    .map((n) => {
      const c = n.c ? riH(n.c, o) : '';
      switch (n.t) {
        case 'text':
          return E(n.v);
        case 'br':
          return '<br>';
        case 'code':
          return `<code${st(o, 'code')}>${E(n.v)}</code>`;
        case 'strong':
          return `<strong>${c}</strong>`;
        case 'em':
          return `<em>${c}</em>`;
        case 'del':
          return `<del>${c}</del>`;
        case 'sup':
          return `<sup>${c}</sup>`;
        case 'sub':
          return `<sub>${c}</sub>`;
        case 'spoiler':
          return `<span class="spoiler"${st(o, 'sp')}>${c}</span>`;
        case 'link':
          return `<a href="${E(safe(n.url))}"${n.title ? ` title="${E(n.title)}"` : ''}>${c}</a>`;
        case 'img':
          return `<img src="${E(safe(n.url, 1))}" alt="${E(n.alt)}"${n.title ? ` title="${E(n.title)}"` : ''}>`;
        case 'html':
          return OKTAGS.has(n.tag) ? (n.close ? `</${n.tag}>` : `<${n.tag}>`) : '';
        case 'auto': {
          const u = n.kind === 'url' ? n.url : `https://www.reddit.com/${n.kind}/${n.name}`;
          const tx = n.kind === 'url' ? n.url : (n.slash ? '/' : '') + n.kind + '/' + n.name;
          return `<a href="${E(u)}">${E(tx)}</a>`;
        }
      }
      return '';
    })
    .join('');
}
/**
 * Compile block nodes to HTML.
 * @param {object[]} bs block nodes
 * @param {{inline?: boolean, nomm?: boolean}} o inline = inline styles (for pasting elsewhere); nomm = keep ```mermaid as a plain code block
 * @param {boolean} [tight] render paragraphs without <p> (tight list items)
 */
export function rbH(bs, o, tight) {
  return bs
    .map((n) => {
      switch (n.t) {
        case 'p':
          return tight ? riH(n.c, o) : `<p>${riH(n.c, o)}</p>`;
        case 'h':
          return `<h${n.n}>${riH(n.c, o)}</h${n.n}>`;
        case 'hr':
          return `<hr${st(o, 'hr')}>`;
        case 'code': {
          const pc = `<pre${st(o, 'pre')}><code${n.lang ? ` class="language-${E(n.lang)}"` : ''}>${E(n.v)}</code></pre>`;
          return !o.inline && !o.nomm && n.lang === 'mermaid'
            ? `<div class="mmd" data-code="${E(n.v)}">${pc}</div>`
            : pc;
        }
        case 'quote':
          return `<blockquote${st(o, 'bq')}>${rbH(n.c, o)}</blockquote>`;
        case 'alert': {
          const k = ALERT[n.k];
          return `<div class="alert"${st(o, 'al', 'border-left:4px solid ' + k[1] + ';')}><p${st(o, '', `color:${k[1]};font-weight:bold;margin:0 0 4px;`)}>${k[0]}</p>${rbH(n.c, o)}</div>`;
        }
        case 'details':
          return `<details><summary>${riH(n.sum, o)}</summary>${rbH(n.c, o)}</details>`;
        case 'table': {
          const cell = (tg, c, i) =>
            `<${tg}${st(o, tg, n.al[i] ? `text-align:${n.al[i]};` : '')}>${riH(c, o)}</${tg}>`;
          return `<table${st(o, 'tbl')}><thead><tr>${n.head.map((c, i) => cell('th', c, i)).join('')}</tr></thead><tbody>${n.rows.map((r) => `<tr>${r.map((c, i) => cell('td', c, i)).join('')}</tr>`).join('')}</tbody></table>`;
        }
        case 'list': {
          const tg = n.ordered ? 'ol' : 'ul';
          return `<${tg}${n.ordered && n.start !== 1 ? ` start="${n.start}"` : ''}>${n.items.map((it) => `<li${it.task !== null ? ' style="list-style:none"' : ''}>${it.task !== null ? `<input type="checkbox" disabled${it.task ? ' checked' : ''}> ` : ''}${rbH(it.c, o, !n.loose)}</li>`).join('')}</${tg}>`;
        }
      }
      return '';
    })
    .join('\n');
}
