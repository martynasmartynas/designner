import * as cheerio from "cheerio";
import { formatHex, parse as parseColor } from "culori";
import type { InlineImagePart } from "./gemini";
import {
  captureRenderedPageScreenshot,
  type ComputedElementStyle,
} from "./browser-capture";
import {
  extractTextSignalsFromTavilyMarkdown,
  fetchTavilyBrandIntel,
} from "./ingestors/tavily-ingestor";
import type { ComponentBlueprint, SurfaceBand, VisualDna } from "./types";

export interface RankedColorToken {
  hex: string;
  count: number;
  contexts: string[];
}

export interface ExtractedWebsiteSignals {
  url: string;
  title: string;
  description: string;
  themeColor: string | null;
  ogImageUrl: string | null;
  stylesheetUrls: string[];
  subpageUrls: string[];
  cssVariables: Array<{ name: string; value: string }>;
  colors: RankedColorToken[];
  fonts: string[];
  fontSizes?: string[];
  lineHeights?: string[];
  shadows?: string[];
  containerWidths?: string[];
  hasDarkMode?: boolean;
  fontFaceCss?: string;
  loadedFonts?: string[];
  computedStyles?: ComputedElementStyle[];
  gradients?: string[];
  surfaceBands?: SurfaceBand[];
  radiusScale?: Array<{ value: string; usage: string }>;
  spacingRhythm?: VisualDna["spacingRhythm"];
  componentBlueprints?: ComponentBlueprint[];
  areaWeightedPalette?: Array<{ hex: string; role: string; areaPct: number }>;
  componentSignatures?: Array<{
    kind: "button" | "input" | "card" | "nav" | "badge";
    count: number;
    sampleClasses: string[];
  }>;
  easings: string[];
  durations: string[];
  radii: string[];
  inlineSvgs: Array<{ title: string; svg: string }>;
  logoImageUrls: string[];
  headings: string[];
  paragraphs: string[];
  ctas: string[];
  navItems: string[];
  rawTextChars: number;
  siteComplexity: "minimal" | "moderate" | "rich";
}

export interface WebsiteCrawlResult {
  status: "ok" | "partial" | "blocked_or_empty";
  message: string;
  pagesCrawled: string[];
  signals: ExtractedWebsiteSignals | null;
  imagesForVision: InlineImagePart[];
  capturedScreenshotDataUrl?: string | null;
  sectionScreenshotDataUrl?: string | null;
  contrastBandScreenshotDataUrl?: string | null;
  tavilyIntel?: string | null;
}

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^fc00:/i,
  /^fe80:/i,
  /\.local$/i,
  /\.internal$/i,
];

export function validatePublicUrl(rawInput: string): URL {
  const trimmed = rawInput.trim();
  const normalized = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new Error("Invalid URL format. Please enter a valid http(s) URL.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }
  const host = parsed.hostname;
  if (PRIVATE_HOST_PATTERNS.some((rx) => rx.test(host))) {
    throw new Error(
      "Private or loopback addresses cannot be crawled for security reasons."
    );
  }
  return parsed;
}

function normalizeColorToHex(raw: string): string | null {
  try {
    const parsed = parseColor(raw.trim());
    if (!parsed) return null;
    if (parsed.alpha !== undefined && parsed.alpha < 0.08) return null;
    const hex = formatHex({ ...parsed, alpha: 1 });
    return hex ? hex.toUpperCase() : null;
  } catch {
    return null;
  }
}

function resolveAbsoluteUrl(href: string | undefined, base: string): string | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith("data:") || trimmed.startsWith("javascript:")) {
    return null;
  }
  try {
    return new URL(trimmed, base).toString();
  } catch {
    return null;
  }
}

