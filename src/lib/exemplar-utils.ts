import { parse as parseColor, wcagContrast } from "culori";

const SERIF_HINTS =
  /\b(serif|newsreader|fraunces|georgia|garamond|playfair|merriweather|lora|baskerville|caslon|instrument serif|times|editorial|tiempos|reckless)\b/i;
const MONO_HINTS = /\b(mono|code|courier|consolas|menlo|jetbrains|fira code)\b/i;

export function inferGenericFontFamily(fontFamily: string): "serif" | "monospace" | "sans-serif" {
  if (MONO_HINTS.test(fontFamily)) return "monospace";
  if (SERIF_HINTS.test(fontFamily)) return "serif";
  return "sans-serif";
}

export function buildSafeFontStack(fontFamily: string, fallbackStack?: string): string {
  const clean = fontFamily.replace(/['"]/g, "").trim();
  if (fallbackStack && fallbackStack.trim().length > 0) {
    return fallbackStack.trim();
  }
  const generic = inferGenericFontFamily(clean);
  if (generic === "serif") return `'${clean}', Georgia, serif`;
  if (generic === "monospace") return `'${clean}', ui-monospace, monospace`;
  return `'${clean}', system-ui, -apple-system, BlinkMacSystemFont, sans-serif`;
}

export function pickReadableForeground(
  bgHex: string,
  candidates: Array<string | undefined | null> = [],
  minRatio = 4.5
): string {
  const bg = parseColor(bgHex);
  if (!bg) return "#111113";

  // Try provided brand candidates first
  for (const cand of candidates) {
    if (!cand) continue;
    const parsed = parseColor(cand);
    if (!parsed) continue;
    const ratio = wcagContrast(bg, parsed);
    if (ratio >= minRatio) {
      return cand;
    }
  }

  // Fallback to crisp white or near-black based on higher WCAG contrast
  const white = parseColor("#FFFFFF")!;
  const ink = parseColor("#111113")!;
  return wcagContrast(bg, white) >= wcagContrast(bg, ink) ? "#FFFFFF" : "#111113";
}

export function sanitizeExemplarHtml(rawHtml: string): string {
  return rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "")
    .trim();
}
