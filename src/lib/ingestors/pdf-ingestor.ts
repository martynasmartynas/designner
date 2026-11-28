import { formatHex, parse as parseColor } from "culori";
import type {
  ExtractedWebsiteSignals,
  RankedColorToken,
} from "../url-ingestor";

const KNOWN_BRAND_FONTS = [
  "Newsreader",
  "Plus Jakarta Sans",
  "JetBrains Mono",
  "IBM Plex Sans",
  "IBM Plex Mono",
  "Space Grotesk",
  "Inter",
  "Geist",
  "Geist Mono",
  "Fraunces",
  "Instrument Serif",
  "DM Sans",
  "Satoshi",
  "Sohne",
  "Forma DJR",
  "Playfair Display",
  "Manrope",
  "Work Sans",
];

function extractReadableTextFromPdfBuffer(base64OrRaw: string): string {
  const cleaned = base64OrRaw.replace(/^data:[^;]+;base64,/, "");
  let raw = base64OrRaw;
  if (!base64OrRaw.startsWith("%PDF") && /^[A-Za-z0-9+/=\s]+$/.test(cleaned.slice(0, 200))) {
    try {
      raw = Buffer.from(cleaned, "base64").toString("latin1");
    } catch {
      raw = base64OrRaw;
    }
  }
  // Extract parenthesized PDF text literals and readable ASCII runs
  const chunks: string[] = [];
  const literalRegex = /\(([^()\\]{3,160})\)/g;
  let m: RegExpExecArray | null;
  while ((m = literalRegex.exec(raw)) !== null) {
    const text = m[1].replace(/[^\x20-\x7E]/g, " ").trim();
    if (text.length >= 3 && /[a-zA-Z0-9#]/.test(text)) {
      chunks.push(text);
    }
  }
  if (chunks.length > 0) return chunks.join("\n");
  return raw.replace(/[^\x20-\x7E\n]/g, " ").replace(/\s{2,}/g, " ");
}

export interface PdfDocIngestResult {
  signals: ExtractedWebsiteSignals;
  extractedText: string;
}

export function parseBrandPdfOrDoc(
  rawContent: string,
  fileName: string,
  brandNameHint?: string
): PdfDocIngestResult {
  const isPdf = fileName.toLowerCase().endsWith(".pdf") || rawContent.startsWith("%PDF");
  const text = isPdf ? extractReadableTextFromPdfBuffer(rawContent) : rawContent;

  const colorMap = new Map<string, { count: number; contexts: Set<string> }>();
  const hexMatches = text.matchAll(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g);
  for (const m of hexMatches) {
    const parsed = parseColor(m[0]);
    if (!parsed) continue;
    const hex = formatHex(parsed)?.toUpperCase();
    if (!hex) continue;
    const existing = colorMap.get(hex);
    if (existing) {
      existing.count += 1;
    } else {
      colorMap.set(hex, { count: 2, contexts: new Set(["brand-doc"]) });
    }
  }

  const fonts: string[] = [];
  for (const font of KNOWN_BRAND_FONTS) {
    if (new RegExp(`\\b${font.replace(/\s+/g, "\\s+")}\\b`, "i").test(text)) {
      fonts.push(font);
    }
  }

  const colors: RankedColorToken[] = [...colorMap.entries()]
    .map(([hex, info]) => ({
      hex,
      count: info.count,
      contexts: [...info.contexts],
    }))
    .sort((a, b) => b.count - a.count);

  const title =
    brandNameHint?.trim() ||
    fileName.replace(/\.(pdf|md|txt)$/i, "").replace(/[-_]+/g, " ");

  return {
    extractedText: text.slice(0, 8000),
    signals: {
      url: `https://brand-doc.local/${encodeURIComponent(fileName)}`,
      title,
      description: `Extracted ${colors.length} colors and ${fonts.length} fonts from ${fileName}.`,
      themeColor: colors[0]?.hex ?? null,
      ogImageUrl: null,
      stylesheetUrls: [],
      subpageUrls: [],
      cssVariables: [],
      colors,
      fonts,
      easings: [],
      durations: [],
      radii: [],
      inlineSvgs: [],
      logoImageUrls: [],
      headings: [title],
      paragraphs: text
        .split(/\n+/)
        .map((l) => l.trim())
        .filter((l) => l.length > 25)
        .slice(0, 6),
      ctas: [],
      navItems: [],
      rawTextChars: text.length,
      siteComplexity: colors.length >= 4 ? "moderate" : "minimal",
    },
  };
}
