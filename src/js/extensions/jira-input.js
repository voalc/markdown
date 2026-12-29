/**
 * Read Jira wiki markup: the text is rewritten as Markdown before parsing, so it can be written out
 * in any format. It is the reverse of compilers/jira.js. Jira text is not Markdown, so signs that
 * mean nothing to Jira are escaped, and code is set aside so nothing inside it changes.
 */

const MARKS = { '*': ['**', '**'], _: ['*', '*'], '-': ['~~', '~~'], '+': ['<u>', '</u>'] };
Object.assign(MARKS, { '^': ['<sup>', '</sup>'], '~': ['<sub>', '</sub>'], '??': ['*', '*'] });

/** One token per match; everything between matches is ordinary text. */
const TOKEN = new RegExp(
  [
    /\\\\(?=\s|$)/.source, // forced line break, no group
    /\\([^\p{L}\p{N}\s])/.source, // 1: escaped sign
    /\{\{((?:\\.|[^\n])+?)\}\}/.source, // 2: monospace
    /\{color(?::[^}]*)?\}/.source, // colour has no Markdown form
    /\[~([^\]\n]+)\]/.source, // 3: mention
    /\[(?:((?:\\.|[^\]|\n])*)\|)?((?:https?|ftp|mailto):[^\]|\s]+)(?:\|[^\]\n]*)?\]/.source, // 4, 5: link
    /!((?:https?):[^!|\s]+)(?:\|[^!\n]*)?!/.source, // 6: picture
    /(https?:\/\/[^\s[\]{}|]*[^\s[\]{}|.,;:!?)*_+^~-])/.source, // 7: bare address
    /\{([*_+^~-]|\?\?)\}(.+?)\{\8\}/.source, // 8, 9: formatting inside a word
    /(?<![\p{L}\p{N}\\])(\?\?|[*_+^~-])(?=\S)(.*?[^\s\\])\10(?![\p{L}\p{N}])/.source, // 10, 11
  ].join('|'),
  'gu'
);

const unescape = (text) => text.replace(/\\([^\p{L}\p{N}\s])/gu, '$1').replaceAll('&#92;', '\\');

/** Backslash what Markdown would read as markup. */
const literal = (text) =>
  text
    .replaceAll('&#92;', '\\\\')
    .replace(/[\\`*~<>[\]|^]|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\$&');

function codeSpan(code) {
  const longest = Math.max(0, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const ticks = '`'.repeat(longest + 1);
  const pad = code.startsWith('`') || code.endsWith('`') ? ' ' : '';
  return ticks + pad + code + pad + ticks;
}

function inline(text) {
  let out = '';
  let done = 0;
  for (const match of text.matchAll(TOKEN)) {
    const [found, sign, mono, user, label, url, picture, bare] = match;
    out += literal(text.slice(done, match.index));
    done = match.index + found.length;
    const mark = match[8] ?? match[10];
    if (found === '\\\\') out += '<br>';
    else if (sign) out += literal(sign);
    else if (mono) out += codeSpan(unescape(mono));
    else if (user) out += literal('@' + user);
    else if (url) out += label ? `[${inline(label)}](<${url}>)` : `<${url}>`;
    else if (picture) out += `![](<${picture}>)`;
    else if (bare) out += bare;
    else if (mark) {
      const [open, close] = MARKS[mark];
      out += open + inline(match[9] ?? match[11]) + close;
    }
  }
  return out + literal(text.slice(done));
}

/** The cells of a table row, keeping the `|` inside links and escapes. */
const cells = (row) =>
  row
    .split(/(?<!\\)\|+(?![^[\]]*\])/)
    .slice(1, -1)
    .map((cell) => inline(cell.trim()));

const line = (cellsList) => `| ${cellsList.join(' | ')} |`;

function table(rows) {
  const head = rows[0].startsWith('||') ? cells(rows.shift()) : cells(rows[0]).map(() => ' ');
  return [line(head), line(head.map(() => '---')), ...rows.map((row) => line(cells(row)))].join(
    '\n'
  );
}

