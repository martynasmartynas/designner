import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import { applyStudioCoachInstruction } from "@/lib/studio-coach";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  ensureSeeded();
  const { slug } = await context.params;
  try {
    const body = (await req.json()) as {
      instruction: string;
      apiKeyOverride?: string;
    };
    const headerKey = req.headers.get("x-gemini-key");
    const result = await applyStudioCoachInstruction({
      slug,
      instruction: body.instruction,
      apiKeyOverride: body.apiKeyOverride || headerKey,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Studio Coach failed to apply changes.",
      },
      { status: 400 }
    );
  }
}
