// Confluence storage format (XHTML-ish) to plain text
export function htmlToText(html: string): string {
  return html
    // keep text inside CDATA (code blocks), but protect it from the tag stripper
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_m, c: string) =>
      c.replace(/</g, '&lt;').replace(/>/g, '&gt;'),
    )
    .replace(/<\/(p|h[1-6]|li|tr|div)>/g, '\n')
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

// Jira ADF to plain text
export function adfToText(node: any): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  const inner = Array.isArray(node.content) ? node.content.map(adfToText).join('') : '';
  const blocks = ['paragraph', 'heading', 'listItem', 'codeBlock', 'blockquote', 'tableRow'];
  return blocks.includes(node.type) ? inner + '\n' : inner;
}

// Small stable hash so we skip re-checking an unchanged issue
export function hashText(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return String(h >>> 0);
}

export function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
}

// Word overlap between two sentences, 0 to 1. Used to recognise the same
// assumption after the model rewords it.
export function similarity(a: string, b: string): number {
  const words = (t: string) => new Set(normalize(t).split(' ').filter((w) => w.length > 2));
  const A = words(a);
  const B = words(b);
  if (A.size === 0 || B.size === 0) return 0;
  let shared = 0;
  A.forEach((w) => {
    if (B.has(w)) shared++;
  });
  return shared / (A.size + B.size - shared);
}
