/**
 * Inline parser: a string of text -> array of inline nodes (text, strong, link...).
 *
 * How it works: a single left-to-right scan. At each position we try one construct
 * (escape, code span, link, spoiler, superscript, html tag, strikethrough, emphasis, autolink,
 * newline) and fall back to plain text. Spoilers are Reddit's >!x!< or Discord's ||x||. Code spans
 * are tried first and consumed whole, so their contents can never be re-interpreted as spoilers,
 * superscripts or bold - this is the core guarantee of the parser.
 *
 * Every tryXxx helper below takes the text and the current index and returns either
 *   null                       this construct does not start here
 *   { node, next }             an inline node, and the index where scanning continues
 *   { literal, next }          plain text to append (e.g. a lone backtick run), same `next`
 */

import { decodeEntity } from '../utils/entities.js';
import { EMOJI } from '../utils/emoji.js';
import { isUnsafeUrl } from '../utils/safe-url.js';
import { normalizeLabel } from './lines.js';
import { tryHtmlTag } from './inline-html.js';

const ASCII_PUNCTUATION = /[!-\/:-@\[-`{-~]/;
const LINK_DESTINATION = /^\(\s*(<[^>]*>|[^\s()]*(?:\([^\s()]*\)[^\s()]*)*)(?:\s+"([^"]*)")?\s*\)/;
const ENTITY = /^&(#[xX][0-9a-fA-F]+|#\d+|[A-Za-z][A-Za-z0-9]{1,31});/;

/** How many spaces `text` ends with. */
function trailingSpaces(text) {
  let count = 0;
  while (count < text.length && text[text.length - 1 - count] === ' ') count++;
  return count;
}

/** Index of the next run of exactly `length` backticks at or after `from`, or -1. */
function findBacktickRun(text, from, length) {
  const backticks = /`+/g;
  backticks.lastIndex = from;
  let match;
  while ((match = backticks.exec(text))) if (match[0].length === length) return match.index;
  return -1;
}

/** Given a backtick at `i`, return the index of the last character of that code span. */
function skipCodeSpan(text, i) {
  const run = /^`+/.exec(text.slice(i))[0];
  const close = findBacktickRun(text, i + run.length, run.length);
  return close >= 0 ? close + run.length - 1 : i + run.length - 1;
}

/** Index of the `]` that closes the `[` at `start` (brackets nest; code spans and escapes are skipped), or -1. */
function findClosingBracket(text, start) {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (char === '\\') {
      i++;
    } else if (char === '`') {
      i = skipCodeSpan(text, i);
    } else if (char === '[') {
      depth++;
    } else if (char === ']' && --depth === 0) {
      return i;
    }
  }
  return -1;
}

/**
 * Index of the closing emphasis marker ("**", "_", "~~"...) after `from`, or -1.
 * The marker must not follow whitespace, and a longer run of the same character is not a match.
 * @param {boolean} [wordBoundary] for "_": the marker must not be followed by a word character
 */
export function findClosingMarker(text, from, marker, wordBoundary) {
  for (let i = from; i < text.length; i++) {
    const char = text[i];
    if (char === '\\') {
      i++;
      continue;
    }
    if (char === '`') {
      i = skipCodeSpan(text, i);
      continue;
    }
    // A "**" inside *emphasis* belongs to nested strong text, so neither of its stars may close.
    // This is checked before the white space rule, which would only rule out the first one.
    const pair = marker.length === 1 && char === marker && text[i + 1] === marker;
    if (pair && text[i + 2] !== marker) {
      i++;
      continue;
    }
    if (text.startsWith(marker, i) && i > from && !/\s/.test(text[i - 1])) {
      const after = text[i + marker.length];
      if (marker.length === 1 && after === marker[0]) {
        i++; // part of a longer run such as "**": skip both characters
        continue;
      }
      if (marker.length === 2 && after === marker[0]) continue;
      if (wordBoundary && after && /\w/.test(after)) continue;
      return i;
    }
  }
  return -1;
}

/** Backslash escapes: `\*` is a literal *, and a backslash at the end of a line is a hard break. */
function tryEscape(text, i) {
  if (text[i] !== '\\') return null;
  if (text[i + 1] === '\n') return { node: { t: 'br' }, next: i + 2 };
  if (i + 1 < text.length && ASCII_PUNCTUATION.test(text[i + 1])) {
    return { node: { t: 'text', v: text[i + 1], esc: true }, next: i + 2 };
  }
  return null;
}

