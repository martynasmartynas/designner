import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import { createBrandFromDraft, getBrandWorkspace } from "@/db/repository";
import { hasGeminiKey } from "@/lib/gemini";
import type { OnboardingDraft } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  ensureSeeded();
  try {
    const headerKey = req.headers.get("x-gemini-key");
    if (!hasGeminiKey(headerKey)) {
      return NextResponse.json(
        {
          error:
            "A Gemini API key is required to add new brands. Configure GEMINI_API_KEY in .env.local or add your key in the Gemini API modal.",
          code: "GEMINI_KEY_REQUIRED",
        },
        { status: 401 }
      );
    }
    const body = (await req.json()) as { draft: OnboardingDraft };
    if (!body?.draft?.name) {
      return NextResponse.json(
        { error: "Invalid onboarding draft payload." },
        { status: 400 }
      );
    }
    const brand = createBrandFromDraft(body.draft, {
      components: body.draft.components,
    });
    const workspace = getBrandWorkspace(brand.slug);
    return NextResponse.json({ brand, workspace });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to commit brand into studio.",
      },
      { status: 400 }
    );
  }
}
