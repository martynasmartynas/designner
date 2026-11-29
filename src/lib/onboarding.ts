import { z } from "zod";
import { differenceEuclidean, parse as parseColor, wcagLuminance } from "culori";
import { generateStructuredJson, hasGeminiKey, type InlineImagePart } from "./gemini";
import { slugify } from "@/db/repository";
import type {
  BrandMode,
  OnboardingDraft,
  RuleCategory,
  RuleOrigin,
  RuleStrictness,
} from "./types";
import {
  crawlWebsiteBrandSignals,
  extractSignalsFromHtml,
  type ExtractedWebsiteSignals,
} from "./url-ingestor";
import {
  fetchFigmaFileVariables,
  parseFigmaVariablesJson,
} from "./ingestors/figma-ingestor";
import { parseCssOrTailwindSource } from "./ingestors/code-ingestor";
import { parseBrandPdfOrDoc } from "./ingestors/pdf-ingestor";
import {
  buildSafeFontStack,
  pickReadableForeground,
  sanitizeExemplarHtml,
} from "./exemplar-utils";

export interface UploadedOnboardingFile {
  name: string;
  mimeType: string;
  content: string; // base64 for binary/images, raw text/svg for text/svg
}

export interface TasteInterviewInput {
  companyName: string;
  description: string;
  audience?: string;
  warmVsSwiss: number; // 0-100
  restrainedVsExpressive: number; // 0-100
  dryVsPlayful: number; // 0-100
  mode?: BrandMode;
}

export interface OnboardingRequest {
  mode: "url" | "files" | "interview" | "figma" | "code";
  url?: string;
  rawHtml?: string;
  figmaJson?: string;
  figmaFileKey?: string;
  figmaToken?: string;
  codeSource?: string;
  notes?: string;
  brandNameHint?: string;
  preferredMode?: BrandMode;
  files?: UploadedOnboardingFile[];
  interview?: TasteInterviewInput;
  apiKeyOverride?: string | null;
}

const GeminiOnboardingSchema = z.object({
  name: z.string(),
  tagline: z.string(),
  recommendedMode: z.enum(["startup", "enterprise"]),
  philosophy: z.string(),
  audience: z.string(),
  keywords: z.array(z.string()).min(2),
  antiKeywords: z.array(z.string()).min(2),
  tensions: z
    .array(
      z.object({
        left: z.string(),
        right: z.string(),
        position: z.number().min(0).max(100),
        note: z.string(),
      })
    )
    .min(2),
  colorProportions: z
    .array(
      z.object({
        role: z.string(),
        hex: z.string(),
        name: z.string(),
        percentage: z.number().min(1).max(100),
      })
    )
    .min(3),
  voiceSliders: z
    .array(
      z.object({
        trait: z.string(),
        lowLabel: z.string(),
        highLabel: z.string(),
        value: z.number().min(0).max(100),
      })
    )
    .min(2),
  bannedWords: z.array(z.string()).min(3),
  voiceDo: z.array(z.string()).min(2),
  voiceDont: z.array(z.string()).min(2),
  rules: z
    .array(
      z.object({
        category: z.enum([
          "color",
          "typography",
          "spacing_layout",
          "motion",
          "imagery",
          "voice",
          "logo",
        ]),
        key: z.string(),
        name: z.string(),
        value: z.record(z.string(), z.unknown()),
        guidance: z.string(),
        antiPattern: z.string(),
        strictness: z.enum(["locked", "guided", "flexible"]),
        origin: z.enum(["observed", "inferred", "manual", "agent_proposed"]),
        confidence: z.number().min(0).max(1),
        sourceNote: z.string(),
      })
    )
    .min(5),
  exemplar: z.object({
    title: z.string(),
    headline: z.string(),
    eyebrow: z.string(),
    body: z.string(),
    cta: z.string(),
    html: z.string().optional(),
    annotations: z.array(
      z.object({
        label: z.string(),
        rationale: z.string(),
      })
    ),
  }),
  candidates: z.array(
    z.object({
      bucket: z.enum(["observed", "inferred", "filtered_noise"]),
      category: z.enum([
        "color",
        "typography",
        "spacing_layout",
        "motion",
        "imagery",
        "voice",
        "logo",
        "general",
      ]),
      title: z.string(),
      rawValue: z.string(),
      reason: z.string(),
    })
  ),
  components: z
    .array(
      z.object({
        name: z.string(),
        category: z.enum(["component", "pattern"]).default("component"),
        description: z.string().default(""),
        usageDo: z.string().default(""),
        usageDont: z.string().default(""),
        a11yRequirements: z.string().default(""),
        tokenKeys: z.array(z.string()).default([]),
        exampleCode: z.string().default(""),
      })
    )
    .optional(),
  generatedSvgLogo: z.string().optional(),
});

