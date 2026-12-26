/**
 * GitHub-style footnotes: `text[^1]` and `[^1]: the note`. The parser collects the labels first,
 * then numbers the references in reading order and moves every note into one `footnotes` node at
 * the end of the document. GitHub output writes them back; other formats use expandFootnotes().
 */
export const FOOTNOTE_DEF = /^ {0,3}\[\^([^\]\s]+)\]:[ \t]*(.*)$/;

const ANY_DEF = /^\s*(?:>\s*)*\[\^([^\]\s]+)\]:/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** Every label that has a note, outside code fences. */
export function collectFootnoteLabels(lines) {
  const labels = new Set();
  let fence = null;
  for (const line of lines) {
    const mark = FENCE.exec(line)?.[1];
    if (mark && (!fence || mark.startsWith(fence))) fence = fence ? null : mark;
    else if (!fence && ANY_DEF.test(line)) labels.add(ANY_DEF.exec(line)[1].toLowerCase());
  }
  return labels;
}

/** The lines of one note starting at `start`: indented lines, and lazy ones right after it. */
export function readFootnote(lines, start, stops) {
  const body = [FOOTNOTE_DEF.exec(lines[start])[2]];
  let i = start + 1;
  let blank = false;
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) blank = true;
    else if (/^ {4}/.test(line)) blank = false;
    else if (blank || FOOTNOTE_DEF.test(line) || stops(line)) break;
    body.push(line.replace(/^ {1,4}/, ''));
  }
  // Blank lines after the note belong to the document, not to it.
  while (i > start + 1 && !lines[i - 1].trim()) {
    i--;
    body.pop();
  }
  return { body, next: i };
}

/** Number the references and gather the notes at the end. Changes and returns `doc`. */
export function arrangeFootnotes(doc) {
  const notes = new Map();
  const extract = (value) => {
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) {
        if (value[i]?.t !== 'fndef') extract(value[i]);
        else {
          const [note] = value.splice(i--, 1);
          if (!notes.has(note.id)) notes.set(note.id, note);
          extract(note.c);
        }
      }
    } else if (value && typeof value === 'object') Object.values(value).forEach(extract);
  };
  extract(doc.c);
  if (!notes.size) return doc;
  let count = 0;
  const number = (value) => {
    if (!value || typeof value !== 'object') return;
    if (value.t === 'fnref') {
      const note = notes.get(value.id);
      if (!note.n) {
        note.n = ++count;
        number(note.c);
      }
      value.n = note.n;
    } else Object.values(value).forEach(number);
  };
  number(doc.c);
  const list = [...notes.values()].sort((a, b) => (a.n ?? Infinity) - (b.n ?? Infinity));
  doc.c.push({ t: 'footnotes', c: list, line: list[0].line });
  return doc;
}

/**
 * For formats without footnotes: references become "[1]" and the notes a numbered list under a
 * divider. Notes nothing refers to are left out, as on GitHub.
 * @param {object[]} blocks
 * @param {(n: number) => object} [mark] the inline node that stands for a reference
 */
export function expandFootnotes(blocks, mark = (n) => ({ t: 'text', v: `[${n}]` })) {
  const walk = (value) => {
    if (Array.isArray(value))
      return value.flatMap((item) => {
        if (item?.t !== 'footnotes') return [walk(item)];
        const used = item.c.filter((note) => note.n);
        if (!used.length) return [];
        const items = used.map((note) => ({ task: null, c: walk(note.c) }));
        return [
          { t: 'hr', m: '---' },
          { t: 'list', ordered: true, start: 1, loose: false, c: items },
        ];
      });
    if (!value || typeof value !== 'object') return value;
    if (value.t === 'fnref') return mark(value.n);
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v)]));
  };
  return walk(blocks);
}
