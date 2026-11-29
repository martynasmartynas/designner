import { resolveEffectiveBrand } from "./context-compiler";
import type { FullBrandWorkspace } from "./types";

const DEFAULT_ESPRESSO_BASE_URL =
  "https://ls-espresso-openai-yezmxbhcwq-ew.a.run.app/v1";

export function hasEspressoKey(): boolean {
  return Boolean((process.env.ESPRESSO_API_KEY || "").trim());
}

function extractAndSanitizeSvg(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:svg|xml|html)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() || trimmed;
  const svgMatch = candidate.match(/<svg[\s\S]*?<\/svg>/i);
  if (!svgMatch?.[0]) {
    throw new Error("Espresso API did not return a valid <svg> element.");
  }
  return svgMatch[0]
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .trim();
}

export function buildBrandSvgPrompt(
  workspace: FullBrandWorkspace,
  userPrompt: string,
  contextSlug?: string | null
): string {
  const resolved = resolveEffectiveBrand(workspace, contextSlug);
  const hexes = [
    ...new Set([
      ...resolved.rules
        .filter((r) => r.category === "color")
        .map((r) => String(r.value.hex || "").toUpperCase())
        .filter((h) => /^#[0-9A-F]{6}$/.test(h)),
      ...resolved.effectiveTaste.colorProportions
        .map((p) => String(p.hex || "").toUpperCase())
        .filter((h) => /^#[0-9A-F]{6}$/.test(h)),
    ]),
  ].slice(0, 6);

  const imageryRule = resolved.rules.find((r) => r.category === "imagery");
  const keywords = resolved.effectiveTaste.keywords.slice(0, 5).join(", ");

  const styleHints = [
    hexes.length > 0 ? `Use ONLY this brand color palette: ${hexes.join(", ")}` : null,
    keywords ? `Brand aesthetic: ${keywords}` : null,
    imageryRule?.guidance ? `Icon/illustration direction: ${imageryRule.guidance}` : null,
  ]
    .filter(Boolean)
    .join(". ");

  return `${userPrompt.trim()} — designed in the visual style of ${resolved.brand.name}. ${styleHints}. Clean crisp vector graphic.`;
}

export async function generateBrandSvg(opts: {
  workspace: FullBrandWorkspace;
  prompt: string;
  contextSlug?: string | null;
}): Promise<{ svg: string; promptUsed: string }> {
  const apiKey = (process.env.ESPRESSO_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error(
      "ESPRESSO_API_KEY is not configured. Add ESPRESSO_API_KEY=<your key> to .env.local and restart the server."
    );
  }

  const baseUrl = (
    process.env.ESPRESSO_BASE_URL || DEFAULT_ESPRESSO_BASE_URL
  ).replace(/\/+$/, "");
  const promptUsed = buildBrandSvgPrompt(
    opts.workspace,
    opts.prompt,
    opts.contextSlug
  );

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "espresso",
      messages: [{ role: "user", content: promptUsed }],
    }),
    signal: AbortSignal.timeout(45_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `Espresso SVG API error (${res.status}): ${errText.slice(0, 200) || res.statusText}`
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content || "";
  const svg = extractAndSanitizeSvg(content);
  return { svg, promptUsed };
}
