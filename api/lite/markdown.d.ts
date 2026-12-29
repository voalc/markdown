export { ConversionError } from '../index.js';
export declare function toMarkdown(
  markdown: string,
  flavor?: 'gfm' | 'reddit' | 'discord' | 'cm',
  options?: { strict?: boolean; maxLength?: number }
): string;
