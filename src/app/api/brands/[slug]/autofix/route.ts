import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import { getBrandWorkspace, saveVerificationRun } from "@/db/repository";
import { autoFixArtifact } from "@/lib/generator";
import { runHybridVerification } from "@/lib/verifier";
import type { ArtifactType, VerificationReport } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  ensureSeeded();
  const { slug } = await context.params;
  const ws = getBrandWorkspace(slug);
  if (!ws) {
    return NextResponse.json({ error: "Brand not found" }, { status: 404 });
  }

  const body = (await req.json()) as {
    html: string;
    report: VerificationReport;
    artifactType?: ArtifactType;
    contextSlug?: string | null;
    prompt?: string;
    apiKeyOverride?: string;
  };
  const headerKey = req.headers.get("x-gemini-key");
  const artifactType = body.artifactType || "landing_page";

  const fixed = await autoFixArtifact({
    workspace: ws,
    contextSlug: body.contextSlug,
    artifactType,
    html: body.html,
    report: body.report,
    apiKeyOverride: body.apiKeyOverride || headerKey,
  });

  const newReport = await runHybridVerification(ws, {
    content: fixed.html,
    artifactType,
    contextSlug: body.contextSlug,
    prompt: body.prompt || "Auto-fixed output",
    apiKeyOverride: body.apiKeyOverride || headerKey,
  });

  const ctx = body.contextSlug
    ? ws.contexts.find((c) => c.slug === body.contextSlug)
    : null;
  saveVerificationRun(ws.brand.id, {
    contextId: ctx?.id ?? null,
    artifactType,
    prompt: `${body.prompt || "Studio Artifact"} (Auto-Fixed)`,
    inputSummary: fixed.html.slice(0, 240),
    report: newReport,
    autoFixed: true,
  });

  return NextResponse.json({
    html: fixed.html,
    usedGemini: fixed.usedGemini,
    report: newReport,
    workspace: getBrandWorkspace(slug),
  });
}
