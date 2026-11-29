import { renderHtmlToScreenshot } from "./browser-capture";
import { compileCssTokens, resolveEffectiveBrand } from "./context-compiler";
import { buildSafeFontStack, pickReadableForeground } from "./exemplar-utils";
import {
  generateGeminiText,
  hasGeminiKey,
  type InlineImagePart,
} from "./gemini";
import type {
  ArtifactType,
  FullBrandWorkspace,
  MeasuredElementRecipe,
  TasteSummary,
  VerificationReport,
} from "./types";
import { runDeterministicChecks } from "./verifier";

function dataUrlToInlineImage(
  dataUrl?: string | null,
  label?: string
): InlineImagePart | null {
  if (!dataUrl) return null;
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match?.[1] || !match?.[2]) return null;
  return { mimeType: match[1], base64Data: match[2], label };
}

function collectReferenceScreenshots(
  workspace: FullBrandWorkspace,
  maxImages = 3
): InlineImagePart[] {
  const images: InlineImagePart[] = [];
  const heroDataUrl = workspace.exemplars.find((e) =>
    Boolean(e.previewDataUrl)
  )?.previewDataUrl;
  const heroImg = dataUrlToInlineImage(
    heroDataUrl,
    "GROUND TRUTH — Live Website Reference (Hero)"
  );
  if (heroImg) images.push(heroImg);

  const dna = workspace.brand.tasteSummary.visualDna;
  const sectionImg = dataUrlToInlineImage(
    dna?.sectionScreenshotDataUrl,
    "GROUND TRUTH — Live Website Reference (Mid-Page Sections & Cards)"
  );
  if (sectionImg) images.push(sectionImg);

  const contrastImg = dataUrlToInlineImage(
    dna?.contrastBandScreenshotDataUrl,
    "GROUND TRUTH — Live Website Reference (Contrast / Secondary Band)"
  );
  if (contrastImg) images.push(contrastImg);

  return images.slice(0, maxImages);
}

function formatMeasuredRecipes(recipes?: MeasuredElementRecipe[]): string {
  if (!recipes?.length) return "";
  return recipes
    .map((r) => {
      const props = [
        r.backgroundColor ? `background-color: ${r.backgroundColor}` : null,
        r.backgroundImage ? `background-image: ${r.backgroundImage}` : null,
        r.color ? `color: ${r.color}` : null,
        r.fontFamily ? `font-family: ${r.fontFamily}` : null,
        r.fontSize ? `font-size: ${r.fontSize}` : null,
        r.fontWeight ? `font-weight: ${r.fontWeight}` : null,
        r.lineHeight ? `line-height: ${r.lineHeight}` : null,
        r.letterSpacing ? `letter-spacing: ${r.letterSpacing}` : null,
        r.textTransform ? `text-transform: ${r.textTransform}` : null,
        r.padding ? `padding: ${r.padding}` : null,
        r.gap ? `gap: ${r.gap}` : null,
        r.height ? `height: ${r.height}` : null,
        r.border ? `border: ${r.border}` : null,
        r.borderRadius ? `border-radius: ${r.borderRadius}` : null,
        r.boxShadow && r.boxShadow !== "none" ? `box-shadow: ${r.boxShadow}` : null,
        r.backdropFilter ? `backdrop-filter: ${r.backdropFilter}` : null,
        r.maxWidth ? `max-width: ${r.maxWidth}` : null,
        r.transition ? `transition: ${r.transition}` : null,
      ].filter(Boolean);
      const hoverProps = [
        r.hoverBackgroundColor ? `background-color: ${r.hoverBackgroundColor}` : null,
        r.hoverColor ? `color: ${r.hoverColor}` : null,
        r.hoverBorderColor ? `border-color: ${r.hoverBorderColor}` : null,
        r.hoverBoxShadow ? `box-shadow: ${r.hoverBoxShadow}` : null,
        r.hoverTransform ? `transform: ${r.hoverTransform}` : null,
      ].filter(Boolean);
      const hoverStr = hoverProps.length > 0 ? ` | :hover { ${hoverProps.join("; ")} }` : "";
      return `  - ${r.tag}: ${props.join("; ")}${hoverStr}`;
    })
    .join("\n");
}

