/**
 * `==highlighted==` text, as written in Obsidian, Typora and many note tools. GitHub output keeps
 * the source form, HTML output draws <mark>, and chat formats keep the words.
 */

function match(text, i, { parseInline, findClosingMarker }) {
  if (!text.startsWith('==', i) || /[\s=]/.test(text[i + 2] || ' ') || text[i - 1] === '=')
    return null;
  const close = findClosingMarker(text, i + 2, '==');
  if (close <= 0) return null;
  return {
    node: { t: 'highlight', c: parseInline(text.slice(i + 2, close)) },
    next: close + 2,
  };
}

const words = (node, { children }) => children();
const lost = (fallback) => ({ level: 'lost', fallback });

/** @returns {object} the highlight extension */
export const highlight = () => ({
  name: 'highlight',
  inline: [{ match }],
  render: {
    highlight: {
      html: (node, { children }) => `<mark>${children()}</mark>`,
      gfm: (node, { children }) => `==${children()}==`,
      reddit: words,
      discord: words,
      slack: words,
      jira: words,
      cm: words,
      txt: words,
    },
  },
  notes: [
    {
      type: 'highlight',
      label: 'Highlighted text',
      fallbacks: {
        gfm: lost('shown with its == signs'),
        reddit: lost('plain text'),
        discord: lost('plain text'),
        slack: lost('plain text'),
        jira: lost('plain text'),
        cm: lost('plain text'),
      },
    },
  ],
});
