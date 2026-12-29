/** `@voalc/markdown-studio/chat`: Markdown to the message formats of chat apps and Jira. */
import { toMd } from '../../src/js/compilers/markdown.js';
import { toSlack } from '../../src/js/compilers/slack.js';
import { toWhatsApp } from '../../src/js/compilers/whatsapp.js';
import { toTelegram } from '../../src/js/compilers/telegram.js';
import { toJira } from '../../src/js/compilers/jira.js';
import { guarded } from '../input.js';
import { parse, ConversionError } from './parse.js';

export { ConversionError };

const WRITERS = {
  discord: (ast, options) => toMd(ast, 'discord', options),
  slack: toSlack,
  whatsapp: toWhatsApp,
  telegram: toTelegram,
  jira: toJira,
};

export function toChat(markdown, app, options = {}) {
  if (!Object.hasOwn(WRITERS, app)) {
    const valid = Object.keys(WRITERS).join(', ');
    throw new ConversionError('UNKNOWN_FORMAT', `unknown format "${app}" (use ${valid})`);
  }
  if (options.tables !== undefined && !['grid', 'list'].includes(options.tables)) {
    throw new ConversionError('INVALID_INPUT', 'tables must be "grid" or "list"');
  }
  const ast = parse(markdown, options);
  return guarded(() => WRITERS[app](ast, options));
}
