import { formatHex, parse as parseColor } from "culori";
import type {
  ExtractedWebsiteSignals,
  RankedColorToken,
} from "../url-ingestor";

function rgbaObjectToHex(val: Record<string, unknown>): string | null {
  if (
    typeof val.r === "number" &&
    typeof val.g === "number" &&
    typeof val.b === "number"
  ) {
    // Figma REST API uses 0..1 channels; some exports use 0..255
    const scale = val.r <= 1 && val.g <= 1 && val.b <= 1 ? 1 : 1 / 255;
    const hex = formatHex({
      mode: "rgb",
      r: Math.max(0, Math.min(1, val.r * scale)),
      g: Math.max(0, Math.min(1, val.g * scale)),
      b: Math.max(0, Math.min(1, val.b * scale)),
    });
    return hex ? hex.toUpperCase() : null;
  }
  return null;
}

function normalizeHex(raw: unknown): string | null {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("{")) return null;
    const parsed = parseColor(trimmed);
    if (!parsed) return null;
    const hex = formatHex(parsed);
    return hex ? hex.toUpperCase() : null;
  }
  if (raw && typeof raw === "object") {
    return rgbaObjectToHex(raw as Record<string, unknown>);
  }
  return null;
}

function inferColorContexts(tokenPath: string): string[] {
  const lower = tokenPath.toLowerCase();
  const contexts: string[] = [];
  if (/(bg|background|canvas|paper|base)/.test(lower)) contexts.push("background");
  if (/(ink|fg|foreground|text|body)/.test(lower)) contexts.push("ink");
  if (/(accent|primary|brand|cta|action|highlight)/.test(lower)) contexts.push("accent");
  if (/(surface|card|panel|elevated|muted)/.test(lower)) contexts.push("surface");
  if (contexts.length === 0) contexts.push("token");
  return contexts;
}

export interface FigmaIngestResult {
  signals: ExtractedWebsiteSignals;
  detectedModes: string[];
  tokenCount: number;
}

