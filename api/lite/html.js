/** `@voalc/markdown-studio/html`: Markdown to a safe HTML fragment, and nothing else. */
import { blocksToHtml } from '../../src/js/compilers/html.js';
import { guarded } from '../input.js';
import { parse } from './parse.js';

export { ConversionError } from './parse.js';

export function toHtml(markdown, options = {}) {
  const ast = parse(markdown, options);
  return guarded(() => blocksToHtml(ast, { nomm: 1 }));
}
