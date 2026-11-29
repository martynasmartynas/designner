import {
  differenceEuclidean,
  formatHex,
  parse as parseColor,
  wcagContrast,
} from "culori";
import { z } from "zod";
import { renderHtmlToScreenshot } from "./browser-capture";
import { resolveEffectiveBrand } from "./context-compiler";
import {
  generateStructuredJson,
  hasGeminiKey,
  type InlineImagePart,
} from "./gemini";
import type {
  ArtifactType,
  DeterministicCheckResult,
  FullBrandWorkspace,
  VerificationReport,
} from "./types";

const DEFAULT_AI_CLICHES = [
  "delve",
  "unlock",
  "elevate",
  "seamless",
  "game-changer",
  "revolutionize",
  "supercharge",
  "next-gen",
];

const GeminiJudgeSchema = z.object({
  visualCoherence: z.number().min(0).max(100),
  voiceAuthenticity: z.number().min(0).max(100),
  craftAndRestraint: z.number().min(0).max(100),
  unmistakablyBrand: z.number().min(0).max(100),
  judgeConfidence: z.number().min(0).max(1),
  needsHumanReview: z.boolean(),
  escalationReason: z.string().nullable(),
  strengths: z.array(z.string()),
  issues: z.array(
    z.object({
      severity: z.enum(["critical", "warning", "suggestion"]),
      area: z.string(),
      message: z.string(),
      fixHint: z.string(),
    })
  ),
  summary: z.string(),
});

function dataUrlToInlineImage(
  dataUrl?: string | null,
  label?: string
): InlineImagePart | null {
  if (!dataUrl) return null;
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match?.[1] || !match?.[2]) return null;
  return { mimeType: match[1], base64Data: match[2], label };
}

function stripHtmlToVisibleCopy(input: string): string {
  return input
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripFontFaceBlocks(input: string): string {
  return input.replace(/@font-face\s*\{[^}]*\}/gi, " ");
}