function buildVisualDnaPromptBrief(
  workspace: FullBrandWorkspace,
  dna?: TasteSummary["visualDna"]
): string {
  const sections: string[] = [];

  if (dna?.loadedFonts?.length) {
    sections.push(
      `VERIFIED LOADED WEBFONTS (already bundled via @font-face automatically): ${dna.loadedFonts.join(", ")}`
    );
  }

  if (dna?.areaWeightedPalette?.length) {
    sections.push(
      `RENDERED VISUAL PALETTE (pixel-area weighted from live page):\n${dna.areaWeightedPalette
        .map((c) => `  - ${c.hex} (${c.role}, ~${c.areaPct}% visual area)`)
        .join("\n")}`
    );
  }

  if (dna?.gradients?.length) {
    sections.push(
      `OBSERVED BRAND GRADIENTS (reuse these exact gradient directions & stops where appropriate):\n${dna.gradients
        .slice(0, 6)
        .map((g) => `  - ${g}`)
        .join("\n")}`
    );
  }

  if (dna?.surfaceBands?.length) {
    sections.push(
      `VERTICAL SECTION BAND RHYTHM (how sections alternate on the real site):\n${dna.surfaceBands
        .slice(0, 6)
        .map(
          (b) =>
            `  - Band ${b.index + 1} (${b.layout}): bg=${b.backgroundImage || b.backgroundColor}, text=${b.textColor}, pad=${b.padding}`
        )
        .join("\n")}`
    );
  }

  if (dna?.radiusScale?.length) {
    sections.push(
      `PER-ROLE BORDER-RADIUS SCALE (CRITICAL — never collapse pills, buttons, and cards to one radius!):\n${dna.radiusScale
        .map((r) => `  - ${r.value} -> ${r.usage}`)
        .join("\n")}`
    );
  }

  if (dna?.spacingRhythm) {
    const sr = dna.spacingRhythm;
    sections.push(
      `LAYOUT & SPACING RHYTHM: base=${sr.baseUnitPx}px | containerMaxWidth=${sr.containerMaxWidth || "1200px"} | headerHeight=${sr.headerHeight || "auto"} | sectionPaddingY=${sr.sectionPaddingY || "64px"} | cardPadding=${sr.cardPadding || "24px"} | gridGap=${sr.gridGap || "24px"}`
    );
  }

  const measuredText = formatMeasuredRecipes(dna?.measuredRecipes);
  if (measuredText) {
    sections.push(
      `EXACT COMPUTED CSS RECIPES FROM THE LIVE WEBSITE (replicate these exact paddings, radii, borders, shadows, gradients, font sizes, weights, tracking, and :hover states):\n${measuredText}`
    );
  }

  if (dna?.componentBlueprints?.length) {
    sections.push(
      `LIVE DOM COMPONENT ANATOMY (pruned real HTML structures & styles extracted from the live site — match this exact structure & visual craft):\n${dna.componentBlueprints
        .slice(0, 6)
        .map(
          (bp) =>
            `  * ${bp.label} [${bp.role}]:\n    CSS: ${bp.cssSummary}${bp.hoverSummary ? `\n    Hover: ${bp.hoverSummary}` : ""}\n    DOM: ${bp.htmlSnippet.slice(0, 320)}`
        )
        .join("\n")}`
    );
  }

  const codedComponents = (workspace.components ?? [])
    .filter((c) => c.status !== "deprecated" && c.exampleCode.trim().length > 20)
    .slice(0, 4);
  if (codedComponents.length > 0) {
    sections.push(
      `REGISTERED COMPONENT CODE PATTERNS:\n${codedComponents
        .map(
          (c) =>
            `  - ${c.name}: ${c.usageDo || c.description}\n    ${c.exampleCode.slice(0, 380)}`
        )
        .join("\n")}`
    );
  }

  const imageryRules = workspace.rules.filter((r) => r.category === "imagery");
  if (imageryRules.length > 0) {
    sections.push(
      `SIGNATURE VISUAL MOTIFS & DIAGRAM/ICON DIRECTION:\n${imageryRules
        .map((r) => `  - ${r.name}: ${r.guidance} (${JSON.stringify(r.value)})`)
        .join("\n")}`
    );
  }

  return sections.join("\n\n");
}

function injectFontFaceCss(html: string, fontFaceCss?: string): string {
  const css = fontFaceCss?.trim();
  if (!css || html.includes("@font-face")) return html;
  if (/<style[^>]*>/i.test(html)) {
    return html.replace(/<style([^>]*)>/i, `<style$1>\n${css}\n`);
  }
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `<style>\n${css}\n</style>\n</head>`);
  }
  return `<style>\n${css}\n</style>\n${html}`;
}

/**
 * Replaces <!-- BRAND_LOGO --> cleanly in O(n) time (zero regex backtracking) and strips
 * any duplicate/fallback <svg> accidentally emitted next to it inside the same logo wrapper.
 */
