export { ConversionError } from '../index.js';
export declare function toChat(
  markdown: string,
  app: 'discord' | 'slack' | 'whatsapp' | 'telegram' | 'jira',
  options?: { tables?: 'grid' | 'list'; maxLength?: number }
): string;
