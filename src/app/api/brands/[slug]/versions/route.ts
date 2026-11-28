import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import {
  getBrandWorkspace,
  getUnreleasedDiff,
  publishBrandVersion,
} from "@/db/repository";
import { PublishVersionInputSchema } from "@/lib/types";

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
  const unreleasedDiff = getUnreleasedDiff(slug);
  return NextResponse.json({
    brandSlug: ws.brand.slug,
    currentVersion: ws.currentVersion,
    versions: ws.versions,
    unreleasedDiff,
  });
}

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
    const body = await req.json().catch(() => ({}));
    const parsed = PublishVersionInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid release payload.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = publishBrandVersion(slug, parsed.data);
    if (!result) {
      return NextResponse.json({ error: "Brand not found." }, { status: 404 });
    }
    const workspace = getBrandWorkspace(slug);
    return NextResponse.json(
      {
        version: result.version,
        diff: result.diff,
        workspace,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to publish release.",
      },
      { status: 500 }
    );
  }
}
