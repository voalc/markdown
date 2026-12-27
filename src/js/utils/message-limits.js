/**
 * How long a converted message is against what its platform accepts. Lengths are JavaScript string
 * lengths, so an emoji may count as two: the counter can warn early, never late.
 *
 * Discord: 2,000 per message (more with Nitro). Telegram: 4,096 after the formatting is parsed.
 * Slack: 4,000 recommended for a message's text, cut off past 40,000.
 */

// A code block, inline code, an escaped character, a link, a quote sign or a formatting sign.
const TELEGRAM_MARKUP =
  /```(?:[\w+-]*\n)?([\s\S]*?)\n?```|`((?:\\[\s\S]|[^`\\])*)`|\\([\s\S])|\[((?:\\[\s\S]|[^\]\\])*)\]\((?:\\[\s\S]|[^)\\])*\)|^(?:\*\*)?>|\|\||[*_~]/gm;

/** The text Telegram shows for a MarkdownV2 message. */
export const telegramText = (source) =>
  source.replace(TELEGRAM_MARKUP, (_, block, code, escaped, label) => {
    if (escaped !== undefined) return escaped;
    if (label !== undefined) return telegramText(label);
    return (block ?? code ?? '').replace(/\\([\s\S])/g, '$1');
  });

export const LIMITS = {
  discord: { name: 'Discord', max: 2000 },
  telegram: { name: 'Telegram', max: 4096, measure: telegramText },
  slack: { name: 'Slack', max: 40000, advised: 4000 },
};

const count = (n) => n.toLocaleString('en-US');

/**
 * @param {string} format an output format key
 * @param {string} output the converted text
 * @returns {{text: string, level: 'ok'|'warn'|'over'}|null} null when the format has no limit here
 */
export function lengthStatus(format, output) {
  if (!Object.hasOwn(LIMITS, format)) return null;
  const { name, max, advised, measure } = LIMITS[format];
  const length = (measure ? measure(output.trimEnd()) : output.trimEnd()).length;
  const of = (limit) => `${count(length)} / ${count(limit)} characters`;
  if (length > max) return { level: 'over', text: `Too long for one ${name} message: ${of(max)}` };
  if (advised && length > advised)
    return { level: 'warn', text: `Longer than ${name} recommends: ${of(advised)}` };
  return { level: 'ok', text: of(advised ?? max) };
}
