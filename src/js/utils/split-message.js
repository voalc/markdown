/**
 * Cut a converted chat message into parts that each fit and each stand on their own.
 *
 * Cuts go between blocks first, then lines, then words. A code block or a formatted run that has to
 * be cut is closed at the end of one part and opened again in the next. Links and escapes are never
 * cut, so a single link longer than the limit stays whole and its part is over.
 */
import { LIMITS, telegramText } from './message-limits.js';

const FENCE = /^(\s*(?:>\s?)*)(`{3,}|~{3,})/;
const QUOTE = /^\s*(?:>\s?)+/;
// In order: an escape, a link, a Slack link, inline code, a formatted run, an address, space, a word.
const ATOM =
  /\\[\s\S]|\[(?:\\.|[^\]\\])*\]\((?:\\.|[^)\\])*\)|<[^<>\n]+>|`(?:\\.|[^`\\\n])+`|(?<![\p{L}\p{N}\\])(\*\*|__|~~|\|\||\*|_|~)(?=\S)(?:\\.|(?!\1)[^\\\n])*?(?<=\S)\1(?![\p{L}\p{N}])|https?:\/\/\S+|\s+|[^\s\\[<`*_~|h]+|[\s\S]/gu;

/** Lines grouped into blocks: a fenced block is one, blank lines separate the others. */
function blocksOf(text) {
  const blocks = [];
  let lines = [];
  let fence = null;
  const end = () => {
    if (lines.length) blocks.push({ lines, fence: false });
    lines = [];
  };
  for (const line of text.split('\n')) {
    const mark = FENCE.exec(line)?.[2];
    if (fence) {
      fence.lines.push(line);
      if (mark?.startsWith(fence.mark) && line.trim().endsWith(mark)) fence = null;
    } else if (mark) {
      end();
      fence = { lines: [line], fence: true, mark };
      blocks.push(fence);
    } else if (line.trim()) lines.push(line);
    else end();
  }
  end();
  return blocks;
}

/** Join pieces into as few strings of at most `room` as their order allows. */
function pack(pieces, separator, room, size, cut) {
  const out = [];
  let current = null;
  for (const piece of pieces) {
    const joined = current === null ? piece : current + separator + piece;
    if (size(joined) <= room) {
      current = joined;
      continue;
    }
    if (size(piece) <= room) {
      if (current !== null) out.push(current);
      current = piece;
      continue;
    }
    // A short piece, such as a heading, stays with the start of what has to be cut after it.
    const short = current !== null && size(current) <= room / 4;
    const lead = short ? current + separator : '';
    const parts = cut(piece, room - size(lead));
    if (short && size(lead + parts[0]) <= room) parts[0] = lead + parts[0];
    else if (current !== null) out.push(current);
    current = parts.pop();
    out.push(...parts);
  }
  if (current !== null) out.push(current);
  return out;
}

/** Spaces, and words: whatever touches without a space between stays together. */
function wordsOf(line) {
  const words = [];
  for (const atom of line.match(ATOM) ?? []) {
    const last = words.at(-1);
    if (last && /\S/.test(atom) && /\S$/.test(last)) words[words.length - 1] += atom;
    else words.push(atom);
  }
  return words;
}

function cutter(size) {
  /** A word too long for any part is cut between characters; a link or an escape never is. */
  const cutAtom = (atom, room) => {
    const atoms = atom.match(ATOM);
    if (atoms.length > 1) return pack(atoms, '', room, size, cutAtom);
    const run = /^(\*\*|__|~~|\|\||\*|_|~|`)([\s\S]+)\1$/.exec(atom);
    if (run) {
      const [, mark, inner] = run;
      return cutLine(inner, room - size(mark + mark)).map((part) => mark + part.trim() + mark);
    }
    if (/^(\[|<|https?:)/.test(atom)) return [atom];
    const parts = [''];
    for (const character of atom) {
      if (parts.at(-1) && size(parts.at(-1) + character) > room) parts.push('');
      parts[parts.length - 1] += character;
    }
    return parts;
  };

  /** Between words. A quoted line stays quoted in every part. */
  const cutLine = (line, room) => {
    const prefix = QUOTE.exec(line)?.[0] ?? '';
    const words = wordsOf(line.slice(prefix.length));
    return pack(words, '', room - size(prefix), size, cutAtom)
      .map((part) => prefix + part.trim())
      .filter((part) => part !== prefix);
  };

  const cutBlock = ({ lines, fence }, room) => {
    if (!fence) return pack(lines, '\n', room, size, cutLine);
    const open = lines[0];
    const close = lines.at(-1);
    const inside = room - size(`${open}\n\n${close}`);
    // Code is cut between lines, and inside a line only when the line alone is too long.
    const cutCode = (line, width) => {
      const parts = [''];
      for (const atom of line.match(/\\[\s\S]|[\s\S]/gu)) {
        if (parts.at(-1) && size('```\n' + parts.at(-1) + atom + '\n```') > width) parts.push('');
        parts[parts.length - 1] += atom;
      }
      return parts;
    };
    const measureCode = (code) => size(`${open}\n${code}\n${close}`) - size(`${open}\n\n${close}`);
    return pack(lines.slice(1, -1), '\n', inside, measureCode, cutCode).map(
      (code) => `${open}\n${code}\n${close}`
    );
  };
  return cutBlock;
}

/**
 * @param {string} output a converted message
 * @param {string} format the output format it is in: discord, slack or telegram
 * @param {{limit?: number, number?: boolean}} [options] limit: characters per part (default: the
 *   platform's, and for Slack the recommended one); number: start each part with "(1/3)"
 * @returns {string[]|null} null for a format without a limit
 */
export function splitMessage(output, format, options = {}) {
  if (!Object.hasOwn(LIMITS, format)) return null;
  const { max, advised } = LIMITS[format];
  const limit = options.limit ?? advised ?? max;
  if (!(limit >= 50)) throw new RangeError('limit must be at least 50');
  const telegram = format === 'telegram';
  const size = telegram ? (text) => telegramText(text).length : (text) => text.length;
  const cutBlock = cutter(size);
  const text = output.trimEnd();
  if (!text) return [];
  const split = (room) => {
    const blocks = blocksOf(text).map((block) => ({ ...block, text: block.lines.join('\n') }));
    const byText = new Map(blocks.map((block) => [block.text, block]));
    return pack(
      blocks.map((block) => block.text),
      '\n\n',
      room,
      size,
      (piece, width) => cutBlock(byText.get(piece), width)
    );
  };
  if (size(text) <= limit) return [text];
  if (!options.number) return split(limit);
  // Room for "(99/99)" and its line; a longer count reserves more.
  let digits = 2;
  let parts = split(limit - (2 * digits + 4));
  while (String(parts.length).length > digits) {
    digits = String(parts.length).length;
    parts = split(limit - (2 * digits + 4));
  }
  const label = (i) => `(${i + 1}/${parts.length})`;
  return parts.map(
    (part, i) => `${telegram ? `\\(${i + 1}/${parts.length}\\)` : label(i)}\n${part}`
  );
}
