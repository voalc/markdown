/**
 * Keeps the author's Markdown through rich-text editing. Rewriting the whole document from the
 * editor's HTML would change every marker and lose what the editor never shows, so instead:
 *   - the source is cut into segments, each drawn as its own group of editor nodes
 *   - a group that still looks the same gives back its source lines exactly
 *   - an edited group is converted, and only the difference is merged into its source lines
 * Pure: the editor passes in the HTML strings and the HTML -> Markdown converter.
 */

import { parse } from '../parser/block.js';
import { blocksToHtml } from '../compilers/html.js';
import { VOID_TAGS } from '../parser/html.js';
import { matchPairs, merge3 } from '../utils/diff.js';

const OPTIONS = { nomm: 1, editor: true, userContent: true };

/** HTML tags still open after these nodes, given those open before. */
function openAfter(nodes, open) {
  for (const node of nodes || []) {
    if (node.t !== 'el') continue;
    if (node.close) {
      const index = open.lastIndexOf(node.n);
      if (index >= 0) open.length = index;
      continue;
    }
    if (!node.v && !VOID_TAGS.has(node.n) && node.x === undefined && !node.unsafe)
      open.push(node.n);
    openAfter(node.c, open);
  }
  return open;
}

/**
 * Cut Markdown into pieces that can each be drawn on their own. A `<div>` opened in one block and
 * closed in a later one keeps everything between in the same piece.
 * @param {string} markdown
 * @returns {{lead: string, tail: string, segments: {source: string, gap: string, html: string}[]}}
 */
export function splitSource(markdown) {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const groups = [];
  let open = [];
  for (const block of parse(markdown).c) {
    if (open.length) groups.at(-1).push(block);
    else groups.push([block]);
    if (block.t === 'htmlblock') open = openAfter(block.c, open);
  }
  const text = (from, to) => lines.slice(from, to).join('\n');
  const first = groups.length ? groups[0][0].line : lines.length;
  let tail = '';
  const segments = groups.map((blocks, index) => {
    const next = groups[index + 1];
    const chunk = text(blocks[0].line, next ? next[0].line : lines.length);
    const source = chunk.replace(/(\n[ \t]*)+$/, '');
    const rest = chunk.slice(source.length);
    if (!next) tail = rest;
    return { source, gap: next ? rest + '\n' : '', html: blocksToHtml(blocks, OPTIONS) };
  });
  return { lead: first ? text(0, first) + (groups.length ? '\n' : '') : '', tail, segments };
}

const isHidden = (item) => item.startsWith('<template');

/** How Markdown looks in the editor, ignoring spacing: two texts with the same look are equal. */
const look = (markdown, definitions) =>
  blocksToHtml(parse(`${markdown}\n\n${definitions}`), OPTIONS)
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><');

/** The source with the edit merged in, or the converter's text if merging would change the look. */
function mergeEdit(source, base, edited, definitions) {
  if (!source) return edited;
  if (base === edited) return source;
  // A new list item must use the list's own bullet, or it would start a second list.
  const bullet = /^\s*([*+]) /.exec(source);
  const spell = (text) => (bullet ? text.replace(/^(\s*)- /gm, `$1${bullet[1]} `) : text);
  const merged = merge3(source, spell(base), spell(edited));
  return look(merged, definitions) === look(edited, definitions) ? merged : edited;
}

/** Put back hidden pieces (comments, link definitions, scripts) that a selection deleted. */
function restoreHidden(groups, items) {
  if (!items.some((item) => !isHidden(item.html) && item.html !== '<p><br></p>')) return items;
  const out = [...items];
  const indexOf = (html) => out.findIndex((item) => item.html === html);
  groups.forEach((group, g) => {
    if (!group.length || !group.every(isHidden) || group.every((html) => indexOf(html) >= 0))
      return;
    const after = groups.slice(g + 1).flat();
    const at = after.map(indexOf).find((index) => index >= 0);
    out.splice(at ?? out.length, 0, ...group.map((html) => ({ lead: '', html })));
  });
  return out;
}

/**
 * The Markdown for the editor's current content.
 * @param {ReturnType<typeof splitSource>} split the source the editor was drawn from
 * @param {string[][]} groups per segment, the HTML of the editor nodes it was drawn as
 * @param {{lead: string, html: string}[]} current the editor's nodes now (lead = space before)
 * @param {(html: string) => string} toMarkdown
 */
export function rebuildSource(split, groups, current, toMarkdown) {
  const { segments } = split;
  const items = restoreHidden(groups, current);
  const flat = groups.flat();
  const found = new Map(
    matchPairs(
      flat,
      items.map((item) => item.html)
    )
  );
  // Segments whose nodes are all still there, side by side.
  const kept = [];
  let position = 0;
  groups.forEach((group, segment) => {
    const at = found.get(position);
    if (group.length && group.every((_, k) => found.get(position + k) === at + k))
      kept.push({ segment, from: at, to: at + group.length });
    position += group.length;
  });
  kept.push({ segment: segments.length, from: items.length, to: items.length });

  const definitions = segments
    .flatMap((s) => s.source.split('\n').filter((line) => /^ {0,3}\[[^\]]+\]:/.test(line)))
    .join('\n');
  const pieces = []; // {text, first, last}: which segments the text stands for
  let segment = 0;
  let item = 0;
  for (const match of kept) {
    const originals = segments.slice(segment, match.segment);
    const edited = items
      .slice(item, match.from)
      .map((node) => node.lead + node.html)
      .join('');
    if (edited) {
      const source = originals.map((s, k) => s.source + (originals[k + 1] ? s.gap : '')).join('');
      const base = source ? toMarkdown(groups.slice(segment, match.segment).flat().join('\n')) : '';
      const text = mergeEdit(source, base, toMarkdown(edited), definitions);
      if (text) pieces.push({ text, first: segment, last: match.segment - 1 });
    }
    if (match.segment < segments.length)
      pieces.push({
        text: segments[match.segment].source,
        first: match.segment,
        last: match.segment,
      });
    segment = match.segment + 1;
    item = match.to;
  }

  let out = '';
  pieces.forEach((piece, index) => {
    if (index) {
      const previous = pieces[index - 1];
      let gap = piece.first === previous.last + 1 ? segments[previous.last]?.gap : '';
      gap ||= '\n\n';
      // One newline is only safe when the neighbours still read as separate blocks.
      if (
        gap === '\n' &&
        look(previous.text + gap + piece.text, definitions) !==
          look(`${previous.text}\n\n${piece.text}`, definitions)
      )
        gap = '\n\n';
      out += gap;
    }
    out += piece.text;
  });
  return out ? split.lead + out + split.tail : '';
}
