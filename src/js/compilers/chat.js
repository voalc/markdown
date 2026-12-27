/**
 * The walk shared by the chat formats (Slack, WhatsApp, Telegram). Each passes a `style` saying
 * how it writes bold, links, code and so on; what a chat app cannot draw is typed out.
 */
import { ALERT } from './alerts.js';
import { hug } from './hug.js';
import { alignedGrid, DIVIDER_LINE } from './markdown.js';
import { inlineToPlain } from './plain.js';
import { blocksOf } from './ast.js';
import { visibility, htmlTreeToText } from './html-nodes.js';
import { expandFootnotes } from '../parser/footnotes.js';
import { tableList } from './table-list.js';

const GUARD = '\uE000';
const GUARDED = /\uE000([*_~`])/g;

/**
 * For chats without a backslash escape: a zero-width space on each side stops a sign the author
 * escaped from starting or ending formatting. Inside a word it cannot, so it is left alone.
 */
const unguard = (text) =>
  text.replace(GUARDED, (found, sign, at) => {
    const word = /[\p{L}\p{N}]/u;
    const inWord = word.test(text[at - 1] ?? '') && word.test(text[at + found.length] ?? '');
    return inWord ? sign : `\u200B${sign}\u200B`;
  });

/** A chat app can only open an address with a scheme, not `/docs`, `#part` or nothing. */
const opens = (url) => /^[a-z][a-z0-9+.-]+:/i.test(url);

/** A link as the format writes it, or in words when the app could not open it. */
function link(style, url, label) {
  if (opens(url)) return style.link(url, label);
  if (!url) return style.text(label ?? '');
  return style.text(label && label !== url ? `${label} (${url})` : url);
}

/** `inside` names the runs already open, so a nested one adds no second pair of markers. */
function inline(nodes, style, inside = {}) {
  const wrap = (key, text) => (inside[key] ? text : hug(text, style[key]));
  return nodes
    .map((node) => {
      const nested = { ...inside };
      if (node.t === 'strong') nested.bold = true;
      if (node.t === 'em') nested.italic = true;
      const children = node.c ? inline(node.c, style, nested) : '';
      switch (node.t) {
        case 'raw':
          return node.v;
        case 'text':
          // Marked now, settled by toChat() once the characters on both sides are known.
          if (node.esc && style.guard && /^[*_~`]$/.test(node.v)) return GUARD + node.v;
          return style.text(node.v);
        case 'br':
          return '\n';
        case 'code':
          return style.code(node.v);
        case 'strong':
          return wrap('bold', children);
        case 'em':
          return wrap('italic', children);
        case 'del':
          return hug(children, style.strike);
        case 'spoiler':
          return style.spoiler(children, (label) => wrap('bold', label));
        case 'link':
          // The label is plain text: no chat app draws formatting inside a link label.
          return node.unsafe ? children : link(style, node.url, inlineToPlain(node.c));
        case 'img':
          if (node.unsafe) return style.text(node.alt);
          return style.image ? style.image(node.url, node.alt) : link(style, node.url, node.alt);
        case 'auto':
          if (node.kind === 'email') return style.link('mailto:' + node.url, node.url);
          if (node.kind === 'url') return style.link(node.url);
          return style.link(
            `https://www.reddit.com/${node.kind}/${node.name}`,
            (node.slash ? '/' : '') + node.kind + '/' + node.name
          );
        case 'comment':
          return '';
        case 'el':
          // HTML is ignored: the tag goes, its words stay (unsafe tags go with their contents).
          if (visibility(node) === 'drop') return '';
          return node.v && node.n === 'br' ? '\n' : children;
        default:
          // sup, sub: the words stay, the raising and lowering is lost.
          return children;
      }
    })
    .join('');
}

function list(node, style) {
  const items = node.c.map((item, index) => {
    const marker = node.ordered ? style.number(node.start + index) : style.bullet;
    const checkbox = item.task === null ? '' : item.task ? '☑ ' : '☐ ';
    const [first, ...rest] = blocks(item.c, style, !node.loose).split('\n');
    // Four spaces, because chat fonts are proportional and two would barely show.
    const more = rest.map((line) => (line ? '    ' + line : line));
    return [marker + ' ' + checkbox + first, ...more].join('\n');
  });
  return items.join(node.loose ? '\n\n' : '\n');
}

/**
 * No chat app has tables, so draw one as an aligned grid inside a code block, or as a list when
 * `style.tables` asks for it.
 */
function table(node, style) {
  if (style.tables === 'list') {
    return tableList(node, {
      cell: (nodes, isTitle) => inline(nodes, style, isTitle ? { bold: true } : {}),
      bold: style.bold,
      bullet: style.bullet,
    });
  }
  const rows = [node.head, ...node.rows].map((row) =>
    row.map((cell) => inlineToPlain(cell).replace(/\s+/g, ' '))
  );
  // Escaped after aligning, so the widths are measured on what is shown.
  return style.fence(alignedGrid(rows).replace(/^```\n|\n```$/g, ''));
}

function blocks(list_, style, tight) {
  const title = (text) => style.bold(text);
  return list_
    .map((node) => {
      switch (node.t) {
        case 'raw':
          return node.v;
        case 'p':
          return inline(node.c, style);
        case 'h':
          // Trimmed: bold does not apply to text with a space inside the markers.
          return title(inline(node.c, style, { bold: true }).trim());
        case 'hr':
          return style.text(DIVIDER_LINE);
        case 'code':
          return style.fence(node.v, node.lang);
        case 'quote':
          return style.quote(blocks(node.c, style));
        case 'alert': {
          const body = blocks(node.c, style);
          return style.quote(title(style.text(ALERT[node.k][0])) + (body ? '\n' + body : ''));
        }
        case 'details': {
          const summary = title(inline(node.sum, style, { bold: true }));
          return style.quote(`${summary}\n${blocks(node.c, style)}`);
        }
        case 'table':
          return table(node, style);
        case 'list':
          return list(node, style);
        case 'htmlblock':
          return style.text(htmlTreeToText(node.c));
      }
      return '';
    })
    .filter((text, index) => text !== '' || !['htmlblock', 'def'].includes(list_[index].t))
    .join(tight ? '\n' : '\n\n');
}

/**
 * @param {object|object[]} ast
 * @param {object} style
 * @param {{tables?: 'grid'|'list'}} [options]
 * @returns {string}
 */
export const toChat = (ast, style, { tables } = {}) =>
  unguard(blocks(expandFootnotes(blocksOf(ast)), { ...style, tables }, false)) + '\n';
