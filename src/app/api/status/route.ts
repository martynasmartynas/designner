import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import { hasGeminiKey } from "@/lib/gemini";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  ensureSeeded();
  const headerKey = req.headers.get("x-gemini-key");
  return NextResponse.json({
    geminiConfigured: hasGeminiKey(headerKey),
    envKeyPresent: hasGeminiKey(),
  });
}
