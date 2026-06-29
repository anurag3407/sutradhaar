/**
 * Server-side markdown rendering + safe highlighting for the citation viewer.
 *
 * The corpus is markdown (P&ID tables, work orders, regs). We render with `marked`
 * and then wrap equipment tags / the cited passage in <mark> — skipping anything
 * inside HTML tags or <pre>/<code> blocks so we never corrupt the markup or the
 * ASCII P&ID schematics.
 */
import { marked } from "marked";

marked.setOptions({ gfm: true, breaks: false });

export function renderMarkdown(md: string): string {
  return marked.parse(md, { async: false }) as string;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface HighlightGroup {
  tokens: string[];
  className: string;
}

/**
 * Wrap matches in <mark> with the given class. `groups` are applied in order
 * (earlier wins; later groups should exclude earlier tokens to avoid nesting).
 * `quote` highlights an exact contiguous passage (best-effort).
 */
export function highlightHtml(
  html: string,
  groups: HighlightGroup[],
  quote?: string,
  quoteClass = "cited",
): string {
  const compiled = groups
    .map((g) => ({
      className: g.className,
      re: g.tokens.filter(Boolean).length
        ? new RegExp(`(?<![A-Za-z0-9])(${[...new Set(g.tokens.filter(Boolean))].map(escapeRe).join("|")})(?![A-Za-z0-9])`, "g")
        : null,
    }))
    .filter((g) => g.re);

  const quoteNorm = quote?.trim();
  const parts = html.split(/(<[^>]+>)/g);
  let depth = 0;

  return parts
    .map((part) => {
      if (part.startsWith("<")) {
        if (/^<(pre|code)[\s>]/i.test(part)) depth++;
        else if (/^<\/(pre|code)>/i.test(part)) depth = Math.max(0, depth - 1);
        return part;
      }
      if (depth > 0) return part;
      let out = part;
      if (quoteNorm && quoteNorm.length > 8 && out.includes(quoteNorm)) {
        out = out.split(quoteNorm).join(`<mark class="${quoteClass}">${quoteNorm}</mark>`);
      }
      for (const g of compiled) out = out.replace(g.re!, `<mark class="${g.className}">$1</mark>`);
      return out;
    })
    .join("");
}