function extractColorLiterals(input: string): string[] {
  // Ignore embedded brand <svg> markup so official logo fills aren't flagged as rogue CSS colors
  const withoutSvg = input.replace(/<svg[\s\S]*?<\/svg>/gi, " ");
  const matches =
    withoutSvg.match(
      /(#[0-9a-fA-F]{3,8}\b|(?:rgb|rgba|hsl|hsla|oklch)\([^)]+\))/gi
    ) || [];
  const out: string[] = [];
  for (const m of matches) {
    try {
      const parsed = parseColor(m.trim());
      if (!parsed || (parsed.alpha !== undefined && parsed.alpha <= 0.35))
        continue;
      const hex = formatHex({ ...parsed, alpha: 1 });
      if (hex && !out.includes(hex.toUpperCase())) {
        out.push(hex.toUpperCase());
      }
    } catch {
      // ignore non-color strings
    }
  }
  return out;
}

export function runDeterministicChecks(
  workspace: FullBrandWorkspace,
  opts: {
    content: string;
    contextSlug?: string | null;
    artifactType?: ArtifactType;
  }
): DeterministicCheckResult[] {
  const resolved = resolveEffectiveBrand(workspace, opts.contextSlug);
  const content = opts.content || "";
  const cssAnalysisContent = stripFontFaceBlocks(content);
  const isCodeOrHtml =
    /<[a-z][\s\S]*>/i.test(content) ||
    /font-family|#[0-9a-f]{3,6}/i.test(content);
  const visibleCopy = stripHtmlToVisibleCopy(content);
  const checks: DeterministicCheckResult[] = [];

  // 1. Color token compliance
  const colorRules = resolved.rules.filter((r) => r.category === "color");
  const areaColors = (
    resolved.effectiveTaste.visualDna?.areaWeightedPalette ?? []
  )
    .map((p) => String(p.hex || "").toUpperCase())
    .filter((h) => /^#[0-9A-F]{6}$/.test(h));
  const brandHexes = [
    ...new Set([
      ...colorRules
        .map((r) => String(r.value.hex || "").toUpperCase())
        .filter((h) => /^#[0-9A-F]{6}$/.test(h)),
      ...resolved.effectiveTaste.colorProportions
        .map((p) => String(p.hex || "").toUpperCase())
        .filter((h) => /^#[0-9A-F]{6}$/.test(h)),
      ...areaColors,
    ]),
  ];
  const foundHexes = extractColorLiterals(cssAnalysisContent);
  const colorStrictness = colorRules.some((r) => r.strictness === "locked")
    ? "locked"
    : "guided";

  if (isCodeOrHtml && brandHexes.length > 0) {
    const diff = differenceEuclidean("oklch");
    const offBrand: string[] = [];
    for (const fh of foundHexes) {
      const fp = parseColor(fh);
      if (!fp) continue;
      // Allow pure neutrals (white/black/low-chroma grays) for readable contrast & hairlines
      const isAchromatic =
        "r" in fp &&
        Math.max(fp.r, fp.g, fp.b) - Math.min(fp.r, fp.g, fp.b) < 0.04;
      if (isAchromatic) continue;

      const minDist = Math.min(
        ...brandHexes.map((bh) => {
          const bp = parseColor(bh);
          return bp ? diff(fp, bp) : 1;
        })
      );
      if (minDist > 0.18) {
        offBrand.push(fh);
      }
    }

    if (offBrand.length > 0) {
      checks.push({
        id: "det-color-compliance",
        category: "color",
        label: "Palette & Hex Compliance",
        status: colorStrictness === "locked" ? "fail" : "warn",
        strictness: colorStrictness,
        detail: `Found ${offBrand.length} off-brand color(s) outside the approved palette.`,
        found: offBrand.join(", "),
        expected: brandHexes.join(", "),
      });
    } else if (foundHexes.length > 0) {
      checks.push({
        id: "det-color-compliance",
        category: "color",
        label: "Palette & Hex Compliance",
        status: "pass",
        strictness: colorStrictness,
        detail: `All ${foundHexes.length} detected colors align within OKLCH tolerance of brand tokens.`,
        found: foundHexes.join(", "),
        expected: brandHexes.join(", "),
      });
    }
  }

  // 2. WCAG contrast between primary background & ink rules
  const bgRule = colorRules.find((r) =>
    /^(background|bg|canvas)$/i.test(String(r.value.role || ""))
  );
  const inkRule = colorRules.find((r) =>
    /^(ink|text|foreground|fg|primary-text)$/i.test(String(r.value.role || ""))
  );
  if (bgRule && inkRule) {
    const bgHex = String(bgRule.value.hex || "");
    const fgHex = String(inkRule.value.hex || "");
    const bgCol = parseColor(bgHex);
    const fgCol = parseColor(fgHex);
    if (bgCol && fgCol) {
      const ratio = wcagContrast(bgCol, fgCol);
      const minRequired = 4.5;
      checks.push({
        id: "det-contrast",
        category: "accessibility",
        label: "Foreground / Background Contrast",
        status: ratio >= minRequired ? "pass" : "fail",
        strictness: "locked",
        detail:
          ratio >= minRequired
            ? `Primary contrast ratio ${ratio.toFixed(2)}:1 meets WCAG AA.`
            : `Contrast ratio ${ratio.toFixed(2)}:1 falls below 4.5:1 WCAG AA minimum.`,
        found: `${ratio.toFixed(2)}:1 (${fgHex} on ${bgHex})`,
        expected: ">= 4.5:1",
      });
    }
  }

  // 3. Typography check (ignoring @font-face declarations and honoring loadedFonts from visualDna)
  const typeRules = resolved.rules.filter((r) => r.category === "typography");
  const approvedFonts = [
    ...new Set([
      ...typeRules
        .map((r) =>
          String(r.value.fontFamily || "")
            .split(",")[0]
            .replace(/['"]/g, "")
            .trim()
        )
        .filter(Boolean),
      ...(resolved.effectiveTaste.visualDna?.loadedFonts ?? [])
        .map((f) => f.split(",")[0].replace(/['"]/g, "").trim())
        .filter(Boolean),
    ]),
  ];
  const typeStrictness = typeRules.some((r) => r.strictness === "locked")
    ? "locked"
    : "guided";

  if (isCodeOrHtml && approvedFonts.length > 0) {
    const cssFontVars = new Map<string, string>();
    for (const vm of cssAnalysisContent.matchAll(
      /(--[a-zA-Z0-9_-]*font[a-zA-Z0-9_-]*)\s*:\s*([^;\n<}]+)/gi
    )) {
      const varName = vm[1].trim();
      const first = vm[2].split(",")[0].replace(/['"]/g, "").trim();
      if (first) cssFontVars.set(varName, first);
    }

    const declaredFonts: string[] = [];
    const fontMatches = cssAnalysisContent.matchAll(
      /font-family\s*:\s*([^;\n<}]+)/gi
    );
    for (const fm of fontMatches) {
      let first = fm[1].split(",")[0].replace(/['"]/g, "").trim();
      const varRef = first.match(/^var\(\s*(--[a-zA-Z0-9_-]+)/);
      if (varRef && cssFontVars.has(varRef[1])) {
        first = cssFontVars.get(varRef[1])!;
      }
      if (first && !declaredFonts.includes(first)) declaredFonts.push(first);
    }

    const matchesApproved = (df: string) => {
      const dl = df.toLowerCase();
      return approvedFonts.some((af) => {
        const al = af.toLowerCase();
        return dl === al || dl.startsWith(al + " ") || dl.startsWith(al + "-");
      });
    };

    for (const val of cssFontVars.values()) {
      if (matchesApproved(val) && !declaredFonts.includes(val)) {
        declaredFonts.push(val);
      }
    }

    const unapproved = declaredFonts.filter(
      (df) =>
        !/^(system-ui|-apple-system|BlinkMacSystemFont|ui-sans-serif|ui-serif|ui-monospace|sans-serif|serif|monospace|Georgia|inherit|var\()/i.test(
          df
        ) && !matchesApproved(df)
    );
    const usesApproved = declaredFonts.some(matchesApproved);

    if (unapproved.length > 0) {
      checks.push({
        id: "det-typography",
        category: "typography",
        label: "Typography Family Adherence",
        status: typeStrictness === "locked" ? "fail" : "warn",
        strictness: typeStrictness,
        detail: `Unauthorized font family declared: ${unapproved.join(", ")}.`,
        found: declaredFonts.join(", "),
        expected: approvedFonts.join(", "),
      });
    } else if (usesApproved) {
      checks.push({
        id: "det-typography",
        category: "typography",
        label: "Typography Family Adherence",
        status: "pass",
        strictness: typeStrictness,
        detail: `Approved brand typography (${declaredFonts.join(", ")}) applied.`,
      });
    } else if (/font-family/i.test(cssAnalysisContent)) {
      checks.push({
        id: "det-typography",
        category: "typography",
        label: "Typography Family Adherence",
        status: "warn",
        strictness: typeStrictness,
        detail: `Generic fallback font stack used instead of explicit brand fonts (${approvedFonts.join(", ")}).`,
      });
    }
  }

  // 4. Motion physics check
  const motionRule = resolved.rules.find((r) => r.category === "motion");
  if (
    isCodeOrHtml &&
    motionRule?.value.cubicBezier &&
    /transition|animation/i.test(cssAnalysisContent)
  ) {
    const expectedEase = String(motionRule.value.cubicBezier);
    const hasExpected = cssAnalysisContent.includes(expectedEase);
    const hasBouncy = /cubic-bezier\([^)]*1\.[2-9]/i.test(cssAnalysisContent);
    checks.push({
      id: "det-motion",
      category: "motion",
      label: "Motion Easing Token",
      status: hasBouncy ? "fail" : hasExpected ? "pass" : "warn",
      strictness: motionRule.strictness,
      detail: hasBouncy
        ? "Detected overshoot/bouncy easing curve prohibited by brand physics."
        : hasExpected
          ? `Matches brand motion curve (${expectedEase}).`
          : `Transition detected without brand easing token (${expectedEase}).`,
      expected: expectedEase,
    });
  }

  // 5. Banned words & AI clichés check
  const bannedList = [
    ...new Set([
      ...resolved.effectiveTaste.bannedWords.map((w) => w.toLowerCase()),
      ...DEFAULT_AI_CLICHES,
    ]),
  ];
  const lowerCopy = visibleCopy.toLowerCase();
  const hits = bannedList.filter((bw) => {
    const escaped = bw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i").test(lowerCopy);
  });

  if (hits.length > 0) {
    checks.push({
      id: "det-banned-lexicon",
      category: "voice",
      label: "Banned Words & AI Cliché Filter",
      status: "fail",
      strictness: "locked",
      detail: `Detected prohibited phrase(s): ${hits.map((h) => `"${h}"`).join(", ")}.`,
      found: hits.join(", "),
      expected: "Zero banned phrases",
    });
  } else if (visibleCopy.length > 0) {
    checks.push({
      id: "det-banned-lexicon",
      category: "voice",
      label: "Banned Words & AI Cliché Filter",
      status: "pass",
      strictness: "locked",
      detail: "No banned phrases or generic AI clichés detected in copy.",
    });
  }

  // 6. Exclamation / hype punctuation check
  const exclCount = (visibleCopy.match(/!/g) || []).length;
  if (exclCount > 1) {
    checks.push({
      id: "det-hype-punctuation",
      category: "voice",
      label: "Tone Restraint (Punctuation)",
      status: "warn",
      strictness: "guided",
      detail: `Found ${exclCount} exclamation marks; brand voice favors calm authority.`,
      found: `${exclCount} exclamation marks`,
      expected: "0-1 exclamation marks",
    });
  }

  return checks;
}

export async function runHybridVerification(
  workspace: FullBrandWorkspace,
  opts: {
    content: string;
    screenshotBase64?: string | null;
    prompt?: string;
    contextSlug?: string | null;
    artifactType?: ArtifactType;
    apiKeyOverride?: string | null;
  }
): Promise<VerificationReport> {
  const resolved = resolveEffectiveBrand(workspace, opts.contextSlug);
  const detChecks = runDeterministicChecks(workspace, opts);

  if (hasGeminiKey(opts.apiKeyOverride)) {
    try {
      const images: InlineImagePart[] = [];

      // 1. Attach GROUND TRUTH live website reference screenshot(s) for side-by-side visual comparison!
      const heroRef = dataUrlToInlineImage(
        workspace.exemplars.find((e) => Boolean(e.previewDataUrl))
          ?.previewDataUrl,
        "GROUND TRUTH — Live Website Reference (Hero)"
      );
      if (heroRef) images.push(heroRef);

      const sectionRef = dataUrlToInlineImage(
        resolved.effectiveTaste.visualDna?.sectionScreenshotDataUrl,
        "GROUND TRUTH — Live Website Reference (Mid-Page Sections & Cards)"
      );
      if (sectionRef) images.push(sectionRef);

      // 2. Attach CANDIDATE rendered screenshot (auto-render HTML in Playwright if none provided!)
      let renderTelemetryNote = "";
      if (opts.screenshotBase64) {
        images.push({
          mimeType: "image/png",
          base64Data: opts.screenshotBase64.replace(/^data:[^;]+;base64,/, ""),
          label: "CANDIDATE ARTIFACT — Rendered Screenshot Under Review",
        });
      } else if (/<[a-z][\s\S]*>/i.test(opts.content || "")) {
        const rendered = await renderHtmlToScreenshot(
          opts.content,
          "CANDIDATE ARTIFACT — Live Rendered Screenshot Under Review"
        );
        if (rendered) {
          images.push(rendered.screenshot);
          renderTelemetryNote = `\nLive Headless Chromium Render Telemetry of Candidate:
- Actually loaded webfonts: ${rendered.telemetry.loadedFonts.join(", ") || "none (system fallback)"}
- Horizontal overflow at 1280px: ${rendered.telemetry.hasHorizontalOverflow}
- Rendered height: ${rendered.telemetry.bodyHeight}px
- Visible semantic elements: ${rendered.telemetry.visibleElementsCount}`;

          if (rendered.telemetry.hasHorizontalOverflow) {
            detChecks.push({
              id: "det-layout-overflow",
              category: "spacing_layout",
              label: "Desktop Viewport Layout Fit",
              status: "warn",
              strictness: "guided",
              detail:
                "Rendered artifact overflows 1280px horizontal viewport width.",
              expected: "scrollWidth <= 1280px",
            });
          }
        }
      }

      const failCount = detChecks.filter((c) => c.status === "fail").length;

      // Strip giant @font-face blocks and oversized inline logo SVGs so the critic sees the real CSS + HTML body cleanly
      const criticArtifactContent = stripFontFaceBlocks(opts.content)
        .replace(/<svg[\s\S]*?<\/svg>/gi, (m) =>
          m.length > 400 ? "<!-- [Embedded Brand Logo SVG] -->" : m
        )
        .slice(0, 12000);

      const hasSideBySideVisuals = images.length >= 2 && (Boolean(heroRef) || Boolean(sectionRef));

      const judgePrompt = `You are a Principal Brand Critic evaluating whether a CANDIDATE ARTIFACT looks genuinely native to "${resolved.brand.name}" — NOT merely "similar colors on a generic template".
${
  hasSideBySideVisuals
    ? `\nSIDE-BY-SIDE VISUAL AUDIT MODE ACTIVE:
You have BOTH the GROUND TRUTH live website screenshot(s) AND the REAL RENDERED SCREENSHOT of the Candidate Artifact attached above.
Judge the Candidate strictly by comparing the rendered pixels side-by-side against the Ground Truth website:
- Would a senior designer believe this component was shipped by the exact same team on ${resolved.brand.sourceUrl || resolved.brand.name}?
- Compare typography weight/scale/tightness, button geometry/shadows/borders, pill vs card corner radii, surface layering & gradients, spacing density, and domain-specific visual motifs.
- Do NOT inflate scores: a generic layout that merely reuses purple/brand hex colors should score 40–62 on unmistakablyBrand; reserve 80+ ONLY when the visual craft, typography, surfaces, and component geometry genuinely belong to the reference site.`
    : ""
}

Brand Point of View:
${resolved.effectivePhilosophy}
Keywords: ${resolved.effectiveTaste.keywords.join(", ")}
Anti-keywords (never feel like): ${resolved.effectiveTaste.antiKeywords.join(", ")}
Voice Do: ${resolved.effectiveTaste.voiceDo.join(" | ")}
Voice Don't: ${resolved.effectiveTaste.voiceDont.join(" | ")}
${
  resolved.effectiveTaste.visualDna?.radiusScale?.length
    ? `Measured Per-Role Radii: ${resolved.effectiveTaste.visualDna.radiusScale
        .map((r) => `${r.value} (${r.usage})`)
        .join(", ")}`
    : ""
}
${renderTelemetryNote}

Deterministic Checks Already Executed:
${JSON.stringify(detChecks, null, 2)}

Artifact source under review (${opts.artifactType || "landing_page"}):
${criticArtifactContent}

IMPORTANT HUMAN ESCALATION RULE:
Set "needsHumanReview": true and "judgeConfidence" < 0.72 whenever:
- The output is visually/tonally borderline (e.g. takes a creative risk, approaches sensitive claims, or blends tone traits in a subjective trade-off), OR
- Deterministic checks passed yet something still feels subtly off or ambiguous, requiring human judgment.

Return ONLY valid JSON:
{
  "visualCoherence": 0..100,
  "voiceAuthenticity": 0..100,
  "craftAndRestraint": 0..100,
  "unmistakablyBrand": 0..100,
  "judgeConfidence": 0..1,
  "needsHumanReview": boolean,
  "escalationReason": string | null,
  "strengths": string[],
  "issues": [{ "severity": "critical" | "warning" | "suggestion", "area": string, "message": string, "fixHint": string }],
  "summary": string
}`;

      const judge = await generateStructuredJson({
        prompt: judgePrompt,
        images,
        schema: GeminiJudgeSchema,
        apiKeyOverride: opts.apiKeyOverride,
      });

      const tasteAvg = Math.round(
        (judge.visualCoherence +
          judge.voiceAuthenticity +
          judge.craftAndRestraint +
          judge.unmistakablyBrand) /
          4
      );
      const overallScore = Math.max(
        0,
        Math.min(100, Math.round(tasteAvg - failCount * 10))
      );
      const needsHumanReview =
        judge.needsHumanReview || judge.judgeConfidence < 0.72;

      return {
        overallScore,
        passed: failCount === 0 && overallScore >= 76 && !needsHumanReview,
        needsHumanReview,
        escalationReason: needsHumanReview
          ? judge.escalationReason ||
            "Subjective taste confidence below 0.72 threshold; human brand review recommended."
          : null,
        judgeConfidence: judge.judgeConfidence,
        judgeMode: "gemini",
        deterministicChecks: detChecks,
        tasteScores: {
          visualCoherence: judge.visualCoherence,
          voiceAuthenticity: judge.voiceAuthenticity,
          craftAndRestraint: judge.craftAndRestraint,
          unmistakablyBrand: judge.unmistakablyBrand,
        },
        strengths: judge.strengths,
        issues: judge.issues,
        summary: judge.summary,
      };
    } catch {
      // Fallback smoothly to deterministic + heuristic report below
    }
  }

  const failCount = detChecks.filter((c) => c.status === "fail").length;
  const warnCount = detChecks.filter((c) => c.status === "warn").length;
  const detPenalty = failCount * 18 + warnCount * 7;

  // Honest heuristic scoring when offline / no Gemini key
  const baseTaste = Math.max(25, 92 - detPenalty);
  const issues: VerificationReport["issues"] = detChecks
    .filter((c) => c.status !== "pass")
    .map((c) => ({
      severity: c.status === "fail" ? "critical" : "warning",
      area: c.label,
      message: c.detail,
      fixHint: c.expected
        ? `Align with ${c.expected}`
        : "Adjust to match brand rule",
    }));

  const borderline = warnCount > 0 && failCount === 0;
  return {
    overallScore: baseTaste,
    passed: failCount === 0 && baseTaste >= 75,
    needsHumanReview: borderline,
    escalationReason: borderline
      ? "Guided rule warnings detected without a critical failure — confirm subjective fit."
      : null,
    judgeConfidence: borderline ? 0.68 : 0.86,
    judgeMode: "heuristic_fallback",
    deterministicChecks: detChecks,
    tasteScores: {
      visualCoherence: Math.max(30, 94 - detPenalty),
      voiceAuthenticity: Math.max(
        30,
        90 -
          (detChecks.some(
            (c) => c.id === "det-banned-lexicon" && c.status === "fail"
          )
            ? 35
            : 0)
      ),
      craftAndRestraint: Math.max(30, 91 - detPenalty),
      unmistakablyBrand: baseTaste,
    },
    strengths: detChecks
      .filter((c) => c.status === "pass")
      .map((c) => `${c.label}: ${c.detail}`),
    issues,
    summary:
      failCount > 0
        ? `Flagged ${failCount} critical brand rule violation(s). Run Auto-Fix to align tokens & copy.`
        : warnCount > 0
          ? `Passed locked checks with ${warnCount} guided taste warning(s).`
          : `All deterministic brand checks passed cleanly.`,
  };
}
