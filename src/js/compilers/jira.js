/**
 * Jira compiler: AST -> Jira wiki markup, read by Jira Server, Data Center and the older text
 * fields. Jira Cloud's editor does not read it.
 *
 *   h1. Title   *bold*   _italic_   -strike-   ^sup^   ~sub~   {{code}}   [label|url]
 *   * bullet, # number (repeated to nest)      ||head||  |cell|      {code} {quote} {panel}
 */
import { ALERT } from './alerts.js';
import { inlineToPlain } from './plain.js';
import { blocksOf } from './ast.js';
import { visibility, htmlTreeToText } from './html-nodes.js';
import { expandFootnotes } from '../parser/footnotes.js';

/** Highlighters Jira ships with; asking for any other one shows an error in place of the code. */
const LANGUAGES = new Set(
  'actionscript ada applescript bash c c# c++ css erlang go groovy haskell html java javascript json lua objc perl php python r ruby scala sql swift visualbasic xml yaml'.split(
    ' '
  )
);
const ALIASES = { js: 'javascript', py: 'python', rb: 'ruby', sh: 'bash', shell: 'bash' };
Object.assign(ALIASES, { yml: 'yaml', cpp: 'c++', csharp: 'c#', cs: 'c#' });

const WORD = /[\p{L}\p{N}]/u;

/**
 * Backslash what Jira would read as markup. A formatting sign matters only where it could open or
 * close a run, so words such as snake_case and well-known stay as typed.
 */
const escapeJira = (text) =>
  text
    .replace(/\\/g, '&#92;')
    .replace(/[{}[\]|]|!(?=\S)/g, '\\$&')
    .replace(/[*_+^~-]/g, (sign, at, all) => {
      const before = all[at - 1] ?? ' ';
      const after = all[at + 1] ?? ' ';
      const opens = !WORD.test(before) && /\S/.test(after);
      const closes = /\S/.test(before) && !WORD.test(after);
      return opens || closes ? '\\' + sign : sign;
    });

