import {
  differenceEuclidean,
  formatHex,
  parse as parseColor,
  wcagContrast,
} from "culori";
import { z } from "zod";
import { resolveEffectiveBrand } from "./context-compiler";
import { generateStructuredJson, hasGeminiKey, type InlineImagePart } from "./gemini";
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

function stripHtmlToVisibleCopy(input: string): string {
  return input
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractColorLiterals(input: string): string[] {
  const matches =
    input.match(/(#[0-9a-fA-F]{3,8}\b|(?:rgb|rgba|hsl|hsla|oklch)\([^)]+\))/gi) ||
    [];
  const out: string[] = [];
  for (const m of matches) {
    try {
      const parsed = parseColor(m.trim());
      if (!parsed || (parsed.alpha !== undefined && parsed.alpha <= 0.35)) continue;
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
  const isCodeOrHtml = /<[a-z][\s\S]*>/i.test(content) || /font-family|#[0-9a-f]{3,6}/i.test(content);
  const visibleCopy = stripHtmlToVisibleCopy(content);
  const checks: DeterministicCheckResult[] = [];

  // 1. Color token compliance
  const colorRules = resolved.rules.filter((r) => r.category === "color");
  const brandHexes = colorRules
    .map((r) => String(r.value.hex || "").toUpperCase())
    .filter((h) => /^#[0-9A-F]{6}$/.test(h));
  const foundHexes = extractColorLiterals(content);
  const colorStrictness = colorRules.some((r) => r.strictness === "locked")
    ? "locked"
    : "guided";

  if (isCodeOrHtml && brandHexes.length > 0) {
    const diff = differenceEuclidean("oklch");
    const offBrand: string[] = [];
    for (const fh of foundHexes) {
      // Allow neutral white/black borders only if close or very subtle; otherwise check deltaE
      const fp = parseColor(fh);
      if (!fp) continue;
      const minDist = Math.min(
        ...brandHexes.map((bh) => {
          const bp = parseColor(bh);
          return bp ? diff(fp, bp) : 1;
        })
      );
      if (minDist > 0.16) {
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

  // 2. WCAG contrast between primary background & ink rules + found pairs
  const bgRule = colorRules.find((r) => r.value.role === "background");
  const inkRule = colorRules.find((r) => r.value.role === "ink");
  if (bgRule && inkRule) {
    const bgHex = String(bgRule.value.hex || "");
    const fgHex = String(inkRule.value.hex || "");
    const bgCol = parseColor(bgHex);
    const fgCol = parseColor(fgHex);
    if (bgCol && fgCol) {
      const ratio = wcagContrast(bgCol, fgCol);
      const minRequired = resolved.brand.mode === "enterprise" ? 4.5 : 4.5;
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

  // 3. Typography check
  const typeRules = resolved.rules.filter((r) => r.category === "typography");
  const approvedFonts = typeRules
    .map((r) => String(r.value.fontFamily || "").trim())
    .filter(Boolean);
  const typeStrictness = typeRules.some((r) => r.strictness === "locked")
    ? "locked"
    : "guided";

  if (isCodeOrHtml && approvedFonts.length > 0) {
    const declaredFonts: string[] = [];
    const fontMatches = content.matchAll(/font-family\s*:\s*([^;"'\n<}]+)/gi);
    for (const fm of fontMatches) {
      const first = fm[1].split(",")[0].replace(/['"]/g, "").trim();
      if (first && !declaredFonts.includes(first)) declaredFonts.push(first);
    }

    const unapproved = declaredFonts.filter(
      (df) =>
        !/^(system-ui|sans-serif|serif|monospace|Georgia|inherit|var\()/i.test(df) &&
        !approvedFonts.some((af) => af.toLowerCase() === df.toLowerCase())
    );
    const usesApproved = declaredFonts.some((df) =>
      approvedFonts.some((af) => af.toLowerCase() === df.toLowerCase())
    );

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
    } else if (/font-family/i.test(content)) {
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

  // 4. Motion physics check (when transitions or animations exist)
  const motionRule = resolved.rules.find((r) => r.category === "motion");
  if (isCodeOrHtml && motionRule?.value.cubicBezier && /transition|animation/i.test(content)) {
    const expectedEase = String(motionRule.value.cubicBezier);
    const hasExpected = content.includes(expectedEase);
    const hasBouncy = /cubic-bezier\([^)]*1\.[2-9]/i.test(content);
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

  const failCount = detChecks.filter((c) => c.status === "fail").length;
  const warnCount = detChecks.filter((c) => c.status === "warn").length;
  const detPenalty = failCount * 18 + warnCount * 7;

  if (hasGeminiKey(opts.apiKeyOverride)) {
    try {
      const images: InlineImagePart[] = [];
      if (opts.screenshotBase64) {
        images.push({
          mimeType: "image/png",
          base64Data: opts.screenshotBase64.replace(/^data:[^;]+;base64,/, ""),
          label: "Rendered output visual snapshot",
        });
      }

      const judgePrompt = `You are a Principal Brand Critic evaluating whether an artifact feels unmistakably like "${resolved.brand.name}".

Brand Point of View:
${resolved.effectivePhilosophy}
Keywords: ${resolved.effectiveTaste.keywords.join(", ")}
Anti-keywords (never feel like): ${resolved.effectiveTaste.antiKeywords.join(", ")}
Voice Do: ${resolved.effectiveTaste.voiceDo.join(" | ")}
Voice Don't: ${resolved.effectiveTaste.voiceDont.join(" | ")}

Exemplary Work References:
${workspace.exemplars
  .slice(0, 2)
  .map((e) => `- [${e.verdict}] ${e.title}: ${e.content.slice(0, 500)}`)
  .join("\n")}

Deterministic Checks Already Executed:
${JSON.stringify(detChecks, null, 2)}

Artifact under review (${opts.artifactType || "landing_page"}):
${opts.content.slice(0, 8000)}

Evaluate BOTH precision and subtle taste.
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
      const overallScore = Math.max(0, Math.min(100, Math.round(tasteAvg - failCount * 10)));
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

  // Honest heuristic scoring when offline / no Gemini key
  const baseTaste = Math.max(25, 92 - detPenalty);
  const issues: VerificationReport["issues"] = detChecks
    .filter((c) => c.status !== "pass")
    .map((c) => ({
      severity: c.status === "fail" ? "critical" : "warning",
      area: c.label,
      message: c.detail,
      fixHint: c.expected ? `Align with ${c.expected}` : "Adjust to match brand rule",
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
      voiceAuthenticity: Math.max(30, 90 - (detChecks.some((c) => c.id === "det-banned-lexicon" && c.status === "fail") ? 35 : 0)),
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
