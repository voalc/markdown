// Shared helpers so each test reads like a one-line example: md('>!hi!<', 'reddit').
import { parse } from '../src/js/parser/block.js';
import { toMd } from '../src/js/compilers/markdown.js';

/** Markdown in -> Markdown out for a dialect ('gfm' | 'reddit' | 'cm'). */
export const md = (src, target, opts = { strict: true }) => toMd(parse(src), target, opts);
