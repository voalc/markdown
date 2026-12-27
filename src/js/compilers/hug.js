/**
 * Put formatting markers against the words: `*bold *` is shown with its asterisks by chat apps and
 * Markdown sites, so white space at either end moves outside the markers.
 */
export function hug(text, wrap) {
  const body = text.trim();
  if (!body) return text;
  const lead = text.slice(0, text.length - text.trimStart().length);
  return lead + wrap(body) + text.slice(text.trimEnd().length);
}
