import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import { hasGeminiKey } from "@/lib/gemini";
import { analyzeOnboarding, type OnboardingRequest } from "@/lib/onboarding";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  ensureSeeded();
  try {
    const body = (await req.json()) as OnboardingRequest;
    const headerKey = req.headers.get("x-gemini-key");
    const apiKeyOverride = body.apiKeyOverride || headerKey;
    if (!hasGeminiKey(apiKeyOverride)) {
      return NextResponse.json(
        {
          error:
            "A Gemini API key is required to analyze and add brands. Add your key via the Gemini API button in the header or set GEMINI_API_KEY in .env.local.",
          code: "GEMINI_KEY_REQUIRED",
        },
        { status: 401 }
      );
    }
    const draft = await analyzeOnboarding({
      ...body,
      apiKeyOverride,
    });
    return NextResponse.json({ draft });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to analyze onboarding inputs.",
      },
      { status: 400 }
    );
  }
}