function injectBrandLogoCleanly(html: string, logoSvg: string): string {
  if (!logoSvg) return html;
  const markerMatch = html.match(/<!--\s*BRAND_LOGO\s*-->/i);
  if (!markerMatch || markerMatch.index === undefined) return html;

  const idx = markerMatch.index;
  const markerEnd = idx + markerMatch[0].length;

  // Check if the immediately preceding opening tag is a .logo wrapper
  const before = html.slice(Math.max(0, idx - 260), idx);
  const openTagOffset = before.lastIndexOf("<");
  if (openTagOffset !== -1) {
    const openTag = before.slice(openTagOffset);
    const openMatch = openTag.match(
      /^<(a|div|span)\b[^>]*class\s*=\s*["'][^"']*logo[^"']*["'][^>]*>\s*$/i
    );
    if (openMatch) {
      const closeTag = `</${openMatch[1].toLowerCase()}>`;
      const closeIdx = html.toLowerCase().indexOf(closeTag, markerEnd);
      if (closeIdx !== -1 && closeIdx - markerEnd < 12_000) {
        return html.slice(0, idx) + logoSvg + html.slice(closeIdx);
      }
    }
  }

  // Fallback: replace the marker and strip any immediately adjacent duplicate <svg>
  const after = html.slice(markerEnd);
  const trimmedAfter = after.trimStart();
  if (trimmedAfter.toLowerCase().startsWith("<svg")) {
    const svgClose = trimmedAfter.toLowerCase().indexOf("</svg>");
    if (svgClose !== -1 && svgClose < 12_000) {
      const wsLen = after.length - trimmedAfter.length;
      return html.slice(0, idx) + logoSvg + html.slice(markerEnd + wsLen + svgClose + 6);
    }
  }

  return html.slice(0, idx) + logoSvg + html.slice(markerEnd);
}

function extractHtmlFragment(raw: string): string {
  const fenced = raw.match(/```(?:html)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  return raw.trim();
}

function getBrandTokensHelper(
  workspace: FullBrandWorkspace,
  contextSlug?: string | null
) {
  const resolved = resolveEffectiveBrand(workspace, contextSlug);
  const bg = String(
    resolved.rules.find(
      (r) =>
        r.category === "color" &&
        /^(background|bg|canvas)$/i.test(String(r.value.role || ""))
    )?.value.hex ||
      resolved.effectiveTaste.colorProportions[0]?.hex ||
      "#F6F3EC"
  );
  const inkCandidate = resolved.rules.find(
    (r) =>
      r.category === "color" &&
      /^(ink|text|foreground|fg|primary-text)$/i.test(String(r.value.role || ""))
  )?.value.hex;
  const fg = pickReadableForeground(bg, [
    typeof inkCandidate === "string" ? inkCandidate : null,
    ...resolved.effectiveTaste.colorProportions.map((p) => p.hex),
  ]);
  const accent = String(
    resolved.rules.find(
      (r) =>
        r.category === "color" &&
        /^(accent|primary|brand|cta|primary-interactive)$/i.test(
          String(r.value.role || "")
        )
    )?.value.hex ||
      resolved.effectiveTaste.colorProportions[2]?.hex ||
      "#C84B31"
  );
  const ctaText = pickReadableForeground(accent, [bg, fg]);
  const surface = String(
    resolved.rules.find(
      (r) =>
        r.category === "color" &&
        /^(surface|card|panel|secondary-surface)$/i.test(
          String(r.value.role || "")
        )
    )?.value.hex ||
      resolved.effectiveTaste.colorProportions[3]?.hex ||
      bg
  );
  const displayFont = String(
    resolved.rules.find(
      (r) => r.category === "typography" && r.value.role === "display"
    )?.value.fontFamily ||
      resolved.rules.find((r) => r.category === "typography")?.value.fontFamily ||
      "Plus Jakarta Sans"
  );
  const bodyFont = String(
    resolved.rules.find(
      (r) => r.category === "typography" && r.value.role === "body"
    )?.value.fontFamily || displayFont
  );
  const monoFont = String(
    resolved.rules.find(
      (r) => r.category === "typography" && r.value.role === "mono"
    )?.value.fontFamily || "JetBrains Mono"
  );
  const displayStack = buildSafeFontStack(displayFont);
  const bodyStack = buildSafeFontStack(bodyFont);
  const motion = resolved.rules.find((r) => r.category === "motion");
  const ease = String(
    motion?.value.cubicBezier || "cubic-bezier(0.22, 1, 0.36, 1)"
  );
  const duration = Number(motion?.value.durationMs || 260);
  const radius = String(
    resolved.rules.find((r) => r.category === "spacing_layout")?.value.cssValue ||
      resolved.effectiveTaste.visualDna?.radiusScale?.[0]?.value ||
      "8px"
  );
  const logoSvg =
    workspace.assets.find(
      (a) => a.kind.startsWith("logo") && a.mimeType === "image/svg+xml"
    )?.content || "";

  return {
    resolved,
    bg,
    fg,
    accent,
    ctaText,
    surface,
    displayFont,
    bodyFont,
    monoFont,
    displayStack,
    bodyStack,
    ease,
    duration,
    radius,
    logoSvg,
  };
}

function buildGenericBaselineHtml(
  brandName: string,
  prompt: string,
  artifactType: ArtifactType
): string {
  const topic = prompt.trim() || `${brandName} Platform 2.0`;
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  body { margin:0; padding:32px; background: linear-gradient(135deg, #0f172a 0%, #312e81 55%, #581c87 100%); color: #ffffff; font-family: Inter, Arial, sans-serif; }
  .card { max-width: 780px; margin: 0 auto; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.18); border-radius: 24px; padding: 48px; backdrop-filter: blur(16px); }
  .pill { display: inline-block; background: #8b5cf6; color: #fff; font-size: 12px; font-weight: 700; padding: 6px 14px; border-radius: 999px; }
  h1 { font-size: 44px; line-height: 1.1; margin: 20px 0 14px; background: linear-gradient(90deg, #fff, #c4b5fd); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
  p { font-size: 17px; line-height: 1.6; color: #e2e8f0; }
  .btn { display: inline-block; margin-top: 24px; background: #3b82f6; color: #fff; padding: 14px 28px; border-radius: 999px; font-weight: 600; text-decoration: none; transition: transform 300ms cubic-bezier(0.34, 1.56, 0.64, 1); }
</style>
</head>
<body>
  <div class="card">
    <span class="pill">NEXT-GEN AI ${artifactType.toUpperCase()}</span>
    <h1>Unlock ${topic} &amp; Elevate Your Workflow!</h1>
    <p>Delve into our seamless, game-changing platform designed to supercharge productivity and revolutionize your team's results today!!</p>
    <a href="#" class="btn">Get Started Free →</a>
  </div>
</body>
</html>`;
}

function buildFallbackOnBrandHtml(
  workspace: FullBrandWorkspace,
  contextSlug: string | null | undefined,
  artifactType: ArtifactType,
  prompt: string
): string {
  const t = getBrandTokensHelper(workspace, contextSlug);
  const topic = prompt.trim() || `${t.resolved.brand.name} Release`;
  const googleFontQuery = [t.displayFont, t.bodyFont, t.monoFont]
    .filter(
      (f, idx, arr) =>
        arr.indexOf(f) === idx && !/system-ui|Georgia|Arial/i.test(f)
    )
    .map(
      (f) =>
        `family=${encodeURIComponent(f).replace(/%20/g, "+")}:ital,wght@0,400;0,500;0,600;1,400`
    )
    .join("&");

  const fontLink = googleFontQuery
    ? `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${googleFontQuery}&display=swap" />`
    : "";

  const cleanHeadline =
    artifactType === "social_card"
      ? `${topic}: built with deliberate measure.`
      : artifactType === "email"
        ? `Release note: ${topic}`
        : `${topic}, without the noise.`;

  const bodyCopy =
    t.resolved.brand.slug === "kinetix-cloud"
      ? `${topic} introduces deterministic state inspection with P99 latency under 4.2ms across 38 edge regions—verifiable directly from your terminal.`
      : `${topic} brings calm spatial clarity to everyday reviews: exact proportions, tactile surfaces, and room for real judgment.`;

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
${fontLink}
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 40px 28px;
    background: ${t.bg};
    color: ${t.fg};
    font-family: '${t.bodyFont}', system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .frame {
    max-width: ${artifactType === "social_card" ? "680px" : "820px"};
    margin: 0 auto;
    border: 1px solid rgba(128,128,128,0.22);
    background: ${t.bg};
    border-radius: ${t.radius};
    overflow: hidden;
  }
  .topbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 20px 32px;
    border-bottom: 1px solid rgba(128,128,128,0.2);
  }
  .logo svg { height: 28px; width: auto; display: block; }
  .eyebrow {
    font-family: '${t.monoFont}', monospace;
    font-size: 11px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    opacity: 0.72;
  }
  .hero { padding: 48px 36px; }
  h1 {
    font-family: ${t.displayStack};
    font-size: ${artifactType === "social_card" ? "36px" : "46px"};
    line-height: 1.07;
    letter-spacing: -0.025em;
    font-weight: 500;
    margin: 16px 0 18px;
    max-width: 19ch;
  }
  p.lead {
    font-size: 17px;
    line-height: 1.6;
    max-width: 54ch;
    opacity: 0.86;
    margin: 0 0 28px;
  }
  .cta {
    display: inline-block;
    background: ${t.accent};
    color: ${t.ctaText};
    padding: 12px 22px;
    border-radius: ${t.radius};
    text-decoration: none;
    font-weight: 500;
    font-size: 14px;
    transition: transform ${t.duration}ms ${t.ease}, opacity ${t.duration}ms ${t.ease};
  }
  .cta:hover { transform: translateY(-1px); opacity: 0.92; }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr));
    border-top: 1px solid rgba(128,128,128,0.2);
    background: ${t.surface};
  }
  .cell {
    padding: 22px 24px;
    border-right: 1px solid rgba(128,128,128,0.18);
  }
  .cell:last-child { border-right: none; }
  @media (max-width: 640px) {
    body { padding: 16px 12px; }
    .topbar { padding: 16px 18px; flex-wrap: wrap; gap: 10px; }
    .hero { padding: 28px 20px; }
    h1 { font-size: clamp(28px, 7vw, 38px); }
    .cell { border-right: none; border-bottom: 1px solid rgba(128,128,128,0.18); }
    .cell:last-child { border-bottom: none; }
  }
  .cell h3 {
    font-family: '${t.monoFont}', monospace;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    margin: 0 0 8px;
    opacity: 0.72;
  }
  .cell p { font-size: 14px; line-height: 1.5; margin: 0; opacity: 0.88; }
