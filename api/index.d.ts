/** Types for the Markdown Studio library (api/index.js). */

export type OutputFormat =
  'gfm' | 'reddit' | 'discord' | 'slack' | 'cm' | 'txt' | 'html' | 'document';

export type Flavor = 'gfm' | 'reddit' | 'discord' | 'slack' | 'cm';

export interface ConvertOptions {
  /** Reddit only: indent code blocks by 4 spaces (old Reddit). */
  strict?: boolean;
  /** `document` only: a theme id from `themes()`. Default `'github'`. */
  theme?: string;
  /** `document` only: the page title. Default: the first heading. */
  title?: string;
  /** `document` only: no script; spoilers and folds are shown. */
  forPrint?: boolean;
  /** Longest accepted input in characters. Default `DEFAULT_MAX_LENGTH`. */
  maxLength?: number;
}

export type ErrorCode =
  'INVALID_INPUT' | 'INPUT_TOO_LARGE' | 'INPUT_TOO_COMPLEX' | 'UNKNOWN_FORMAT' | 'UNKNOWN_THEME';

export class ConversionError extends Error {
  readonly name: 'ConversionError';
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message: string);
}

export interface CompatibilityNote {
  id: string;
  label: string;
  /** `adapted`: written another way. `lost`: cannot be shown at all. */
  level: 'adapted' | 'lost';
  /** How many times the text uses this feature. */
  count: number;
  /** What the feature becomes in this flavor. */
  fallback: string;
}

/** A node of the syntax tree; see docs/ast.md for every shape. */
export interface AstNode {
  t: string;
  /** 0-based source line a block starts on. */
  line?: number;
  [key: string]: unknown;
}

export const DEFAULT_MAX_LENGTH: number;

export function convert(markdown: string, to: OutputFormat, options?: ConvertOptions): string;

export function convertAll(
  markdown: string,
  to?: OutputFormat[],
  options?: ConvertOptions
): Partial<Record<OutputFormat, string>>;

export function analyze(
  markdown: string,
  options?: Pick<ConvertOptions, 'maxLength'>
): Record<Flavor, CompatibilityNote[]>;

export function parse(markdown: string): AstNode[];

export function formats(): { id: OutputFormat; label: string }[];

export function themes(): { id: string; name: string; dark: boolean }[];

export function flavors(): Flavor[];
