import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import {
  deleteAsset,
  deleteBrand,
  deleteContext,
  deleteExemplar,
  deleteRule,
  getBrandBySlug,
  getBrandWorkspace,
  updateBrand,
  updateCandidateStatus,
  upsertAsset,
  upsertContext,
  upsertExemplar,
  upsertRule,
} from "@/db/repository";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  ensureSeeded();
  const { slug } = await context.params;
  const workspace = getBrandWorkspace(slug);
  if (!workspace) {
    return NextResponse.json({ error: "Brand not found" }, { status: 404 });
  }
  return NextResponse.json(workspace);
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  ensureSeeded();
  const { slug } = await context.params;
  const brand = getBrandBySlug(slug);
  if (!brand) {
    return NextResponse.json({ error: "Brand not found" }, { status: 404 });
  }

  const body = (await req.json()) as Record<string, unknown>;
  const action = String(body.action || "update_brand");

  switch (action) {
    case "update_brand": {
      updateBrand(slug, {
        name: typeof body.name === "string" ? body.name : undefined,
        tagline: typeof body.tagline === "string" ? body.tagline : undefined,
        mode:
          body.mode === "startup" || body.mode === "enterprise"
            ? body.mode
            : undefined,
        sourceUrl:
          typeof body.sourceUrl === "string" ? body.sourceUrl : undefined,
        tasteSummary:
          body.tasteSummary && typeof body.tasteSummary === "object"
            ? (body.tasteSummary as never)
            : undefined,
      });
      break;
    }
    case "upsert_rule": {
      const rule = body.rule as Record<string, unknown>;
      if (!rule) break;
      upsertRule(brand.id, {
        id: typeof rule.id === "string" ? rule.id : undefined,
        contextId:
          typeof rule.contextId === "string" ? rule.contextId : null,
        category: rule.category as never,
        key: String(rule.key || `rule-${Date.now()}`),
        name: String(rule.name || "Untitled Rule"),
        value:
          rule.value && typeof rule.value === "object"
            ? (rule.value as Record<string, unknown>)
            : {},
        guidance: String(rule.guidance ?? ""),
        antiPattern: String(rule.antiPattern ?? ""),
        strictness: (rule.strictness as never) || "guided",
        origin: (rule.origin as never) || "manual",
        confidence: Number(rule.confidence ?? 1),
        sourceNote: String(rule.sourceNote ?? "Edited in Brand Studio"),
        sortOrder: Number(rule.sortOrder ?? 50),
      });
      break;
    }
    case "delete_rule": {
      if (typeof body.ruleId === "string") {
        deleteRule(brand.id, body.ruleId);
      }
      break;
    }
    case "upsert_asset": {
      const asset = body.asset as Record<string, unknown>;
      if (!asset) break;
      upsertAsset(brand.id, {
        id: typeof asset.id === "string" ? asset.id : undefined,
        contextId:
          typeof asset.contextId === "string" ? asset.contextId : null,
        kind: (asset.kind as never) || "logo_primary",
        title: String(asset.title || "Brand Asset"),
        mimeType: String(asset.mimeType || "image/svg+xml"),
        content: String(asset.content || ""),
        usageGuidance: String(asset.usageGuidance || ""),
        doNotRules: String(asset.doNotRules || ""),
      });
      break;
    }
    case "delete_asset": {
      if (typeof body.assetId === "string") {
        deleteAsset(brand.id, body.assetId);
      }
      break;
    }
    case "upsert_exemplar": {
      const ex = body.exemplar as Record<string, unknown>;
      if (!ex) break;
      upsertExemplar(brand.id, {
        id: typeof ex.id === "string" ? ex.id : undefined,
        contextId: typeof ex.contextId === "string" ? ex.contextId : null,
        title: String(ex.title || "Exemplary Artifact"),
        artifactType: (ex.artifactType as never) || "landing_page",
        verdict: (ex.verdict as never) || "exemplary",
        content: String(ex.content || ""),
        previewDataUrl:
          typeof ex.previewDataUrl === "string" ? ex.previewDataUrl : null,
        annotations: Array.isArray(ex.annotations) ? ex.annotations : [],
      });
      break;
    }
    case "delete_exemplar": {
      if (typeof body.exemplarId === "string") {
        deleteExemplar(brand.id, body.exemplarId);
      }
      break;
    }
    case "upsert_context": {
      const ctx = body.context as Record<string, unknown>;
      if (!ctx) break;
      upsertContext(brand.id, {
        id: typeof ctx.id === "string" ? ctx.id : undefined,
        slug: String(ctx.slug || ctx.name || "channel"),
        name: String(ctx.name || "New Context"),
        kind: (ctx.kind as never) || "channel",
        description: String(ctx.description || ""),
        overrides:
          ctx.overrides && typeof ctx.overrides === "object"
            ? (ctx.overrides as never)
            : {},
      });
      break;
    }
    case "delete_context": {
      if (typeof body.contextId === "string") {
        deleteContext(brand.id, body.contextId);
      }
      break;
    }
    case "update_candidate": {
      if (
        typeof body.candidateId === "string" &&
        (body.status === "accepted" ||
          body.status === "rejected" ||
          body.status === "pending")
      ) {
        updateCandidateStatus(brand.id, body.candidateId, body.status);
      }
      break;
    }
    default:
      return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
  }

  return NextResponse.json(getBrandWorkspace(slug));
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  ensureSeeded();
  const { slug } = await context.params;
  const ok = deleteBrand(slug);
  if (!ok) {
    return NextResponse.json({ error: "Brand not found" }, { status: 404 });
  }
  try {
    revalidatePath("/");
    revalidatePath(`/studio/${slug}`);
    revalidatePath(`/portal/${slug}`);
  } catch {
    // Ignore when invoked directly in unit tests outside Next.js request context
  }
  return NextResponse.json({ deleted: true });
}