</style>
</head>
<body>
  <article class="frame">
    <header class="topbar">
      <div class="logo">${t.logoSvg || `<strong>${t.resolved.brand.name}</strong>`}</div>
      <span class="eyebrow">${t.resolved.activeContext?.name || t.resolved.brand.slug.toUpperCase()} // ${artifactType.replace("_", " ").toUpperCase()}</span>
    </header>
    <div class="hero">
      <div class="eyebrow">${t.resolved.effectiveTaste.keywords.slice(0, 3).join(" · ")}</div>
      <h1>${cleanHeadline}</h1>
      <p class="lead">${bodyCopy}</p>
      <a class="cta" href="#inspect">Read Release Spec</a>
    </div>
    <div class="grid">
      <div class="cell">
        <h3>01 / Structure</h3>
        <p>${t.resolved.effectiveTaste.colorProportions.map((p) => `${p.percentage}% ${p.name}`).slice(0, 2).join(", ")}.</p>
      </div>
      <div class="cell">
        <h3>02 / Type &amp; Cadence</h3>
        <p>${t.displayFont} headings paired with ${t.bodyFont} prose.</p>
      </div>
      <div class="cell">
        <h3>03 / Motion</h3>
        <p>${t.duration}ms controlled deceleration via brand easing token.</p>
      </div>
    </div>
  </article>
