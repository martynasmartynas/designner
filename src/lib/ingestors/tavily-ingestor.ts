import { validatePublicUrl } from "../url-ingestor";

const TAVILY_BASE_URL = "https://api.tavily.com";

export interface TavilyBrandIntel {
  usedTavily: boolean;
  extractedMarkdown: string;
  discoveredPages: Array<{ title: string; url: string; snippet: string }>;
  images: string[];
  favicon: string | null;
  summaryForPrompt: string;
}

export function hasTavilyKey(): boolean {
  return Boolean((process.env.TAVILY_API_KEY || "").trim());
}

function parseMarkdownHeadingsAndParagraphs(md: string): {
  headings: string[];
  paragraphs: string[];
} {
  const headings: string[] = [];
  const paragraphs: string[] = [];
  for (const rawLine of md.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const hMatch = line.match(/^#{1,3}\s+(.+)$/);
    if (hMatch?.[1]) {
      const clean = hMatch[1].replace(/[*_`[\]()]/g, "").trim();
      if (clean.length >= 4 && clean.length <= 160 && headings.length < 18) {
        if (!headings.includes(clean)) headings.push(clean);
      }
      continue;
    }
    if (
      !line.startsWith("!") &&
      !line.startsWith("|") &&
      !line.startsWith("-") &&
      !line.startsWith("*") &&
      line.length >= 40 &&
      line.length <= 420 &&
      paragraphs.length < 14
    ) {
      const clean = line.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").trim();
      if (!paragraphs.includes(clean)) paragraphs.push(clean);
    }
  }
  return { headings, paragraphs };
}

export function extractTextSignalsFromTavilyMarkdown(md: string) {
  return parseMarkdownHeadingsAndParagraphs(md);
}

/**
 * Calls Tavily Extract (target URL -> clean markdown, images, favicon) AND
 * Tavily Search (domain-scoped discovery of brand/design/about/pricing pages)
 * in parallel to enrich website onboarding and recover from JS-SPA / anti-bot shells.
 */
export async function fetchTavilyBrandIntel(
  rawUrl: string
): Promise<TavilyBrandIntel | null> {
  const apiKey = (process.env.TAVILY_API_KEY || "").trim();
  if (!apiKey) return null;

  const validated = validatePublicUrl(rawUrl);
  const targetUrl = validated.toString();
  const hostname = validated.hostname.replace(/^www\./i, "");

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };

  const [extractRes, searchRes] = await Promise.allSettled([
    fetch(`${TAVILY_BASE_URL}/extract`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        urls: [targetUrl],
        extract_depth: "advanced",
        format: "markdown",
        include_images: true,
        include_favicon: true,
      }),
      signal: AbortSignal.timeout(14_000),
    }).then(async (r) => {
      if (!r.ok) return null;
      return (await r.json()) as {
        results?: Array<{
          url?: string;
          raw_content?: string;
          images?: string[];
          favicon?: string;
        }>;
      };
    }),
    fetch(`${TAVILY_BASE_URL}/search`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        query: `${hostname} brand design system OR about OR product OR pricing`,
        search_depth: "basic",
        max_results: 4,
        include_domains: [hostname, `www.${hostname}`],
        include_answer: false,
      }),
      signal: AbortSignal.timeout(10_000),
    }).then(async (r) => {
      if (!r.ok) return null;
      return (await r.json()) as {
        results?: Array<{
          title?: string;
          url?: string;
          content?: string;
        }>;
      };
    }),
  ]);

  const extractData =
    extractRes.status === "fulfilled" ? extractRes.value : null;
  const searchData = searchRes.status === "fulfilled" ? searchRes.value : null;

  const primaryResult = extractData?.results?.[0];
  const extractedMarkdown = (primaryResult?.raw_content || "").slice(0, 14_000);
  const images = (primaryResult?.images || []).slice(0, 6);
  const favicon = primaryResult?.favicon || null;

  const discoveredPages = (searchData?.results || [])
    .filter((r) => Boolean(r.url && r.content))
    .slice(0, 4)
    .map((r) => ({
      title: (r.title || hostname).slice(0, 120),
      url: String(r.url),
      snippet: (r.content || "").replace(/\s+/g, " ").trim().slice(0, 420),
    }));

  if (!extractedMarkdown && discoveredPages.length === 0) {
    return null;
  }

  const promptBlocks: string[] = [];
  if (extractedMarkdown) {
    promptBlocks.push(
      `[Tavily Clean Page Extract — ${targetUrl}]\n${extractedMarkdown.slice(0, 4500)}`
    );
  }
  if (discoveredPages.length > 0) {
    promptBlocks.push(
      `[Tavily Domain Brand & Product Pages — ${hostname}]\n${discoveredPages
        .map((p) => `- ${p.title} (${p.url}): ${p.snippet}`)
        .join("\n")}`
    );
  }

  return {
    usedTavily: true,
    extractedMarkdown,
    discoveredPages,
    images,
    favicon,
    summaryForPrompt: promptBlocks.join("\n\n").slice(0, 6500),
  };
}
