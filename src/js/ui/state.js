/**
 * The only shared mutable UI state. Keep it tiny: anything derivable should be derived.
 *   pane   which pane is visible on phones: 'edit' | 'preview' | 'output'
 *   rv     what the right pane shows: 'preview' | 'output'
 *   ofmt   selected output format: 'gfm' | 'reddit' | 'cm' | 'txt' | 'html' | 'ast'
 *   emode  editor mode: 'md' (textarea) | 'rich' (WYSIWYG)
 */

export const state = { pane: 'edit', rv: 'preview', ofmt: 'gfm', emode: 'md' };