function extractCssSignals(
  cssText: string,
  colorCounts: Map<string, { count: number; contexts: Set<string> }>,
  cssVars: Map<string, string>,
  fontSet: Set<string>,
  easingSet: Set<string>,
  durationSet: Set<string>,
  radiusSet: Set<string>,
  extra?: {
    fontSizes: Set<string>;
    lineHeights: Set<string>;
    shadows: Set<string>;
    containerWidths: Set<string>;
    markDarkMode: () => void;
  }
): void {
  // CSS Custom properties
  const varRegex = /(--[a-zA-Z0-9_-]{2,50})\s*:\s*([^;{}]{1,120});/g;
  let vm: RegExpExecArray | null;
  while ((vm = varRegex.exec(cssText)) !== null) {
    const name = vm[1].trim();
    const val = vm[2].trim();
    if (!cssVars.has(name) && cssVars.size < 120) {
      cssVars.set(name, val);
    }
  }

  // @font-face declarations
  const fontFaceRegex = /@font-face\s*\{[^}]*font-family\s*:\s*['"]?([^'";}]+)['"]?/gi;
  let ffm: RegExpExecArray | null;
  while ((ffm = fontFaceRegex.exec(cssText)) !== null) {
    const clean = ffm[1].trim();
    if (clean.length > 1 && fontSet.size < 20) {
      fontSet.add(clean);
    }
  }

  // Dark mode detection
  if (
    extra &&
    /prefers-color-scheme\s*:\s*dark|\[data-theme\s*=\s*['"]dark['"]\]|\.dark\s*[\s{,:]/i.test(
      cssText
    )
  ) {
    extra.markDarkMode();
  }

  // Color tokens (hex, rgb, rgba, hsl, oklch)
  const colorRegex =
    /(#[0-9a-fA-F]{3,8}\b|(?:rgb|rgba|hsl|hsla|oklch)\([^)]{3,60}\))/g;
  let cm: RegExpExecArray | null;
  while ((cm = colorRegex.exec(cssText)) !== null) {
    const hex = normalizeColorToHex(cm[1]);
    if (!hex) continue;
    const prev = colorCounts.get(hex) ?? { count: 0, contexts: new Set<string>() };
    prev.count += 1;
    const sliceStart = Math.max(0, cm.index - 45);
    const snippet = cssText.slice(sliceStart, cm.index);
    if (/background|bg/i.test(snippet)) prev.contexts.add("background");
    if (/color\s*:|text|fg|ink/i.test(snippet)) prev.contexts.add("text");
    if (/border|stroke|outline/i.test(snippet)) prev.contexts.add("border");
    if (/accent|primary|brand|btn|cta/i.test(snippet)) prev.contexts.add("accent");
    colorCounts.set(hex, prev);
  }

  // Font-family declarations
  const fontRegex = /font-family\s*:\s*([^;{}]{2,160});/gi;
  let fm: RegExpExecArray | null;
  while ((fm = fontRegex.exec(cssText)) !== null) {
    const families = fm[1]
      .split(",")
      .map((s) => s.replace(/['"]/g, "").trim())
      .filter(
        (f) =>
          f.length > 1 &&
          !/^(sans-serif|serif|monospace|system-ui|-apple-system|BlinkMacSystemFont|Segoe UI|Roboto|Helvetica|Arial|inherit|var\(.*\))$/i.test(
            f
          )
      );
    for (const f of families.slice(0, 2)) {
      if (fontSet.size < 16) fontSet.add(f);
    }
  }

  // Easing & timing
  const bezierRegex = /cubic-bezier\([^)]+\)/gi;
  let bm: RegExpExecArray | null;
  while ((bm = bezierRegex.exec(cssText)) !== null) {
    if (easingSet.size < 10) easingSet.add(bm[0].trim());
  }

  const durationRegex = /(?:transition-duration|animation-duration|transition)\s*:[^;{}]*?(\d+(?:\.\d+)?(?:ms|s))/gi;
  let dm: RegExpExecArray | null;
  while ((dm = durationRegex.exec(cssText)) !== null) {
    if (durationSet.size < 10) durationSet.add(dm[1].trim());
  }

  // Border-radius
  const radiusRegex = /border-radius\s*:\s*([^;{}]{1,40});/gi;
  let rm: RegExpExecArray | null;
  while ((rm = radiusRegex.exec(cssText)) !== null) {
    const val = rm[1].trim();
    if (val !== "inherit" && radiusSet.size < 12) radiusSet.add(val);
  }

  if (extra) {
    // Type scale: font-size & line-height
    const sizeRegex = /font-size\s*:\s*([^;{}]{2,28});/gi;
    let sm: RegExpExecArray | null;
    while ((sm = sizeRegex.exec(cssText)) !== null) {
      const val = sm[1].trim();
      if (/\d/.test(val) && extra.fontSizes.size < 16) extra.fontSizes.add(val);
    }

    const lhRegex = /line-height\s*:\s*([^;{}]{1,20});/gi;
    let lhm: RegExpExecArray | null;
    while ((lhm = lhRegex.exec(cssText)) !== null) {
      const val = lhm[1].trim();
      if (/\d/.test(val) && extra.lineHeights.size < 12) extra.lineHeights.add(val);
    }

    // Elevation: box-shadow
    const shadowRegex = /box-shadow\s*:\s*([^;{}]{4,140});/gi;
    let shm: RegExpExecArray | null;
    while ((shm = shadowRegex.exec(cssText)) !== null) {
      const val = shm[1].trim();
      if (val !== "none" && val !== "inherit" && extra.shadows.size < 10) {
        extra.shadows.add(val);
      }
    }

    // Layout container max-width
    const maxWRegex = /max-width\s*:\s*(\d+(?:\.\d+)?(?:px|rem|em|ch));/gi;
    let mwm: RegExpExecArray | null;
    while ((mwm = maxWRegex.exec(cssText)) !== null) {
      const val = mwm[1].trim();
      if (extra.containerWidths.size < 10) extra.containerWidths.add(val);
    }
  }
}

export function extractSignalsFromHtml(
  html: string,
  baseUrl: string,
  extraCssTexts: string[] = []
): ExtractedWebsiteSignals {
  const $ = cheerio.load(html);
  const title =
    $("meta[property='og:title']").attr("content")?.trim() ||
    $("title").first().text().trim() ||
    new URL(baseUrl).hostname;
  const description =
    $("meta[name='description']").attr("content")?.trim() ||
    $("meta[property='og:description']").attr("content")?.trim() ||
    "";
  const themeColorRaw = $("meta[name='theme-color']").attr("content")?.trim();
  const themeColor = themeColorRaw ? normalizeColorToHex(themeColorRaw) : null;
  const ogImageUrl = resolveAbsoluteUrl(
    $("meta[property='og:image']").attr("content"),
    baseUrl
  );

  const stylesheetUrls: string[] = [];
  $("link[rel='stylesheet']").each((_, el) => {
    const abs = resolveAbsoluteUrl($(el).attr("href"), baseUrl);
    if (abs && stylesheetUrls.length < 6) stylesheetUrls.push(abs);
  });

  // Google fonts link inspection
  const fontSet = new Set<string>();
  $("link[href*='fonts.googleapis.com'], link[href*='fonts.bunny.net']").each(
    (_, el) => {
      const href = $(el).attr("href") || "";
      const familyMatches = href.matchAll(/family=([^&:]+)/g);
      for (const m of familyMatches) {
        const clean = decodeURIComponent(m[1]).replace(/\+/g, " ").trim();
        if (clean) fontSet.add(clean);
      }
    }
  );

  // Subpage discovery (prioritize brand, design, style, about, product, pricing)
  const origin = new URL(baseUrl).origin;
  const subpageCandidates = new Map<string, number>();
  $("a[href]").each((_, el) => {
    const abs = resolveAbsoluteUrl($(el).attr("href"), baseUrl);
    if (!abs) return;
    try {
      const u = new URL(abs);
      if (u.origin !== origin || u.pathname === "/" || u.pathname === new URL(baseUrl).pathname) {
        return;
      }
      const p = u.pathname.toLowerCase();
      let score = 0;
      if (/\/(brand|design|style|tokens|guidelines|identity)/.test(p)) score += 10;
      else if (/\/(about|manifesto|story|company)/.test(p)) score += 6;
      else if (/\/(product|features|platform|pricing)/.test(p)) score += 4;
      if (score > 0) {
        subpageCandidates.set(u.origin + u.pathname, score);
      }
    } catch {
      // ignore invalid URLs
    }
  });
  const subpageUrls = [...subpageCandidates.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([u]) => u);

  const colorCounts = new Map<string, { count: number; contexts: Set<string> }>();
  const cssVars = new Map<string, string>();
  const easingSet = new Set<string>();
  const durationSet = new Set<string>();
  const radiusSet = new Set<string>();
  const fontSizeSet = new Set<string>();
  const lineHeightSet = new Set<string>();
  const shadowSet = new Set<string>();
  const containerWidthSet = new Set<string>();
  let hasDarkMode = false;

  if (themeColor) {
    colorCounts.set(themeColor, { count: 4, contexts: new Set(["theme-color"]) });
  }

  // Inline styles + style tags + external stylesheets
  const inlineCssBlocks: string[] = [];
  $("style").each((_, el) => {
    inlineCssBlocks.push($(el).html() || "");
  });
  $("[style]").each((_, el) => {
    const st = $(el).attr("style");
    if (st) inlineCssBlocks.push(st);
  });

  for (const css of [...inlineCssBlocks, ...extraCssTexts]) {
    extractCssSignals(
      css,
      colorCounts,
      cssVars,
      fontSet,
      easingSet,
      durationSet,
      radiusSet,
      {
        fontSizes: fontSizeSet,
        lineHeights: lineHeightSet,
        shadows: shadowSet,
        containerWidths: containerWidthSet,
        markDarkMode: () => {
          hasDarkMode = true;
        },
      }
    );
  }

  // Detect UI component patterns from DOM
  const collectSig = (
    kind: "button" | "input" | "card" | "nav" | "badge",
    selector: string
  ) => {
    const els = $(selector);
    const sampleClasses: string[] = [];
    els.each((_, el) => {
      const cls = ($(el).attr("class") || "").trim();
      if (cls && sampleClasses.length < 3 && !sampleClasses.includes(cls)) {
        sampleClasses.push(cls.slice(0, 120));
      }
    });
    return els.length > 0 ? { kind, count: els.length, sampleClasses } : null;
  };
  const componentSignatures = [
    collectSig("button", "button, a[class*='btn' i], a[class*='button' i], [role='button']"),
    collectSig("input", "input:not([type='hidden']), textarea, select"),
    collectSig("card", "article, [class*='card' i], [class*='panel' i]"),
    collectSig("nav", "nav, header"),
    collectSig("badge", "[class*='badge' i], [class*='pill' i], [class*='tag' i]"),
  ].filter((x): x is NonNullable<typeof x> => x !== null);

  // Inline SVG logo/mark candidates (strictly filtered to reject UI icons like X, chevrons, sparkles)
  const UI_ICON_NOISE =
    /\b(close|dismiss|cancel|chevron|arrow|caret|menu|hamburger|search|sparkle|sparkles|star|check|plus|minus|info|alert|warning|external|globe|user|bell|lucide|heroicon|tabler|feather|icon-x)\b/i;

  const scoredSvgs: Array<{ score: number; title: string; svg: string }> = [];
  $("svg").each((idx, el) => {
    const outer = $.html(el);
    if (!outer || outer.length > 18000 || outer.length < 90) return;

    const $el = $(el);
    const attrsText = [
      $el.attr("class") || "",
      $el.attr("id") || "",
      $el.attr("aria-label") || "",
      $el.find("title").text() || "",
      $el.parent().attr("class") || "",
      $el.parent().attr("aria-label") || "",
    ].join(" ");

    const hasExplicitLogoHint = /\b(logo|brand|wordmark|logotype|logomark|mark|emblem)\b/i.test(
      attrsText
    );
    const inHomeLink =
      $el.closest("a[href='/'], a[href='./'], a[aria-label*='home' i], a[title*='home' i]").length > 0;
    const inHeader = $el.closest("header, nav").length > 0;
    const inButton = $el.closest("button").length > 0;

    // Immediately reject obvious UI icons (close X, sparkles, arrows, menu buttons)
    if (!hasExplicitLogoHint && UI_ICON_NOISE.test(attrsText)) return;
    if (inButton && !hasExplicitLogoHint && !inHomeLink) return;

    // Parse dimensions from viewBox or width/height
    const vb = ($el.attr("viewBox") || $el.attr("viewbox") || "")
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    const vbW = vb.length === 4 && Number.isFinite(vb[2]) ? vb[2] : 0;
    const vbH = vb.length === 4 && Number.isFinite(vb[3]) ? vb[3] : 0;
    const w = Number(($el.attr("width") || "").replace(/px$/i, "")) || vbW;
    const h = Number(($el.attr("height") || "").replace(/px$/i, "")) || vbH;

    const isTinySquareIcon =
      w > 0 && h > 0 && w <= 26 && h <= 26 && Math.abs(w - h) <= 4;
    const isStrokeOnlyIcon =
      /stroke\s*=\s*["']currentColor["']/i.test(outer) &&
      !/fill\s*=\s*["']#[0-9a-f]{3,8}["']/i.test(outer);

    // Reject 16x16 / 20x20 / 24x24 currentColor UI icons unless explicitly marked as logo
    if (isTinySquareIcon && !hasExplicitLogoHint) return;
    if (isStrokeOnlyIcon && !hasExplicitLogoHint && !inHomeLink) return;

    let score = 0;
    if (hasExplicitLogoHint) score += 5;
    if (inHomeLink) score += 4;
    if (inHeader) score += 1;
    if (w >= 56 && h >= 14 && h <= 80 && w / Math.max(h, 1) >= 1.6) score += 3; // wordmark aspect ratio
    if (w >= 28 && w <= 64 && h >= 28 && h <= 64 && !isStrokeOnlyIcon) score += 1;

    // Require strong logo evidence so random decorative/nav SVGs are never captured
    if (score < 3) return;

    const svgTitle =
      $el.find("title").text().trim() ||
      $el.attr("aria-label")?.trim() ||
      (hasExplicitLogoHint || inHomeLink
        ? "Primary Brand Logo"
        : `Brand Mark #${idx + 1}`);

    scoredSvgs.push({ score, title: svgTitle, svg: outer });
  });

  // Deduplicate SVGs by normalized geometry (ignoring wrapper class/id/style differences between desktop & mobile navs)
  const normalizeSvgFingerprint = (svg: string) =>
    svg
      .replace(/\s+(?:id|class|style|data-[a-z0-9-]+|aria-[a-z0-9-]+)\s*=\s*(?:"[^"]*"|'[^']*')/gi, "")
      .replace(/\s+/g, " ")
      .trim();

  const seenFingerprints = new Set<string>();
  const inlineSvgs: Array<{ title: string; svg: string }> = [];
  for (const item of scoredSvgs.sort((a, b) => b.score - a.score)) {
    const fp = normalizeSvgFingerprint(item.svg);
    if (seenFingerprints.has(fp)) continue;
    seenFingerprints.add(fp);
    inlineSvgs.push({ title: item.title, svg: item.svg });
    if (inlineSvgs.length >= 3) break;
  }

  // Image logo candidates
  const logoImageUrls: string[] = [];
  $("header img, nav img, img[alt*='logo' i], img[src*='logo' i], link[rel*='icon']").each(
    (_, el) => {
      const src = $(el).attr("src") || $(el).attr("href");
      const abs = resolveAbsoluteUrl(src, baseUrl);
      if (abs && !logoImageUrls.includes(abs) && logoImageUrls.length < 5) {
        logoImageUrls.push(abs);
      }
    }
  );

  // Copy corpus extraction
  $("script, style, noscript").remove();
  const headings: string[] = [];
  $("h1, h2, h3").each((_, el) => {
    const txt = $(el).text().replace(/\s+/g, " ").trim();
    if (txt.length >= 4 && txt.length <= 180 && headings.length < 18) {
      if (!headings.includes(txt)) headings.push(txt);
    }
  });

  const paragraphs: string[] = [];
  $("p").each((_, el) => {
    const txt = $(el).text().replace(/\s+/g, " ").trim();
    if (txt.length >= 25 && txt.length <= 420 && paragraphs.length < 14) {
      if (!paragraphs.includes(txt)) paragraphs.push(txt);
    }
  });

  const ctas: string[] = [];
  $("a[href], button").each((_, el) => {
    const txt = $(el).text().replace(/\s+/g, " ").trim();
    const cls = ($(el).attr("class") || "").toLowerCase();
    const isBtn =
      el.tagName === "button" ||
      /btn|button|cta|primary/.test(cls);
    if (isBtn && txt.length >= 2 && txt.length <= 48 && ctas.length < 12) {
      if (!ctas.includes(txt)) ctas.push(txt);
    }
  });

  const navItems: string[] = [];
  $("header a, nav a").each((_, el) => {
    const txt = $(el).text().replace(/\s+/g, " ").trim();
    if (txt.length >= 2 && txt.length <= 30 && navItems.length < 10) {
      if (!navItems.includes(txt)) navItems.push(txt);
    }
  });

  const bodyText = $("body").text().replace(/\s+/g, " ").trim();
  const rankedColors: RankedColorToken[] = [...colorCounts.entries()]
    .map(([hex, info]) => ({
      hex,
      count: info.count,
      contexts: [...info.contexts],
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 18);

  const signalRichness =
    rankedColors.length +
    fontSet.size * 2 +
    cssVars.size +
    headings.length +
    inlineSvgs.length * 2;
  const siteComplexity: ExtractedWebsiteSignals["siteComplexity"] =
    signalRichness >= 28 ? "rich" : signalRichness >= 12 ? "moderate" : "minimal";

  return {
    url: baseUrl,
    title,
    description,
    themeColor,
    ogImageUrl,
    stylesheetUrls,
    subpageUrls,
    cssVariables: [...cssVars.entries()].map(([name, value]) => ({ name, value })),
    colors: rankedColors,
    fonts: [...fontSet],
    fontSizes: [...fontSizeSet],
    lineHeights: [...lineHeightSet],
    shadows: [...shadowSet],
    containerWidths: [...containerWidthSet],
    hasDarkMode,
    componentSignatures,
    easings: [...easingSet],
    durations: [...durationSet],
    radii: [...radiusSet],
    inlineSvgs,
    logoImageUrls,
    headings,
    paragraphs,
    ctas,
    navItems,
    rawTextChars: bodyText.length,
    siteComplexity,
  };
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = 7000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,text/css,application/xhtml+xml,*/*;q=0.8",
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchImageInlinePart(
  url: string,
  label: string
): Promise<InlineImagePart | null> {
  try {
    validatePublicUrl(url);
    const res = await fetchWithTimeout(url, 4500);
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") || "").split(";")[0].trim();
    if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(ct)) {
      return null;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > 1_500_000) return null;
    return {
      mimeType: ct,
      base64Data: buf.toString("base64"),
      label,
    };
  } catch {
    return null;
  }
}

export async function crawlWebsiteBrandSignals(
  inputUrl: string
): Promise<WebsiteCrawlResult> {
  const validated = validatePublicUrl(inputUrl);
  const pagesCrawled: string[] = [];

  // Run Tavily Extract + domain Search in parallel with direct HTML crawl (when TAVILY_API_KEY is set)
  const tavilyPromise = fetchTavilyBrandIntel(validated.toString()).catch(
    () => null
  );

  let rootHtml = "";
  let finalUrl = validated.toString();
  let directFetchBlockedMsg: string | null = null;
  try {
    const res = await fetchWithTimeout(finalUrl, 8000);
    finalUrl = res.url || finalUrl;
    if (res.status === 403 || res.status === 429) {
      directFetchBlockedMsg = `Target site returned HTTP ${res.status} (automated fetch restricted).`;
    } else if (!res.ok) {
      directFetchBlockedMsg = `Could not fetch ${finalUrl} (HTTP ${res.status}).`;
    } else {
      rootHtml = (await res.text()).slice(0, 600_000);
      pagesCrawled.push(finalUrl);
    }
  } catch (err) {
    directFetchBlockedMsg =
      err instanceof Error ? `Fetch failed: ${err.message}.` : "Network fetch failed.";
  }

  // Detect common anti-bot or empty JS-only shell
  if (
    !directFetchBlockedMsg &&
    /cf-browser-verification|Just a moment\.\.\.|Enable JavaScript and cookies to continue/i.test(
      rootHtml
    )
  ) {
    directFetchBlockedMsg = "This website uses an anti-bot challenge page.";
    rootHtml = "";
  }

  // If direct fetch failed or was blocked, check whether Tavily recovered clean page content!
  if (directFetchBlockedMsg && !rootHtml) {
    const tavily = await tavilyPromise;
    if (!tavily) {
      return {
        status: "blocked_or_empty",
        message: `${directFetchBlockedMsg} You can paste HTML or drop a screenshot below to onboard anyway.`,
        pagesCrawled: [],
        signals: null,
        imagesForVision: [],
      };
    }

    const parsedMd = extractTextSignalsFromTavilyMarkdown(tavily.extractedMarkdown);
    const tavilyPages = [
      finalUrl,
      ...tavily.discoveredPages.map((p) => p.url),
    ].filter((u, idx, arr) => arr.indexOf(u) === idx);
    const rendered = await captureRenderedPageScreenshot(finalUrl).catch(
      () => null
    );
    const imagesForVision: InlineImagePart[] = [];
    if (rendered) {
      imagesForVision.push(rendered.screenshot);
      if (rendered.sectionScreenshot) imagesForVision.push(rendered.sectionScreenshot);
      if (rendered.contrastBandScreenshot) {
        imagesForVision.push(rendered.contrastBandScreenshot);
      }
    }
    const syntheticSignals: ExtractedWebsiteSignals = {
      url: finalUrl,
      title: rendered?.renderedTitle || new URL(finalUrl).hostname,
      description: parsedMd.paragraphs[0]?.slice(0, 220) || "",
      themeColor: null,
      ogImageUrl: tavily.images[0] || null,
      stylesheetUrls: [],
      subpageUrls: tavily.discoveredPages.map((p) => p.url),
      cssVariables: rendered?.capturedCssVariables ?? [],
      colors: (rendered?.areaWeightedPalette ?? []).map((p) => ({
        hex: p.hex,
        count: Math.max(10, p.areaPct * 2),
        contexts: [p.role],
      })),
      fonts: rendered?.loadedFonts ?? [],
      fontFaceCss: rendered?.fontFaceCss || undefined,
      loadedFonts: rendered?.loadedFonts,
      computedStyles: rendered?.computedStyles,
      gradients: rendered?.gradients,
      surfaceBands: rendered?.surfaceBands,
      radiusScale: rendered?.radiusScale,
      spacingRhythm: rendered?.spacingRhythm,
      componentBlueprints: rendered?.componentBlueprints,
      areaWeightedPalette: rendered?.areaWeightedPalette,
      easings: [],
      durations: [],
      radii: (rendered?.radiusScale ?? []).map((r) => r.value),
      inlineSvgs: rendered?.renderedLogoSvg
        ? [{ title: "Primary Brand Logo", svg: rendered.renderedLogoSvg }]
        : [],
      logoImageUrls: tavily.favicon ? [tavily.favicon] : [],
      headings: parsedMd.headings,
      paragraphs: parsedMd.paragraphs,
      ctas: [],
      navItems: [],
      rawTextChars: tavily.extractedMarkdown.length,
      siteComplexity:
        tavily.extractedMarkdown.length > 2500 ? "rich" : "moderate",
    };

    return {
      status: "ok",
      message: `Recovered via Tavily Extract (${tavilyPages.length} page(s))${rendered ? " + Playwright Visual DNA" : ""}.`,
      pagesCrawled: tavilyPages,
      signals: syntheticSignals,
      imagesForVision,
      capturedScreenshotDataUrl: rendered?.previewDataUrl ?? null,
      sectionScreenshotDataUrl: rendered?.sectionPreviewDataUrl ?? null,
      contrastBandScreenshotDataUrl: rendered?.contrastBandPreviewDataUrl ?? null,
      tavilyIntel: tavily.summaryForPrompt,
    };
  }

  // First pass on root HTML to find linked CSS & subpages
  const initialSignals = extractSignalsFromHtml(rootHtml, finalUrl);

  // Fetch up to 4 external CSS stylesheets + up to 3 subpages in parallel
  const cssTexts: string[] = [];
  const cssResults = await Promise.allSettled(
    initialSignals.stylesheetUrls.slice(0, 4).map(async (cssUrl) => {
      validatePublicUrl(cssUrl);
      const r = await fetchWithTimeout(cssUrl, 4000);
      if (!r.ok) return "";
      return (await r.text()).slice(0, 260_000);
    })
  );
  for (const r of cssResults) {
    if (r.status === "fulfilled" && r.value) cssTexts.push(r.value);
  }

  const subpageHtmls: Array<{ url: string; html: string }> = [];
  const subResults = await Promise.allSettled(
    initialSignals.subpageUrls.slice(0, 3).map(async (subUrl) => {
      validatePublicUrl(subUrl);
      const r = await fetchWithTimeout(subUrl, 4500);
      if (!r.ok) return null;
      const html = (await r.text()).slice(0, 300_000);
      return { url: subUrl, html };
    })
  );
  for (const r of subResults) {
    if (r.status === "fulfilled" && r.value) {
      subpageHtmls.push(r.value);
      pagesCrawled.push(r.value.url);
    }
  }

  // Combine extracted signals across root + subpages + stylesheets
  const merged = extractSignalsFromHtml(rootHtml, finalUrl, cssTexts);
  for (const sub of subpageHtmls) {
    const subSig = extractSignalsFromHtml(sub.html, sub.url);
    for (const h of subSig.headings) {
      if (!merged.headings.includes(h) && merged.headings.length < 24) {
        merged.headings.push(h);
      }
    }
    for (const p of subSig.paragraphs) {
      if (!merged.paragraphs.includes(p) && merged.paragraphs.length < 20) {
        merged.paragraphs.push(p);
      }
    }
    for (const f of subSig.fonts) {
      if (!merged.fonts.includes(f) && merged.fonts.length < 18) {
        merged.fonts.push(f);
      }
    }
    for (const c of subSig.colors) {
      const existing = merged.colors.find((x) => x.hex === c.hex);
      if (existing) existing.count += c.count;
      else if (merged.colors.length < 22) merged.colors.push(c);
    }
    if (merged.inlineSvgs.length < 4) {
      const fp = (s: string) =>
        s
          .replace(/\s+(?:id|class|style|data-[a-z0-9-]+|aria-[a-z0-9-]+)\s*=\s*(?:"[^"]*"|'[^']*')/gi, "")
          .replace(/\s+/g, " ")
          .trim();
      for (const svg of subSig.inlineSvgs) {
        if (!merged.inlineSvgs.some((s) => fp(s.svg) === fp(svg.svg))) {
          merged.inlineSvgs.push(svg);
        }
      }
    }
  }
  merged.colors.sort((a, b) => b.count - a.count);

  // If no inline SVG logo was found, fetch any external .svg logo referenced by <img> or <link>
  if (merged.inlineSvgs.length === 0) {
    const svgLogoUrls = merged.logoImageUrls.filter((u) =>
      /\.svg(\?|$)/i.test(u)
    );
    for (const svgUrl of svgLogoUrls.slice(0, 2)) {
      try {
        validatePublicUrl(svgUrl);
        const r = await fetchWithTimeout(svgUrl, 4000);
        if (!r.ok) continue;
        const text = (await r.text()).trim();
        if (text.startsWith("<svg") && text.length <= 24_000) {
          merged.inlineSvgs.push({
            title: "Official SVG Logo",
            svg: text,
          });
        }
      } catch {
        // ignore failed SVG fetch
      }
    }
  }

  // Try real rendered screenshot capture first (if Playwright/Chrome is available)
  const imagesForVision: InlineImagePart[] = [];
  let capturedScreenshotDataUrl: string | null = null;
  let sectionScreenshotDataUrl: string | null = null;
  let contrastBandScreenshotDataUrl: string | null = null;
  const rendered = await captureRenderedPageScreenshot(finalUrl);
  if (rendered) {
    imagesForVision.push(rendered.screenshot);
    capturedScreenshotDataUrl = rendered.previewDataUrl;
    if (rendered.sectionScreenshot) {
      imagesForVision.push(rendered.sectionScreenshot);
      sectionScreenshotDataUrl = rendered.sectionPreviewDataUrl ?? null;
    }
    if (rendered.contrastBandScreenshot) {
      imagesForVision.push(rendered.contrastBandScreenshot);
      contrastBandScreenshotDataUrl = rendered.contrastBandPreviewDataUrl ?? null;
    }
    if (rendered.fontFaceCss) {
      merged.fontFaceCss = rendered.fontFaceCss;
    }
    if (rendered.loadedFonts.length > 0) {
      merged.loadedFonts = rendered.loadedFonts;
      for (const lf of rendered.loadedFonts) {
        if (!merged.fonts.includes(lf)) {
          merged.fonts.unshift(lf);
        }
      }
    }
    if (rendered.gradients.length > 0) {
      merged.gradients = rendered.gradients;
    }
    if (rendered.surfaceBands.length > 0) {
      merged.surfaceBands = rendered.surfaceBands;
    }
    if (rendered.radiusScale.length > 0) {
      merged.radiusScale = rendered.radiusScale;
      for (const r of rendered.radiusScale) {
        if (!merged.radii.includes(r.value)) {
          merged.radii.unshift(r.value);
        }
      }
    }
    if (rendered.spacingRhythm) {
      merged.spacingRhythm = rendered.spacingRhythm;
      if (
        rendered.spacingRhythm.containerMaxWidth &&
        !(merged.containerWidths ?? []).includes(
          rendered.spacingRhythm.containerMaxWidth
        )
      ) {
        merged.containerWidths = [
          rendered.spacingRhythm.containerMaxWidth,
          ...(merged.containerWidths ?? []),
        ];
      }
    }
    if (rendered.componentBlueprints.length > 0) {
      merged.componentBlueprints = rendered.componentBlueprints;
    }
    if (rendered.areaWeightedPalette.length > 0) {
      merged.areaWeightedPalette = rendered.areaWeightedPalette;
      // Strongly boost rendered area-weighted palette colors over static CSS string noise
      for (const aw of rendered.areaWeightedPalette) {
        const boost = Math.max(12, aw.areaPct * 2);
        const existing = merged.colors.find((c) => c.hex === aw.hex);
        if (existing) {
          existing.count += boost;
          if (!existing.contexts.includes(aw.role)) existing.contexts.push(aw.role);
        } else {
          merged.colors.unshift({
            hex: aw.hex,
            count: boost,
            contexts: [aw.role],
          });
        }
      }
    }
    if (rendered.capturedCssVariables.length > 0) {
      for (const cv of rendered.capturedCssVariables) {
        if (
          !merged.cssVariables.some((v) => v.name === cv.name) &&
          merged.cssVariables.length < 140
        ) {
          merged.cssVariables.push(cv);
        }
      }
    }
    if (rendered.renderedLogoSvg && merged.inlineSvgs.length === 0) {
      merged.inlineSvgs.push({
        title: "Primary Brand Logo",
        svg: rendered.renderedLogoSvg,
      });
    }
    if (rendered.computedStyles.length > 0) {
      merged.computedStyles = rendered.computedStyles;
      // Inject real computed fonts & colors with high priority
      for (const cs of rendered.computedStyles) {
        const primaryFont = cs.fontFamily
          .split(",")[0]
          ?.replace(/['"]/g, "")
          .trim();
        if (
          primaryFont &&
          !/^(sans-serif|serif|monospace|system-ui|-apple-system|BlinkMacSystemFont|Segoe UI|Roboto|Arial)$/i.test(
            primaryFont
          ) &&
          !merged.fonts.includes(primaryFont)
        ) {
          merged.fonts.unshift(primaryFont);
        }
        const bgHex = normalizeColorToHex(cs.backgroundColor);
        if (bgHex) {
          const existing = merged.colors.find((c) => c.hex === bgHex);
          const ctx = cs.tag === "primary_cta" ? "accent" : "background";
          if (existing) {
            existing.count += 10;
            if (!existing.contexts.includes(ctx)) existing.contexts.push(ctx);
          } else {
            merged.colors.unshift({ hex: bgHex, count: 10, contexts: [ctx] });
          }
        }
        const fgHex = normalizeColorToHex(cs.color);
        if (fgHex) {
          const existing = merged.colors.find((c) => c.hex === fgHex);
          if (existing) {
            existing.count += 8;
            if (!existing.contexts.includes("text")) existing.contexts.push("text");
          } else {
            merged.colors.unshift({ hex: fgHex, count: 8, contexts: ["text"] });
          }
        }
      }
      merged.colors.sort((a, b) => b.count - a.count);
    }
  }

  // Only fetch OG/logo raster fallback if Playwright did not already capture multi-viewport screenshots
  if (imagesForVision.length < 2) {
    const imageCandidates = [
      merged.ogImageUrl ? { url: merged.ogImageUrl, label: "Website OG / Hero image" } : null,
      merged.logoImageUrls[0]
        ? { url: merged.logoImageUrls[0], label: "Logo image asset" }
        : null,
    ].filter((x): x is { url: string; label: string } => x !== null);

    for (const cand of imageCandidates) {
      const img = await fetchImageInlinePart(cand.url, cand.label);
      if (img) imagesForVision.push(img);
    }
  }

  // Merge Tavily Extract + Domain Brand Search intelligence when available
  const tavily = await tavilyPromise;
  if (tavily) {
    const parsedMd = extractTextSignalsFromTavilyMarkdown(tavily.extractedMarkdown);
    for (const h of parsedMd.headings) {
      if (!merged.headings.includes(h) && merged.headings.length < 24) {
        merged.headings.push(h);
      }
    }
    for (const p of parsedMd.paragraphs) {
      if (!merged.paragraphs.includes(p) && merged.paragraphs.length < 20) {
        merged.paragraphs.push(p);
      }
    }
    for (const dp of tavily.discoveredPages) {
      if (!pagesCrawled.includes(dp.url)) {
        pagesCrawled.push(dp.url);
      }
    }
    if (tavily.favicon && !merged.logoImageUrls.includes(tavily.favicon)) {
      merged.logoImageUrls.push(tavily.favicon);
    }
  }

  const sparseSpa =
    merged.rawTextChars < 120 &&
    merged.colors.length === 0 &&
    merged.fonts.length === 0 &&
    !tavily;

  return {
    status: sparseSpa ? "partial" : "ok",
    message: sparseSpa
      ? "Minimal static HTML detected (likely JS-rendered SPA). Extracted metadata & visual cues; proactively synthesizing missing brand layers."
      : `Crawled ${pagesCrawled.length} page(s) and ${cssTexts.length} stylesheet(s)${tavily ? " + Tavily web extract" : ""}${rendered ? ` + deep browser DNA (${rendered.computedStyles.length} recipes, ${rendered.componentBlueprints.length} blueprints)` : ""}.`,
    pagesCrawled,
    signals: merged,
    imagesForVision,
    capturedScreenshotDataUrl,
    sectionScreenshotDataUrl,
    contrastBandScreenshotDataUrl,
    tavilyIntel: tavily?.summaryForPrompt ?? null,
  };
}
