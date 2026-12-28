/**
 * Warnings about what the compilers leave out because it is unsafe (see utils/html-policy.js).
 * Nothing is removed from the AST, so this reads the labels the parser put there and says, in
 * plain words, what will not appear in the output.
 *
 * A warning is `{ code, tag, attr?, line, message }`:
 *   code     'tag-stripped' (a whole tag is hidden) or 'attr-stripped' (one attribute is hidden)
 *   tag      the tag name; for a Markdown link or image, 'a' or 'img'
 *   attr     the attribute name (attr-stripped only)
 *   line     0-based source line; for a tag inside a paragraph, the line the paragraph starts on
 */

const REASONS = {
  'event-handler': 'it runs script when something happens',
  srcdoc: 'it embeds another page',
  'unsafe-url': 'its address could run script',
  'unsafe-style': 'its style could run script',
  github: 'GitHub does not keep it',
};

const tagWarning = (tag, line, reason) => ({
  code: 'tag-stripped',
  tag,
  line,
  message:
    reason === 'github'
      ? `<${tag}> is filtered out of the output: GitHub does not keep it (it stays in your text).`
      : `<${tag}> is not allowed and is filtered out of the output (it stays in your text).`,
});

const attributeWarning = (tag, attr, reason, line) => ({
  code: 'attr-stripped',
  tag,
  attr,
  line,
  message: `The ${attr} attribute on <${tag}> is filtered out of the output: ${reason} (it stays in your text).`,
});

/**
 * Everything in the document that the compilers will filter out, in document order.
 * @param {object|object[]} ast
 * @returns {{code: 'tag-stripped'|'attr-stripped', tag: string, attr?: string, line: number, message: string}[]}
 */
export function collectWarnings(ast) {
  const found = [];
  const visit = (value, line) => {
    if (Array.isArray(value)) return value.forEach((child) => visit(child, line));
    if (!value || typeof value !== 'object') return;
    const here = typeof value.line === 'number' ? value.line : line;
    if (value.t === 'el' && !value.close) {
      if (value.unsafe) found.push(tagWarning(value.n, here, value.unsafe));
      for (const attribute of value.a || []) {
        if (attribute.u) {
          found.push(attributeWarning(value.n, attribute.n, REASONS[attribute.u], here));
        }
      }
    } else if (value.t === 'el' && value.unsafe) {
      found.push(tagWarning(value.n, here));
    } else if ((value.t === 'link' || value.t === 'img') && value.unsafe) {
      const [tag, attr] = value.t === 'link' ? ['a', 'href'] : ['img', 'src'];
      const reason = value.unsafe === 'github' ? 'github' : 'unsafe-url';
      found.push(attributeWarning(tag, attr, REASONS[reason], here));
    }
    for (const key of Object.keys(value)) if (key !== 'a') visit(value[key], here);
  };
  visit(ast, 0);
  return found;
}
