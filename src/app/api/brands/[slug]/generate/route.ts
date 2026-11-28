import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import { getBrandWorkspace } from "@/db/repository";
import { generateBrandArtifact } from "@/lib/generator";
import type { ArtifactType } from "@/lib/types";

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
    artifactType?: ArtifactType;
    prompt?: string;
    contextSlug?: string | null;
    mode?: "on_brand" | "generic_baseline";
    apiKeyOverride?: string;
  };
  const headerKey = req.headers.get("x-gemini-key");

  const result = await generateBrandArtifact({
    workspace: ws,
    contextSlug: body.contextSlug,
    artifactType: body.artifactType || "landing_page",
    prompt: body.prompt || `${ws.brand.name} Product Launch`,
    mode: body.mode || "on_brand",
    apiKeyOverride: body.apiKeyOverride || headerKey,
  });

  return NextResponse.json(result);
}
