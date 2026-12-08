export function normalizeMathDelimiters(raw: string): string {
  if (!raw) return '';
  // Normalize \[ ... \] to $$ ... $$ and \( ... \) to $ ... $
  return raw
    .replace(/\\\[([\s\S]*?)\\\]/g, (_match, inner) => `$$${inner}$$`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_match, inner) => `$${inner}$`);
}

export function sanitizeMarkdownLinkUrl(href?: string): string | undefined {
  if (!href) return undefined;
  const trimmed = href.trim();
  if (/^(https?:\/\/|mailto:|\/|#)/i.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}
