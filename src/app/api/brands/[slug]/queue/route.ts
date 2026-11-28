import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import {
  createReviewQueueItem,
  getBrandWorkspace,
  resolveReviewQueueItem,
} from "@/db/repository";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  ensureSeeded();
  const { slug } = await context.params;
  const ws = getBrandWorkspace(slug);
  if (!ws) {
    return NextResponse.json({ error: "Brand not found" }, { status: 404 });
  }
  return NextResponse.json({ reviewQueue: ws.reviewQueue });
}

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
    kind?: "escalation" | "agent_proposal";
    title: string;
    category?: string;
    summary: string;
    payload?: Record<string, unknown>;
    confidence?: number;
    submittedBy?: string;
  };
  const item = createReviewQueueItem(ws.brand.id, {
    kind: body.kind || "agent_proposal",
    title: body.title,
    category: body.category || "voice",
    summary: body.summary,
    payload: body.payload || {},
    confidence: body.confidence ?? 0.85,
    submittedBy: body.submittedBy || "studio_user",
  });
  return NextResponse.json({ item, workspace: getBrandWorkspace(slug) });
}

export async function PATCH(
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
    itemId: string;
    decision: "approved" | "rejected";
    resolutionNote?: string;
  };
  const resolved = resolveReviewQueueItem(
    ws.brand.id,
    body.itemId,
    body.decision,
    body.resolutionNote
  );
  if (!resolved) {
    return NextResponse.json({ error: "Queue item not found" }, { status: 404 });
  }
  return NextResponse.json({ resolved, workspace: getBrandWorkspace(slug) });
}
