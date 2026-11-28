import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import { getBrandWorkspace } from "@/db/repository";
import {
  compileAgentSkill,
  compileClaudeMd,
  compileCssTokens,
  compileCursorRules,
  compileFigmaVariablesJson,
  compileTailwindV4Theme,
  compileTaskContext,
  compileW3cTokens,
  type TaskType,
} from "@/lib/context-compiler";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  ensureSeeded();
  const { slug } = await context.params;
  const ws = getBrandWorkspace(slug);
  if (!ws) {
    return NextResponse.json({ error: "Brand not found" }, { status: 404 });
  }

  const url = new URL(req.url);
  const format = url.searchParams.get("format") || "json";
  const taskType = (url.searchParams.get("taskType") || "full") as TaskType;
  const contextSlug = url.searchParams.get("context");
  const detailLevel =
    url.searchParams.get("detail") === "compact" ? "compact" : "full";

  if (format === "css") {
    return new NextResponse(compileCssTokens(ws, contextSlug), {
      headers: { "Content-Type": "text/css; charset=utf-8" },
    });
  }
  if (format === "tailwind") {
    return new NextResponse(compileTailwindV4Theme(ws, contextSlug), {
      headers: { "Content-Type": "text/css; charset=utf-8" },
    });
  }
  if (format === "figma") {
    return NextResponse.json(compileFigmaVariablesJson(ws, contextSlug));
  }
  if (format === "tokens") {
    return NextResponse.json(compileW3cTokens(ws, contextSlug));
  }
  if (format === "skill") {
    return new NextResponse(compileAgentSkill(ws, contextSlug), {
      headers: { "Content-Type": "text/markdown; charset=utf-8" },
    });
  }
  if (format === "claude") {
    return new NextResponse(compileClaudeMd(ws, contextSlug), {
      headers: { "Content-Type": "text/markdown; charset=utf-8" },
    });
  }
  if (format === "cursor") {
    return new NextResponse(compileCursorRules(ws, contextSlug), {
      headers: { "Content-Type": "text/markdown; charset=utf-8" },
    });
  }

  return NextResponse.json(
    compileTaskContext(ws, { taskType, contextSlug, detailLevel })
  );
}
