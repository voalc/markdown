/**
 * HTML compiler: AST -> HTML string.
 *
 * Used for the live preview, the "HTML" output tab and the rich-text clipboard.
 * Safety: we build HTML from the AST (never from raw input), escape all text, drop
 * unknown raw tags and neutralise javascript: URLs, so the preview cannot run
 * scripts from pasted content.
 */

import { ALERT } from './alerts.js';

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** Escape the characters that are special in HTML text and attribute values. */
export const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (ch) => HTML_ESCAPES[ch]);

/**
 * Replace URLs that could run script with "#". Images may use data: URLs; links may not.
 * @param {string} url
 * @param {boolean} [isImage]
 */
const safeUrl = (url, isImage) => {
  const runsScript = /^\s*(javascript|vbscript):/i.test(url);
  const isDataLink = !isImage && /^\s*data:/i.test(url);
  return runsScript || isDataLink ? '#' : url;
};

/** Raw HTML tags from the source that we let through (everything else is dropped). */
const ALLOWED_RAW_TAGS = new Set([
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

/**
 * Inline styles, used only when copying rich text (options.inline) because pasted HTML
 * cannot rely on our stylesheet. The keys are looked up by styleAttr().
 */
const INLINE_STYLES = {
  code: 'background:#f0f2f5;padding:1px 5px;border-radius:4px;font-family:Consolas,Menlo,monospace;font-size:90%;',
  spoiler: 'background:#2b2f36;color:#fff;border-radius:3px;padding:0 4px;',
  pre: 'background:#f6f8fa;border:1px solid #d0d7de;border-radius:6px;padding:10px;font-family:Consolas,Menlo,monospace;font-size:13px;white-space:pre-wrap;',
  table: 'border-collapse:collapse;margin:8px 0;',
  th: 'border:1px solid #bbb;padding:6px 10px;background:#f0f2f5;font-weight:bold;',
  td: 'border:1px solid #bbb;padding:6px 10px;',
  quote: 'border-left:4px solid #bbb;margin:8px 0;padding:2px 14px;color:#555;',
  hr: 'border:0;border-top:1px solid #bbb;',
  alert: 'margin:8px 0;padding:4px 14px;background:#f6f8fa;',
};

/**
 * Build a ` style="..."` attribute (with a leading space), or '' if there is nothing to say.
 * @param {{inline?: boolean}} options
 * @param {string} styleKey key of INLINE_STYLES (only applied when options.inline is set)
 * @param {string} [extraStyle] always applied, e.g. a table cell's text-align
 */
const styleAttr = (options, styleKey, extraStyle) => {
  const style = (options.inline ? INLINE_STYLES[styleKey] || '' : '') + (extraStyle || '');
  return style ? ` style="${style}"` : '';
};

/** ` data-line="n"` (only with options.lines): lets the preview scroll in step with the editor. */
const lineAttr = (options, line) =>
  options.lines && line !== undefined ? ` data-line="${line}"` : '';

const titleAttr = (title) => (title ? ` title="${escapeHtml(title)}"` : '');

/** Text shown for an auto link such as r/name (the reddit URL is built elsewhere). */
const autoLinkLabel = (node) =>
  node.kind === 'url' ? node.url : (node.slash ? '/' : '') + node.kind + '/' + node.name;

/**
 * Compile inline nodes to HTML (same options as blocksToHtml).
 */
export function inlineToHtml(nodes, options) {
  return nodes
    .map((node) => {
      const children = node.c ? inlineToHtml(node.c, options) : '';
      switch (node.t) {
        case 'text':
          return escapeHtml(node.v);
        case 'br':
          return '<br>';
        case 'code':
          return `<code${styleAttr(options, 'code')}>${escapeHtml(node.v)}</code>`;
        case 'strong':
          return `<strong>${children}</strong>`;
        case 'em':
          return `<em>${children}</em>`;
        case 'del':
          return `<del>${children}</del>`;
        case 'sup':
          return `<sup>${children}</sup>`;
        case 'sub':
          return `<sub>${children}</sub>`;
        case 'spoiler':
          return `<span class="spoiler"${styleAttr(options, 'spoiler')}>${children}</span>`;
        case 'link':
          return `<a href="${escapeHtml(safeUrl(node.url))}"${titleAttr(node.title)}>${children}</a>`;
        case 'img':
          return `<img src="${escapeHtml(safeUrl(node.url, true))}" alt="${escapeHtml(node.alt)}"${titleAttr(node.title)}>`;
        case 'html':
          if (!ALLOWED_RAW_TAGS.has(node.tag)) return '';
          return node.close ? `</${node.tag}>` : `<${node.tag}>`;
        case 'auto': {
          const href =
            node.kind === 'url' ? node.url : `https://www.reddit.com/${node.kind}/${node.name}`;
          return `<a href="${escapeHtml(href)}">${escapeHtml(autoLinkLabel(node))}</a>`;
        }
      }
      return '';
    })
    .join('');
}

function codeBlockToHtml(node, options) {
  // Export passes diagrams that are already drawn (Mermaid code -> SVG), so the file needs no script.
  const drawn = node.lang === 'mermaid' && options.diagrams && options.diagrams.get(node.v);
  if (drawn) return `<div class="mmd">${drawn}</div>`;
  const line = lineAttr(options, node.line);
  const langClass = node.lang ? ` class="language-${escapeHtml(node.lang)}"` : '';
  // Mermaid blocks are drawn as diagrams in the preview, but stay plain code when copying
  // rich text or showing the HTML tab.
  const drawAsDiagram = !options.inline && !options.nomm && node.lang === 'mermaid';
  const preLine = drawAsDiagram ? '' : line; // a diagram carries the line on its wrapper
  const pre = `<pre${preLine}${styleAttr(options, 'pre')}><code${langClass}>${escapeHtml(node.v)}</code></pre>`;
  return drawAsDiagram
    ? `<div class="mmd"${line} data-code="${escapeHtml(node.v)}">${pre}</div>`
    : pre;
}

function alertToHtml(node, options) {
  const [label, defaultColor] = ALERT[node.k];
  const color = (options.alertColors && options.alertColors[node.k]) || defaultColor;
  const boxStyle = styleAttr(options, 'alert', `border-left:4px solid ${color};`);
  const titleStyle = styleAttr(options, '', `color:${color};font-weight:bold;margin:0 0 4px;`);
  return `<div class="alert"${lineAttr(options, node.line)}${boxStyle}><p${titleStyle}>${label}</p>${blocksToHtml(node.c, options)}</div>`;
}

function tableToHtml(node, options) {
  const cell = (tag, inlineNodes, column) => {
    const align = node.al[column] ? `text-align:${node.al[column]};` : '';
    return `<${tag}${styleAttr(options, tag, align)}>${inlineToHtml(inlineNodes, options)}</${tag}>`;
  };
  const headCells = node.head.map((c, column) => cell('th', c, column)).join('');
  // Rows are one source line each, after the header and the delimiter row.
  const rowLine = (index) =>
    lineAttr(options, node.line === undefined ? undefined : node.line + index);
  const bodyRows = node.rows
    .map(
      (row, r) =>
        `<tr${rowLine(r + 2)}>${row.map((c, column) => cell('td', c, column)).join('')}</tr>`
    )
    .join('');
  return `<table${lineAttr(options, node.line)}${styleAttr(options, 'table')}><thead><tr>${headCells}</tr></thead><tbody>${bodyRows}</tbody></table>`;
}

function listToHtml(node, options) {
  const tag = node.ordered ? 'ol' : 'ul';
  const startAttr = node.ordered && node.start !== 1 ? ` start="${node.start}"` : '';
  const items = node.items
    .map((item) => {
      const isTask = item.task !== null;
      const liStyle = isTask ? ' style="list-style:none"' : '';
      const checkbox = isTask
        ? `<input type="checkbox" disabled${item.task ? ' checked' : ''}> `
        : '';
      return `<li${lineAttr(options, item.line)}${liStyle}>${checkbox}${blocksToHtml(item.c, options, !node.loose)}</li>`;
    })
    .join('');
  return `<${tag}${lineAttr(options, node.line)}${startAttr}>${items}</${tag}>`;
}

/**
 * Compile block nodes to HTML.
 * @param {object[]} blocks block nodes
 * @param {{lines?: boolean, inline?: boolean, nomm?: boolean, diagrams?: Map<string, string>, alertColors?: Record<string, string>}} options lines = add data-line source line numbers (live preview only); inline = inline styles (for pasting elsewhere); nomm = keep ```mermaid as a plain code block; diagrams = ready-made SVG by Mermaid source and alertColors = colour per alert kind (note, tip, ...), both used by export
 * @param {boolean} [tight] render paragraphs without <p> (tight list items)
 */
export function blocksToHtml(blocks, options, tight) {
  return blocks
    .map((node) => {
      const line = lineAttr(options, node.line);
      switch (node.t) {
        case 'p':
          return tight
            ? inlineToHtml(node.c, options)
            : `<p${line}>${inlineToHtml(node.c, options)}</p>`;
        case 'h':
          return `<h${node.n}${line}>${inlineToHtml(node.c, options)}</h${node.n}>`;
        case 'hr':
          return `<hr${line}${styleAttr(options, 'hr')}>`;
        case 'code':
          return codeBlockToHtml(node, options);
        case 'quote':
          return `<blockquote${line}${styleAttr(options, 'quote')}>${blocksToHtml(node.c, options)}</blockquote>`;
        case 'alert':
          return alertToHtml(node, options);
        case 'details':
          return `<details${line}><summary>${inlineToHtml(node.sum, options)}</summary>${blocksToHtml(node.c, options)}</details>`;
        case 'table':
          return tableToHtml(node, options);
        case 'list':
          return listToHtml(node, options);
      }
      return '';
    })
    .join('\n');
}
