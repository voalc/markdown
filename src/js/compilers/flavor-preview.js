/**
 * How a converted chat or wiki message looks where it is pasted: compiled text -> HTML.
 *
 * It reads the flavor's own output, not the Markdown, so the preview shows exactly what is copied.
 * It is a close likeness, not the platform's renderer. Every piece of text is escaped.
 */
import { escapeHtml } from './html.js';
import { isUnsafeUrl } from '../utils/safe-url.js';

/** The formats read here. GitHub, Reddit and CommonMark are Markdown, which the app parses. */
export const CHAT_PREVIEWS = ['discord', 'slack', 'whatsapp', 'telegram', 'jira'];

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&#92;': '\\' };
const decode = (text) => text.replace(/&(amp|lt|gt|#92);/g, (entity) => ENTITIES[entity]);
const unescape = (text) => text.replace(/\\([^\p{L}\p{N}\s])/gu, '$1');

function link(url, label) {
  const address = decode(unescape(url));
  if (!/^(https?|mailto):/i.test(address) || isUnsafeUrl(address)) return label;
  return `<a href="${escapeHtml(address)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
}

/** A run between two marks. `word` marks only count at the edges of words, as chat apps do. */
const run = (mark, tag, word = false) => {
  const m = mark.replace(/[*|^+{}]/g, '\\$&');
  const before = word ? '(?<![\\p{L}\\p{N}])' : '';
  const after = word ? '(?![\\p{L}\\p{N}])' : '';
  return {
    source: `${before}${m}(?=\\S)((?:\\\\.|[^\\\\])+?)(?<=\\S)${m}${after}`,
    write: (inner, format) => {
      const open = tag === 'span' ? 'span class="spoiler"' : tag;
      return `<${open}>${inline(inner, format)}</${tag}>`;
    },
  };
};

const code = (source) => ({
  source,
  write: (inner, format) => {
    const text = format === 'slack' ? decode(inner) : unescape(decode(inner));
    return `<code>${escapeHtml(text)}</code>`;
  },
});
const BARE = {
  // Brackets that pair up belong to the address; closing punctuation does not.
  source: '(https?://(?:\\([^\\s()<>]*\\)|[^\\s<>|\\]()])+(?<![.,;:!?]))',
  write: (url) => link(url, escapeHtml(url)),
};
const ESCAPE = { source: '\\\\([^\\p{L}\\p{N}\\s])', write: (c) => escapeHtml(c) };
const MD_LINK = {
  source: '\\[((?:\\\\.|[^\\]\\\\])*)\\]\\(<?((?:\\\\.|[^)\\\\>])*)>?\\)',
  write: (label, format, url) => link(url, inline(label, format)),
};
const SLACK_LINK = {
  source: '<((?:https?|mailto):[^|>]+)(?:\\|([^>]*))?>',
  write: (url, format, label) => link(url, escapeHtml(decode(label ?? url))),
};
const JIRA_LINK = {
  source: '\\[(?:((?:\\\\.|[^\\]|\\\\])*)\\|)?((?:https?|mailto):[^\\]|]+)\\]',
  write: (label, format, url) => link(url, label ? inline(label, format) : escapeHtml(url)),
};
const JIRA_IMAGE = { source: '!(https?:[^!\\s]+)!', write: (url) => link(url, escapeHtml(url)) };

const TICK = code('`((?:\\\\.|[^`\\\\])+)`');
const WORDS = [run('*', 'strong', true), run('_', 'em', true)];
const RULES = {
  discord: [
    TICK,
    MD_LINK,
    BARE,
    ESCAPE,
    run('**', 'strong'),
    run('__', 'u'),
    run('~~', 's'),
    run('||', 'span'),
    run('*', 'em'),
    run('_', 'em', true),
  ],
  slack: [TICK, SLACK_LINK, BARE, ...WORDS, run('~', 's', true)],
  whatsapp: [TICK, BARE, ...WORDS, run('~', 's', true)],
  telegram: [TICK, MD_LINK, BARE, ESCAPE, run('||', 'span'), ...WORDS, run('~', 's', true)],
  jira: [
    code('\\{\\{((?:\\\\.|[^\\\\])+?)\\}\\}'),
    JIRA_LINK,
    JIRA_IMAGE,
    BARE,
    // {*}x{*} is the form Jira needs inside a word.
    ...[...'*_-^~'].flatMap((mark, i) => {
      const tag = ['strong', 'em', 's', 'sup', 'sub'][i];
      return [run(`{${mark}}`, tag), run(mark, tag, true)];
    }),
    ESCAPE,
  ],
};
const matchers = {};
const SIGNS = '*_~`';

/** One line of text with its formatting. The earliest match wins, then the order of the rules. */
function inline(text, format) {
  matchers[format] ??= RULES[format].map((rule) => ({
    ...rule,
    regex: new RegExp(rule.source, 'gu'),
  }));
  let out = '';
  let at = 0;
  while (at < text.length) {
    let best = null;
    for (const rule of matchers[format]) {
      rule.regex.lastIndex = at;
      const match = rule.regex.exec(text);
      if (match && (!best || match.index < best.match.index)) best = { rule, match };
    }
    if (!best) break;
    const { rule, match } = best;
    out += escapeHtml(decode(text.slice(at, match.index)));
    out += rule.write(match[1], format, match[2]);
    at = match.index + match[0].length;
  }
  return out + escapeHtml(decode(text.slice(at)));
}

const block = (text, format) => {
  const plain = format === 'slack' ? decode(text) : unescape(decode(text));
  return `<pre><code>${escapeHtml(plain)}</code></pre>`;
};

/** Discord, Slack, WhatsApp and Telegram: every line break shows, so lines are kept as they are. */
function chat(lines, format) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const fence = /^(\s*)(`{3,})/.exec(lines[i]);
    if (fence) {
      const body = [];
      const [, indent, mark] = fence;
      while (++i < lines.length && lines[i].trim() !== mark)
        body.push(lines[i].slice(indent.length));
      out.push(block(body.join('\n'), format));
    } else if (lines[i].startsWith('>')) {
      const quoted = [];
      for (; i < lines.length && lines[i].startsWith('>'); i++)
        quoted.push(lines[i].replace(/^> ?/, ''));
      i--;
      out.push(`<blockquote>${chat(quoted, format)}</blockquote>`);
    } else {
      const heading = format === 'discord' && /^(#{1,3}) (.*)/.exec(lines[i]);
      if (heading) {
        const level = heading[1].length;
        out.push(`<h${level}>${inline(heading[2], format)}</h${level}>`);
      } else out.push(`<div>${inline(lines[i], format) || '<br>'}</div>`);
    }
  }
  return out.join('');
}

// A cell runs to the next bar that is not escaped or inside a link or code.
const CELL = /(\|\|?)((?:\\.|\[[^\]\n]*\]|\{\{.*?\}\}|[^|\\[])*)/g;

function jiraRow(line) {
  const cells = [...line.matchAll(CELL)].slice(0, -1).map(([, bar, text]) => {
    const tag = bar === '||' ? 'th' : 'td';
    return `<${tag}>${inline(text.trim(), 'jira')}</${tag}>`;
  });
  return `<tr>${cells.join('')}</tr>`;
}

function jira(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const raw = /^\{(code|noformat)(?::[^}]*)?\}$/.exec(line);
    const box = /^\{(quote|panel)(?::title=([^}]*))?\}$/.exec(line);
    if (raw || box) {
      const name = (raw ?? box)[1];
      const body = [];
      while (++i < lines.length && lines[i] !== `{${name}}`) body.push(lines[i]);
      if (raw) out.push(`<pre><code>${escapeHtml(body.join('\n'))}</code></pre>`);
      else {
        const title = box[2] ? `<div><strong>${escapeHtml(box[2])}</strong></div>` : '';
        out.push(`<blockquote>${title}${jira(body)}</blockquote>`);
      }
    } else if (line.startsWith('|')) {
      const rows = [];
      for (; i < lines.length && lines[i].startsWith('|'); i++) rows.push(jiraRow(lines[i]));
      i--;
      out.push(`<table>${rows.join('')}</table>`);
    } else {
      const heading = /^h([1-6])\. (.*)/.exec(line);
      const item = /^([*#]+) (.*)/.exec(line);
      if (heading) out.push(`<h${heading[1]}>${inline(heading[2], 'jira')}</h${heading[1]}>`);
      else if (line === '----') out.push('<hr>');
      else if (item) {
        const marker = item[1].endsWith('#') ? '#.' : '•';
        const depth = item[1].length - 1;
        out.push(
          `<div style="padding-left:${depth * 1.5}em">${marker} ${inline(item[2], 'jira')}</div>`
        );
      } else out.push(`<div>${inline(line, 'jira') || '<br>'}</div>`);
    }
  }
  return out.join('');
}

/**
 * @param {string} output a converted message
 * @param {string} format one of CHAT_PREVIEWS
 * @returns {string} HTML
 */
export function chatPreview(output, format) {
  // Signs fenced with zero-width spaces (see compilers/chat.js) format nothing, so they are
  // swapped for stand-ins while the text is read.
  const hidden = output.replace(
    /\u200B([*_~`])\u200B/g,
    (_, sign) => `\u200B${String.fromCharCode(0xe000 + SIGNS.indexOf(sign))}\u200B`
  );
  const lines = hidden.replace(/\n+$/, '').split('\n');
  const html = format === 'jira' ? jira(lines) : chat(lines, format);
  const shown = html.replace(/[\uE000-\uE003]/g, (c) => SIGNS[c.charCodeAt(0) - 0xe000]);
  return `<div class="chat">${shown}</div>`;
}
