/**
 * YAML front matter: the `---` fenced block of settings at the very top of a file. GitHub output
 * keeps it as written; every other output leaves it out.
 *
 * `data` holds a small, safe part of YAML: `key: value` lines with strings, numbers, true, false,
 * null, `[a, b]` lists and `- item` lists. Anything nested is left in `raw` for a YAML library.
 */

const KEY_LINE = /^([A-Za-z0-9_-][A-Za-z0-9_ -]*?):(?:\s+(.*))?$/;

function scalar(text) {
  const value = text.trim();
  if (/^(".*"|'.*')$/.test(value)) return value.slice(1, -1);
  if (/^(true|false)$/i.test(value)) return value.toLowerCase() === 'true';
  if (value === '' || value === '~' || value === 'null') return null;
  return /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : value;
}

function readData(lines) {
  const entries = new Map();
  let listKey = null;
  for (const line of lines) {
    const item = /^\s*-\s+(.*)$/.exec(line);
    if (item && listKey) {
      if (!Array.isArray(entries.get(listKey))) entries.set(listKey, []);
      entries.get(listKey).push(scalar(item[1]));
      continue;
    }
    const pair = KEY_LINE.exec(line);
    listKey = null;
    if (!pair) continue;
    const value = (pair[2] ?? '').trim();
    if (!value) listKey = pair[1];
    const list = /^\[(.*)\]$/.exec(value);
    entries.set(
      pair[1],
      list
        ? list[1]
            .split(',')
            .filter((part) => part.trim())
            .map(scalar)
        : scalar(value)
    );
  }
  return Object.fromEntries(entries);
}

const match = (lines, i, { line }) => {
  // Only at the top of the document, and only when it looks like settings, so that a file that
  // simply starts with a divider is left alone.
  if (line !== 0 || lines[i] !== '---' || !KEY_LINE.test(lines[i + 1] ?? '')) return null;
  const end = lines.findIndex((text, k) => k > i && /^(---|\.\.\.)\s*$/.test(text));
  if (end < 0) return null;
  const raw = lines.slice(i, end + 1).join('\n');
  return {
    node: { t: 'frontmatter', raw, data: readData(lines.slice(i + 1, end)) },
    next: end + 1,
  };
};

const hidden = () => '';

/** @returns {object} the front matter extension */
export const frontMatter = () => ({
  name: 'frontMatter',
  block: [{ match }],
  render: {
    frontmatter: {
      gfm: (node) => node.raw,
      reddit: hidden,
      discord: hidden,
      whatsapp: hidden,
      telegram: hidden,
      jira: hidden,
      slack: hidden,
      cm: hidden,
      txt: hidden,
      html: hidden,
    },
  },
});
