/**
 * Rich text -> Markdown. Powers "paste from a web page / Google Docs / Word" and the
 * WYSIWYG editor (the editor's HTML is converted back to Markdown on every edit, so
 * Markdown stays the single source of truth).
 *
 * Browsers describe bold with styles as often as with <b>, so we look at both tags
 * and inline styles. Adjacent elements that touch without whitespace get a space
 * (Chrome pastes table-like layouts that way). Needs a DOM: DOMParser.
 *
 * Two walkers share the work: blocksToMd() groups a parent's children into blocks, and
 * inlineNodesToMd() turns inline content (text, <b>, <a>, ...) into Markdown text.
 */

import { codeMd, urlMd, longestBacktickRun, blockquote } from '../compilers/markdown.js';
import { isKept, keptBlock, openTag, closeTag, KEPT_BLOCK_TAGS } from './html-keep.js';
import { restoreElement } from '../compilers/user-content.js';

const ELEMENT_NODE = 1;
const TEXT_NODE = 3;

/** Tags that always start a new block. */
const BLOCK_TAGS = new Set([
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
/** An element containing any of these is treated as a block, even if its own tag (e.g. <span>) is inline. */
const NESTED_BLOCK_SELECTOR =
  'p,div,h1,h2,h3,h4,h5,h6,ul,ol,li,blockquote,pre,table,hr,section,article,details';
/** Tags next to which we never insert a separating space. */
const NO_SPACE_TAGS = /^(br|sup|sub|code|kbd|samp|template)$/;

const tagOf = (element) => element.tagName.toLowerCase();
const styleOf = (element) => (element.getAttribute('style') || '').toLowerCase();

/** The ` "title"` part of a Markdown link or image, or ''. A title with a quote cannot be written. */
function titleOf(element) {
  const title = element.getAttribute('title') || '';
  return title && !/["\r\n]/.test(title) ? ` "${title}"` : '';
}

/** Backslash-escape characters that Markdown would otherwise treat as syntax. */
export const escapeMarkdown = (text) => text.replace(/([\\`*_\[\]<>~|^])/g, '\\$1');

/** Wrap text in a marker (** or * or ~~) but keep leading/trailing spaces outside it. */
function wrapWithMarker(marker, text) {
  if (!text.trim()) return text;
  const leading = /^\s*/.exec(text)[0];
  const trailing = /\s*$/.exec(text)[0];
  return leading + marker + text.trim() + marker + trailing;
}

/**
 * Chrome pastes touching elements like <b>a</b><b>b</b>; add a space between them
 * when the text on both sides is word-like.
 */
function needsSpaceBetween(previousNode, node, outputSoFar, nodeText) {
  if (!outputSoFar) return false;
  if (node.nodeType !== ELEMENT_NODE || previousNode.nodeType !== ELEMENT_NODE) return false;
  if (NO_SPACE_TAGS.test(tagOf(node)) || NO_SPACE_TAGS.test(tagOf(previousNode))) return false;
  const previousText = previousNode.textContent || '';
  const nextText = node.textContent || '';
  return (
    /[^\s(\[{"'\/-]$/.test(previousText) &&
    /^[^\s)\]}.,;:!?"'%]/.test(nextText) &&
    !/\s$/.test(outputSoFar) &&
    !/^\s/.test(nodeText)
  );
}

/**
 * Convert a list of inline DOM nodes to Markdown text.
 * @param {Iterable<Node>} nodes
 * @param {{bold?: boolean, italic?: boolean, strike?: boolean}} active styles already applied by an ancestor
 */
function inlineNodesToMd(nodes, active) {
  const list = [...nodes];
  let output = '';
  for (let k = 0; k < list.length; k++) {
    const text = inlineNodeToMd(list[k], active);
    if (!text) continue;
    if (k && needsSpaceBetween(list[k - 1], list[k], output, text)) output += ' ';
    output += text;
  }
  // "**a****b**" (two adjacent bold runs) collapses to "**ab**".
  return output.replace(/([^\s*`])\*\*\*\*([^\s*`])/g, '$1$2');
}

function inlineNodeToMd(node, active) {
  active = active || {};
  if (node.nodeType === TEXT_NODE)
    return escapeMarkdown(node.nodeValue.replace(/[\s\u00a0]+/g, ' '));
  if (node.nodeType !== ELEMENT_NODE) return '';
  const tag = tagOf(node);
  // Editor only (see compilers/html-editor.js): hidden source, and elements written as HTML.
  if (tag === 'template') return node.getAttribute('data-md-raw') || '';
  const footnote = node.getAttribute('data-md-footnote');
  if (footnote && /^[^\s\]]+$/.test(footnote)) return `[^${footnote}]`;
  if (isKept(node)) return openTag(node) + inlineNodesToMd(node.childNodes, {}) + closeTag(node);
  const style = styleOf(node);
  if (/display:\s*none/.test(style)) return '';
  switch (tag) {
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
      return codeMd(node.textContent);
    case 'img': {
      const src = node.getAttribute('data-md-url') || node.getAttribute('src') || '';
      if (!src || /^data:/i.test(src)) return '';
      const alt = (node.getAttribute('alt') || '').replace(/[\[\]]/g, '');
      return `![${alt}](${urlMd(src)}${titleOf(node)})`;
    }
    case 'a': {
      const text = inlineNodesToMd(node.childNodes, active);
      // data-md-url: the address the editor hid. Only editor content still carries it here.
      const hidden = node.getAttribute('data-md-url');
      const href = hidden || node.getAttribute('href') || '';
      if (!href || (!hidden && /^\s*javascript:/i.test(href)) || !text.trim()) return text;
      return `[${text.trim()}](${urlMd(href)}${titleOf(node)})`;
    }
    case 'sup':
      return `<sup>${inlineNodesToMd(node.childNodes, active)}</sup>`;
    case 'sub':
      return `<sub>${inlineNodesToMd(node.childNodes, active)}</sub>`;
  }
  if (tag === 'span' && node.classList.contains('spoiler')) {
    return '>!' + inlineNodesToMd(node.childNodes, active) + '!<';
  }

  // Formatting wrappers (<b>, <em>, <s> or a styled <span>): wrap the children's text.
  const isBold =
    tag === 'strong' || tag === 'b'
      ? !/font-weight:\s*(normal|400)/.test(style)
      : /font-weight:\s*(bold|[6-9]00)/.test(style);
  const isItalic = tag === 'em' || tag === 'i' || /font-style:\s*italic/.test(style);
  const isStrike = tag === 's' || tag === 'del' || tag === 'strike' || /line-through/.test(style);
  let text = inlineNodesToMd(node.childNodes, {
    bold: active.bold || isBold,
    italic: active.italic || isItalic,
    strike: active.strike || isStrike,
  });
  // Skip a style an ancestor already applied, so nested <b><b>x</b></b> is not double-wrapped.
  if (isStrike && !active.strike) text = wrapWithMarker('~~', text);
  if (isItalic && !active.italic) text = wrapWithMarker('*', text);
  if (isBold && !active.bold) text = wrapWithMarker('**', text);
  return text;
}

function isBlockElement(element) {
  const tag = tagOf(element);
  const isBlockStyledSpan =
    tag === 'span' && /display:\s*(block|flex|grid|table|list-item)/.test(styleOf(element));
  if (element.hasAttribute('data-md-break') || element.hasAttribute('data-md-block')) return true;
  if (isKept(element) && KEPT_BLOCK_TAGS.has(tag)) return true;
  return BLOCK_TAGS.has(tag) || isBlockStyledSpan || !!element.querySelector(NESTED_BLOCK_SELECTOR);
}

/** Inline content of an element as Markdown. */
const inlineContentOf = (element) => inlineNodesToMd(element.childNodes, {});

/** Escape text that would otherwise turn into a heading, list or quote when it starts a line. */
const escapeLineStarts = (text) =>
  text
    .split('\n')
    .map((line) => line.replace(/^(\s*)(#{1,6}\s|[-+]\s|\d+[.)]\s|>)/, '$1\\$2'))
    .join('\n');

/**
 * Convert the children of `parent` to Markdown blocks: runs of inline nodes become paragraphs,
 * block elements are converted by blockToMd().
 * @param {string} [separator] what goes between blocks (default: a blank line)
 */
function blocksToMd(parent, separator) {
  const blocks = [];
  let inlineRun = [];
  const flushInlineRun = () => {
    const text = inlineNodesToMd(inlineRun, {}).trim();
    if (text) blocks.push(escapeLineStarts(text));
    inlineRun = [];
  };
  for (const child of parent.childNodes) {
    if (child.nodeType === ELEMENT_NODE && isBlockElement(child)) {
      flushInlineRun();
      const block = blockToMd(child);
      if (block) blocks.push(block);
    } else {
      inlineRun.push(child);
    }
  }
  flushInlineRun();
  return blocks.join(separator || '\n\n');
}

function headingToMd(element, tag) {
  const text = inlineContentOf(element)
    .replace(/\s*\n\s*/g, ' ')
    .trim();
  return text ? '#'.repeat(+tag[1]) + ' ' + text : '';
}

/** Our own alert markup: <div class="alert"><p>Note</p>...</div> -> "> [!NOTE]". */
function alertToMd(element) {
  const titleElement = element.firstElementChild;
  const kind = (titleElement ? titleElement.textContent : 'note').trim().toUpperCase() || 'NOTE';
  if (titleElement) titleElement.remove();
  const body = blocksToMd(element);
  return blockquote('[!' + kind + ']' + (body ? '\n' + body : ''));
}

function preToMd(element) {
  const codeElement = element.querySelector('code');
  const className = (codeElement && codeElement.className) || element.className || '';
  const language = /language-([\w+#-]+)/.exec(className);
  const code = element.textContent.replace(/\n$/, '');
  const fence = '`'.repeat(Math.max(3, longestBacktickRun(code) + 1));
  return fence + (language ? language[1] : '') + '\n' + code + '\n' + fence;
}

/** A Markdown fold. Its attributes (`open`, `class`...) are kept. */
function detailsToMd(element) {
  const summaryElement = element.querySelector(':scope > summary');
  const summary = summaryElement ? inlineContentOf(summaryElement).trim() : 'Details';
  if (summaryElement) summaryElement.remove();
  return `${openTag(element)}\n<summary>${summary}</summary>\n\n${blocksToMd(element)}\n\n</details>`;
}

function blockToMd(element) {
  const tag = tagOf(element);
  if (tag === 'template') return element.getAttribute('data-md-raw') || '';
  // The notes are shown as their source in the rich editor, so the text is the Markdown.
  if (element.hasAttribute('data-md-footnotes')) return element.textContent.replace(/\n+$/, '');
  if (isKept(element)) return keptBlock(element, blocksToMd);
  if (/^h[1-6]$/.test(tag)) return headingToMd(element, tag);
  if (tag === 'p') {
    const text = inlineContentOf(element).trim();
    return text ? escapeLineStarts(text) : '';
  }
  if (tag === 'div' && element.classList.contains('alert')) return alertToMd(element);
  if (tag === 'hr') return '---';
  if (tag === 'pre') return preToMd(element);
  if (tag === 'blockquote') {
    const body = blocksToMd(element);
    return body ? blockquote(body) : '';
  }
  if (tag === 'ul' || tag === 'ol') return listToMd(element);
  if (tag === 'table') return tableToMd(element);
  if (tag === 'details') return detailsToMd(element);
  return blocksToMd(element);
}

function listToMd(list) {
  const isOrdered = list.tagName === 'OL';
  let number = parseInt(list.getAttribute('start') || '1', 10);
  return [...list.children]
    .filter((child) => child.tagName === 'LI')
    .map((item) => {
      const marker = isOrdered ? number++ + '.' : '-';
      const checkbox = item.querySelector('input[type=checkbox]:not([data-md-html])');
      const taskBox = checkbox ? (checkbox.checked ? '[x] ' : '[ ] ') : '';
      const lines = (blocksToMd(item, '\n') || '').split('\n');
      const [first, ...rest] = lines;
      return [
        marker + ' ' + taskBox + first,
        ...rest.map((line) => (line ? ' '.repeat(marker.length + 1) + line : line)),
      ].join('\n');
    })
    .join('\n');
}

/** The delimiter cell for a column, from the header cell's alignment. */
function dividerFor(cell) {
  const match = cell && /text-align:\s*(left|center|right)/.exec(styleOf(cell));
  return match ? { left: ':---', center: ':---:', right: '---:' }[match[1]] : '---';
}

function tableToMd(table) {
  const rows = [...table.querySelectorAll('tr')]
    .filter((row) => row.closest('table') === table) // skip rows of nested tables
    .map((row) =>
      [...row.children]
        .filter((cell) => /^t[dh]$/i.test(cell.tagName))
        .map((cell) =>
          inlineContentOf(cell)
            .replace(/\s*\n\s*/g, ' ')
            .trim()
        )
    )
    .filter((cells) => cells.length);
  if (!rows.length) return '';
  const columnCount = Math.max(...rows.map((cells) => cells.length));
  const formatRow = (cells) =>
    '| ' + Array.from({ length: columnCount }, (_, i) => cells[i] || '').join(' | ') + ' |';
  const [headRow, ...bodyRows] = rows;
  const head = table.querySelector('tr');
  const dividers = Array.from({ length: columnCount }, (_, i) => dividerFor(head.children[i]));
  return [formatRow(headRow), formatRow(dividers), ...bodyRows.map(formatRow)].join('\n');
}

/** If none of these appear, pasted HTML is just plain text in a wrapper and we leave it alone. */
const FORMATTING_SELECTOR =
  'b,strong,i,em,a,h1,h2,h3,h4,h5,h6,ul,ol,li,table,blockquote,pre,img,code,sup,sub,s,del,strike,hr,[style*=font-weight],[style*=font-style],[style*=line-through]';

/** One cell copied from a spreadsheet arrives as a 1x1 table, but it is just a value. */
function isSingleCellPaste(body) {
  const tables = body.querySelectorAll('table');
  return (
    tables.length === 1 &&
    tables[0].querySelectorAll('td,th').length === 1 &&
    body.textContent.trim() === tables[0].textContent.trim()
  );
}

function removeEditorMarkers(element) {
  [...element.attributes]
    .filter((attribute) => attribute.name.startsWith('data-md-'))
    .forEach((attribute) => element.removeAttribute(attribute.name));
}

/**
 * Convert HTML (clipboard or editor content) to Markdown.
 * @param {string} html
 * @param {boolean} [force] convert even when the HTML has no formatting (used by the WYSIWYG editor)
 * @returns {string|null} null when the HTML is effectively plain text
 */
export function htmlToMd(html, force) {
  // "<body>" first, or a leading <template> marker would be moved into <head> and lost.
  const source = force ? '<body>' + html : html;
  const body = new DOMParser().parseFromString(source, 'text/html').body;
  // Pasted HTML is always flattened, even when it was copied out of this editor.
  // The editor's own HTML gets its real ids and names back.
  body.querySelectorAll('*').forEach(force ? restoreElement : removeEditorMarkers);
  if (!force && !body.querySelector(FORMATTING_SELECTOR)) return null;
  if (!force && isSingleCellPaste(body)) return null; // pasted as plain text instead
  return blocksToMd(body)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
