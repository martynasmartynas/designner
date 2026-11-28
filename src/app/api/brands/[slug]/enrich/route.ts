import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import {
  getBrandWorkspace,
  mergeEnrichmentDraftIntoBrand,
} from "@/db/repository";
import { evaluateBlueprintCompleteness } from "@/lib/blueprint";
import { hasGeminiKey } from "@/lib/gemini";
import { analyzeOnboarding, type OnboardingRequest } from "@/lib/onboarding";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  ensureSeeded();
  const { slug } = await context.params;
  const existing = getBrandWorkspace(slug);
  if (!existing) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }

  try {
    const body = (await req.json()) as Partial<OnboardingRequest>;
    const headerKey = req.headers.get("x-gemini-key");
    const apiKeyOverride = body.apiKeyOverride || headerKey;

    if (!hasGeminiKey(apiKeyOverride)) {
      return NextResponse.json(
        {
          error:
            "A Gemini API key is required to enrich a brand. Add your key in the Gemini modal or set GEMINI_API_KEY in .env.local.",
          code: "GEMINI_KEY_REQUIRED",
        },
        { status: 401 }
      );
    }

    const before = evaluateBlueprintCompleteness(existing);
    const missingNames = before.slots
      .filter((s) => s.state === "missing")
      .map((s) => s.name);

    const enrichmentNotes = [
      body.notes?.trim() || "",
      `Enriching existing brand "${existing.brand.name}".`,
      missingNames.length > 0
        ? `Prioritize filling these currently missing blueprint slots if supported by evidence: ${missingNames.join(", ")}.`
        : "Upgrade any inferred rules with concrete observed evidence.",
    ]
      .filter(Boolean)
      .join("\n");

    const draft = await analyzeOnboarding({
      mode: body.mode || "url",
      url: body.url,
      rawHtml: body.rawHtml,
      figmaJson: body.figmaJson,
      figmaFileKey: body.figmaFileKey,
      figmaToken: body.figmaToken,
      codeSource: body.codeSource,
      files: body.files,
      notes: enrichmentNotes,
      brandNameHint: existing.brand.name,
      preferredMode: existing.brand.mode,
      apiKeyOverride,
    });

    const summary = mergeEnrichmentDraftIntoBrand(slug, draft);
    const workspace = getBrandWorkspace(slug)!;
    const completeness = evaluateBlueprintCompleteness(workspace);

    return NextResponse.json({
      summary,
      completeness,
      workspace,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to enrich brand system.",
      },
      { status: 400 }
    );
  }
}