</body>
</html>`;
}

export async function generateBrandArtifact(opts: {
  workspace: FullBrandWorkspace;
  contextSlug?: string | null;
  artifactType: ArtifactType;
  prompt: string;
  mode: "on_brand" | "generic_baseline";
  apiKeyOverride?: string | null;
  skipVisualRefine?: boolean;
}): Promise<{ html: string; usedGemini: boolean; refinedVisually?: boolean }> {
  if (opts.mode === "generic_baseline") {
    if (!hasGeminiKey(opts.apiKeyOverride)) {
      return {
        html: buildGenericBaselineHtml(
          opts.workspace.brand.name,
          opts.prompt,
          opts.artifactType
        ),
        usedGemini: false,
      };
    }

    try {
      const siteRef = opts.workspace.brand.sourceUrl
        ? `Website reference: ${opts.workspace.brand.sourceUrl}`
        : `Company: ${opts.workspace.brand.name}`;
      const fairBaselinePrompt = `You are a frontend engineer / designer building a "${opts.artifactType}" for "${opts.workspace.brand.name}".
${siteRef}
User Brief: "${opts.prompt}"

Design and code a clean, realistic, self-contained HTML document (<!DOCTYPE html>...) for this "${opts.artifactType}" using only your general knowledge of the brand/website and standard web design judgment (no design system tokens or brand guidelines were provided).

CRITICAL RENDERING RULES:
- Write ALL styling inside a complete <style>...</style> block in <head> using standard CSS.
- NEVER rely on Tailwind utility classes, <script src="https://cdn.tailwindcss.com">, or external stylesheet links (scripts are blocked in the sandboxed preview iframe, so Tailwind classes will render completely unstyled).
- ALWAYS make the layout mobile-friendly and responsive from 375px mobile & 540px narrow preview panes up to desktop: include <meta name="viewport" content="width=device-width, initial-scale=1.0">, use clamp() fluid font sizes, flex-wrap, responsive grids (repeat(auto-fit, minmax(min(240px, 100%), 1fr))), @media (max-width: 680px) stacking/nav collapse, and zero horizontal overflow (overflow-x: hidden).

Return ONLY the complete HTML document (no markdown explanation, max ~140 lines, fully styled with <style> CSS and immediately renderable in an iframe).`;

      const raw = await generateGeminiText({
        prompt: fairBaselinePrompt,
        apiKeyOverride: opts.apiKeyOverride,
        temperature: 0.6,
      });
      const html = extractHtmlFragment(raw);
      if (html.includes("<") && html.length >= 120) {
        return { html, usedGemini: true };
      }
    } catch {
      // fall back to offline baseline below
    }

    return {
      html: buildGenericBaselineHtml(
        opts.workspace.brand.name,
        opts.prompt,
        opts.artifactType
      ),
      usedGemini: false,
    };
  }

  if (!hasGeminiKey(opts.apiKeyOverride)) {
    return {
      html: injectFontFaceCss(
        buildFallbackOnBrandHtml(
          opts.workspace,
          opts.contextSlug,
          opts.artifactType,
          opts.prompt
        ),
        opts.workspace.brand.tasteSummary.visualDna?.fontFaceCss
      ),
      usedGemini: false,
    };
  }

  try {
    const t = getBrandTokensHelper(opts.workspace, opts.contextSlug);
    const cssTokens = compileCssTokens(opts.workspace, opts.contextSlug);
    const visualDna = t.resolved.effectiveTaste.visualDna;
    const referenceImages = collectReferenceScreenshots(opts.workspace, 2);
    const visualDnaBrief = buildVisualDnaPromptBrief(opts.workspace, visualDna);
    const approvedHexList = [
      ...new Set([
        ...t.resolved.rules
          .filter((r) => r.category === "color")
          .map((r) => String(r.value.hex || "").toUpperCase())
          .filter((h) => /^#[0-9A-F]{6}$/.test(h)),
        ...t.resolved.effectiveTaste.colorProportions
          .map((p) => String(p.hex || "").toUpperCase())
          .filter((h) => /^#[0-9A-F]{6}$/.test(h)),
        ...(visualDna?.areaWeightedPalette ?? [])
          .map((p) => String(p.hex || "").toUpperCase())
          .filter((h) => /^#[0-9A-F]{6}$/.test(h)),
      ]),
    ];

    const visualReferenceInstruction =
      referenceImages.length > 0
        ? `\nVISUAL GROUND TRUTH ATTACHED (${referenceImages.length} real 1440x900 desktop screenshots from ${t.resolved.brand.sourceUrl || t.resolved.brand.name}):
