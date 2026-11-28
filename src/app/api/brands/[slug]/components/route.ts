import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import {
  deleteComponent,
  deprecateComponent,
  getBrandBySlug,
  getBrandWorkspace,
  upsertComponent,
} from "@/db/repository";
import { BrandComponentInputSchema } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  ensureSeeded();
  const { slug } = await context.params;
  const ws = getBrandWorkspace(slug);
  if (!ws) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }
  return NextResponse.json({
    brandSlug: ws.brand.slug,
    components: ws.components,
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  ensureSeeded();
  const { slug } = await context.params;
  const brand = getBrandBySlug(slug);
  if (!brand) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }

  try {
    const body = await req.json();
    const parsed = BrandComponentInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid component payload.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const component = upsertComponent(brand.id, parsed.data);
    const workspace = getBrandWorkspace(slug);
    return NextResponse.json({ component, workspace }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save component." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  ensureSeeded();
  const { slug } = await context.params;
  const brand = getBrandBySlug(slug);
  if (!brand) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    if (body.action === "deprecate") {
      const target = String(body.id || body.slug || "");
      const reason = String(body.reason || "Deprecated by design system team.");
      const replacementSlug = body.replacementSlug
        ? String(body.replacementSlug)
        : null;
      if (!target) {
        return NextResponse.json(
          { error: "Component id or slug is required." },
          { status: 400 }
        );
      }
      const component = deprecateComponent(
        brand.id,
        target,
        reason,
        replacementSlug
      );
      if (!component) {
        return NextResponse.json(
          { error: "Component not found." },
          { status: 404 }
        );
      }
      return NextResponse.json({
        component,
        workspace: getBrandWorkspace(slug),
      });
    }

    const parsed = BrandComponentInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid component update.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const component = upsertComponent(brand.id, parsed.data);
    return NextResponse.json({
      component,
      workspace: getBrandWorkspace(slug),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update component." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  ensureSeeded();
  const { slug } = await context.params;
  const brand = getBrandBySlug(slug);
  if (!brand) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }

  const url = new URL(req.url);
  const target = url.searchParams.get("id") || url.searchParams.get("slug");
  if (!target) {
    return NextResponse.json(
      { error: "Query parameter 'id' or 'slug' is required." },
      { status: 400 }
    );
  }

  const deleted = deleteComponent(brand.id, target);
  if (!deleted) {
    return NextResponse.json({ error: "Component not found." }, { status: 404 });
  }
  return NextResponse.json({
    deleted: true,
    workspace: getBrandWorkspace(slug),
  });
}
