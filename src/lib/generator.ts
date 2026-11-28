import { compileCssTokens, resolveEffectiveBrand } from "./context-compiler";
import { generateGeminiText, hasGeminiKey } from "./gemini";
import type {
  ArtifactType,
  FullBrandWorkspace,
  VerificationReport,
} from "./types";

function extractHtmlFragment(raw: string): string {
  const fenced = raw.match(/```(?:html)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  return raw.trim();
}

function getBrandTokensHelper(workspace: FullBrandWorkspace, contextSlug?: string | null) {
  const resolved = resolveEffectiveBrand(workspace, contextSlug);
  const bg = String(
    resolved.rules.find((r) => r.category === "color" && r.value.role === "background")?.value.hex ||
      resolved.effectiveTaste.colorProportions[0]?.hex ||
      "#F6F3EC"
  );
  const fg = String(
    resolved.rules.find((r) => r.category === "color" && r.value.role === "ink")?.value.hex ||
      resolved.effectiveTaste.colorProportions[1]?.hex ||
      "#161513"
  );
  const accent = String(
    resolved.rules.find((r) => r.category === "color" && r.value.role === "accent")?.value.hex ||
      resolved.effectiveTaste.colorProportions[2]?.hex ||
      "#C84B31"
  );
  const surface = String(
    resolved.rules.find((r) => r.category === "color" && r.value.role === "surface")?.value.hex ||
      resolved.effectiveTaste.colorProportions[3]?.hex ||
      bg
  );
  const displayFont = String(
    resolved.rules.find((r) => r.category === "typography" && r.value.role === "display")?.value.fontFamily ||
      resolved.rules.find((r) => r.category === "typography")?.value.fontFamily ||
      "Newsreader"
  );
  const bodyFont = String(
    resolved.rules.find((r) => r.category === "typography" && r.value.role === "body")?.value.fontFamily ||
      "Plus Jakarta Sans"
  );
  const monoFont = String(
    resolved.rules.find((r) => r.category === "typography" && r.value.role === "mono")?.value.fontFamily ||
      "JetBrains Mono"
  );
  const motion = resolved.rules.find((r) => r.category === "motion");
  const ease = String(motion?.value.cubicBezier || "cubic-bezier(0.22, 1, 0.36, 1)");
  const duration = Number(motion?.value.durationMs || 260);
  const radius = String(
    resolved.rules.find((r) => r.category === "spacing_layout")?.value.cssValue || "4px"
  );
  const logoSvg =
    workspace.assets.find((a) => a.kind.startsWith("logo") && a.mimeType === "image/svg+xml")?.content || "";

  return {
    resolved,
    bg,
    fg,
    accent,
    surface,
    displayFont,
    bodyFont,
    monoFont,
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
    .filter((f, idx, arr) => arr.indexOf(f) === idx && !/system-ui|Georgia|Arial/i.test(f))
    .map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:ital,wght@0,400;0,500;0,600;1,400`)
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
    font-family: '${t.displayFont}', serif;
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
    color: ${t.bg};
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
    grid-template-columns: repeat(3, 1fr);
    border-top: 1px solid rgba(128,128,128,0.2);
    background: ${t.surface};
  }
  .cell {
    padding: 22px 24px;
    border-right: 1px solid rgba(128,128,128,0.18);
  }
  .cell:last-child { border-right: none; }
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
}): Promise<{ html: string; usedGemini: boolean }> {
  if (opts.mode === "generic_baseline") {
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
      html: buildFallbackOnBrandHtml(
        opts.workspace,
        opts.contextSlug,
        opts.artifactType,
        opts.prompt
      ),
      usedGemini: false,
    };
  }

  try {
    const t = getBrandTokensHelper(opts.workspace, opts.contextSlug);
    const cssTokens = compileCssTokens(opts.workspace, opts.contextSlug);
    const prompt = `Generate a self-contained, production-craft HTML document (<!DOCTYPE html>...) for a "${opts.artifactType}" for "${t.resolved.brand.name}".
Topic / User Brief: "${opts.prompt}"

You MUST follow EVERY brand token and taste guideline strictly:
- CSS Tokens & Fonts:
${cssTokens}
- Brand Logo SVG (embed directly in the header if appropriate):
${t.logoSvg || `Text logo: ${t.resolved.brand.name}`}
- Color Proportions: ${JSON.stringify(t.resolved.effectiveTaste.colorProportions)}
- Philosophy: ${t.resolved.effectivePhilosophy}
- Voice Do: ${t.resolved.effectiveTaste.voiceDo.join("; ")}
- Voice Don't: ${t.resolved.effectiveTaste.voiceDont.join("; ")}
- BANNED WORDS (zero occurrences allowed): ${t.resolved.effectiveTaste.bannedWords.join(", ")}
- Motion Easing to include on interactive elements: ${t.ease} (${t.duration}ms)
- Border Radius: ${t.radius}

Return ONLY the complete HTML document (no markdown explanation, max ~120 lines, richly styled and immediately renderable in an iframe).`;

    const raw = await generateGeminiText({
      prompt,
      apiKeyOverride: opts.apiKeyOverride,
      temperature: 0.45,
    });
    const html = extractHtmlFragment(raw);
    if (!html.includes("<") || html.length < 120) {
      throw new Error("Generated HTML too short");
    }
    return { html, usedGemini: true };
  } catch {
    return {
      html: buildFallbackOnBrandHtml(
        opts.workspace,
        opts.contextSlug,
        opts.artifactType,
        opts.prompt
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

  if (hasGeminiKey(opts.apiKeyOverride)) {
    try {
      const prompt = `Repair the HTML artifact below so it passes ALL deterministic and taste brand checks for "${t.resolved.brand.name}".

Violations & Critic Feedback to Fix:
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

Exact Canonical Tokens:
- Background: ${t.bg}
- Ink: ${t.fg}
- Accent: ${t.accent}
- Surface: ${t.surface}
- Display Font: '${t.displayFont}'
- Body Font: '${t.bodyFont}'
- Mono Font: '${t.monoFont}'
- Motion Easing: ${t.ease} (${t.duration}ms)
- Radius: ${t.radius}
- Banned Words (replace with concrete language): ${t.resolved.effectiveTaste.bannedWords.join(", ")}

Original HTML:
${opts.html}

Return ONLY the repaired complete HTML document.`;

      const raw = await generateGeminiText({
        prompt,
        apiKeyOverride: opts.apiKeyOverride,
        temperature: 0.25,
      });
      const fixed = extractHtmlFragment(raw);
      if (fixed.includes("<") && fixed.length > 120) {
        return { html: fixed, usedGemini: true };
      }
    } catch {
      // fall through to deterministic repair
    }
  }

  // Deterministic repair fallback: replace rogue colors, bouncy easings, bad fonts, and banned clichés
  let repaired = opts.html;
  const rogueColors = ["#3B82F6", "#8B5CF6", "#581C87", "#312E81", "#0F172A", "#C4B5FD"];
  for (const rc of rogueColors) {
    repaired = repaired.replace(new RegExp(rc, "gi"), t.accent);
  }
  repaired = repaired
    .replace(/linear-gradient\([^)]+\)/gi, t.bg)
    .replace(/font-family\s*:\s*[^;"'\n<}]+/gi, `font-family: '${t.bodyFont}', system-ui, sans-serif`)
    .replace(/cubic-bezier\([^)]*1\.[2-9][^)]*\)/gi, t.ease)
    .replace(/border-radius\s*:\s*999px/gi, `border-radius: ${t.radius}`)
    .replace(/\b(delve|unlock|elevate|seamless|game-changer|revolutionize|supercharge|next-gen)\b/gi, "precise")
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

  return { html: repaired, usedGemini: false };
}