You are a Principal Design Systems Engineer ON THE ${t.resolved.brand.name.toUpperCase()} DESIGN TEAM shipping a brand-new native section/component for this exact website.
Study the attached screenshot(s) pixel by pixel:
- Exact navbar proportions, link spacing, and CTA pairing
- Exact announcement bar/pill geometry (e.g. subtle border + pill/soft radius + icon badge)
- Exact hero layout alignment (centered vs split), headline scale, weight, and tight tracking
- Exact primary vs secondary CTA styling (fill, multi-layer tactile shadows, inset borders, hover transition)
- Exact card surfaces, border opacity, corner radii, and domain-native visual showcase (e.g. angled product UI preview / workflow diagram / interactive canvas matching the brand's visual language — NOT empty generic boxes!)
STRICT CONTENT ORIGINALITY RULE:
The attached screenshots are strictly for VISUAL DESIGN-SYSTEM FIDELITY. NEVER copy literal headlines, webinar dates, people's names, or body copy verbatim from the screenshots! Author 100% original headlines, announcement copy, buttons, and product-preview UI copy tailored specifically to the User Brief ("${opts.prompt}").
If someone cropped your output and dropped it directly into the reference website, a senior designer must NOT be able to tell it apart from the real site.\n`
        : "";

    const prompt = `Generate a self-contained, pixel-faithful HTML document (<!DOCTYPE html>...) for a "${opts.artifactType}" for "${t.resolved.brand.name}".
Topic / User Brief: "${opts.prompt}"
${visualReferenceInstruction}
${visualDnaBrief ? `=== DEEP VISUAL CRAFT DNA ===\n${visualDnaBrief}\n` : ""}
=== CANONICAL TOKENS & GUARDRAILS ===
- CSS Tokens & Fonts (Note: captured @font-face rules will be auto-injected into <style>, so reference '${t.displayFont}' and '${t.bodyFont}' FIRST in font-family on body and headings — e.g. font-family: '${t.bodyFont}', -apple-system, BlinkMacSystemFont, sans-serif; — NEVER leave body on a bare system font stack!):
${cssTokens.replace(/@font-face\s*\{[^}]*\}\s*/gi, "")}
- STRICT PALETTE RULE: Use ONLY these approved brand hex colors (${approvedHexList.join(", ")}) plus pure neutrals (#FFFFFF, #111113, subtle neutral grays/borders). Do NOT invent off-brand accent colors.
- Brand Logo: ${t.logoSvg ? "Place ONLY the exact HTML comment <!-- BRAND_LOGO --> inside `<a href=\"#\" class=\"logo\"><!-- BRAND_LOGO --></a>` with `.logo svg { height: 26px; width: auto; display: block; }` and NOTHING ELSE inside `.logo` (NO second SVG, NO fallback text wordmark!)." : `Text logo: ${t.resolved.brand.name}`}
- Color Proportions: ${JSON.stringify(t.resolved.effectiveTaste.colorProportions)}
- Philosophy: ${t.resolved.effectivePhilosophy}
- Voice Do: ${t.resolved.effectiveTaste.voiceDo.join("; ")}
- Voice Don't: ${t.resolved.effectiveTaste.voiceDont.join("; ")}
- BANNED WORDS (zero occurrences allowed): ${t.resolved.effectiveTaste.bannedWords.join(", ")}
- Motion Easing on interactive elements: ${t.ease} (${t.duration}ms)
- CRITICAL RENDERING RULES:
  1. Write ALL styling inside a complete <style>...</style> block in <head> using standard CSS. NEVER use Tailwind CDN scripts or external CSS files.
  2. ALWAYS make the layout mobile-friendly and responsive from 375px mobile and 540px narrow side-by-side preview iframes up to 1280px desktop: include <meta name="viewport" content="width=device-width, initial-scale=1.0">, use fluid clamp() headings, flex-wrap on button/badge rows, responsive grids (repeat(auto-fit, minmax(min(240px, 100%), 1fr))), @media (max-width: 680px) rules that cleanly hide/collapse multi-link navbars & stack columns, and strictly zero horizontal overflow (html, body { max-width: 100%; overflow-x: hidden; }).
  3. Replicate per-role radii accurately (e.g. pills = 9999px, buttons = measured button radius, cards = measured card radius).

Return ONLY the complete, valid, properly closed HTML document (no markdown explanation, max ~210 lines, richly crafted and immediately renderable in an iframe).`;

    const raw = await generateGeminiText({
      prompt,
      images: referenceImages,
      apiKeyOverride: opts.apiKeyOverride,
      temperature: 0.38,
    });
    let html = extractHtmlFragment(raw);
    html = injectBrandLogoCleanly(html, t.logoSvg);
    html = injectFontFaceCss(html, visualDna?.fontFaceCss);
    if (!html.includes("<") || html.length < 120) {
      throw new Error("Generated HTML too short");
    }

    // Single-Pass Closed-Loop Visual Critique & Surgical Refinement (fast: 1 Playwright render + 1 combined Gemini call)
    let refinedVisually = false;
    if (!opts.skipVisualRefine && referenceImages.length > 0) {
      try {
        const detChecks = runDeterministicChecks(opts.workspace, {
          content: html,
          contextSlug: opts.contextSlug,
          artifactType: opts.artifactType,
        });
        const detFailures = detChecks.filter((c) => c.status !== "pass");
        const renderedPass1 = await renderHtmlToScreenshot(
          html,
          "PASS 1 CANDIDATE — Rendered Screenshot of Generated Artifact"
        );

        if (renderedPass1) {
          const polishImages: InlineImagePart[] = [
            referenceImages[0],
            renderedPass1.screenshot,
          ];
          const compactPass1Html = (
            t.logoSvg
              ? html.split(t.logoSvg).join("<!-- BRAND_LOGO -->")
              : html
          ).replace(/@font-face\s*\{[^}]*\}\s*/gi, "");

          const polishPrompt = `You are a Principal Design Director & Systems Engineer at ${t.resolved.brand.name}.
Compare the PASS 1 CANDIDATE rendered screenshot side-by-side against the GROUND TRUTH live website reference screenshot.

Render Telemetry:
- Loaded webfonts: ${renderedPass1.telemetry.loadedFonts.join(", ") || "system fallback"}
- Horizontal overflow: ${renderedPass1.telemetry.hasHorizontalOverflow}
- Deterministic check issues (MUST fix ALL): ${JSON.stringify(detFailures)}

Perform a ruthless side-by-side visual audit:
1. Logo cleanliness: Ensure the navbar .logo contains ONLY <!-- BRAND_LOGO --> (ZERO duplicate SVGs or stray text wordmarks).
2. Content originality: Ensure headlines, announcement text, and product UI copy are 100% original for "${opts.prompt}" (NEVER copied verbatim from the reference screenshot's webinar/names/slogans).
3. Pixel-native visual craft: Match the Ground Truth's typography weight/scale/tightness, tactile primary/secondary CTA buttons, per-role radii (pills vs buttons vs cards), surface elevation/borders, whitespace rhythm, and rich domain-authentic product showcase visuals.
4. Zero deterministic violations & mobile-friendly layout: Use ONLY approved brand hex colors (${approvedHexList.join(", ")} + pure neutrals), declare '${t.bodyFont}' / '${t.displayFont}' FIRST in body & heading font-family stacks (NEVER bare system-ui/-apple-system), motion easing ${t.ease} (${t.duration}ms), zero banned words (${t.resolved.effectiveTaste.bannedWords.join(", ")}), and ensure responsive mobile-friendly CSS (375px–1280px, fluid clamp() headings, flex-wrap, stacked grids at <=680px, zero horizontal overflow).

If Pass 1 already passes ALL 4 criteria cleanly with native visual craft, reply with ONLY the exact token: NO_CHANGES_NEEDED
Otherwise, apply surgical CSS/HTML upgrades and return ONLY the complete improved HTML document (all styles inline in <style>, no Tailwind CDN scripts).

Pass 1 HTML:
${compactPass1Html}`;

          const polishedRaw = await generateGeminiText({
            prompt: polishPrompt,
            images: polishImages,
            apiKeyOverride: opts.apiKeyOverride,
            temperature: 0.25,
          });
          if (!/^NO_CHANGES_NEEDED\b/i.test(polishedRaw.trim())) {
            let refinedHtml = extractHtmlFragment(polishedRaw);
            refinedHtml = injectBrandLogoCleanly(refinedHtml, t.logoSvg);
            refinedHtml = injectFontFaceCss(refinedHtml, visualDna?.fontFaceCss);
            if (refinedHtml.includes("<") && refinedHtml.length >= 160) {
              html = refinedHtml;
              refinedVisually = true;
            }
          }
        }
      } catch {
        // Keep Pass 1 HTML gracefully if refinement step errors
      }
    }

    return { html, usedGemini: true, refinedVisually };
  } catch {
    const fallbackHtml = buildFallbackOnBrandHtml(
      opts.workspace,
      opts.contextSlug,
      opts.artifactType,
      opts.prompt
    );
    return {
      html: injectFontFaceCss(
        fallbackHtml,
        opts.workspace.brand.tasteSummary.visualDna?.fontFaceCss
      ),
      usedGemini: false,
    };
  }
}

export async function autoFixArtifact(opts: {
  workspace: FullBrandWorkspace;
  contextSlug?: string | null;
  artifactType: ArtifactType;
  html: string;
  report: VerificationReport;
  apiKeyOverride?: string | null;
}): Promise<{ html: string; usedGemini: boolean }> {
  const t = getBrandTokensHelper(opts.workspace, opts.contextSlug);
  const visualDna = t.resolved.effectiveTaste.visualDna;

  if (hasGeminiKey(opts.apiKeyOverride)) {
    try {
      const referenceImages = collectReferenceScreenshots(opts.workspace, 2);
      const renderedBroken = await renderHtmlToScreenshot(
        opts.html,
        "CURRENT ARTIFACT TO REPAIR — Rendered Screenshot"
      );
      const images: InlineImagePart[] = [
        ...referenceImages,
        ...(renderedBroken ? [renderedBroken.screenshot] : []),
      ];

      const visualDnaBrief = buildVisualDnaPromptBrief(opts.workspace, visualDna);
      const compactOriginalHtml = (
        t.logoSvg
          ? opts.html.split(t.logoSvg).join("<!-- BRAND_LOGO -->")
          : opts.html
      ).replace(/@font-face\s*\{[^}]*\}\s*/gi, "");

      const prompt = `Repair the HTML artifact below so it passes ALL deterministic checks AND looks genuinely native to the attached GROUND TRUTH website screenshot(s) for "${t.resolved.brand.name}".

Violations & Visual Critic Feedback to Fix:
${JSON.stringify(
  {
    deterministicFailures: opts.report.deterministicChecks.filter(
      (c) => c.status !== "pass"
    ),
    issues: opts.report.issues,
  },
  null,
  2
)}

${visualDnaBrief ? `=== DEEP VISUAL CRAFT DNA ===\n${visualDnaBrief}\n` : ""}
Exact Canonical Tokens (STRICT — use ONLY these brand hex colors plus neutral #FFFFFF/#111113 for contrast):
- Background: ${t.bg}
- Ink: ${t.fg}
- Accent: ${t.accent} (button text: ${t.ctaText})
- Surface: ${t.surface}
- Display Font: ${t.displayStack}
- Body Font: ${t.bodyStack}
- Mono Font: '${t.monoFont}', monospace
- Motion Easing: ${t.ease} (${t.duration}ms)
- Brand Logo placeholder: ${t.logoSvg ? "<!-- BRAND_LOGO -->" : t.resolved.brand.name}
- Banned Words (MUST have zero occurrences): ${t.resolved.effectiveTaste.bannedWords.join(", ")}

IMPORTANT: Replace every off-brand hex color, unauthorized font, bouncy easing, wrong border-radius (match per-role radii), exclamation hype, and banned word so all checks pass, the layout is fully mobile-friendly (responsive 375px–1280px with zero horizontal overflow), and the visual craft matches the reference screenshots cleanly.

Original HTML:
${compactOriginalHtml}

Return ONLY the repaired complete HTML document.`;

      const raw = await generateGeminiText({
        prompt,
        images,
        apiKeyOverride: opts.apiKeyOverride,
        temperature: 0.25,
      });
      let fixed = extractHtmlFragment(raw);
      fixed = injectBrandLogoCleanly(fixed, t.logoSvg);
      fixed = injectFontFaceCss(fixed, visualDna?.fontFaceCss);
      if (fixed.includes("<") && fixed.length > 120) {
        return { html: fixed, usedGemini: true };
      }
    } catch {
      // fall through to deterministic repair
    }
  }

  // Deterministic repair fallback: replace rogue colors, bouncy easings, bad fonts, and banned clichés
  let repaired = opts.html;
  const rogueColors = [
    "#3B82F6",
    "#8B5CF6",
    "#581C87",
    "#312E81",
    "#0F172A",
    "#C4B5FD",
  ];
  for (const rc of rogueColors) {
    repaired = repaired.replace(new RegExp(rc, "gi"), t.accent);
  }
  repaired = repaired
    .replace(/linear-gradient\([^)]+\)/gi, t.bg)
    .replace(
      /font-family\s*:\s*[^;"'\n<}]+/gi,
      `font-family: '${t.bodyFont}', system-ui, sans-serif`
    )
    .replace(/cubic-bezier\([^)]*1\.[2-9][^)]*\)/gi, t.ease)
    .replace(/border-radius\s*:\s*999px/gi, `border-radius: ${t.radius}`)
    .replace(
      /\b(delve|unlock|elevate|seamless|game-changer|revolutionize|supercharge|next-gen)\b/gi,
      "precise"
    )
    .replace(/!+/g, ".");

  // Ensure brand colors & display font are explicitly grounded if it was generic baseline
  if (
    !repaired.includes(t.bg) ||
    !repaired.includes(t.displayFont) ||
    /#ef4444|#e2e8f0|#ffffff/i.test(repaired)
  ) {
    repaired = buildFallbackOnBrandHtml(
      opts.workspace,
      opts.contextSlug,
      opts.artifactType,
      opts.workspace.brand.name
    );
  }

  return {
    html: injectFontFaceCss(repaired, visualDna?.fontFaceCss),
    usedGemini: false,
  };
}