/** A paragraph that starts like a heading or a list must not become one. */
const guardStart = (text) => text.replace(/^(?=[#*-]+ |h[1-6]\.|bq\.)/gm, '\\');

const encode = (url) => url.replace(/[[\]|!\s]/g, (c) => encodeURIComponent(c));

function link(url, label) {
  if (!/^(https?|ftp|mailto):/i.test(url))
    return escapeJira(label && label !== url ? `${label} (${url})` : url);
  return label && label !== url ? `[${escapeJira(label)}|${encode(url)}]` : `[${encode(url)}]`;
}

const MARKS = { strong: '*', em: '_', del: '-', sup: '^', sub: '~' };

/** An escaped character is a text node of its own, so join neighbours before judging signs. */
const joinText = (nodes) =>
  nodes.reduce((out, node) => {
    const last = out.at(-1);
    if (node.t === 'text' && last?.t === 'text')
      out[out.length - 1] = { ...last, v: last.v + node.v };
    else out.push(node);
    return out;
  }, []);

function inline(list_) {
  const nodes = joinText(list_);
  return nodes
    .map((node, i) => {
      const children = () => inline(node.c ?? []);
      if (MARKS[node.t]) {
        const [, lead, body, tail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(children());
        if (!body) return lead + tail;
        // Inside a word, Jira needs the braced form: H{~}2{~}O.
        const touches = (sibling, end) =>
          sibling && WORD.test(inlineToPlain([sibling]).slice(end)[0] ?? '');
        const braced = (!lead && touches(nodes[i - 1], -1)) || (!tail && touches(nodes[i + 1], 0));
        const mark = braced ? `{${MARKS[node.t]}}` : MARKS[node.t];
        return lead + mark + body + mark + tail;
      }
      switch (node.t) {
        case 'raw':
          return node.v;
        case 'text':
          return escapeJira(node.v);
        case 'br':
          return '\n';
        case 'code':
          return `{{${escapeJira(node.v)}}}`;
        case 'spoiler':
          return `*Spoiler:* ${children()}`;
        case 'link':
          return node.unsafe ? children() : link(node.url, inlineToPlain(node.c));
        case 'img':
          return !node.unsafe && /^https?:/i.test(node.url)
            ? `!${encode(node.url)}!`
            : escapeJira(node.alt);
        case 'auto':
          if (node.kind === 'email') return link('mailto:' + node.url, node.url);
          if (node.kind === 'url') return link(node.url);
          return link(
            `https://www.reddit.com/${node.kind}/${node.name}`,
            (node.slash ? '/' : '') + node.kind + '/' + node.name
          );
        case 'comment':
          return '';
        case 'el':
          if (visibility(node) === 'drop') return '';
          return node.v && node.n === 'br' ? '\n' : children();
        default:
          return children();
      }
    })
    .join('');
}

function code(node) {
  const lang = (node.lang || '').toLowerCase();
  const name = ALIASES[lang] ?? lang;
  const highlighted = LANGUAGES.has(name) && !node.v.includes('{code');
  const macro = highlighted ? 'code' : 'noformat';
  const open = highlighted ? `{code:${name}}` : '{noformat}';
  const body = node.v.replaceAll(`{${macro}}`, `\\{${macro}}`);
  return `${open}\n${body}\n{${macro}}`;
}

/** Jira cannot nest a macro inside itself, so `inside` remembers which are already open. */
function panel(title, content, inside) {
  const body = blocks(content, { ...inside, panel: true });
  const name = title.replace(/[{}|\n]/g, ' ').trim();
  if (inside.panel) return `*${escapeJira(name)}*\n${body}`;
  return `{panel:title=${name}}\n${body}\n{panel}`;
}

function list(node, prefix, inside) {
  const marker = prefix + (node.ordered ? '#' : '*');
  return node.c
    .map((item) => {
      const box = item.task === null ? '' : item.task ? '☑ ' : '☐ ';
      const [first, ...rest] = item.c;
      const lead = first?.t === 'p' ? inline(first.c) : '';
      const others = (first?.t === 'p' ? rest : item.c).map((child) =>
        child.t === 'list' ? list(child, marker, inside) : block(child, inside)
      );
      // A blank line would end the list.
      return [`${marker} ${box}${lead}`, ...others.filter(Boolean)].join('\n');
    })
    .join('\n');
}

function table(node) {
  const row = (cells, bar) =>
    bar + cells.map((cell) => inline(cell).replace(/\n/g, ' \\\\ ') || ' ').join(bar) + bar;
  return [row(node.head, '||'), ...node.rows.map((cells) => row(cells, '|'))].join('\n');
}

function block(node, inside) {
  switch (node.t) {
    case 'raw':
      return node.v;
    case 'p':
      return guardStart(inline(node.c));
    case 'h':
      return `h${node.n}. ${inline(node.c).replace(/\n/g, ' ').trim()}`;
    case 'hr':
      return '----';
    case 'code':
      return code(node);
    case 'quote': {
      const body = blocks(node.c, { ...inside, quote: true });
      return inside.quote ? body : `{quote}\n${body}\n{quote}`;
    }
    case 'alert':
      return panel(ALERT[node.k][0], node.c, inside);
    case 'details':
      return panel(inlineToPlain(node.sum), node.c, inside);
    case 'table':
      return table(node);
    case 'list':
      return list(node, '', inside);
    case 'htmlblock':
      return guardStart(escapeJira(htmlTreeToText(node.c)));
  }
  return '';
}

const blocks = (nodes, inside) =>
  nodes
    .map((node) => block(node, inside))
    .filter(Boolean)
    .join('\n\n');

/**
 * Compile an AST to Jira wiki markup.
 * @param {object|object[]} ast a `doc` node (from parse) or an array of blocks
 * @returns {string}
 */
export const toJira = (ast) => blocks(expandFootnotes(blocksOf(ast)), {}) + '\n';
