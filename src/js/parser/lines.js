/**
 * Line-level tests shared by the block parser and the list parser: "does this line start a fence,
 * a heading, a quote, a list item, an HTML block...?" Kept apart so block.js and list.js can both
 * use them without importing each other.
 */

import { decodeEntity } from '../utils/entities.js';

import { htmlBlockKind, DETAILS_START } from './html-block.js';

export const CODE_FENCE = /^( {0,3})(`{3,}|~{3,})\s*([^`\s]*)[^`]*$/;
export const LIST_ITEM = /^( {0,3})([-*+]|\d{1,9}[.)])( +|$)/;
export const HORIZONTAL_RULE = /^ {0,3}([-*_])(?: *\1){2,} *$/;
export const HEADING = /^ {0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+)?\s*$/;
// "Title\n=====" (level 1) or "Title\n-----" (level 2): the underline turns the paragraph above it into a heading.
export const SETEXT_UNDERLINE = /^ {0,3}(=+|-+) *$/;
export const TABLE_DELIMITER_ROW = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
// ">!" starts a Reddit spoiler, not a quote.
export const QUOTE_LINE = /^ {0,3}>(?!!)/;
export const INDENTED_CODE_LINE = /^( {4}|\t)/;
// "[label]: url "title"" defines a reference link; it is not a paragraph.
export const DEFINITION =
  /^ {0,3}\[((?:[^\]\\]|\\.)+)\]:[ \t]*(<[^>]*>|\S+)(?:[ \t]+("[^"]*"|'[^']*'|\([^)]*\)))?[ \t]*$/;

export const isBlank = (line) => !line.trim();
export const indentWidth = (line) => /^ */.exec(line)[0].length;

/** The marker of a list item match: the bullet itself, or "." / ")" for a numbered list. */
export const markerOf = (match) => (/\d/.test(match[2][0]) ? match[2].slice(-1) : match[2]);

/** True if `line` starts a list item. A numbered list may only interrupt a paragraph if it starts at 1. */
export function isListItemStart(line) {
  const match = LIST_ITEM.exec(line);
  if (!match) return false;
  const marker = match[2];
  const hasContent = line.trim().length > marker.length;
  const isOrdered = /\d/.test(marker[0]);
  return hasContent && (!isOrdered || parseInt(marker, 10) === 1);
}

/** True if `line` begins some block other than a paragraph, so a running paragraph must stop. */
export const interruptsParagraph = (line) =>
  CODE_FENCE.test(line) ||
  HEADING.test(line) ||
  HORIZONTAL_RULE.test(line) ||
  QUOTE_LINE.test(line) ||
  DETAILS_START.test(line) ||
  htmlBlockKind(line, true) > 0 ||
  isListItemStart(line);

/** Reference labels match ignoring case and runs of whitespace. */
export const normalizeLabel = (label) => label.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Every reference definition in the text, by normalized label: `[docs]: https://x "Title"`.
 * Fenced code is skipped, so an example inside a code block does not define a link.
 * @param {string[]} lines
 * @returns {Map<string, {url: string, title?: string}>}
 */
export function collectDefinitions(lines) {
  const defs = new Map();
  let fence = null;
  for (const line of lines) {
    const opening = CODE_FENCE.exec(line);
    if (fence) {
      if (new RegExp('^ {0,3}' + fence.char + '{' + fence.length + ',}\\s*$').test(line))
        fence = null;
      continue;
    }
    if (opening) {
      fence = { char: opening[2][0], length: opening[2].length };
      continue;
    }
    const match = DEFINITION.exec(line);
    if (match && match[1][0] !== '^' && !defs.has(normalizeLabel(match[1]))) {
      defs.set(normalizeLabel(match[1]), definitionFields(match));
    }
  }
  return defs;
}

/** A link address as written, without `<>`, backslash escapes or entities. */
export const readUrl = (written) =>
  written
    .replace(/^<|>$/g, '')
    // One pass, so that an escaped `\\&amp;` stays the six characters.
    .replace(
      /\\([!-\/:-@\[-`{-~])|&(?:#\d+|#[xX][0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]*);/g,
      (found, escaped) => escaped ?? decodeEntity(found)
    );

/** `{url, title}` from a DEFINITION match. */
export function definitionFields(match) {
  const url = readUrl(match[2]);
  const title = match[3] ? match[3].slice(1, -1) : undefined;
  return { url, title };
}
