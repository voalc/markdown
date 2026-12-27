/** The lines --warnings prints. */
import { analyze, flavors, formats } from '../index.js';

/**
 * @param {string} markdown the source text
 * @param {string} format the output format
 * @param {{line: number, message: string}[]} warnings from convertDetailed()
 * @param {string} [tables] the table style used
 * @returns {string[]} compatibility notes first, then what was filtered out
 */
export function noteLines(markdown, format, warnings, tables) {
  // Only the chat and Markdown flavors have compatibility notes; txt and HTML have none.
  const notes = flavors().includes(format) ? analyze(markdown, { tables }).flavors[format] : [];
  const label = formats().find(({ id }) => id === format)?.label ?? format;
  return [
    ...notes.map(
      (note) => `${note.level} in ${label}: ${note.label} (${note.count}x): ${note.fallback}`
    ),
    // The library counts lines from 0; editors count from 1.
    ...warnings.map((warning) => `line ${warning.line + 1}: ${warning.message}`),
  ];
}
