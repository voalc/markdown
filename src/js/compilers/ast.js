/** The block nodes of an AST: `parse()` returns a `{ t:'doc', c }` root, but a plain array of blocks works too. */
export const blocksOf = (ast) => (Array.isArray(ast) ? ast : ast.c);
