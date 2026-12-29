/**
 * Read Discord messages: the parts that differ from Markdown are rewritten before parsing. Most of
 * Discord's syntax is Markdown already (spoilers included). Code is left exactly as written.
 *
 * With this on, __two underscores__ mean underline, as in Discord.
 */

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const BLOCK = /^\s*([-*+] |\d+[.)] |#{1,6} |<sub>)/;

/** `<t:seconds:style>` as a date everyone reads the same way. */
function time(whole, seconds) {
  const date = new Date(Number(seconds) * 1000);
  return Number.isNaN(date.getTime())
    ? whole
    : date.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

/** One line of text outside code blocks. Discord sends ids, not names, so mentions lose theirs. */
function inline(line) {
  const kept = [];
  const safe = line.replace(/(`+)[\s\S]*?\1|<?https?:\/\/[^\s<>]+>?/g, (found) => {
    return `\u0000${kept.push(found) - 1}\u0000`;
  });
  return safe
    .replace(/<@&\d+>/g, '@role')
    .replace(/<@!?\d+>/g, '@user')
    .replace(/<#\d+>/g, '#channel')
    .replace(/<a?:(\w+):\d+>/g, '\\:$1:') // escaped: not the standard emoji of that name
    .replace(/<t:(-?\d+)(?::[tTdDfFR])?>/g, time)
    .replace(/(?<![\\_])__(?=\S)([^\n]*?[^\s\\])__(?!_)/g, '<u>$1</u>')
    .replace(/\u0000(\d+)\u0000/g, (_, i) => kept[i]);
}

function textLine(line) {
  if (!line.trim()) return { kind: 'blank', text: '' };
  const small = /^-# +(.*)$/.exec(line);
  if (small) return { kind: 'block', text: `<sub>${inline(small[1])}</sub>` };
  // Discord has no rulers or underlined headings, and `>` needs a space to quote.
  const text = inline(line).replace(/^( {0,3})(>|-{3,}\s*$|=+\s*$|\*{3,}\s*$|_{3,}\s*$)/, '$1\\$2');
  return { kind: BLOCK.test(text) ? 'block' : 'text', text };
}

/** Lines -> `{kind, text}` pieces of Markdown. */
function pieces(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const fence = FENCE.exec(lines[i])?.[1];
    // ```one line``` is inline code, not the start of a block.
    if (fence && !(fence[0] === '`' && lines[i].trim().slice(fence.length).includes('`'))) {
      const closes = new RegExp(`^ {0,3}${fence[0]}{${fence.length},}\\s*$`);
      let end = i + 1;
      while (end < lines.length && !closes.test(lines[end])) end++;
      out.push({ kind: 'code', text: lines.slice(i, end + 1).join('\n') });
      i = end;
      continue;
    }
    if (/^>>> /.test(lines[i])) {
      // Everything from here on is quoted.
      out.push(quote([lines[i].slice(4), ...lines.slice(i + 1)]));
      break;
    }
    if (/^> /.test(lines[i])) {
      const quoted = [];
      for (; i < lines.length && /^> /.test(lines[i]); i++) quoted.push(lines[i].slice(2));
      i--;
      out.push(quote(quoted));
      continue;
    }
    out.push(textLine(lines[i]));
  }
  return out;
}

const quote = (lines) => ({
  kind: 'quote',
  text: join(pieces(lines))
    .split('\n')
    .map((line) => (line ? '> ' + line : '>'))
    .join('\n'),
});

/** Discord shows every line break; Markdown needs to be told. */
function join(list) {
  return list
    .map((piece, i) => {
      const next = list[i + 1];
      if (!next || piece.kind === 'blank' || next.kind === 'blank') return piece.text;
      if (piece.kind === 'text' && next.kind === 'text') return piece.text + '  ';
      // A blank line stops a quote, list or small text from taking in the line after it.
      const ends = next.kind === 'text' && piece.kind !== 'code';
      return ends ? piece.text + '\n' : piece.text;
    })
    .join('\n');
}

/** @returns {object} the extension that reads Discord messages */
export const discordInput = () => ({
  name: 'discordInput',
  reads: true,
  preParse: (text) =>
    join(pieces(text.replace(/\r\n?/g, '\n').replaceAll('\u0000', '').split('\n'))),
});
