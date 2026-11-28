import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import { getBrandWorkspace, saveVerificationRun } from "@/db/repository";
import { runHybridVerification } from "@/lib/verifier";
import { validatePublicUrl } from "@/lib/url-ingestor";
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
    content?: string;
    targetUrl?: string;
    screenshotBase64?: string | null;
    artifactType?: ArtifactType;
    contextSlug?: string | null;
    prompt?: string;
    apiKeyOverride?: string;
  };
  const headerKey = req.headers.get("x-gemini-key");
  const artifactType = body.artifactType || "landing_page";

  let contentToVerify = body.content || "";
  let promptLabel = body.prompt || "Studio Verification";

  if (!contentToVerify.trim() && body.targetUrl?.trim()) {
    try {
      const u = validatePublicUrl(body.targetUrl.trim());
      const res = await fetch(u.toString(), {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) {
        return NextResponse.json(
          { error: `Failed to fetch URL (HTTP ${res.status})` },
          { status: 400 }
        );
      }
      contentToVerify = (await res.text()).slice(0, 180_000);
      promptLabel = `URL Audit: ${u.toString()}`;
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error ? err.message : "Unable to fetch target URL.",
        },
        { status: 400 }
      );
    }
  }

  if (!contentToVerify.trim()) {
    return NextResponse.json(
      { error: "Provide HTML, copy, or a targetUrl to verify." },
      { status: 400 }
    );
  }

  const report = await runHybridVerification(ws, {
    content: contentToVerify,
    screenshotBase64: body.screenshotBase64,
    prompt: promptLabel,
    contextSlug: body.contextSlug,
    artifactType,
    apiKeyOverride: body.apiKeyOverride || headerKey,
  });

  const ctx = body.contextSlug
    ? ws.contexts.find((c) => c.slug === body.contextSlug)
    : null;

  const savedRun = saveVerificationRun(ws.brand.id, {
    contextId: ctx?.id ?? null,
    artifactType,
    prompt: promptLabel,
    inputSummary: contentToVerify.slice(0, 260),
    report,
  });

  return NextResponse.json({
    report,
    run: savedRun,
    workspace: getBrandWorkspace(slug),
  });
}