/** Lines outside code -> `{kind, text}` pieces of Markdown. */
function pieces(lines) {
  const out = [];
  const widths = []; // how far each list level is indented
  for (let i = 0; i < lines.length; i++) {
    const source = lines[i].trim();
    const wrapper = /^\{(quote|panel)(?::([^}]*))?\}$/.exec(source);
    if (wrapper) {
      const end = lines.findIndex((l, at) => at > i && l.trim() === `{${wrapper[1]}}`);
      if (end > 0) {
        const title = /(?:^|\|)title=([^|]*)/.exec(wrapper[2] ?? '')?.[1];
        const body = join(pieces(lines.slice(i + 1, end)));
        const quoted = (title ? `**${literal(title)}**\n\n` : '') + body;
        out.push({ kind: 'quote', text: quoted.replace(/^/gm, '> ') });
        i = end;
        continue;
      }
    }
    let match;
    if (!source) out.push({ kind: 'blank' });
    else if (/^\u0000\d+\u0000$/.test(source)) out.push({ kind: 'code', text: source });
    else if ((match = /^h([1-6])\.\s*(.*)$/.exec(source)))
      out.push({ kind: 'head', text: '#'.repeat(Number(match[1])) + ' ' + inline(match[2]) });
    else if ((match = /^bq\.\s*(.*)$/.exec(source)))
      out.push({ kind: 'quote', text: '> ' + inline(match[1]) });
    else if (/^-{4,}$/.test(source)) out.push({ kind: 'rule', text: '---' });
    else if ((match = /^([*#-]+)\s+(.*)$/.exec(source))) {
      const level = match[1].length - 1;
      const marker = match[1].endsWith('#') ? '1. ' : '- ';
      widths.length = level;
      const indent = ' '.repeat(widths.reduce((sum, width) => sum + (width ?? 2), 0));
      widths[level] = marker.length;
      const item = inline(match[2].replace(/^([☐☑])\s*/, '\u0001$1'))
        .replace('\u0001☐', '[ ] ')
        .replace('\u0001☑', '[x] ');
      out.push({ kind: 'list', text: indent + marker + item });
    } else if (source.startsWith('|')) {
      const rows = [source];
      while (lines[i + 1]?.trim().startsWith('|')) rows.push(lines[++i].trim());
      out.push({ kind: 'table', text: table(rows) });
    } else {
      // Plain words in Jira must not start a Markdown list, heading or underline.
      const text = inline(source).replace(/^(#|\+|=|-)|^(\d+)([.)])/, (m, sign, n, dot) =>
        sign ? '\\' + sign : `${n}\\${dot}`
      );
      out.push({ kind: 'text', text });
    }
  }
  return out;
}

/** Jira shows every line break, and each block stands apart. */
function join(list) {
  let out = '';
  list.forEach((piece, i) => {
    if (piece.kind === 'blank') return;
    const before = list[i - 1];
    if (out) {
      if (before.kind === 'text' && piece.kind === 'text') out += '  \n';
      else out += before.kind === 'list' && piece.kind === 'list' ? '\n' : '\n\n';
    }
    out += piece.text;
  });
  return out;
}

function toMarkdown(text) {
  const blocks = [];
  const safe = text
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000\u0001]/g, '')
    // Code first: nothing inside it is markup. It may open and close on one line.
    .replace(
      /(?<!\\)\{(code|noformat)(?::([^}\n]*))?\}\n?([\s\S]*?)\n?(?<!\\)\{\1\}/g,
      (_, macro, params, body) => {
        const lang = /^[\w#+-]*(?=$|\|)/.exec(params ?? '')?.[0] ?? '';
        const code = body.replaceAll(`\\{${macro}}`, `{${macro}}`);
        const longest = Math.max(2, ...(code.match(/`+/g) ?? []).map((run) => run.length));
        const fence = '`'.repeat(longest + 1);
        return `\n\u0000${blocks.push(`${fence}${lang}\n${code}\n${fence}`) - 1}\u0000\n`;
      }
    )
    .replace(/(?<![\\{])\{(quote|panel)(:[^}\n]*)?\}/g, '\n$&\n');
  return join(pieces(safe.split('\n'))).replace(/^((?:> )*)\u0000(\d+)\u0000/gm, (_, quote, i) =>
    blocks[i].replace(/^/gm, quote)
  );
}

/** @returns {object} the extension that reads Jira wiki markup */
export const jiraInput = () => ({ name: 'jiraInput', reads: true, preParse: toMarkdown });