function tryCodeSpan(text, i) {
  if (text[i] !== '`') return null;
  const run = /^`+/.exec(text.slice(i))[0];
  const close = findBacktickRun(text, i + run.length, run.length);
  if (close < 0) return { literal: run, next: i + run.length }; // no closing run: plain backticks
  let code = text.slice(i + run.length, close).replace(/\n/g, ' ');
  // One space of padding on both sides is not part of the code.
  if (/^ .* $/.test(code) && code.trim()) code = code.slice(1, -1);
  return { node: { t: 'code', v: code }, next: close + run.length };
}

/**
 * A reference link or image: `[text][docs]`, `[text][]` or `[text]`, resolved through the
 * `[docs]: url "title"` definitions. The node keeps how it was written (`ref`, `rk`) so GitHub
 * output writes the same form.
 */
function tryReference(text, label, bracketStart, bracketEnd, isImage, context) {
  if (!context.defs || !context.defs.size) return null;
  let key = label;
  let kind = 'shortcut';
  let next = bracketEnd + 1;
  if (text[next] === '[') {
    const close = text.indexOf(']', next + 1);
    const given = close > 0 ? text.slice(next + 1, close) : null;
    if (given !== null && !given.includes('[')) {
      kind = given === '' ? 'collapsed' : 'full';
      if (kind === 'full') key = given;
      next = close + 1;
    }
  }
  if (!key.trim()) return null;
  const definition = context.defs.get(normalizeLabel(key));
  if (!definition) return null;
  const { url, title } = definition;
  const node = isImage
    ? { t: 'img', alt: label, url, title, ref: key, rk: kind }
    : {
        t: 'link',
        url,
        title,
        ref: key,
        rk: kind,
        c: parseInline(label, { ...context, link: 1 }),
      };
  if (isUnsafeUrl(url, isImage)) node.unsafe = 1;
  return { node, next };
}

function tryLinkOrImage(text, i, context) {
  const isImage = text[i] === '!' && text[i + 1] === '[';
  const isLink = text[i] === '[' && !context.link;
  if (!isImage && !isLink) return null;
  const bracketStart = i + (isImage ? 1 : 0);
  const bracketEnd = findClosingBracket(text, bracketStart);
  if (!(bracketEnd > 0)) return null;
  const label = text.slice(bracketStart + 1, bracketEnd);
  const destination =
    text[bracketEnd + 1] === '(' ? LINK_DESTINATION.exec(text.slice(bracketEnd + 1)) : null;
  if (!destination && !isImage && /^\^[^\s\]]+$/.test(label) && text[bracketEnd + 1] !== '[') {
    const id = label.slice(1).toLowerCase();
    const node = context.notes?.has(id)
      ? { t: 'fnref', id, label: label.slice(1) }
      : { t: 'text', v: `[${label}]` }; // no note: stays as written, not a superscript
    return { node, next: bracketEnd + 1 };
  }
  if (!destination) return tryReference(text, label, bracketStart, bracketEnd, isImage, context);
  const url = destination[1].replace(/^<|>$/g, '');
  const title = destination[2];
  const node = isImage
    ? { t: 'img', alt: label, url, title }
    : { t: 'link', url, title, c: parseInline(label, { ...context, link: 1 }) }; // no links inside links
  // Labelled, not removed: the HTML compiler leaves the address out (see utils/safe-url.js).
  if (isUnsafeUrl(url, isImage)) node.unsafe = 1;
  return { node, next: bracketEnd + 1 + destination[0].length };
}

/** `&amp;`, `&#x20;`... Special characters stay flagged `esc` so they are re-escaped on output. */
function tryEntity(text, i) {
  if (text[i] !== '&') return null;
  const match = ENTITY.exec(text.slice(i));
  if (!match) return null;
  const decoded = decodeEntity(match[0]);
  if (decoded === match[0]) return null; // unknown entity: leave it as text
  const value = decoded.replace(/\u00a0/g, ' ');
  const needsEscape = value.length === 1 && /[\\`*_\[\]<>~^|]/.test(value);
  // `src` is the entity as written, so GitHub output keeps `&copy;` instead of a decoded ©.
  return {
    node: { t: 'text', v: value, esc: needsEscape, src: match[0] },
    next: i + match[0].length,
  };
}

/**
 * Emoji shortcode such as `:heart:` becomes the emoji itself. Plain Unicode works in every
 * output (GitHub, Reddit, CommonMark, plain text), unlike the shortcode, which only some sites
 * understand. A name we do not know stays as the text it was typed as.
 */
function tryEmojiShortcode(text, i) {
  if (text[i] !== ':') return null;
  const match = /^:([a-z0-9_+-]+):/.exec(text.slice(i));
  if (!match || !EMOJI.has(match[1])) return null;
  return { node: { t: 'text', v: EMOJI.get(match[1]) }, next: i + match[0].length };
}

/** Reddit spoiler: >!hidden!< */
function tryRedditSpoiler(text, i, context) {
  if (!(text[i] === '>' && text[i + 1] === '!')) return null;
  const close = text.indexOf('!<', i + 2);
  if (close <= i + 2) return null;
  return {
    node: { t: 'spoiler', c: parseInline(text.slice(i + 2, close), context) },
    next: close + 2,
  };
}

/**
 * Discord spoiler: ||hidden||. Same node as Reddit's, so each output writes its own form. Like
 * strikethrough, it must hug its text: "a || b || c" (an "or" in prose) is not a spoiler.
 */
function tryDiscordSpoiler(text, i, context) {
  if (!(text[i] === '|' && text[i + 1] === '|')) return null;
  if (/[\s|]/.test(text[i + 2] || ' ')) return null;
  const close = findClosingMarker(text, i + 2, '||');
  if (close <= 0) return null;
  return {
    node: { t: 'spoiler', c: parseInline(text.slice(i + 2, close), context) },
    next: close + 2,
  };
}

const trySpoiler = (text, i, context) =>
  tryRedditSpoiler(text, i, context) || tryDiscordSpoiler(text, i, context);

/** Superscript: ^word or ^(several words). */
function trySuperscript(text, i, context) {
  if (text[i] !== '^') return null;
  if (text[i + 1] === '(') {
    let depth = 0;
    let close = i + 1;
    for (; close < text.length; close++) {
      if (text[close] === '(') depth++;
      else if (text[close] === ')' && --depth === 0) break;
    }
    if (close >= text.length) return null;
    return {
      node: { t: 'sup', c: parseInline(text.slice(i + 2, close), context) },
      next: close + 1,
    };
  }
  const word = /^\^([^\s^]+)/.exec(text.slice(i));
  if (!word) return null;
  return { node: { t: 'sup', c: parseInline(word[1], context) }, next: i + word[0].length };
}

const EMAIL_AUTOLINK =
  /^<([A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+)>/;

/** `<https://url>` and `<me@x.org>` autolinks, `<!-- comments -->`, <sup>/<sub> tags, and any other HTML tag. */
function tryAngleBracket(text, i, context) {
  if (text[i] !== '<') return null;
  const rest = text.slice(i);
  const autolink = /^<(https?:\/\/[^\s<>]+)>/.exec(rest);
  if (autolink) {
    const node = { t: 'auto', kind: 'url', url: autolink[1], angle: true };
    return { node, next: i + autolink[0].length };
  }
  const email = EMAIL_AUTOLINK.exec(rest);
  if (email) {
    return {
      node: { t: 'auto', kind: 'email', url: email[1], angle: true },
      next: i + email[0].length,
    };
  }
  if (rest.startsWith('<!--')) {
    const end = text.indexOf('-->', i + 4);
    if (end < 0) return null;
    return { node: { t: 'comment', raw: text.slice(i, end + 3) }, next: end + 3 };
  }

  const bare = /^<(sup|sub)>/i.exec(rest);
  if (bare) {
    const tag = bare[1].toLowerCase();
    const afterOpenTag = i + bare[0].length;
    const close = text.toLowerCase().indexOf('</' + tag + '>', afterOpenTag);
    if (close > 0) {
      const inner = parseInline(text.slice(afterOpenTag, close), context);
      return { node: { t: tag, c: inner }, next: close + tag.length + 3 };
    }
  }
  return tryHtmlTag(text, i, context, parseInline, skipCodeSpan);
}

function tryStrikethrough(text, i, context) {
  if (!(text[i] === '~' && text[i + 1] === '~' && !/\s/.test(text[i + 2] || ' '))) return null;
  const close = findClosingMarker(text, i + 2, '~~');
  if (close <= 0) return null;
  return { node: { t: 'del', c: parseInline(text.slice(i + 2, close), context) }, next: close + 2 };
}

/** *em*, **strong**, ***both*** and the underscore versions. An unmatched run stays literal text. */
function tryEmphasis(text, i, context) {
  const char = text[i];
  if (char !== '*' && char !== '_') return null;
  const run = new RegExp('^\\' + char + '+').exec(text.slice(i))[0];
  const count = Math.min(run.length, 3);
  const before = text[i - 1];
  const opensEmphasis =
    !/\s/.test(text[i + count] || ' ') && !(char === '_' && before && /\w/.test(before));
  if (opensEmphasis) {
    const marker = char.repeat(count);
    const close = findClosingMarker(text, i + count, marker, char === '_');
    if (close > 0) {
      const inner = parseInline(text.slice(i + count, close), context);
      let node;
      // `m` is the marker as written (** or __), so GitHub output keeps the author's choice.
      if (count === 3) node = { t: 'em', m: char, c: [{ t: 'strong', m: char + char, c: inner }] };
      else node = { t: count === 2 ? 'strong' : 'em', m: marker, c: inner };
      return { node, next: close + count };
    }
  }
  return { literal: run, next: i + run.length };
}

/** A bare https://... URL in running text (not inside link text, not glued to a word). */
function tryBareUrl(text, i, context) {
  if (text[i] !== 'h' || context.link) return null;
  if (i > 0 && /\w/.test(text[i - 1])) return null;
  const match = /^https?:\/\/[^\s<>\[\]]+/.exec(text.slice(i));
  if (!match) return null;
  let url = match[0].replace(/[.,;:!?'"*_~]+$/, ''); // sentence punctuation is not part of the URL
  while (url.endsWith(')') && (url.match(/\(/g) || []).length < (url.match(/\)/g) || []).length) {
    url = url.slice(0, -1); // drop ")" that closes a "(" outside the URL
  }
  return { node: { t: 'auto', kind: 'url', url }, next: i + url.length };
}

/** Reddit shorthand: r/subreddit, u/user, /r/subreddit. */
function tryRedditLink(text, i, context) {
  const char = text[i];
  if ((char !== 'r' && char !== 'u' && char !== '/') || context.link) return null;
  if (i > 0 && /[\w\/.:]/.test(text[i - 1])) return null;
  const rest = text.slice(i);
  const match = /^\/?(r|u)\/([A-Za-z0-9_-]{2,21})(?!\w)/.exec(rest);
  if (!match) return null;
  const node = { t: 'auto', kind: match[1], name: match[2], slash: rest[0] === '/' };
  return { node, next: i + match[0].length };
}

/** Constructs in the order they are tried. Code spans come first so their contents stay untouched. */
const CONSTRUCTS = [
  tryEscape,
  tryCodeSpan,
  tryLinkOrImage,
  tryEntity,
  tryEmojiShortcode,
  trySpoiler,
  trySuperscript,
  tryAngleBracket,
  tryStrikethrough,
  tryEmphasis,
  tryBareUrl,
  tryRedditLink,
];

function tryExtensions(text, i, context) {
  const helpers = {
    parseInline: (inner) => parseInline(inner, context),
    findClosingMarker,
  };
  for (const rule of context.ext.inline) {
    const result = rule.match(text, i, helpers);
    if (result) return result;
  }
  return null;
}

/**
 * Parse inline Markdown into inline nodes.
 * @param {string} text
 * @param {{link?: boolean, ext?: {inline: object[]}}} [context] link=true while inside link text (no
 *   nested links/autolinks); ext = rules added by extensions
 */
export function parseInline(text, context) {
  context = context || {};
  const nodes = [];
  // Plain text not yet turned into a text node, kept as small pieces and joined once. Appending to
  // one growing string and then inspecting its end at every newline makes the engine rebuild the
  // whole string each time, which is quadratic on a long paragraph of short lines.
  const pieces = [];
  let trailingSpaceCount = 0; // spaces at the very end of the pieces
  const addText = (piece) => {
    if (!piece) return;
    pieces.push(piece);
    const spaces = trailingSpaces(piece);
    trailingSpaceCount = spaces === piece.length ? trailingSpaceCount + spaces : spaces;
  };
  const dropTrailingSpaces = () => {
    let left = trailingSpaceCount;
    while (left > 0) {
      const last = pieces.pop();
      if (last.length > left) pieces.push(last.slice(0, last.length - left));
      left -= Math.min(left, last.length);
    }
    trailingSpaceCount = 0;
  };
  const flushText = () => {
    if (pieces.length) nodes.push({ t: 'text', v: pieces.join('') });
    pieces.length = 0;
    trailingSpaceCount = 0;
  };

  let i = 0;
  while (i < text.length) {
    let result = null;
    for (let k = 0; k < CONSTRUCTS.length && !result; k++) {
      // Extension rules go after escapes and code spans, so code is never re-interpreted.
      if (k === 2 && context.ext) result = tryExtensions(text, i, context);
      result ||= CONSTRUCTS[k](text, i, context);
    }
    if (result) {
      if (result.literal !== undefined) {
        addText(result.literal);
      } else {
        flushText();
        nodes.push(result.node);
      }
      i = result.next;
    } else if (text[i] === '\n') {
      // Two trailing spaces before a newline make a hard break; otherwise trailing spaces are dropped.
      const spaces = trailingSpaceCount;
      dropTrailingSpaces();
      if (spaces >= 2) {
        flushText();
        nodes.push({ t: 'br' });
      } else {
        addText('\n');
      }
      i++;
    } else {
      addText(text[i]);
      i++;
    }
  }
  flushText();
  return nodes;
}
