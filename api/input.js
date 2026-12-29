/** The input checks every entry point of the library shares. */
import { stripByteOrderMark } from '../src/js/utils/file-names.js';
import { ConversionError } from '../src/js/extensions/errors.js';

/** Longest input accepted by default, in characters. Override with the `maxLength` option. */
export const DEFAULT_MAX_LENGTH = 200_000;

/** Run `work`, turning a stack overflow (absurdly deep nesting) into a ConversionError. */
export function guarded(work) {
  try {
    return work();
  } catch (error) {
    if (error instanceof RangeError && /call stack/i.test(error.message)) {
      throw new ConversionError('INPUT_TOO_COMPLEX', 'markdown is nested too deeply to convert');
    }
    throw error;
  }
}

/** Check the input text and return it ready to parse (no byte-order mark). */
export function readInput(markdown, options) {
  if (typeof markdown !== 'string') {
    throw new ConversionError('INVALID_INPUT', 'markdown must be a string');
  }
  const maxLength = options.maxLength ?? DEFAULT_MAX_LENGTH;
  if (!(maxLength > 0)) throw new ConversionError('INVALID_INPUT', 'maxLength must be positive');
  if (markdown.length > maxLength) {
    throw new ConversionError(
      'INPUT_TOO_LARGE',
      `markdown is ${markdown.length} characters; the limit is ${maxLength}`
    );
  }
  return stripByteOrderMark(markdown);
}
