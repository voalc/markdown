/** Built in: the "slack-blocks" format, a Block Kit payload. It is only a manifest. */
import { declarativeExtension } from './declarative.js';

const section = { type: 'section', text: { type: 'mrkdwn', text: '{text}' } };

export const SLACK_BLOCKS = {
  format: 1,
  name: 'slack-blocks',
  dialects: [
    {
      name: 'slack-blocks',
      label: 'Slack Block Kit',
      base: 'slack',
      json: {
        root: { blocks: '{items}' },
        heading: { type: 'header', text: { type: 'plain_text', text: '{plain}' } },
        divider: { type: 'divider' },
        image: { type: 'image', image_url: '{url}', alt_text: '{alt}' },
        default: section,
        maxText: 3000,
        maxPlain: 150,
        maxItems: 50,
      },
    },
  ],
};

/** @returns {object} an extension that adds the "slack-blocks" output format */
export const slackBlocks = () => declarativeExtension(SLACK_BLOCKS);
