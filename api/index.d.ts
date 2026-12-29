/** Types for the Markdown Studio library (api/index.js). */

export type OutputFormat =
  | 'gfm'
  | 'github'
  | 'reddit'
  | 'discord'
  | 'slack'
  | 'whatsapp'
  | 'telegram'
  | 'jira'
  | 'cm'
  | 'txt'
  | 'html'
  | 'document'
  /** A dialect added by an extension. */
  | (string & {});

export type Flavor =
  'gfm' | 'github' | 'reddit' | 'discord' | 'slack' | 'whatsapp' | 'telegram' | 'jira' | 'cm';

export interface ConvertOptions {
  /** Reddit only: indent code blocks by 4 spaces (old Reddit). */
  strict?: boolean;
  /** Discord, Slack, WhatsApp and Telegram: a table as a code grid (default) or as a list. */
  tables?: 'grid' | 'list';
  /** `document` only: a theme id from `themes()`. Default `'github'`. */
  theme?: string;
  /** `document` only: the page title. Default: the first heading. */
  title?: string;
  /** `document` only: no script; spoilers and folds are shown. */
  forPrint?: boolean;
  /** Longest accepted input in characters. Default `DEFAULT_MAX_LENGTH`. */
  maxLength?: number;
  /** Called once for each unsafe tag or attribute that is filtered out, or kept by an extension. */
  onWarning?: (warning: Warning) => void;
  /** Extensions to parse and write with. */
  extensions?: Extension[];
}

export interface Warning {
  code: 'tag-stripped' | 'attr-stripped' | 'unsafe-kept';
  tag: string;
  attr?: string;
  /** 0-based source line. */
  line: number;
  message: string;
}

/** Convert to a chat format, cut into parts that each fit the platform's limit. */
export function convertParts(
  markdown: string,
  to: 'discord' | 'slack' | 'telegram',
  options?: {
    limit?: number;
    number?: boolean;
    tables?: 'grid' | 'list';
    maxLength?: number;
    extensions?: Extension[];
    onWarning?: (warning: Warning) => void;
  }
): string[];

export type RenderTarget =
  'gfm' | 'reddit' | 'discord' | 'slack' | 'whatsapp' | 'telegram' | 'jira' | 'cm' | 'txt' | 'html';

export interface ParseMatch {
  node: AstNode;
  /** Index after what was consumed; must be greater than the start. */
  next: number;
}

export interface BlockRule {
  /** May end a running paragraph. */
  interrupts?: boolean;
  match(
    lines: string[],
    i: number,
    helpers: { line?: number; parseInline(text: string): AstNode[] }
  ): ParseMatch | null;
}

export interface InlineRule {
  match(
    text: string,
    i: number,
    helpers: {
      parseInline(text: string): AstNode[];
      findClosingMarker(text: string, from: number, marker: string): number;
    }
  ): ParseMatch | null;
}

export type Renderer = (
  node: AstNode,
  helpers: { target: RenderTarget; children(): string; escape(text: string): string }
) => string;

export interface Extension {
  /** Reads the text as another syntax. Only one such extension can be used at a time. */
  reads?: boolean;
  name: string;
  version?: string;
  preParse?(text: string, ctx: Record<string, unknown>): string | undefined;
  postParse?(ast: Doc, ctx: Record<string, unknown>): Doc | undefined;
  block?: BlockRule[];
  inline?: InlineRule[];
  /** Output of the extension's own node types. Without a renderer the children are written. */
  render?: Record<string, Partial<Record<RenderTarget, Renderer>>>;
  notes?: {
    type: string;
    label: string;
    fallbacks: Partial<Record<Flavor, { level: 'adapted' | 'lost'; fallback: string }>>;
  }[];
  /** Extra output formats, each written by the compiler of its `base`. */
  dialects?: {
    name: string;
    label: string;
    base: Flavor | 'txt';
    styles: Map<string, { open: string; close: string }>;
    /** Write JSON instead of text: templates filled with "{text}", "{plain}" and "{items}". */
    json?: Record<string, unknown>;
  }[];
  /** Show these although the HTML safety policy filters them out. */
  allow?: { tags?: string[]; attributes?: string[] };
  /** Show everything the HTML safety policy filters out. */
  allowUnsafe?: boolean;
}

export type ErrorCode =
  | 'INVALID_INPUT'
  | 'INPUT_TOO_LARGE'
  | 'INPUT_TOO_COMPLEX'
  | 'UNKNOWN_FORMAT'
  | 'UNKNOWN_THEME'
  | 'INVALID_EXTENSION'
  | 'EXTENSION_FAILED';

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

export function convertDetailed(
  markdown: string,
  to: OutputFormat,
  options?: ConvertOptions
): { output: string; warnings: Warning[] };

export function analyze(
  markdown: string,
  options?: Pick<ConvertOptions, 'maxLength' | 'extensions' | 'tables'>
): { flavors: Record<Flavor, CompatibilityNote[]>; warnings: Warning[] };

export interface Doc extends AstNode {
  t: 'doc';
  c: AstNode[];
}

export function parse(
  markdown: string,
  options?: Pick<ConvertOptions, 'maxLength' | 'extensions'>
): Doc;

export function createProcessor(defaults?: ConvertOptions): {
  parse: typeof parse;
  convert: typeof convert;
  convertDetailed: typeof convertDetailed;
  convertAll: typeof convertAll;
  analyze: typeof analyze;
};

export function frontMatter(): Extension;
export function highlight(): Extension;
/** Reads the text as Slack mrkdwn, so it can be converted to any format. */
export function slackInput(): Extension;
/** Reads the text as a Discord message, so it can be converted to any format. */
export function discordInput(): Extension;
/** Reads the text as Jira wiki markup, so it can be converted to any format. */
export function jiraInput(): Extension;
/** Adds the "slack-blocks" format: a Slack Block Kit payload as JSON. */
export function slackBlocks(): Extension;

/** Turn a JSON manifest into an extension. It cannot run code or allow unsafe HTML. Throws ConversionError. */
export function declarativeExtension(manifest: unknown): Extension;
/** Turns the safety policy off: output can run external code. Trusted text only. */
export function rawHtml(): Extension;
export const RAW_HTML_WARNING: string;

export function formats(): { id: OutputFormat; label: string }[];

export function themes(): { id: string; name: string; dark: boolean }[];

export function flavors(): Flavor[];