export function parseFigmaVariablesJson(
  rawJson: string,
  brandNameHint?: string
): FigmaIngestResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("Invalid JSON in Figma / Design Tokens payload.");
  }

  const colorMap = new Map<string, { count: number; contexts: Set<string> }>();
  const cssVariables: Array<{ name: string; value: string }> = [];
  const fonts = new Set<string>();
  const radii = new Set<string>();
  const easings = new Set<string>();
  const durations = new Set<string>();
  const detectedModes = new Set<string>();
  let tokenCount = 0;

  const recordColor = (tokenPath: string, hex: string) => {
    tokenCount += 1;
    const contexts = inferColorContexts(tokenPath);
    const existing = colorMap.get(hex);
    if (existing) {
      existing.count += 2;
      contexts.forEach((c) => existing.contexts.add(c));
    } else {
      colorMap.set(hex, { count: 3, contexts: new Set(contexts) });
    }
    const varName = `--${tokenPath.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}`;
    cssVariables.push({ name: varName, value: hex });
  };

  // Format A: Figma REST API /v1/files/:key/variables/local shape
  if (
    parsed &&
    typeof parsed === "object" &&
    ("meta" in parsed || "variables" in parsed)
  ) {
    const root = parsed as Record<string, unknown>;
    const meta = (root.meta as Record<string, unknown> | undefined) ?? root;
    const collections = (meta.variableCollections ?? {}) as Record<
      string,
      { name?: string; modes?: Array<{ modeId: string; name: string }> }
    >;
    for (const col of Object.values(collections)) {
      for (const m of col?.modes ?? []) {
        if (m?.name) detectedModes.add(m.name);
      }
    }

    const varsObj = (meta.variables ?? {}) as Record<
      string,
      {
        name?: string;
        resolvedType?: string;
        valuesByMode?: Record<string, unknown>;
      }
    >;
    const varsList = Array.isArray(varsObj)
      ? (varsObj as Array<{
          name?: string;
          resolvedType?: string;
          valuesByMode?: Record<string, unknown>;
          value?: unknown;
        }>)
      : Object.values(varsObj);

    for (const v of varsList) {
      const name = String(v?.name || "");
      const firstVal =
        v?.valuesByMode && typeof v.valuesByMode === "object"
          ? Object.values(v.valuesByMode)[0]
          : (v as { value?: unknown })?.value;

      if (v?.resolvedType === "COLOR") {
        const hex = normalizeHex(firstVal);
        if (hex) recordColor(name, hex);
      } else if (v?.resolvedType === "STRING" && typeof firstVal === "string") {
        tokenCount += 1;
        if (/font|type|family/i.test(name)) {
          fonts.add(firstVal.split(",")[0].replace(/['"]/g, "").trim());
        } else if (/ease|bezier|motion/i.test(name) && firstVal.includes("cubic-bezier")) {
          easings.add(firstVal.trim());
        }
      } else if (v?.resolvedType === "FLOAT" && typeof firstVal === "number") {
        tokenCount += 1;
        if (/radius|corner|round/i.test(name)) {
          radii.add(`${firstVal}px`);
        } else if (/duration|time|ms/i.test(name)) {
          durations.add(`${firstVal}ms`);
        }
      }
    }
  }

  // Format B: W3C Design Tokens / Tokens Studio nested tree ($value / value)
  const walkTree = (node: unknown, pathParts: string[]) => {
    if (!node || typeof node !== "object" || Array.isArray(node)) return;
    const obj = node as Record<string, unknown>;

    const hasVal = "$value" in obj || "value" in obj;
    if (hasVal) {
      const rawVal = "$value" in obj ? obj.$value : obj.value;
      const rawType = String(obj.$type ?? obj.type ?? "").toLowerCase();
      const fullPath = pathParts.join("-");

      if (
        rawType === "color" ||
        (typeof rawVal === "string" && /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(rawVal.trim()))
      ) {
        const hex = normalizeHex(rawVal);
        if (hex) recordColor(fullPath || "color", hex);
      } else if (
        rawType === "fontfamily" ||
        rawType === "fontfamilies" ||
        (/font/i.test(fullPath) && typeof rawVal === "string")
      ) {
        tokenCount += 1;
        const primary = String(rawVal).split(",")[0].replace(/['"]/g, "").trim();
        if (primary && !primary.startsWith("{")) fonts.add(primary);
      } else if (
        rawType === "cubicbezier" ||
        (typeof rawVal === "string" && rawVal.includes("cubic-bezier"))
      ) {
        tokenCount += 1;
        if (Array.isArray(rawVal) && rawVal.length === 4) {
          easings.add(`cubic-bezier(${rawVal.join(", ")})`);
        } else if (typeof rawVal === "string") {
          easings.add(rawVal.trim());
        }
      } else if (
        rawType === "duration" ||
        (/duration|ms/i.test(fullPath) && (typeof rawVal === "string" || typeof rawVal === "number"))
      ) {
        tokenCount += 1;
        durations.add(typeof rawVal === "number" ? `${rawVal}ms` : String(rawVal));
      } else if (
        rawType === "borderradius" ||
        (/radius|corner/i.test(fullPath) && (typeof rawVal === "string" || typeof rawVal === "number"))
      ) {
        tokenCount += 1;
        radii.add(typeof rawVal === "number" ? `${rawVal}px` : String(rawVal));
      }
      return;
    }

    for (const [k, v] of Object.entries(obj)) {
      if (k.startsWith("$") || k === "meta" || k === "variables" || k === "variableCollections") {
        continue;
      }
      walkTree(v, [...pathParts, k]);
    }
  };

  walkTree(parsed, []);

  const colors: RankedColorToken[] = [...colorMap.entries()]
    .map(([hex, info]) => ({
      hex,
      count: info.count,
      contexts: [...info.contexts],
    }))
    .sort((a, b) => b.count - a.count);

  const rootObj = parsed as Record<string, unknown>;
  const inferredTitle =
    brandNameHint?.trim() ||
    (typeof rootObj.brand === "string" ? rootObj.brand : "") ||
    "Figma Token System";

  return {
    detectedModes: [...detectedModes],
    tokenCount,
    signals: {
      url: "https://figma-tokens.local",
      title: inferredTitle,
      description: `Imported ${tokenCount} design tokens (${colors.length} colors, ${fonts.size} fonts) from Figma / W3C JSON.`,
      themeColor: colors[0]?.hex ?? null,
      ogImageUrl: null,
      stylesheetUrls: [],
      subpageUrls: [],
      cssVariables,
      colors,
      fonts: [...fonts],
      easings: [...easings],
      durations: [...durations],
      radii: [...radii],
      inlineSvgs: [],
      logoImageUrls: [],
      headings: [inferredTitle],
      paragraphs: [],
      ctas: [],
      navItems: [],
      rawTextChars: rawJson.length,
      siteComplexity:
        tokenCount >= 20 ? "rich" : tokenCount >= 6 ? "moderate" : "minimal",
    },
  };
}

export async function fetchFigmaFileVariables(
  fileKey: string,
  accessToken: string,
  brandNameHint?: string
): Promise<FigmaIngestResult> {
  const cleanKey = fileKey.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  if (!cleanKey) throw new Error("Invalid Figma file key.");
  const res = await fetch(
    `https://api.figma.com/v1/files/${encodeURIComponent(cleanKey)}/variables/local`,
    {
      headers: {
        "X-Figma-Token": accessToken.trim(),
      },
      signal: AbortSignal.timeout(10_000),
    }
  );
  if (!res.ok) {
    throw new Error(`Figma API returned HTTP ${res.status}. Verify file key and PAT scopes.`);
  }
  const text = await res.text();
  return parseFigmaVariablesJson(text, brandNameHint);
}
