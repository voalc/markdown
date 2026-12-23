/**
 * The website's parser with whichever extensions are switched on. Preview, Output, Copy and
 * Export all go through here so they agree. The rich text editor deliberately does not: it
 * parses with the core syntax, so extension syntax stays as typed and cannot be lost in editing.
 */
import { parse } from '../parser/block.js';
import { compileExtensions, parseWith, lower } from '../extensions/host.js';

let host = compileExtensions([]);

/** Replace the active extensions. The website never passes one that allows unsafe HTML. */
export function setExtensions(extensions) {
  host = compileExtensions(extensions);
}

/** Parse the text; a failing extension is ignored rather than breaking the editor. */
export function parseDocument(text) {
  try {
    return parseWith(host, text, parse);
  } catch {
    return parse(text);
  }
}

/** The tree ready to be written as `target` (gfm, html, slack...). */
export const lowered = (ast, target) => lower(host, ast, target);

/** The output formats the switched-on extensions add. */
export const dialects = () => [...host.dialects.values()];

/** What the compatibility strip should say about extension syntax. */
export const extensionNotes = () => host.notes;
