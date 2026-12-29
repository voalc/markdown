/** `@voalc/markdown-studio/parse`: the parser alone. No extensions, no output formats. */
import { parse as parseText } from '../../src/js/parser/block.js';
import { readInput, guarded } from '../input.js';

export { ConversionError } from '../../src/js/extensions/errors.js';

export function parse(markdown, options = {}) {
  const text = readInput(markdown, options);
  return guarded(() => parseText(text));
}