function buildFallbackMonogramSvg(
  name: string,
  bgHex: string,
  fgHex: string,
  accentHex: string
): string {
  const initial = (name.trim()[0] || "D").toUpperCase();
  const safeName = name.replace(/[<>&"]/g, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 44" fill="none">
  <rect x="2" y="6" width="32" height="32" rx="4" fill="${fgHex}"/>
  <text x="18" y="28" text-anchor="middle" fill="${bgHex}" font-family="Georgia, serif" font-size="18" font-weight="600">${initial}</text>
  <circle cx="30" cy="10" r="3.5" fill="${accentHex}"/>
  <text x="46" y="29" fill="${fgHex}" font-family="system-ui, sans-serif" font-size="20" font-weight="600" letter-spacing="-0.4">${safeName}</text>
</svg>`;
}

function classifyPaletteFromExtracted(
  signals: ExtractedWebsiteSignals | null
): {
  bg: string;
  fg: string;
  accent: string;
  surface: string;
  noiseColors: string[];
} {
  if (!signals || signals.colors.length === 0) {
    return {
      bg: "#F6F3EC",
      fg: "#161513",
      accent: "#C84B31",
      surface: "#ECE7DC",
      noiseColors: [],
    };
  }

  const parsed = signals.colors
    .map((c) => {
      const col = parseColor(c.hex);
      const lum = col ? wcagLuminance(col) : 0.5;
      const chroma = col && "r" in col ? Math.max(col.r, col.g, col.b) - Math.min(col.r, col.g, col.b) : 0;
      return { ...c, lum, chroma };
    })
    .filter((c) => Number.isFinite(c.lum));

  const bgCand =
    parsed.find((c) => c.contexts.includes("background")) ||
    parsed.find((c) => c.lum > 0.78) ||
    parsed[0];
  const isDarkBg = (bgCand?.lum ?? 0.9) < 0.35;

  const fgCand =
    parsed.find(
      (c) =>
        c.hex !== bgCand?.hex &&
        (isDarkBg ? c.lum > 0.72 : c.lum < 0.25)
    ) || (isDarkBg ? { hex: "#F8FAFC" } : { hex: "#141413" });

  const accentCand =
    parsed.find(
      (c) =>
        c.hex !== bgCand?.hex &&
        c.hex !== fgCand.hex &&
        (c.contexts.includes("accent") || c.chroma > 0.22)
    ) || { hex: isDarkBg ? "#38BDF8" : "#C84B31" };

  const surfaceCand =
    parsed.find(
      (c) =>
        c.hex !== bgCand?.hex &&
        c.hex !== fgCand.hex &&
        c.hex !== accentCand.hex &&
        Math.abs(c.lum - (bgCand?.lum ?? 0.9)) < 0.16
    ) || { hex: isDarkBg ? "#151922" : "#EDE9E0" };

  const chosen = [bgCand?.hex, fgCand.hex, accentCand.hex, surfaceCand.hex];
  const diff = differenceEuclidean("oklch");
  const noiseColors = parsed
    .filter((c) => {
      if (chosen.includes(c.hex)) return false;
      const p = parseColor(c.hex);
      if (!p) return false;
      // Flag near-duplicate grays or stray low-frequency outliers
      return c.count <= 2 || chosen.some((ch) => {
        const cp = ch ? parseColor(ch) : undefined;
        return cp ? diff(p, cp) < 0.08 : false;
      });
    })
    .map((c) => c.hex)
    .slice(0, 4);

  return {
    bg: bgCand?.hex || "#F6F3EC",
    fg: fgCand.hex,
    accent: accentCand.hex,
    surface: surfaceCand.hex,
    noiseColors,
  };
}

function buildDeterministicDraft(
  req: OnboardingRequest,
  signals: ExtractedWebsiteSignals | null,
  crawlMessage: string,
  crawlStatus: OnboardingDraft["crawlReport"]["status"],
  pagesCrawled: string[]
): OnboardingDraft {
  const interview = req.interview;
  const rawName =
    req.brandNameHint?.trim() ||
    interview?.companyName?.trim() ||
    (signals?.title ? signals.title.split(/[|\-–—·:]/)[0].trim() : "") ||
    (req.url ? new URL(req.url.startsWith("http") ? req.url : `https://${req.url}`).hostname.replace(/^www\./, "").split(".")[0] : "Studio Brand");

  const name = rawName.slice(0, 44) || "Untitled Brand";
  const palette = classifyPaletteFromExtracted(signals);

  // Use interview sliders when running 0-to-1 mode
  if (interview) {
    if (interview.warmVsSwiss > 65) {
      palette.bg = "#0E1116";
      palette.fg = "#F4F6F9";
      palette.surface = "#181D26";
      palette.accent = "#2563EB";
    } else if (interview.warmVsSwiss < 40) {
      palette.bg = "#F7F4ED";
      palette.fg = "#171614";
      palette.surface = "#ECE6DA";
      palette.accent = "#B94A2F";
    }
  }

  const displayFont = signals?.fonts[0] || (interview && interview.warmVsSwiss > 60 ? "Space Grotesk" : "Newsreader");
  const bodyFont = signals?.fonts[1] || signals?.fonts[0] || "Plus Jakarta Sans";
  const monoFont = signals?.fonts.find((f) => /mono|code|plex/i.test(f)) || "JetBrains Mono";
  const primaryEase = signals?.easings[0] || "cubic-bezier(0.22, 1, 0.36, 1)";
  const primaryRadius = signals?.radii[0] || "6px";

  const tagline =
    signals?.description ||
    interview?.description ||
    signals?.headings[0] ||
    `${name} — unified brand & design language.`;

  const heroHeadline = signals?.headings[0] || `${name}, built with clarity.`;
  const heroBody =
    signals?.paragraphs[0] ||
    tagline ||
    `${name} gives teams a calm, unambiguous surface to ship work that looks and sounds unmistakably yours.`;
  const heroCta = signals?.ctas[0] || "Explore Platform";

  const assets: OnboardingDraft["assets"] = [];
  if (signals?.inlineSvgs.length) {
    const primarySvg = signals.inlineSvgs[0];
    assets.push({
      kind: "logo_primary",
      title: primarySvg.title,
      mimeType: "image/svg+xml",
      content: primarySvg.svg,
      usageGuidance: `Extracted directly from ${signals.url}. Preserve aspect ratio and clear space.`,
      doNotRules: "Do not recolor or apply drop shadows.",
    });
  } else {
    assets.push({
      kind: "logo_primary",
      title: `${name} Synthesized Monogram`,
      mimeType: "image/svg+xml",
      content: buildFallbackMonogramSvg(name, palette.bg, palette.fg, palette.accent),
      usageGuidance: "Generated placeholder mark reflecting brand colors until custom SVG is uploaded.",
      doNotRules: "Replace or refine inside Studio Logos & Marks.",
    });
  }

  // Also include uploaded SVG files as brand assets
  for (const f of req.files || []) {
    if (f.mimeType === "image/svg+xml" || f.name.toLowerCase().endsWith(".svg")) {
      assets.push({
        kind: assets.length === 0 ? "logo_primary" : "logo_mark",
        title: f.name,
        mimeType: "image/svg+xml",
        content: f.content,
        usageGuidance: "Uploaded brand mark.",
        doNotRules: "Maintain clear space and official proportions.",
      });
    }
  }

  const candidates: OnboardingDraft["candidates"] = [
    ...(signals?.colors.slice(0, 3).map((c) => ({
      bucket: "observed" as const,
      category: "color" as const,
      title: `Observed Color ${c.hex}`,
      rawValue: `${c.hex} (${c.count} occurrences${c.contexts.length ? ` in ${c.contexts.join(", ")}` : ""})`,
      reason: "Promoted into canonical semantic palette.",
      status: "accepted" as const,
    })) ?? []),
    ...(signals?.fonts.slice(0, 2).map((f) => ({
      bucket: "observed" as const,
      category: "typography" as const,
      title: `Observed Font ${f}`,
      rawValue: f,
      reason: "Extracted from stylesheet / Google Font link.",
      status: "accepted" as const,
    })) ?? []),
    {
      bucket: "inferred",
      category: "motion",
      title: signals?.easings[0] ? "Observed Motion Curve" : "Synthesized Motion Physics",
      rawValue: primaryEase,
      reason: signals?.easings[0]
        ? "Formalized into primary interaction easing token."
        : "Site gave minimal motion clues; synthesized crisp non-bouncy deceleration.",
      status: "accepted",
    },
    ...palette.noiseColors.map((hex) => ({
      bucket: "filtered_noise" as const,
      category: "color" as const,
      title: `Filtered Color Outlier ${hex}`,
      rawValue: hex,
      reason: "Near-duplicate or stray low-frequency color filtered out to keep palette disciplined.",
      status: "rejected" as const,
    })),
  ];

  const rules: OnboardingDraft["rules"] = [
    {
      category: "color",
      key: "color-bg",
      name: "Primary Canvas",
      value: { hex: palette.bg, role: "background", proportionPct: 68, contrastWith: palette.fg },
      guidance: "Primary background canvas across landing pages and outbound surfaces.",
      antiPattern: "Avoid swapping for unrelated framework grays or off-brand gradients.",
      strictness: "locked",
      origin: signals?.colors.length ? "observed" : "inferred",
      confidence: signals?.colors.length ? 0.92 : 0.78,
      sourceNote: signals?.colors.length ? "Ranked top surface color on site." : "Synthesized baseline canvas.",
      sortOrder: 1,
    },
    {
      category: "color",
      key: "color-ink",
      name: "Primary Ink",
      value: { hex: palette.fg, role: "ink", proportionPct: 20, contrastWith: palette.bg },
      guidance: "Primary foreground color for headlines, body copy, and crisp borders.",
      antiPattern: "Never drop below WCAG AA 4.5:1 contrast against background.",
      strictness: "locked",
      origin: signals?.colors.length ? "observed" : "inferred",
      confidence: 0.91,
      sourceNote: "Primary foreground ink.",
      sortOrder: 2,
    },
    {
      category: "color",
      key: "color-accent",
      name: "Primary Brand Accent",
      value: { hex: palette.accent, role: "accent", proportionPct: 7, contrastWith: palette.bg },
      guidance: "Reserve for primary CTAs, active indicators, and high-signal accents (<10% area).",
      antiPattern: "Never overuse accent across large background cards.",
      strictness: "guided",
      origin: signals?.colors.length ? "observed" : "inferred",
      confidence: 0.86,
      sourceNote: "Extracted interactive accent hue.",
      sortOrder: 3,
    },
    {
      category: "color",
      key: "color-surface",
      name: "Secondary Surface",
      value: { hex: palette.surface, role: "surface", proportionPct: 5, contrastWith: palette.fg },
      guidance: "Secondary container surface for spec cards and callouts.",
      antiPattern: "Avoid muddy drop shadows; keep surface separation clean.",
      strictness: "guided",
      origin: "inferred",
      confidence: 0.82,
      sourceNote: "Harmonized surface tint.",
      sortOrder: 4,
    },
    {
      category: "typography",
      key: "type-display",
      name: "Display Heading Type",
      value: {
        role: "display",
        fontFamily: displayFont,
        fallbackStack: `'${displayFont}', system-ui, sans-serif`,
        weights: [500, 600],
        scaleRem: "3rem",
        lineHeight: "1.08",
        letterSpacing: "-0.025em",
        sampleText: heroHeadline,
      },
      guidance: `Use ${displayFont} with tight tracking for H1/H2 display moments.`,
      antiPattern: "Never fall back to unstyled system Arial/Times.",
      strictness: signals?.fonts.length ? "locked" : "guided",
      origin: signals?.fonts.length ? "observed" : "inferred",
      confidence: signals?.fonts.length ? 0.92 : 0.75,
      sourceNote: signals?.fonts.length ? `Observed '${displayFont}' on site.` : "Synthesized display pairing.",
      sortOrder: 10,
    },
    {
      category: "typography",
      key: "type-body",
      name: "Body UI Sans",
      value: {
        role: "body",
        fontFamily: bodyFont,
        fallbackStack: `'${bodyFont}', system-ui, sans-serif`,
        weights: [400, 500],
        scaleRem: "1rem",
        lineHeight: "1.6",
        letterSpacing: "0em",
        sampleText: heroBody,
      },
      guidance: "Readable prose capped around 60ch–65ch line length.",
      antiPattern: "Avoid walls of tiny low-contrast text.",
      strictness: "guided",
      origin: signals?.fonts[1] ? "observed" : "inferred",
      confidence: 0.84,
      sourceNote: "Body copy typography.",
      sortOrder: 11,
    },
    {
      category: "typography",
      key: "type-mono",
      name: "Technical Monospace",
      value: {
        role: "mono",
        fontFamily: monoFont,
        fallbackStack: `'${monoFont}', monospace`,
        weights: [400, 500],
        scaleRem: "0.75rem",
        lineHeight: "1.4",
        letterSpacing: "0.06em",
        sampleText: "SPEC // 01 // VERIFIED",
      },
      guidance: "Labels, metadata, and technical readouts.",
      antiPattern: "Do not set full narrative paragraphs in monospace.",
      strictness: "flexible",
      origin: "inferred",
      confidence: 0.78,
      sourceNote: "Standard metadata pairing.",
      sortOrder: 12,
    },
    {
      category: "motion",
      key: "motion-primary",
      name: "Primary Interaction Curve",
      value: {
        role: "primary_ease",
        cubicBezier: primaryEase,
        durationMs: 240,
        physicsNote: "Controlled deceleration without sluggish lag or cartoon bounce.",
      },
      guidance: "Use consistently across interactive buttons, panels, and state transitions.",
      antiPattern: "Avoid exaggerated bounce springs.",
      strictness: "guided",
      origin: signals?.easings.length ? "observed" : "inferred",
      confidence: signals?.easings.length ? 0.88 : 0.74,
      sourceNote: signals?.easings.length ? "Extracted from CSS transition rules." : "Proactively inferred motion physics.",
      sortOrder: 20,
    },
    {
      category: "spacing_layout",
      key: "layout-radius",
      name: "Corner Geometry",
      value: { role: "radius_card", cssValue: primaryRadius },
      guidance: `Keep card and button radii consistent around ${primaryRadius}.`,
      antiPattern: "Do not mix sharp 0px boxes with 28px pills on the same surface.",
      strictness: "guided",
      origin: signals?.radii.length ? "observed" : "inferred",
      confidence: 0.83,
      sourceNote: "Extracted or inferred from component borders.",
      sortOrder: 30,
    },
    {
      category: "voice",
      key: "voice-core",
      name: "Core Copy & Headline Cadence",
      value: {
        patternType: "cadence",
        exampleGood: heroHeadline,
        exampleBad: "Elevate your synergy with our seamless next-gen AI platform!",
      },
      guidance: "Write crisp, concrete copy grounded in what the product actually does.",
      antiPattern: "Ban generic AI marketing clichés and stacked exclamation points.",
      strictness: "locked",
      origin: signals?.headings.length ? "observed" : "inferred",
      confidence: 0.85,
      sourceNote: "Synthesized from site headlines and copy tone.",
      sortOrder: 40,
    },
  ];

  const exemplarHtml = `<section style="background:${palette.bg};color:${palette.fg};padding:56px 40px;font-family:'${bodyFont}',sans-serif;border:1px solid ${palette.surface};">
  <p style="font-family:'${monoFont}',monospace;font-size:11px;letter-spacing:0.1em;text-transform:uppercase;opacity:0.7;">${name.toUpperCase()} // LAUNCH</p>
  <h1 style="font-family:'${displayFont}',sans-serif;font-size:44px;line-height:1.08;letter-spacing:-0.025em;max-width:18ch;margin:14px 0;">${heroHeadline}</h1>
  <p style="font-size:17px;line-height:1.6;max-width:50ch;opacity:0.86;">${heroBody}</p>
  <a href="#start" style="display:inline-block;margin-top:24px;background:${palette.accent};color:${palette.bg};padding:12px 22px;border-radius:${primaryRadius};text-decoration:none;font-weight:500;transition:all 240ms ${primaryEase};">${heroCta}</a>
</section>`;

  return {
    name,
    slug: slugify(name),
    sourceUrl: req.url ? req.url.trim() : null,
    tagline,
    mode: req.preferredMode || interview?.mode || (signals?.siteComplexity === "rich" ? "enterprise" : "startup"),
    tasteSummary: {
      philosophy: `${name} projects clear, deliberate craft — anchored by ${palette.bg} surfaces, ${palette.fg} ink, and focused ${palette.accent} accents.`,
      audience: interview?.audience || "Builders, decision-makers, and customers evaluating quality.",
      keywords: ["intentional", "cohesive", "readable", "unmistakable"],
      antiKeywords: ["generic-template", "ai-slop", "visual-clutter"],
      tensions: [
        {
          left: "Warm Editorial",
          right: "Swiss Technical",
          position: interview?.warmVsSwiss ?? 52,
          note: "Balances human warmth with crisp hierarchy.",
        },
        {
          left: "Restrained",
          right: "Expressive",
          position: interview?.restrainedVsExpressive ?? 38,
          note: "Controlled accent budget so key actions stand out immediately.",
        },
        {
          left: "Dry & Concrete",
          right: "Playful",
          position: interview?.dryVsPlayful ?? 32,
          note: "Specific claims beat vague superlatives.",
        },
      ],
      colorProportions: [
        { role: "Primary Canvas", hex: palette.bg, name: "Canvas", percentage: 68 },
        { role: "Primary Ink", hex: palette.fg, name: "Ink", percentage: 20 },
        { role: "Brand Accent", hex: palette.accent, name: "Accent", percentage: 7 },
        { role: "Secondary Surface", hex: palette.surface, name: "Surface", percentage: 5 },
      ],
      voiceSliders: [
        { trait: "Register", lowLabel: "Casual", highLabel: "Editorial", value: 65 },
        { trait: "Density", lowLabel: "Spacious", highLabel: "Dense", value: 52 },
        { trait: "Confidence", lowLabel: "Soft", highLabel: "Decisive", value: 78 },
      ],
      bannedWords: ["delve", "unlock", "elevate", "seamless", "game-changer", "supercharge"],
      voiceDo: [
        "Lead with concrete product realities and clear outcomes.",
        "Keep headline hierarchy scannable and crisp.",
      ],
      voiceDont: [
        "Never fall back to generic AI buzzwords or hype exclamation marks.",
        "Avoid mixing unapproved accent colors into UI surfaces.",
      ],
      sourceSummary: {
        crawledPages: pagesCrawled,
        observedSignals: candidates.filter((c) => c.bucket === "observed").length,
        inferredSignals: candidates.filter((c) => c.bucket === "inferred").length,
        filteredNoiseCount: candidates.filter((c) => c.bucket === "filtered_noise").length,
        siteComplexity: signals?.siteComplexity || "minimal",
      },
    },
    rules,
    assets,
    exemplars: [
      {
        title: `${name} Hero Reference`,
        artifactType: "landing_page",
        verdict: "exemplary",
        content: exemplarHtml,
        previewDataUrl: null,
        annotations: [
          {
            label: "Canonical Token Ratio",
            rationale: `Applies ${palette.bg}/${palette.fg} balance with ${palette.accent} reserved for the CTA.`,
          },
        ],
      },
    ],
    candidates,
    crawlReport: {
      status: crawlStatus,
      message: crawlMessage,
      pagesCrawled,
      extractedFonts: signals?.fonts ?? [],
      extractedColors: signals?.colors.map((c) => c.hex) ?? [],
      extractedSvgsCount: signals?.inlineSvgs.length ?? 0,
      extractedImagesCount: 0,
      usedGemini: false,
    },
  };
}

function mergeExtractedSignals(
  base: ExtractedWebsiteSignals | null,
  incoming: ExtractedWebsiteSignals | null
): ExtractedWebsiteSignals | null {
  if (!incoming) return base;
  if (!base) return incoming;

  const mergedColors = [...base.colors];
  for (const c of incoming.colors) {
    const existing = mergedColors.find((x) => x.hex === c.hex);
    if (existing) {
      existing.count += c.count;
      for (const ctx of c.contexts) {
        if (!existing.contexts.includes(ctx)) existing.contexts.push(ctx);
      }
    } else {
      mergedColors.push({ ...c, contexts: [...c.contexts] });
    }
  }
  mergedColors.sort((a, b) => b.count - a.count);

  const dedup = <T,>(a: T[] = [], b: T[] = []): T[] => [...new Set([...a, ...b])];

  return {
    ...base,
    title: base.title || incoming.title,
    description: base.description || incoming.description,
    themeColor: base.themeColor || incoming.themeColor,
    ogImageUrl: base.ogImageUrl || incoming.ogImageUrl,
    cssVariables: [
      ...base.cssVariables,
      ...incoming.cssVariables.filter(
        (v) => !base.cssVariables.some((bv) => bv.name === v.name)
      ),
    ].slice(0, 120),
    colors: mergedColors.slice(0, 24),
    fonts: dedup(base.fonts, incoming.fonts).slice(0, 20),
    fontFaceCss: base.fontFaceCss || incoming.fontFaceCss,
    loadedFonts: dedup(base.loadedFonts, incoming.loadedFonts).slice(0, 14),
    computedStyles: base.computedStyles?.length
      ? base.computedStyles
      : incoming.computedStyles,
    gradients: dedup(base.gradients, incoming.gradients).slice(0, 12),
    surfaceBands: base.surfaceBands?.length
      ? base.surfaceBands
      : incoming.surfaceBands,
    radiusScale: base.radiusScale?.length
      ? base.radiusScale
      : incoming.radiusScale,
    spacingRhythm: base.spacingRhythm ?? incoming.spacingRhythm,
    componentBlueprints: base.componentBlueprints?.length
      ? base.componentBlueprints
      : incoming.componentBlueprints,
    areaWeightedPalette: base.areaWeightedPalette?.length
      ? base.areaWeightedPalette
      : incoming.areaWeightedPalette,
    fontSizes: dedup(base.fontSizes, incoming.fontSizes).slice(0, 18),
    lineHeights: dedup(base.lineHeights, incoming.lineHeights).slice(0, 14),
    shadows: dedup(base.shadows, incoming.shadows).slice(0, 12),
    containerWidths: dedup(base.containerWidths, incoming.containerWidths).slice(0, 12),
    hasDarkMode: Boolean(base.hasDarkMode || incoming.hasDarkMode),
    componentSignatures: [
      ...(base.componentSignatures ?? []),
      ...(incoming.componentSignatures ?? []).filter(
        (s) => !(base.componentSignatures ?? []).some((bs) => bs.kind === s.kind)
      ),
    ],
    easings: dedup(base.easings, incoming.easings).slice(0, 12),
    durations: dedup(base.durations, incoming.durations).slice(0, 12),
    radii: dedup(base.radii, incoming.radii).slice(0, 14),
    inlineSvgs: [
      ...base.inlineSvgs,
      ...incoming.inlineSvgs.filter(
        (s) => !base.inlineSvgs.some((bs) => bs.svg === s.svg)
      ),
    ].slice(0, 6),
    logoImageUrls: dedup(base.logoImageUrls, incoming.logoImageUrls).slice(0, 6),
    headings: dedup(base.headings, incoming.headings).slice(0, 24),
    paragraphs: dedup(base.paragraphs, incoming.paragraphs).slice(0, 20),
    ctas: dedup(base.ctas, incoming.ctas).slice(0, 14),
    navItems: dedup(base.navItems, incoming.navItems).slice(0, 12),
    rawTextChars: base.rawTextChars + incoming.rawTextChars,
    siteComplexity:
      base.siteComplexity === "rich" || incoming.siteComplexity === "rich"
        ? "rich"
        : base.siteComplexity === "moderate" || incoming.siteComplexity === "moderate"
          ? "moderate"
          : "minimal",
  };
}

export async function analyzeOnboarding(
  req: OnboardingRequest
): Promise<OnboardingDraft> {
  if (!hasGeminiKey(req.apiKeyOverride)) {
    throw new Error(
      "A Gemini API key is required to analyze and add a brand. Set GEMINI_API_KEY in .env.local or add your key in the Gemini API modal."
    );
  }

  let signals: ExtractedWebsiteSignals | null = null;
  const crawlMessages: string[] = [];
  let crawlStatus: OnboardingDraft["crawlReport"]["status"] = "manual";
  const pagesCrawled: string[] = [];
  const visionImages: InlineImagePart[] = [];
  let previewDataUrl: string | null = null;
  let sectionScreenshotDataUrl: string | null = null;
  let contrastBandScreenshotDataUrl: string | null = null;
  let tavilyResearch: string | null = null;

  // 1. Website URL crawl (can be combined with files & pasted text!)
  if (req.url?.trim()) {
    const crawl = await crawlWebsiteBrandSignals(req.url.trim());
    signals = mergeExtractedSignals(signals, crawl.signals);
    crawlMessages.push(crawl.message);
    crawlStatus = crawl.status;
    pagesCrawled.push(...crawl.pagesCrawled);
    visionImages.push(...crawl.imagesForVision);
    if (crawl.capturedScreenshotDataUrl) {
      previewDataUrl = crawl.capturedScreenshotDataUrl;
    }
    if (crawl.sectionScreenshotDataUrl) {
      sectionScreenshotDataUrl = crawl.sectionScreenshotDataUrl;
    }
    if (crawl.contrastBandScreenshotDataUrl) {
      contrastBandScreenshotDataUrl = crawl.contrastBandScreenshotDataUrl;
    }
    if (crawl.tavilyIntel) {
      tavilyResearch = crawl.tavilyIntel;
    }
  }

  // 2. Explicit Figma JSON / API
  if (req.figmaFileKey?.trim() && req.figmaToken?.trim()) {
    const res = await fetchFigmaFileVariables(
      req.figmaFileKey,
      req.figmaToken,
      req.brandNameHint
    );
    signals = mergeExtractedSignals(signals, res.signals);
    crawlMessages.push(`Imported ${res.tokenCount} Figma variables.`);
    crawlStatus = "ok";
    pagesCrawled.push("figma-api");
  } else if (req.figmaJson?.trim()) {
    const res = parseFigmaVariablesJson(req.figmaJson, req.brandNameHint);
    signals = mergeExtractedSignals(signals, res.signals);
    crawlMessages.push(`Imported ${res.tokenCount} Figma/W3C tokens.`);
    crawlStatus = "ok";
    pagesCrawled.push("figma-variables");
  }

  // 3. Explicit CSS / Tailwind source
  if (req.codeSource?.trim()) {
    const res = parseCssOrTailwindSource(req.codeSource, req.brandNameHint);
    signals = mergeExtractedSignals(signals, res.signals);
    crawlMessages.push(`Extracted ${res.extractedVarCount} CSS/Tailwind tokens.`);
    crawlStatus = "ok";
    pagesCrawled.push("codebase-tokens");
  }

  // 4. Explicit raw HTML
  if (req.rawHtml?.trim()) {
    signals = mergeExtractedSignals(
      signals,
      extractSignalsFromHtml(req.rawHtml, "https://uploaded-html.local")
    );
    crawlMessages.push("Parsed pasted HTML/CSS.");
    crawlStatus = "ok";
    pagesCrawled.push("pasted-html");
  }

  // 5. Auto-detect structured tokens/CSS/HTML inside pasted notes
  const uploadedTextNotes: string[] = [];
  if (req.notes?.trim()) {
    const rawNotes = req.notes.trim();
    uploadedTextNotes.push(rawNotes);
    if (rawNotes.startsWith("{") && rawNotes.endsWith("}")) {
      try {
        const res = parseFigmaVariablesJson(rawNotes, req.brandNameHint);
        if (res.tokenCount > 0) {
          signals = mergeExtractedSignals(signals, res.signals);
          crawlMessages.push(`Parsed ${res.tokenCount} pasted JSON tokens.`);
          crawlStatus = "ok";
        }
      } catch {
        // treat as plain notes
      }
    } else if (/@theme\b|:root\s*\{|--[a-zA-Z0-9_-]+\s*:/m.test(rawNotes)) {
      const res = parseCssOrTailwindSource(rawNotes, req.brandNameHint);
      if (res.extractedVarCount > 0) {
        signals = mergeExtractedSignals(signals, res.signals);
        crawlMessages.push(`Extracted ${res.extractedVarCount} pasted CSS/Tailwind tokens.`);
        crawlStatus = "ok";
      }
    } else if (/<(?:html|section|style|header|h1)\b/i.test(rawNotes)) {
      signals = mergeExtractedSignals(
        signals,
        extractSignalsFromHtml(rawNotes, "https://pasted-notes.local")
      );
      crawlMessages.push("Extracted signals from pasted HTML.");
      crawlStatus = "ok";
    }
  }

  // 6. Collect & merge ALL uploaded files (images, SVGs, JSON tokens, CSS/Tailwind, PDFs, Markdown)
  for (const file of req.files || []) {
    const lowerName = file.name.toLowerCase();
    if (file.mimeType === "image/svg+xml" || lowerName.endsWith(".svg")) {
      const svgSignals = extractSignalsFromHtml(file.content, "https://uploaded-svg.local");
      signals = mergeExtractedSignals(signals, svgSignals);
      pagesCrawled.push(file.name);
    } else if (file.mimeType.startsWith("image/")) {
      const base64Clean = file.content.replace(/^data:[^;]+;base64,/, "");
      visionImages.push({
        mimeType: file.mimeType,
        base64Data: base64Clean,
        label: `Uploaded visual: ${file.name}`,
      });
    } else if (lowerName.endsWith(".json")) {
      try {
        const res = parseFigmaVariablesJson(file.content, req.brandNameHint);
        signals = mergeExtractedSignals(signals, res.signals);
        crawlMessages.push(`Imported ${res.tokenCount} tokens from ${file.name}.`);
        crawlStatus = "ok";
        pagesCrawled.push(file.name);
      } catch {
        uploadedTextNotes.push(`--- File: ${file.name} ---\n${file.content.slice(0, 6000)}`);
      }
    } else if (/\.(css|js|ts|mjs|cjs)$/i.test(lowerName)) {
      const res = parseCssOrTailwindSource(file.content, req.brandNameHint);
      signals = mergeExtractedSignals(signals, res.signals);
      crawlMessages.push(`Extracted ${res.extractedVarCount} tokens from ${file.name}.`);
      crawlStatus = "ok";
      pagesCrawled.push(file.name);
    } else if (lowerName.endsWith(".pdf") || file.mimeType === "application/pdf") {
      // Attach PDF natively to Gemini multimodal input so it reads visual slides, swatches, gradients, and diagrams!
      const cleanedB64 = file.content.replace(/^data:[^;]+;base64,/, "").trim();
      const looksBase64 =
        /^[A-Za-z0-9+/=\s]+$/.test(cleanedB64.slice(0, 200)) &&
        cleanedB64.length >= 120 &&
        cleanedB64.length <= 12_000_000;
      if (looksBase64) {
        visionImages.push({
          mimeType: "application/pdf",
          base64Data: cleanedB64,
          label: `Brand Guidelines PDF: ${file.name}`,
        });
        crawlMessages.push(`Attached ${file.name} for Gemini multimodal PDF reading.`);
        crawlStatus = "ok";
        pagesCrawled.push(file.name);
      }

      const pdfRes = parseBrandPdfOrDoc(
        file.content,
        file.name,
        req.brandNameHint
      );
      if (pdfRes.signals.colors.length > 0 || pdfRes.signals.fonts.length > 0) {
        signals = mergeExtractedSignals(signals, pdfRes.signals);
        crawlMessages.push(
          `Extracted ${pdfRes.signals.colors.length} colors & ${pdfRes.signals.fonts.length} fonts from ${file.name}.`
        );
        crawlStatus = "ok";
        if (!pagesCrawled.includes(file.name)) pagesCrawled.push(file.name);
      }
      if (pdfRes.extractedText.trim().length > 40) {
        uploadedTextNotes.push(
          `--- Brand PDF: ${file.name} ---\n${pdfRes.extractedText.slice(0, 6000)}`
        );
      }
    } else if (
      file.mimeType.startsWith("text/") ||
      /\.(md|txt)$/i.test(file.name)
    ) {
      uploadedTextNotes.push(`--- File: ${file.name} ---\n${file.content.slice(0, 6000)}`);
    }
  }

  const crawlMessage =
    crawlMessages.length > 0
      ? crawlMessages.join(" ")
      : "Synthesized from user inputs.";

  // Build structural asset/crawl scaffold (used to carry extracted SVGs & crawl telemetry into Gemini)
  const scaffold = buildDeterministicDraft(
    req,
    signals,
    crawlMessage,
    crawlStatus,
    pagesCrawled
  );

  const contextPayload = {
      brandNameHint: req.brandNameHint || scaffold.name,
      sourceUrl: req.url || null,
      extractedSignals: signals
        ? {
            title: signals.title,
            description: signals.description,
            siteComplexity: signals.siteComplexity,
            cssVariables: signals.cssVariables.slice(0, 80),
            areaWeightedPalette: signals.areaWeightedPalette ?? [],
            rankedColors: signals.colors.slice(0, 16),
            loadedFonts: signals.loadedFonts ?? [],
            fonts: signals.fonts,
            fontSizes: signals.fontSizes ?? [],
            lineHeights: signals.lineHeights ?? [],
            shadows: signals.shadows ?? [],
            gradients: signals.gradients ?? [],
            surfaceBands: signals.surfaceBands ?? [],
            radiusScale: signals.radiusScale ?? [],
            spacingRhythm: signals.spacingRhythm ?? null,
            containerWidths: signals.containerWidths ?? [],
            hasDarkMode: signals.hasDarkMode ?? false,
            computedBrowserStyles: signals.computedStyles ?? [],
            componentBlueprints: signals.componentBlueprints ?? [],
            componentSignatures: signals.componentSignatures ?? [],
            easings: signals.easings,
            durations: signals.durations,
            radii: signals.radii,
            headings: signals.headings.slice(0, 14),
            paragraphs: signals.paragraphs.slice(0, 8),
            ctas: signals.ctas.slice(0, 8),
            navItems: signals.navItems,
          }
        : null,
      interview: req.interview ?? null,
      tavilyWebIntelligence: tavilyResearch,
      additionalNotes: uploadedTextNotes.join("\n\n").slice(0, 8000),
    };

    const prompt = `You are a Principal Brand Director & Design Systems Architect.
Analyze these brand materials (including live rendered desktop screenshots across multiple bands, CORS-free CSS variables, pixel-area weighted colors, loaded webfonts, measured computed CSS recipes with :hover states, and pruned DOM component blueprints) and codify an unmistakable, pixel-faithful, agent-executable Brand & Design System.

CRITICAL TASKS:
1. Fill the Canonical 21-Slot Design System Blueprint as thoroughly as the evidence supports:
   - Colors & Proportions: prioritize "areaWeightedPalette" and the real rendered screenshots over raw CSS frequency noise! Include canvas background, secondary surface, border/hairline, primary/secondary ink, primary accent, PLUS observed brand gradients (e.g. hero/CTA/logo gradients) and semantic status colors where appropriate.
   - Typography: ground display, body, and mono rules strictly in "loadedFonts" and "computedBrowserStyles" (h1, h2, h3, body_copy, nav_link) with exact fontFamily, fontSize, fontWeight, lineHeight, and letterSpacing.
   - Spacing, Grid, Shape & Elevation: emit BOTH a spacing/container grid rule (using measured spacingRhythm: maxWidth, sectionPaddingY, cardPadding, gridGap) AND a per-role shape/elevation rule explicitly separating buttonRadius, cardRadius, badgeRadius (e.g. 9999px pills), hairlines, and exact box-shadow recipes.
   - Motion & Visual Motifs: exact cubic-bezier + durationMs, PLUS concrete imagery/diagram/iconography motifs observed in the screenshots (e.g. connected node diagrams, pill badges with status dots, tactile inset borders, dark/light section rhythm).
   - Voice & Banned Lexicon: concrete Do/Don't rules, register sliders, and specific banned AI clichés.
   - Core UI Components WITH REAL CODE: populate "components" with 3-5 core UI components observed on the site (e.g. PrimaryCTAButton, SecondaryButton, AnnouncementPill, FeatureCard, TopNavbar). For EVERY component, fill "exampleCode" with a concise, exact, self-contained HTML+inline-CSS (or styled markup) recipe faithfully matching the measured computed styles, radii, borders, shadows, gradients, and hover states from "computedBrowserStyles" and "componentBlueprints" — NEVER leave exampleCode empty!
2. Disentangle Signal vs. Noise: Classify findings into:
   - "observed": real intentional brand choices directly present in the screenshots/computed styles
   - "inferred": coherent design decisions synthesized where materials were sparse
   - "filtered_noise": shortcuts, accidental CSS framework defaults, or generic marketing fluff that should NOT carry forward.
3. Balance Flexibility & Structure: Recommend "startup" mode for compact teams or "enterprise" mode for multi-product organizations.
4. Provide explicit "guidance" (why & how an agent uses each rule) and "antiPattern" (what to avoid) for every rule.
5. ${signals?.inlineSvgs.length ? "Logos were already extracted from HTML; leave generatedSvgLogo empty unless helpful." : "Generate a crisp, minimal inline <svg> brand mark/wordmark in generatedSvgLogo matching the palette."}

Input evidence:
${JSON.stringify(contextPayload, null, 2)}

Return ONLY valid JSON matching this structure:
{
  "name": string,
  "tagline": string,
  "recommendedMode": "startup" | "enterprise",
  "philosophy": string,
  "audience": string,
  "keywords": string[],
  "antiKeywords": string[],
  "tensions": [{ "left": string, "right": string, "position": 0..100, "note": string }],
  "colorProportions": [{ "role": string, "hex": "#RRGGBB", "name": string, "percentage": number }],
  "voiceSliders": [{ "trait": string, "lowLabel": string, "highLabel": string, "value": 0..100 }],
  "bannedWords": string[],
  "voiceDo": string[],
  "voiceDont": string[],
  "rules": [{
    "category": "color" | "typography" | "spacing_layout" | "motion" | "imagery" | "voice" | "logo",
    "key": "kebab-case-id",
    "name": string,
    "value": { ...structured key/values (e.g. hex, role, fontFamily, fallbackStack, cubicBezier, durationMs, cssValue, exampleGood, exampleBad) },
    "guidance": string,
    "antiPattern": string,
    "strictness": "locked" | "guided" | "flexible",
    "origin": "observed" | "inferred" | "manual",
    "confidence": 0..1,
    "sourceNote": string
  }],
  "exemplar": {
    "title": string,
    "headline": string,
    "eyebrow": string,
    "body": string,
    "cta": string,
    "html": "Self-contained <section style=...> HTML faithfully reproducing THIS brand's actual hero aesthetic (exact background/gradient, WCAG-readable high-contrast text color, accurate sans-serif vs serif font-family, authentic button radius/fill, and visual layout — NEVER a generic serif card if this is a sans-serif brand)",
    "annotations": [{ "label": string, "rationale": string }]
  },
  "candidates": [{
    "bucket": "observed" | "inferred" | "filtered_noise",
    "category": "color" | "typography" | "spacing_layout" | "motion" | "imagery" | "voice" | "logo" | "general",
    "title": string,
    "rawValue": string,
    "reason": string
  }],
  "components": [{
    "name": string,
    "category": "component" | "pattern",
    "description": string,
    "usageDo": string,
    "usageDont": string,
    "a11yRequirements": string,
    "tokenKeys": string[],
    "exampleCode": "Exact reusable HTML+CSS or JSX snippet reproducing this component's measured radii, padding, borders, shadows, colors, typography, and hover state"
  }],
  "generatedSvgLogo": "<svg ...>...</svg> (optional)"
}`;

    const ai = await generateStructuredJson({
      prompt,
      images: visionImages,
      schema: GeminiOnboardingSchema,
      apiKeyOverride: req.apiKeyOverride,
    });

    const bgHex = String(
      ai.rules.find(
        (r) =>
          r.category === "color" &&
          /^(background|bg|canvas)$/i.test(String(r.value.role || ""))
      )?.value.hex ||
        ai.colorProportions[0]?.hex ||
        "#F6F3EC"
    );
    const inkCandidate = ai.rules.find(
      (r) =>
        r.category === "color" &&
        /^(ink|text|foreground|fg)$/i.test(String(r.value.role || ""))
    )?.value.hex;
    const fgHex = pickReadableForeground(bgHex, [
      typeof inkCandidate === "string" ? inkCandidate : null,
      ...ai.colorProportions.map((c) => c.hex),
    ]);
    const accentHex = String(
      ai.rules.find(
        (r) =>
          r.category === "color" &&
          /^(accent|primary|brand|cta)$/i.test(String(r.value.role || ""))
      )?.value.hex ||
        ai.colorProportions[2]?.hex ||
        "#5B52D6"
    );
    const ctaTextHex = pickReadableForeground(accentHex, [bgHex, fgHex]);

    const displayTypeRule = ai.rules.find((r) => r.category === "typography");
    const bodyTypeRule =
      ai.rules.find(
        (r) => r.category === "typography" && r.value.role === "body"
      ) || displayTypeRule;
    const displayStack = buildSafeFontStack(
      String(displayTypeRule?.value.fontFamily || "Plus Jakarta Sans"),
      typeof displayTypeRule?.value.fallbackStack === "string"
        ? displayTypeRule.value.fallbackStack
        : undefined
    );
    const bodyStack = buildSafeFontStack(
      String(bodyTypeRule?.value.fontFamily || "Plus Jakarta Sans"),
      typeof bodyTypeRule?.value.fallbackStack === "string"
        ? bodyTypeRule.value.fallbackStack
        : undefined
    );
    const motionRule = ai.rules.find((r) => r.category === "motion");
    const ease = String(
      motionRule?.value.cubicBezier || "cubic-bezier(0.22, 1, 0.36, 1)"
    );
    const radius = String(
      ai.rules.find((r) => r.category === "spacing_layout")?.value.cssValue ||
        "8px"
    );

    const assets = [...scaffold.assets];
    if (
      ai.generatedSvgLogo &&
      ai.generatedSvgLogo.trim().startsWith("<svg") &&
      !signals?.inlineSvgs.length
    ) {
      assets[0] = {
        kind: "logo_primary",
        title: `${ai.name} Primary Mark`,
        mimeType: "image/svg+xml",
        content: ai.generatedSvgLogo.trim(),
        usageGuidance:
          "Primary mark synthesized to fit the brand's visual language.",
        doNotRules: "Preserve aspect ratio and clear space.",
      };
    }

    const fallbackExemplarHtml = `<section style="background:${bgHex};color:${fgHex};padding:48px 36px;font-family:${bodyStack};border:1px solid rgba(128,128,128,0.24);">
  <p style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:${fgHex};opacity:0.72;margin:0;">${ai.exemplar.eyebrow}</p>
  <h1 style="font-family:${displayStack};font-size:40px;line-height:1.08;letter-spacing:-0.025em;font-weight:600;color:${fgHex};max-width:18ch;margin:14px 0;">${ai.exemplar.headline}</h1>
  <p style="font-size:16px;line-height:1.6;max-width:48ch;color:${fgHex};opacity:0.86;margin:0;">${ai.exemplar.body}</p>
  <a href="#action" style="display:inline-block;margin-top:24px;background:${accentHex};color:${ctaTextHex};padding:12px 22px;border-radius:${radius};text-decoration:none;font-weight:600;font-size:14px;transition:all 240ms ${ease};">${ai.exemplar.cta}</a>
</section>`;

    const sanitizedAiHtml = ai.exemplar.html
      ? sanitizeExemplarHtml(ai.exemplar.html)
      : "";
    const exemplarHtml =
      sanitizedAiHtml.length > 60 && /<[a-z][\s\S]*>/i.test(sanitizedAiHtml)
        ? sanitizedAiHtml
        : fallbackExemplarHtml;

    // If user uploaded a screenshot, keep it as the visual preview too
    if (!previewDataUrl) {
      const uploadedImg = (req.files || []).find(
        (f) => f.mimeType.startsWith("image/") && f.mimeType !== "image/svg+xml"
      );
      if (uploadedImg?.content.startsWith("data:image/")) {
        previewDataUrl = uploadedImg.content;
      }
    }

    const mappedRules = ai.rules.map((r, i) => ({
      category: r.category as RuleCategory,
      key: slugify(r.key || `${r.category}-${i}`),
      name: r.name,
      value: r.value,
      guidance: r.guidance,
      antiPattern: r.antiPattern,
      strictness: r.strictness as RuleStrictness,
      origin: r.origin as RuleOrigin,
      confidence: r.confidence,
      sourceNote: r.sourceNote,
      sortOrder: i * 10,
    }));

    const mappedCandidates = ai.candidates.map((c) => ({
      bucket: c.bucket,
      category: c.category,
      title: c.title,
      rawValue: c.rawValue,
      reason: c.reason,
      status:
        c.bucket === "filtered_noise"
          ? ("rejected" as const)
          : ("accepted" as const),
    }));

    return {
      name: ai.name,
      slug: slugify(ai.name),
      sourceUrl: req.url?.trim() || null,
      tagline: ai.tagline,
      mode: req.preferredMode || ai.recommendedMode,
      tasteSummary: {
        philosophy: ai.philosophy,
        audience: ai.audience,
        keywords: ai.keywords,
        antiKeywords: ai.antiKeywords,
        tensions: ai.tensions,
        colorProportions: ai.colorProportions,
        voiceSliders: ai.voiceSliders,
        bannedWords: ai.bannedWords,
        voiceDo: ai.voiceDo,
        voiceDont: ai.voiceDont,
        sourceSummary: {
          crawledPages: pagesCrawled,
          observedSignals: mappedCandidates.filter((c) => c.bucket === "observed")
            .length,
          inferredSignals: mappedCandidates.filter((c) => c.bucket === "inferred")
            .length,
          filteredNoiseCount: mappedCandidates.filter(
            (c) => c.bucket === "filtered_noise"
          ).length,
          siteComplexity: signals?.siteComplexity || "minimal",
        },
        visualDna:
          signals?.fontFaceCss ||
          signals?.loadedFonts?.length ||
          signals?.computedStyles?.length ||
          signals?.componentBlueprints?.length ||
          signals?.gradients?.length ||
          signals?.surfaceBands?.length ||
          sectionScreenshotDataUrl ||
          contrastBandScreenshotDataUrl
            ? {
                fontFaceCss: signals?.fontFaceCss || undefined,
                loadedFonts: signals?.loadedFonts,
                sectionScreenshotDataUrl,
                contrastBandScreenshotDataUrl,
                measuredRecipes: signals?.computedStyles,
                gradients: signals?.gradients,
                surfaceBands: signals?.surfaceBands,
                radiusScale: signals?.radiusScale,
                spacingRhythm: signals?.spacingRhythm,
                componentBlueprints: signals?.componentBlueprints,
                areaWeightedPalette: signals?.areaWeightedPalette,
              }
            : undefined,
      },
      rules: mappedRules,
      components: (ai.components ?? []).map((c) => {
        // Attach real measured blueprint fallback if Gemini left exampleCode blank
        let code = (c.exampleCode || "").trim();
        if (!code && signals?.componentBlueprints?.length) {
          const lower = c.name.toLowerCase();
          const matchedBp = signals.componentBlueprints.find(
            (bp) =>
              (lower.includes("primary") && bp.role === "primary_cta") ||
              (lower.includes("secondary") && bp.role === "secondary_cta") ||
              (lower.includes("button") && bp.role === "primary_cta") ||
              ((lower.includes("pill") || lower.includes("badge")) &&
                bp.role === "announcement_pill") ||
              (lower.includes("card") && bp.role === "card") ||
              ((lower.includes("nav") || lower.includes("header")) &&
                bp.role === "header") ||
              (lower.includes("input") && bp.role === "input")
          );
          if (matchedBp) {
            code = `<!-- ${matchedBp.label} | ${matchedBp.cssSummary}${matchedBp.hoverSummary ? ` | :hover ${matchedBp.hoverSummary}` : ""} -->\n${matchedBp.htmlSnippet}`;
          }
        }
        return {
          name: c.name,
          slug: slugify(c.name),
          category: c.category,
          description: c.description,
          status: "stable" as const,
          framework: "html" as const,
          importPath: "",
          propsSchema: [],
          usageDo: c.usageDo,
          usageDont: c.usageDont,
          a11yRequirements: c.a11yRequirements,
          tokenKeys: c.tokenKeys,
          exampleCode: code,
        };
      }),
      assets,
      exemplars: [
        {
          title: ai.exemplar.title,
          artifactType: "landing_page",
          verdict: "exemplary",
          content: exemplarHtml,
          previewDataUrl,
          annotations: ai.exemplar.annotations,
        },
      ],
      candidates: mappedCandidates,
      crawlReport: {
        ...scaffold.crawlReport,
        extractedImagesCount: visionImages.length,
        usedGemini: true,
      },
    };
}
