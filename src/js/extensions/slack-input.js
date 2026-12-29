/**
 * Read Slack mrkdwn: the text is rewritten as Markdown before parsing, so it can be written out
 * in any format. It works line by line, and code is set aside first so nothing inside it changes.
 *
 * With this on, *one asterisk* means bold, as in Slack.
 */

const ENTITIES = { amp: '&', lt: '<', gt: '>' };
const decode = (text) => text.replace(/&(amp|lt|gt);/g, (_, name) => ENTITIES[name]);

const QUOTE = /^(>|&gt;) ?/;
const LIST = /^\s*(- |\d+\. )/;

/** `<...>`: a link, or a mention of a person, channel or group. Anything else stays as typed. */
function angle(whole, target, label, format) {
  if (/^(https?|mailto|tel):/i.test(target)) {
    const url = decode(target).replace(/[<>\s]/g, encodeURIComponent);
    if (!label || label === target) return `<${url}>`;
    return `[${format(label).replace(/[[\]]/g, '\\$&')}](${/[()]/.test(url) ? `<${url}>` : url})`;
  }
  const mention = /^([@#!])(.+)$/.exec(target);
  if (!mention) return whole;
  const [, sign, id] = mention;
  if (sign !== '!') return sign + (label ?? id).replace(/^[@#]/, '');
  // <!here>, <!subteam^S1|@team>, <!date^...|fallback text>
  return label ?? (id.includes('^') ? '' : '@' + id);
}

/** One line of text outside code blocks. */
function inline(line) {
  const kept = [];
  const keep = (text) => `\u0000${kept.push(text) - 1}\u0000`;
  const format = (text) =>
    text
      .replace(
        /(?<![\p{L}\p{N}*\\])\*(?=[^\s*])([^\n]*?[^\s*\\])\*(?![\p{L}\p{N}*])/gu,
        '\u0001$1\u0001'
      )
      .replace(
        /(?<![\p{L}\p{N}~\\])~(?=[^\s~])([^\n]*?[^\s~\\])~(?![\p{L}\p{N}~])/gu,
        '\u0002$1\u0002'
      )
      // A sign left over is one Slack shows as typed.
      .replace(/(?<!\\)[*~]/g, '\\$&')
      .replaceAll('\u0001', '**')
      .replaceAll('\u0002', '~~');

  const safe = line
    .replace(/`[^`]+`/g, (code) => keep(decode(code)))
    .replace(/<([^<>|]+)(?:\|([^<>]*))?>/g, (whole, target, label) =>
      keep(angle(whole, target, label, format))
    )
    .replace(/https?:\/\/[^\s<>\u0000]+[^\s<>\u0000*~_.,;:!?)]/g, keep);

  // Placeholders can hold others (code in a link label), so restore until none are left.
  let out = format(safe);
  while (out.includes('\u0000')) out = out.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[i]);
  return out;
}

function textLine(line) {
  if (!line.trim()) return { kind: 'blank', text: '' };
  if (/^\s*─{3,}\s*$/.test(line)) return { kind: 'rule', text: '---' };
  const text = inline(line)
    .replace(/^(\s*)[•◦▪] +/, '$1- ')
    .replace(/^(\s*- )([☐☑]) /, (_, marker, box) => `${marker}[${box === '☑' ? 'x' : ' '}] `)
    // Slack has no headings or rulers, so these stay as words.
    .replace(/^(\s*)(#{1,6}(\s|$)|(-{3,}|\*{3,}|_{3,})\s*$)/, '$1\\$2');
  return { kind: LIST.test(text) ? 'list' : 'text', text };
}

/** Lines -> `{kind, text}` pieces of Markdown. */
function pieces(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (/^(>>>|&gt;&gt;&gt;)/.test(lines[i])) {
      // Everything from here on is quoted.
      const rest = [lines[i].replace(/^(>>>|&gt;&gt;&gt;) ?/, ''), ...lines.slice(i + 1)];
      out.push(quote(rest));
      break;
    }
    if (QUOTE.test(lines[i])) {
      const quoted = [];
      for (; i < lines.length && QUOTE.test(lines[i]); i++)
        quoted.push(lines[i].replace(QUOTE, ''));
      i--;
      out.push(quote(quoted));
      continue;
    }
    const open = lines[i].indexOf('```');
    const rest = open < 0 ? '' : [lines[i].slice(open + 3), ...lines.slice(i + 1)].join('\n');
    const close = rest.indexOf('```');
    if (open < 0 || close < 0) {
      out.push(textLine(lines[i]));
      continue;
    }
    if (lines[i].slice(0, open).trim()) out.push(textLine(lines[i].slice(0, open)));
    const body = decode(rest.slice(0, close).replace(/^\n|\n$/g, ''));
    out.push({ kind: 'code', text: '```\n' + body + '\n```' });
    i += rest.slice(0, close).split('\n').length - 1;
    const after = rest.slice(close + 3).split('\n')[0];
    // Text after the closing fence is read as a line of its own.
    if (after.trim()) lines.splice(i + 1, 0, after);
    else if (rest.slice(0, close).includes('\n')) continue;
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

/** Slack shows every line break; Markdown needs to be told. */
function join(list) {
  return list
    .map((piece, i) => {
      const next = list[i + 1];
      if (!next || piece.kind === 'blank' || next.kind === 'blank') return piece.text;
      if (piece.kind === 'text' && next.kind === 'text') return piece.text + '  ';
      // A blank line stops a quote or list from taking in the line after it, and keeps the
      // "---" of a divider from turning the line before it into a heading.
      const ends =
        (piece.kind === 'quote' && next.kind !== 'quote') ||
        (piece.kind === 'list' && next.kind === 'text') ||
        next.kind === 'rule';
      return ends ? piece.text + '\n' : piece.text;
    })
    .join('\n');
}

/** @returns {object} the extension that reads Slack mrkdwn */
export const slackInput = () => ({
  name: 'slackInput',
  reads: true,
  preParse: (text) =>
    join(
      pieces(
        text
          .replace(/\r\n?/g, '\n')
          .replace(/[\u0000-\u0002]/g, '')
          .split('\n')
      )
    ),
});
