import type { parse as Parse } from '../index.js';
export { ConversionError } from '../index.js';
export declare const parse: (
  markdown: string,
  options?: { maxLength?: number }
) => ReturnType<typeof Parse>;
