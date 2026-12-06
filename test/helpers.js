// Shared helpers so each test reads like a one-line example: md('>!hi!<', 'reddit'), slack('**hi**').
import { parse } from '../src/js/parser/block.js';
import { toMd } from '../src/js/compilers/markdown.js';
import { toSlack } from '../src/js/compilers/slack.js';

/** Markdown in -> Markdown out for a dialect ('gfm' | 'reddit' | 'discord' | 'cm'). */
export const md = (src, target, opts = { strict: true }) => toMd(parse(src), target, opts);

/** Markdown in -> Slack mrkdwn out. */
export const slack = (src) => toSlack(parse(src));
