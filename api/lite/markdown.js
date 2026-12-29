/** `@voalc/markdown-studio/markdown`: rewrite Markdown for GitHub, Reddit, Discord or CommonMark. */
import { toMd } from '../../src/js/compilers/markdown.js';
import { guarded } from '../input.js';
import { parse, ConversionError } from './parse.js';

export { ConversionError };

export function toMarkdown(markdown, flavor = 'gfm', options = {}) {
  if (!['gfm', 'reddit', 'discord', 'cm'].includes(flavor)) {
    throw new ConversionError(
      'UNKNOWN_FORMAT',
      `unknown format "${flavor}" (use gfm, reddit, discord, cm)`
    );
  }
  const ast = parse(markdown, options);
  return guarded(() => toMd(ast, flavor, options));
}
