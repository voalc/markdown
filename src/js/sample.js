/**
 * Text shown on first visit. The preview renders it into the page, so search engines that run
 * scripts will read it: keep it short, true and useful. Test material belongs in kitchen-sink.js,
 * which only loads when someone asks for it. It uses ## because the page's own <h1> is the brand.
 */
export const WELCOME = [
  '## Welcome to Markdown Studio',
  '',
  'Type or paste Markdown here and the preview updates as you go. When it looks right, use **Copy** to take it to GitHub, Reddit, Google Docs, Notion or any other place that reads Markdown.',
  '',
  '- Switch between the **Markdown** and **Rich text** editors at any time.',
  '- Choose an output format: GitHub, Reddit, CommonMark, plain text or rich text.',
  '- Export a themed HTML page or a PDF from the **More** menu.',
  '- Paste from a web page, Word or Google Docs and get clean Markdown back.',
  '- Keep several documents in tabs. They are saved in this browser as you type.',
  '',
  '> [!TIP]',
  '> Nothing you type leaves your browser. Choose **More Options ( ⋮ ), Load sample text** for a document that uses every supported syntax.',
  'More tips are available in the  the [Markdown Studio Guide](https://markdown.voalc.com/guide/).',
].join('\n');

/** Starter diagram inserted by the toolbar's Mermaid button (both editors use it). */
export const MERMAID_TEMPLATE =
  'graph TD\n  A[Start] --> B{Choice}\n  B -->|Yes| C[Done]\n  B -->|No| D[Retry]';
