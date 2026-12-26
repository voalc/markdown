/**
 * HTML compiler: AST -> HTML string.
 *
 * Used for the live preview, the "HTML" output tab and the rich-text clipboard.
 * Safety: we build HTML from the AST (never from raw input) and escape all text. HTML tags and
 * attributes from the source are written back unless utils/html-policy.js labelled them unsafe
 * (script, iframe, `on*` handlers, `javascript:` addresses...); those are left out, and so are
 * the contents of script and style. Only `options.allowUnsafe`, which an extension may set and the
 * website never does, keeps them.
 */

import { toMd } from './markdown.js';
import { isUnsafeUrl } from '../utils/safe-url.js';
import { ALERT } from './alerts.js';
import { blocksOf } from './ast.js';
import { visibility, escapeSource, escapeAttributeSource } from './html-nodes.js';
import { VOID_TAGS } from '../parser/html.js';
import { BLOCK_START, hiddenSource, hiddenElement, unsafeAttributeMarker } from './html-editor.js';
import { isolate, isolateHash } from './user-content.js';

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** Escape the characters that are special in HTML text and attribute values. */
export const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (ch) => HTML_ESCAPES[ch]);

/** Replace URLs that could run script with "#". Images may use data: URLs; links may not. */
const safeUrl = (url, isImage) => (isUnsafeUrl(url, isImage) ? '#' : url);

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

/** The editor keeps an unsafe address out of the link but must give it back. */
const hiddenUrl = (node, options) =>
  options.editor && node.unsafe ? ` data-md-url="${escapeHtml(node.url)}"` : '';

/** Text shown for an auto link such as r/name (the reddit URL is built elsewhere). */
const autoLinkLabel = (node) =>
  node.kind === 'url' || node.kind === 'email'
    ? node.url
    : (node.slash ? '/' : '') + node.kind + '/' + node.name;

/** Attribute names are written only when they are plain names, whatever the source held. */
const SAFE_ATTRIBUTE_NAME = /^[A-Za-z_:][-A-Za-z0-9_:.]*$/;

/** The attributes of an element as ` name="value"` text, without the ones labelled unsafe. */
function attributesToHtml(attrs, options) {
  const written = (attrs || [])
    .filter(
      (attribute) => SAFE_ATTRIBUTE_NAME.test(attribute.n) && (options.allowUnsafe || !attribute.u)
    )
    .map((attribute) => {
      const [name, value] = options.userContent
        ? isolate(attribute.n, attribute.v ?? '')
        : [attribute.n, attribute.v ?? ''];
      return attribute.v === null ? ` ${name}` : ` ${name}="${escapeAttributeSource(value)}"`;
    })
    .join('');
  return options.editor ? written + unsafeAttributeMarker(attrs) : written;
}

// Tags opened by the source and not closed yet, innermost last. A `<div>` can be opened in one HTML
// block and closed in another (Markdown in between), so the list lives across blocks. Each container
// (document, quote, list item, paragraph...) works on its own list and closes what is left, so the
// output is always balanced.
let openTags = [];

/** Run `render` with a fresh list of open tags, and close whatever it left open. */
function withFrame(render) {
  const saved = openTags;
  openTags = [];
  try {
    const out = render();
    return (
      out +
      openTags
        .reverse()
        .map((name) => `</${name}>`)
        .join('')
    );
  } finally {
    openTags = saved;
  }
}

/** Inline nodes drawn on their own: a tag left open in the text ends with the text. */
const inlineFramed = (nodes, options) => withFrame(() => inlineToHtml(nodes, options));

/** An HTML element from the source. `topLevel`: an element of an HTML block, which gets the data-line. */
function elementToHtml(node, options, topLevel) {
  const mode = visibility(node, options);
  if (mode !== 'show') {
    const inner = mode === 'unwrap' && node.c ? inlineToHtml(node.c, options) : '';
    return options.editor ? hiddenElement(node, mode, inner) : inner;
  }
  if (node.close) {
    const index = openTags.lastIndexOf(node.n);
    // A closing tag that closes nothing is not drawn, but the editor must give it back.
    if (index < 0) return options.editor ? hiddenSource(node.o) : '';
    return openTags
      .splice(index)
      .reverse()
      .map((name) => `</${name}>`)
      .join('');
  }
  const marker = options.editor ? ' data-md-html' : '';
  const open = `<${node.n}${topLevel ? lineAttr(options, node.line) : ''}${attributesToHtml(node.a, options)}${marker}>`;
  if (VOID_TAGS.has(node.n)) return open;
  if (node.v) return open + `</${node.n}>`;
  if (node.x !== undefined)
    return open + withFrame(() => inlineToHtml(node.c || [], options)) + `</${node.n}>`;
  openTags.push(node.n);
  return open + (node.c ? inlineToHtml(node.c, options) : '');
}

/**
 * Compile inline nodes to HTML (same options as blocksToHtml).
 * @param {boolean} [topLevel] the nodes are the top of an HTML block (adds data-line)
 */
