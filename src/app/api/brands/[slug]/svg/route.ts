import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import { getBrandWorkspace } from "@/db/repository";
import { generateBrandSvg, hasEspressoKey } from "@/lib/espresso";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  ensureSeeded();
  const { slug } = await context.params;
  const ws = getBrandWorkspace(slug);
  if (!ws) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }

  if (!hasEspressoKey()) {
    return NextResponse.json(
      {
        error:
          "ESPRESSO_API_KEY is not set in .env.local. Add your Espresso key to .env.local and restart the dev server.",
      },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      prompt?: string;
      contextSlug?: string | null;
    };
    const prompt = (body.prompt || "").trim();
    if (!prompt) {
      return NextResponse.json(
        { error: "Provide a short prompt describing the SVG to generate." },
        { status: 400 }
      );
    }

    const result = await generateBrandSvg({
      workspace: ws,
      prompt,
      contextSlug: body.contextSlug,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to generate brand SVG.",
      },
      { status: 500 }
    );
  }
}
