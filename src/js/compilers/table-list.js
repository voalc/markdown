/**
 * A table written as a list, for chat apps: each row is an item titled by its first cell, with the
 * other cells under it as "Header: value". Cells keep their formatting, which a code grid cannot.
 * Empty cells are left out. A table of one column is its header over a bulleted list.
 */

/**
 * @param {{head: object[][], rows: object[][][]}} node a `table` node
 * @param {object} write how the format writes it
 * @param {(cell: object[], isTitle: boolean) => string} write.cell a cell's inline text
 * @param {(text: string) => string} write.bold
 * @param {string} write.bullet
 * @param {(line: string) => string} [write.line] applied to each line that starts with cell text
 */
export function tableList(node, { cell, bold, bullet, line = (text) => text }) {
  const text = (nodes, isTitle = false) =>
    cell(nodes, isTitle)
      .replace(/\s*\n\s*/g, ' ')
      .trim();
  const title = (nodes) => {
    const words = text(nodes, true);
    return words && bold(words);
  };
  const [first, ...others] = node.head;

  if (!others.length) {
    const items = node.rows.map(([value]) => text(value)).filter(Boolean);
    return [title(first), ...items.map((value) => `${bullet} ${value}`)].filter(Boolean).join('\n');
  }

  const headers = others.map((header) => text(header));
  const items = node.rows.map(([head, ...cells]) => {
    const fields = cells.map((value, i) => {
      const words = text(value);
      return words && line(headers[i] ? `${headers[i]}: ${words}` : words);
    });
    return [title(head), ...fields].filter(Boolean).join('\n');
  });
  const list = items.filter(Boolean).join('\n\n');
  // With no rows to show, the column names are all the table says.
  return list || node.head.map(title).filter(Boolean).join('\n');
}
