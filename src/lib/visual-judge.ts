import { z } from "zod";
import { generateStructuredJson, type InlineImagePart } from "./gemini";

export const VisualIntegrationReportSchema = z.object({
  visualIntegrationScore: z.number().min(0).max(100),
  verdict: z.enum(["native", "close", "similar_but_outsider", "off_brand"]),
  dimensions: z.object({
    typographyMatch: z.number().min(0).max(100),
    colorAndSurfaceFidelity: z.number().min(0).max(100),
    componentGeometryCraft: z.number().min(0).max(100),
    layoutAndMobileRhythm: z.number().min(0).max(100),
    seamlessDropInBelonging: z.number().min(0).max(100),
  }),
  whatMatchesWell: z.array(z.string()),
  visualGaps: z.array(
    z.object({
      area: z.string(),
      realSiteDoes: z.string(),
      generatedDoes: z.string(),
      exactCssFix: z.string(),
    })
  ),
  summary: z.string(),
});

export type VisualIntegrationReport = z.infer<
  typeof VisualIntegrationReportSchema
>;

/**
 * Pure pixel-only Multimodal Visual Integration Judge.
 * Receives ONLY screenshots of the real website (ground truth) alongside screenshots
 * of the generated component (desktop + optional mobile) — zero HTML source bias.
 */
export async function runVisualIntegrationJudge(opts: {
  brandName: string;
  sourceUrl?: string | null;
  siteScreenshots: InlineImagePart[];
  candidateDesktop: InlineImagePart;
  candidateMobile?: InlineImagePart | null;
  apiKeyOverride?: string | null;
}): Promise<VisualIntegrationReport> {
  // Keep within 4 images total (up to 2 real-site shots + desktop + mobile candidate)
  const images: InlineImagePart[] = [
    ...opts.siteScreenshots.slice(0, opts.candidateMobile ? 2 : 3),
    opts.candidateDesktop,
    ...(opts.candidateMobile ? [opts.candidateMobile] : []),
  ];

  const prompt = `You are a ruthlessly honest Principal Brand & UI Design Director auditing visual integration for "${opts.brandName}" (${opts.sourceUrl || "brand website"}).

You are looking ONLY at rendered screenshots (NO source code):
- First ${Math.min(opts.siteScreenshots.length, opts.candidateMobile ? 2 : 3)} image(s): REAL LIVE WEBSITE SCREENSHOTS (Ground Truth).
- Next image: GENERATED COMPONENT — DESKTOP RENDER (Candidate under audit).
${opts.candidateMobile ? "- Final image: GENERATED COMPONENT — MOBILE 390px RENDER (Candidate mobile check)." : ""}

Ask ONE decisive question:
"If I cropped this generated section/component and spliced it directly into the real ${opts.brandName} website between two existing sections, would a senior designer instantly accept it as native, or spot it as an outsider?"

Score strictly on 5 visual axes (0–100 each):
1. typographyMatch: Do the rendered letterforms, weight, heading scale, line-height, and tight/loose tracking genuinely match the real site's typography?
2. colorAndSurfaceFidelity: Do the canvas background, text ink contrast, borders/hairlines, tints, gradients, and dark/light balance match the real site's actual rendered pixels?
3. componentGeometryCraft: Do buttons (padding, height, border-radius, subtle shadows/insets), cards (corners, borders, elevation), pills/badges, and icon style match the real site's craft?
4. layoutAndMobileRhythm: Does the spacing density, alignment, visual hierarchy, and mobile responsiveness (no clipping, squishing, or overflow on 390px) match the real site's polish?
5. seamlessDropInBelonging: Overall gut test — does this look built by the exact same design team, or merely "similar colors on a generic template"?

CALIBRATION (BE STRICT — DO NOT INFLATE):
- 85–100 ("native"): Virtually indistinguishable from the real site's own design team.
- 70–84 ("close"): Clearly belongs to the same family with only minor polish gaps.
- 50–69 ("similar_but_outsider"): Borrows similar colors/fonts but feels like a third-party template or generic wireframe.
- 0–49 ("off_brand"): Wrong theme polarity, wrong buttons/fonts/vibe, clearly does not belong.

For every visual gap you spot, state concretely what the real site does, what the generated screenshot does instead, and the exact CSS/visual fix needed.

Return ONLY valid JSON matching:
{
  "visualIntegrationScore": 0..100,
  "verdict": "native" | "close" | "similar_but_outsider" | "off_brand",
  "dimensions": {
    "typographyMatch": 0..100,
    "colorAndSurfaceFidelity": 0..100,
    "componentGeometryCraft": 0..100,
    "layoutAndMobileRhythm": 0..100,
    "seamlessDropInBelonging": 0..100
  },
  "whatMatchesWell": string[],
  "visualGaps": [{ "area": string, "realSiteDoes": string, "generatedDoes": string, "exactCssFix": string }],
  "summary": string
}`;

  const result = await generateStructuredJson({
    prompt,
    images,
    schema: VisualIntegrationReportSchema,
    apiKeyOverride: opts.apiKeyOverride,
  });

  // Compute deterministic average of the 5 visual axes so the headline score is anchored & consistent
  const d = result.dimensions;
  const avg = Math.round(
    (d.typographyMatch +
      d.colorAndSurfaceFidelity +
      d.componentGeometryCraft +
      d.layoutAndMobileRhythm +
      d.seamlessDropInBelonging) /
      5
  );

  return {
    ...result,
    visualIntegrationScore: avg,
  };
}
