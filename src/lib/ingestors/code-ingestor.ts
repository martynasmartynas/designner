import { formatHex, parse as parseColor } from "culori";
import type {
  ExtractedWebsiteSignals,
  RankedColorToken,
} from "../url-ingestor";

function inferRole(name: string): string[] {
  const lower = name.toLowerCase();
  const roles: string[] = [];
  if (/(bg|background|canvas|paper|base)/.test(lower)) roles.push("background");
  if (/(fg|foreground|ink|text)/.test(lower)) roles.push("ink");
  if (/(accent|primary|brand|cta|action)/.test(lower)) roles.push("accent");
  if (/(surface|card|muted|panel)/.test(lower)) roles.push("surface");
  if (roles.length === 0) roles.push("css-var");
  return roles;
}

export interface CodeIngestResult {
  signals: ExtractedWebsiteSignals;
  extractedVarCount: number;
}

export function parseCssOrTailwindSource(
  rawSource: string,
  brandNameHint?: string
): CodeIngestResult {
  const colorMap = new Map<string, { count: number; contexts: Set<string> }>();
  const cssVariables: Array<{ name: string; value: string }> = [];
  const fonts = new Set<string>();
  const radii = new Set<string>();
  const easings = new Set<string>();
  const durations = new Set<string>();

  const addColor = (varName: string, rawColor: string) => {
    const parsed = parseColor(rawColor.trim());
    if (!parsed) return;
    const hex = formatHex(parsed)?.toUpperCase();
    if (!hex) return;
    const roles = inferRole(varName);
    const existing = colorMap.get(hex);
    if (existing) {
      existing.count += 2;
      roles.forEach((r) => existing.contexts.add(r));
    } else {
      colorMap.set(hex, { count: 3, contexts: new Set(roles) });
    }
  };

  // 1. Parse CSS custom properties (--name: value;) from :root or Tailwind v4 @theme
  const cssVarRegex = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;}\n]+);/g;
  let match: RegExpExecArray | null;
  while ((match = cssVarRegex.exec(rawSource)) !== null) {
    const name = match[1].trim();
    const val = match[2].trim();
    cssVariables.push({ name, value: val });

    if (
      /color|bg|background|ink|fg|accent|surface|brand|primary/i.test(name) ||
      /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(val) ||
      /^(rgb|hsl|oklch)\(/i.test(val)
    ) {
      addColor(name, val);
    }
    if (/font/i.test(name)) {
      const primary = val.split(",")[0].replace(/['"]/g, "").trim();
      if (
        primary &&
        !/^(var\(|system-ui|sans-serif|serif|monospace|ui-sans-serif|ui-serif|ui-monospace)$/i.test(
          primary
        )
      ) {
        fonts.add(primary);
      }
    }
    if (/radius|rounded/i.test(name) && /\d+(px|rem|em)/.test(val)) {
      radii.add(val);
    }
    if (val.includes("cubic-bezier")) {
      const bz = val.match(/cubic-bezier\([^)]+\)/);
      if (bz) easings.add(bz[0]);
    }
    if (/duration/i.test(name) && /\d+m?s/.test(val)) {
      durations.add(val);
    }
  }

  // 2. Parse tailwind.config.* style key-value pairs (e.g. primary: "#C84B31", display: ["Newsreader", "serif"])
  const jsColorRegex = /["']?([a-zA-Z0-9_-]+)["']?\s*:\s*["'](#[0-9a-fA-F]{3,8}|oklch\([^"']+\)|rgb\([^"']+\))["']/g;
  while ((match = jsColorRegex.exec(rawSource)) !== null) {
    addColor(match[1], match[2]);
    cssVariables.push({ name: `--tw-${match[1]}`, value: match[2] });
  }

  const fontFamilyBlock = rawSource.match(/fontFamily\s*:\s*\{([\s\S]*?)\}/);
  if (fontFamilyBlock) {
    const quotedFonts = fontFamilyBlock[1].matchAll(/["']([A-Za-z][A-Za-z0-9\s-]{2,30})["']/g);
    for (const f of quotedFonts) {
      const candidate = f[1].trim();
      if (
        !/^(sans|serif|mono|display|body|system-ui|sans-serif|monospace|Georgia|Arial)$/i.test(
          candidate
        )
      ) {
        fonts.add(candidate);
      }
    }
  }

  const colors: RankedColorToken[] = [...colorMap.entries()]
    .map(([hex, info]) => ({
      hex,
      count: info.count,
      contexts: [...info.contexts],
    }))
    .sort((a, b) => b.count - a.count);

  const title = brandNameHint?.trim() || "Codebase Design System";

  return {
    extractedVarCount: cssVariables.length,
    signals: {
      url: "https://codebase-tokens.local",
      title,
      description: `Extracted ${cssVariables.length} CSS/Tailwind tokens (${colors.length} colors, ${fonts.size} fonts).`,
      themeColor: colors[0]?.hex ?? null,
      ogImageUrl: null,
      stylesheetUrls: [],
      subpageUrls: [],
      cssVariables,
      colors,
      fonts: [...fonts],
      easings: [...easings],
      durations: [...durations],
      radii: [...radii],
      inlineSvgs: [],
      logoImageUrls: [],
      headings: [title],
      paragraphs: [],
      ctas: [],
      navItems: [],
      rawTextChars: rawSource.length,
      siteComplexity:
        cssVariables.length >= 16
          ? "rich"
          : cssVariables.length >= 5
            ? "moderate"
            : "minimal",
    },
  };
}