export function inlineToHtml(nodes, options, topLevel) {
  const urlFor = (url, isImage) => {
    const allowed = options.allowUnsafe ? url : safeUrl(url, isImage);
    return options.userContent ? isolateHash(allowed) : allowed;
  };
  return nodes
    .map((node) => {
      const children = node.c && node.t !== 'el' ? inlineToHtml(node.c, options) : '';
      switch (node.t) {
        case 'fnref':
          // The rich editor shows the source, so switching back to Markdown loses nothing.
          if (options.editor) {
            const label = escapeHtml(node.label);
            return `<sup data-md-footnote="${label}" contenteditable="false">[^${label}]</sup>`;
          }
          return `<sup><a href="#fn-${node.n}">${node.n}</a></sup>`;
        case 'raw':
          return node.v;
        case 'text':
          return escapeHtml(node.v);
        case 'htext':
          return escapeSource(node.v); // as written, so entities such as &copy; stay entities
        case 'comment':
          // Comments are never shown.
          return options.editor ? hiddenSource(node.raw, topLevel) : '';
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
          return `<a href="${escapeHtml(urlFor(node.url))}"${titleAttr(node.title)}${hiddenUrl(node, options)}>${children}</a>`;
        case 'img':
          return `<img src="${escapeHtml(urlFor(node.url, true))}" alt="${escapeHtml(node.alt)}"${titleAttr(node.title)}${hiddenUrl(node, options)}>`;
        case 'el':
          return elementToHtml(node, options, topLevel);
        case 'auto': {
          const href =
            node.kind === 'email'
              ? `mailto:${node.url}`
              : node.kind === 'url'
                ? node.url
                : `https://www.reddit.com/${node.kind}/${node.name}`;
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
    return `<${tag}${styleAttr(options, tag, align)}>${inlineFramed(inlineNodes, options)}</${tag}>`;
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
  const items = node.c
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
 * @param {object|object[]} blocks a `doc` node or an array of block nodes
 * @param {{editor?: boolean, allowUnsafe?: boolean, lines?: boolean, inline?: boolean, nomm?: boolean, diagrams?: Map<string, string>, alertColors?: Record<string, string>}} options lines = add data-line source line numbers (live preview only); inline = inline styles (for pasting elsewhere); nomm = keep ```mermaid as a plain code block; diagrams = ready-made SVG by Mermaid source and alertColors = colour per alert kind (note, tip, ...), both used by export; userContent = keep the document's ids, names and popovers apart from the page (compilers/user-content.js); editor = markers for the rich-text editor (compilers/html-editor.js)
 * @param {boolean} [tight] render paragraphs without <p> (tight list items)
 */
export function blocksToHtml(blocks, options, tight) {
  const list = blocksOf(blocks);
  return withFrame(() =>
    list
      .map((node) => blockToHtml(node, options, tight))
      // Hidden HTML and link definitions draw nothing, and leave no blank line behind.
      .filter((html, index) => html !== '' || !['htmlblock', 'def'].includes(list[index].t))
      .join('\n')
  );
}

/** The notes at the end of the page. In the rich editor they stay as their Markdown source. */
function footnotesToHtml(notes, options) {
  if (options.editor) {
    // Read-only here: the notes are edited in Markdown mode.
    const source = toMd([{ t: 'footnotes', c: notes }], 'gfm');
    return `<pre data-md-footnotes contenteditable="false">${escapeHtml(source)}</pre>`;
  }
  const items = notes
    .filter((note) => note.n)
    .map((note) => `<li id="fn-${note.n}">${blocksToHtml(note.c, options)}</li>`)
    .join('');
  return items ? `<section class="footnotes"><hr><ol>${items}</ol></section>` : '';
}

function blockToHtml(node, options, tight) {
  const line = lineAttr(options, node.line);
  switch (node.t) {
    case 'raw':
      return node.v;
    case 'p':
      return tight
        ? inlineFramed(node.c, options)
        : `<p${line}>${inlineFramed(node.c, options)}</p>`;
    case 'h':
      return `<h${node.n}${line}>${inlineFramed(node.c, options)}</h${node.n}>`;
    case 'hr':
      return `<hr${line}${styleAttr(options, 'hr')}>`;
    case 'code':
      return codeBlockToHtml(node, options);
    case 'quote':
      return `<blockquote${line}${styleAttr(options, 'quote')}>${blocksToHtml(node.c, options)}</blockquote>`;
    case 'alert':
      return alertToHtml(node, options);
    case 'details':
      return `<details${line}${attributesToHtml(node.a, options)}><summary>${inlineFramed(node.sum, options)}</summary>${blocksToHtml(node.c, options)}</details>`;
    case 'table':
      return tableToHtml(node, options);
    case 'list':
      return listToHtml(node, options);
    case 'htmlblock':
      return (options.editor ? BLOCK_START : '') + inlineToHtml(node.c, options, true);
    case 'footnotes':
      return footnotesToHtml(node.c, options);
    case 'def':
      // A link definition draws nothing.
      return options.editor ? hiddenSource(node.raw, true) : '';
  }
  return '';
}
