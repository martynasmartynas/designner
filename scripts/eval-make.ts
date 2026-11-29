import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type {
  FullBrandWorkspace,
  OnboardingDraft,
  VerificationReport,
} from "../src/lib/types";
import { evaluateBlueprintCompleteness } from "../src/lib/blueprint";
import { renderHtmlToScreenshot } from "../src/lib/browser-capture";
import {
  runVisualIntegrationJudge,
  type VisualIntegrationReport,
} from "../src/lib/visual-judge";
import type { InlineImagePart } from "../src/lib/gemini";

function loadDotEnvLocal(): void {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (key && !process.env[key]) {
      process.env[key] = val;
    }
  }
}

function parseFlag(name: string, fallback: string): string {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

function dataUrlToPart(
  dataUrl: string | null | undefined,
  label: string
): InlineImagePart | null {
  if (!dataUrl) return null;
  const m = dataUrl.match(/^data:(image\/[a-z+.-]+);base64,(.+)$/i);
  if (!m?.[1] || !m?.[2]) return null;
  return { mimeType: m[1], base64Data: m[2], label };
}

async function waitForServer(
  baseUrl: string,
  timeoutMs = 45_000
): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/status`, {
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) return true;
    } catch {
      // keep polling
    }
    await new Promise((r) => setTimeout(r, 800));
  }
  return false;
}

async function main() {
  loadDotEnvLocal();

  const targetUrl = parseFlag("url", "https://www.make.com/");
  const targetScore = Number(parseFlag("target", "70"));
  const maxIterations = Math.max(
    1,
    Math.min(5, Number(parseFlag("iterations", "1")))
  );
  const prompt = parseFlag(
    "prompt",
    "3-tier pricing comparison cards with monthly/annual toggle and enterprise CTA"
  );
  const artifactType = parseFlag("type", "product_ui");
  const keepBrand = process.argv.includes("--keep");
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();

  if (!apiKey) {
    console.error(
      "ERROR: GEMINI_API_KEY is required in .env.local or environment to run pnpm eval."
    );
    process.exit(1);
  }

  let baseUrl = parseFlag("server", "http://localhost:3000");
  let spawnedServer: ChildProcess | null = null;

  const alreadyUp = await waitForServer(baseUrl, 2500);
  if (!alreadyUp) {
    const port = "3099";
    baseUrl = `http://localhost:${port}`;
    console.log(`[eval] Starting local Next.js dev server on ${baseUrl}...`);
    spawnedServer = spawn("pnpm", ["exec", "next", "dev", "--webpack", "-p", port], {
      cwd: process.cwd(),
      env: { ...process.env, GEMINI_API_KEY: apiKey },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const ready = await waitForServer(baseUrl, 45_000);
    if (!ready) {
      spawnedServer.kill("SIGTERM");
      console.error("[eval] Timed out waiting for Next.js dev server.");
      process.exit(1);
    }
  } else {
    console.log(`[eval] Connected to running server at ${baseUrl}`);
  }

  const headers = {
    "Content-Type": "application/json",
    "x-gemini-key": apiKey,
  };

  let createdSlug: string | null = null;
  const artifactsDir = path.join(process.cwd(), "data", "eval-artifacts");
  fs.mkdirSync(artifactsDir, { recursive: true });

  try {
    // 1. Ingest target website
    console.log(
      `[eval] 1/5 Analyzing ${targetUrl} via POST /api/ingest/analyze...`
    );
    const analyzeRes = await fetch(`${baseUrl}/api/ingest/analyze`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        mode: "url",
        url: targetUrl,
        preferredMode: "startup",
      }),
    });
    const analyzeData = (await analyzeRes.json()) as {
      draft?: OnboardingDraft;
      error?: string;
    };
    if (!analyzeRes.ok || !analyzeData.draft) {
      throw new Error(
        `Analyze failed (${analyzeRes.status}): ${analyzeData.error || "unknown"}`
      );
    }

    console.log(
      `[eval] 2/5 Committing brand '${analyzeData.draft.name}' via POST /api/ingest/commit...`
    );
    const commitRes = await fetch(`${baseUrl}/api/ingest/commit`, {
      method: "POST",
      headers,
      body: JSON.stringify({ draft: analyzeData.draft }),
    });
    const commitData = (await commitRes.json()) as {
      brand?: { slug: string; name: string };
      workspace?: FullBrandWorkspace;
      error?: string;
    };
    if (!commitRes.ok || !commitData.brand || !commitData.workspace) {
      throw new Error(
        `Commit failed (${commitRes.status}): ${commitData.error || "unknown"}`
      );
    }
    createdSlug = commitData.brand.slug;
    const ws = commitData.workspace;
    const blueprint = evaluateBlueprintCompleteness(ws);
    const visualDna = ws.brand.tasteSummary.visualDna;

    // Collect & save real website ground-truth screenshots
    const heroDataUrl = ws.exemplars.find((e) => e.previewDataUrl)?.previewDataUrl;
    const midDataUrl = visualDna?.sectionScreenshotDataUrl;
    const contrastDataUrl = visualDna?.contrastBandScreenshotDataUrl;

    const siteScreenshots: InlineImagePart[] = [];
    const heroPart = dataUrlToPart(
      heroDataUrl,
      `REAL WEBSITE GROUND TRUTH — Hero (${targetUrl})`
    );
    if (heroPart) {
      siteScreenshots.push(heroPart);
      fs.writeFileSync(
        path.join(artifactsDir, "site-hero.jpg"),
        Buffer.from(heroPart.base64Data, "base64")
      );
    }
    const midPart = dataUrlToPart(
      midDataUrl,
      `REAL WEBSITE GROUND TRUTH — Mid-Page Sections (${targetUrl})`
    );
    if (midPart) {
      siteScreenshots.push(midPart);
      fs.writeFileSync(
        path.join(artifactsDir, "site-mid.jpg"),
        Buffer.from(midPart.base64Data, "base64")
      );
    }
    const contrastPart = dataUrlToPart(
      contrastDataUrl,
      `REAL WEBSITE GROUND TRUTH — Contrast Band (${targetUrl})`
    );
    if (contrastPart) {
      siteScreenshots.push(contrastPart);
      fs.writeFileSync(
        path.join(artifactsDir, "site-contrast.jpg"),
        Buffer.from(contrastPart.base64Data, "base64")
      );
    }

    // 2. Generate Before / After outputs
    console.log(
      `[eval] 3/5 Generating Before/After '${artifactType}' outputs for '${createdSlug}'...`
    );
    const [genBaseRes, genBrandRes] = await Promise.all([
      fetch(`${baseUrl}/api/brands/${createdSlug}/generate`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          artifactType,
          prompt,
          mode: "generic_baseline",
        }),
      }),
      fetch(`${baseUrl}/api/brands/${createdSlug}/generate`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          artifactType,
          prompt,
          mode: "on_brand",
        }),
      }),
    ]);

    const baseData = (await genBaseRes.json()) as {
      html?: string;
      error?: string;
    };
    const brandData = (await genBrandRes.json()) as {
      html?: string;
      refinedVisually?: boolean;
      error?: string;
    };
    if (!genBaseRes.ok || !baseData.html) {
      throw new Error(
        `Baseline generation failed: ${baseData.error || genBaseRes.status}`
      );
    }
    if (!genBrandRes.ok || !brandData.html) {
      throw new Error(
        `On-brand generation failed: ${brandData.error || genBrandRes.status}`
      );
    }

    // 3. Render screenshots of baseline + run hybrid verification on baseline
    console.log(
      `[eval] 4/5 Rendering Desktop + Mobile screenshots & running pixel-only Visual Integration Judge (up to ${maxIterations} iteration${maxIterations === 1 ? "" : "s"})...`
    );

    const [baseDesktopShot, baseMobileShot, verBaseRes] = await Promise.all([
      renderHtmlToScreenshot(
        baseData.html,
        "CANDIDATE WITHOUT DESIGNNER — Desktop (1280x860)",
        { width: 1280, height: 860 }
      ),
      renderHtmlToScreenshot(
        baseData.html,
        "CANDIDATE WITHOUT DESIGNNER — Mobile (390x844)",
        { width: 390, height: 844 }
      ),
      fetch(`${baseUrl}/api/brands/${createdSlug}/verify`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          content: baseData.html,
          artifactType,
          prompt: `${prompt} (Without Designner)`,
        }),
      }),
    ]);
    const verBase = (await verBaseRes.json()) as {
      report?: VerificationReport;
      error?: string;
    };
    if (!verBaseRes.ok || !verBase.report) {
      throw new Error(
        `Baseline verify failed: ${verBase.error || verBaseRes.status}`
      );
    }

    let baseVisualReport: VisualIntegrationReport | null = null;
    if (baseDesktopShot && siteScreenshots.length > 0) {
      fs.writeFileSync(
        path.join(artifactsDir, "without-designner-desktop.jpg"),
        Buffer.from(baseDesktopShot.screenshot.base64Data, "base64")
      );
      if (baseMobileShot) {
        fs.writeFileSync(
          path.join(artifactsDir, "without-designner-mobile.jpg"),
          Buffer.from(baseMobileShot.screenshot.base64Data, "base64")
        );
      }
      baseVisualReport = await runVisualIntegrationJudge({
        brandName: ws.brand.name,
        sourceUrl: targetUrl,
        siteScreenshots,
        candidateDesktop: baseDesktopShot.screenshot,
        candidateMobile: baseMobileShot?.screenshot,
        apiKeyOverride: apiKey,
      });
    }

    // 4. Iterative visual-integration loop on Designner output
    let currentHtml = brandData.html;
    let currentHybridReport: VerificationReport | null = null;
    let currentVisualReport: VisualIntegrationReport | null = null;
    let mobileOverflow = false;
    const iterationHistory: Array<{
      iteration: number;
      hybridScore: number;
      visualIntegrationScore: number | null;
      verdict: string;
      mobileOverflow: boolean;
      topGaps: string[];
    }> = [];

    for (let iter = 1; iter <= maxIterations; iter++) {
      const [deskShot, mobShot, verRes] = await Promise.all([
        renderHtmlToScreenshot(
          currentHtml,
          `CANDIDATE WITH DESIGNNER (Iter ${iter}) — Desktop (1280x860)`,
          { width: 1280, height: 860 }
        ),
        renderHtmlToScreenshot(
          currentHtml,
          `CANDIDATE WITH DESIGNNER (Iter ${iter}) — Mobile (390x844)`,
          { width: 390, height: 844 }
        ),
        fetch(`${baseUrl}/api/brands/${createdSlug}/verify`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            content: currentHtml,
            artifactType,
            prompt: `${prompt} (With Designner Iter ${iter})`,
          }),
        }),
      ]);

      const verJson = (await verRes.json()) as {
        report?: VerificationReport;
        error?: string;
      };
      if (!verRes.ok || !verJson.report) {
        throw new Error(
          `On-brand verify failed: ${verJson.error || verRes.status}`
        );
      }
      currentHybridReport = verJson.report;
      mobileOverflow = Boolean(mobShot?.telemetry.hasHorizontalOverflow);

      if (deskShot) {
        fs.writeFileSync(
          path.join(artifactsDir, `iter-${iter}-desktop.jpg`),
          Buffer.from(deskShot.screenshot.base64Data, "base64")
        );
        fs.writeFileSync(
          path.join(artifactsDir, "with-designner-desktop.jpg"),
          Buffer.from(deskShot.screenshot.base64Data, "base64")
        );
      }
      if (mobShot) {
        fs.writeFileSync(
          path.join(artifactsDir, `iter-${iter}-mobile.jpg`),
          Buffer.from(mobShot.screenshot.base64Data, "base64")
        );
        fs.writeFileSync(
          path.join(artifactsDir, "with-designner-mobile.jpg"),
          Buffer.from(mobShot.screenshot.base64Data, "base64")
        );
      }

      if (deskShot && siteScreenshots.length > 0) {
        currentVisualReport = await runVisualIntegrationJudge({
          brandName: ws.brand.name,
          sourceUrl: targetUrl,
          siteScreenshots,
          candidateDesktop: deskShot.screenshot,
          candidateMobile: mobShot?.screenshot,
          apiKeyOverride: apiKey,
        });
      }

      iterationHistory.push({
        iteration: iter,
        hybridScore: currentHybridReport.overallScore,
        visualIntegrationScore:
          currentVisualReport?.visualIntegrationScore ?? null,
        verdict: currentVisualReport?.verdict ?? "n/a",
        mobileOverflow,
        topGaps: (currentVisualReport?.visualGaps ?? [])
          .slice(0, 3)
          .map((g) => `${g.area}: ${g.generatedDoes}`),
      });

      const visScore = currentVisualReport?.visualIntegrationScore ?? 100;
      const reachedTarget =
        currentHybridReport.overallScore >= targetScore &&
        visScore >= targetScore &&
        !mobileOverflow;

      if (reachedTarget || iter === maxIterations) {
        break;
      }

      // Feed pixel-only visual gaps directly into /autofix for the next iteration!
      console.log(
        `[eval]   Iter ${iter} visual integration = ${visScore}/100 (${currentVisualReport?.verdict}) — running targeted visual repair for Iter ${iter + 1}...`
      );
      const mergedReportForFix: VerificationReport = {
        ...currentHybridReport,
        issues: [
          ...(currentVisualReport?.visualGaps ?? []).map((g) => ({
            severity: "critical" as const,
            area: `visual-integration:${g.area}`,
            message: `Real site: ${g.realSiteDoes} | Generated: ${g.generatedDoes}`,
            fixHint: g.exactCssFix,
          })),
          ...(mobileOverflow
            ? [
                {
                  severity: "critical" as const,
                  area: "mobile-390px-overflow",
                  message:
                    "Generated layout overflows horizontally at 390px mobile width.",
                  fixHint:
                    "Add responsive @media (max-width: 680px) stacking, flex-wrap, and overflow-x: hidden.",
                },
              ]
            : []),
          ...currentHybridReport.issues,
        ],
      };

      const fixRes = await fetch(`${baseUrl}/api/brands/${createdSlug}/autofix`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          html: currentHtml,
          report: mergedReportForFix,
          artifactType,
          prompt,
        }),
      });
      const fixJson = (await fixRes.json()) as { html?: string };
      if (fixRes.ok && fixJson.html) {
        currentHtml = fixJson.html;
      } else {
        break;
      }
    }

    fs.writeFileSync(
      path.join(artifactsDir, "without-designner.html"),
      baseData.html,
      "utf8"
    );
    fs.writeFileSync(
      path.join(artifactsDir, "with-designner.html"),
      currentHtml,
      "utf8"
    );

    const baseScore = verBase.report.overallScore;
    const onBrandScore = currentHybridReport!.overallScore;
    const baseVisScore = baseVisualReport?.visualIntegrationScore ?? null;
    const onBrandVisScore = currentVisualReport?.visualIntegrationScore ?? null;
    const passedTarget =
      onBrandScore >= targetScore &&
      (onBrandVisScore === null || onBrandVisScore >= targetScore);

    const hasFontFaceCss = Boolean(
      visualDna?.fontFaceCss?.includes("@font-face")
    );
    const loadedFonts = visualDna?.loadedFonts ?? [];
    const measuredRecipesCount = visualDna?.measuredRecipes?.length ?? 0;
    const hoverStatesCount = (visualDna?.measuredRecipes ?? []).filter((r) =>
      Boolean(
        r.hoverBackgroundColor ||
          r.hoverBorderColor ||
          r.hoverBoxShadow ||
          r.hoverTransform ||
          r.hoverColor
      )
    ).length;

    const resultPayload = {
      timestamp: new Date().toISOString(),
      targetUrl,
      prompt,
      artifactType,
      brandSlug: createdSlug,
      targetScore,
      maxIterations,
      passedTarget,
      ingestion: {
        logosCount: ws.assets.filter((a) => a.kind.startsWith("logo")).length,
        rulesCount: ws.rules.length,
        componentsCount: ws.components.length,
        codedComponentsCount: ws.components.filter(
          (c) => c.exampleCode.trim().length > 20
        ).length,
        hasRenderedScreenshot: Boolean(heroPart),
        hasSectionScreenshot: Boolean(midPart),
        hasContrastBandScreenshot: Boolean(contrastPart),
        hasFontFaceCss,
        loadedFonts,
        measuredRecipesCount,
        hoverStatesCount,
        blueprintEssential: `${blueprint.essentialFilled}/${blueprint.essentialTotal} (${blueprint.essentialPct}%)`,
        blueprintOverall: `${blueprint.filledSlots}/${blueprint.totalSlots} (${blueprint.overallPct}%)`,
      },
      beforeAfter: {
        withoutDesignnerScore: baseScore,
        withDesignnerScore: onBrandScore,
        delta: onBrandScore - baseScore,
        withoutDesignnerVisualIntegration: baseVisScore,
        withDesignnerVisualIntegration: onBrandVisScore,
        visualIntegrationDelta:
          baseVisScore !== null && onBrandVisScore !== null
            ? onBrandVisScore - baseVisScore
            : null,
        visualIntegrationVerdict: currentVisualReport?.verdict ?? null,
        visualIntegrationDimensions: currentVisualReport?.dimensions ?? null,
        visualGaps: currentVisualReport?.visualGaps ?? [],
        mobileOverflow,
        iterations: iterationHistory,
        tasteScores: currentHybridReport!.tasteScores,
        failedChecks: currentHybridReport!.deterministicChecks
          .filter((c) => c.status !== "pass")
          .map((c) => `${c.status.toUpperCase()}: ${c.label} — ${c.detail}`),
      },
    };

    fs.writeFileSync(
      path.join(process.cwd(), "data", "eval-latest.json"),
      JSON.stringify(resultPayload, null, 2),
      "utf8"
    );

    console.log("\n================ DESIGNNER EVAL REPORT ================");
    console.log(`Target URL:           ${targetUrl}`);
    console.log(`Prompt (${artifactType}): ${prompt}`);
    console.log(
      `Real Site Captures:   Hero=${heroPart ? "YES" : "NO"} · Mid=${midPart ? "YES" : "NO"} · Contrast=${contrastPart ? "YES" : "NO"}`
    );
    console.log(
      `Loaded Webfonts:      ${loadedFonts.join(", ") || "none"} (@font-face: ${hasFontFaceCss ? "YES" : "NO"})`
    );
    console.log(
      `Blueprint Essential:  ${resultPayload.ingestion.blueprintEssential} (Overall: ${resultPayload.ingestion.blueprintOverall})`
    );
    console.log(
      `Hybrid Score:         Without=${baseScore}/100  →  With=${onBrandScore}/100 (${onBrandScore - baseScore >= 0 ? "+" : ""}${onBrandScore - baseScore})`
    );
    if (baseVisScore !== null && onBrandVisScore !== null) {
      const d = currentVisualReport!.dimensions;
      console.log(
        `PIXEL-ONLY Visual:    Without=${baseVisScore}/100 (${baseVisualReport?.verdict})  →  With=${onBrandVisScore}/100 (${currentVisualReport?.verdict}, ${onBrandVisScore - baseVisScore >= 0 ? "+" : ""}${onBrandVisScore - baseVisScore})`
      );
      console.log(
        `Visual Axes:          Type=${d.typographyMatch} Color/Surface=${d.colorAndSurfaceFidelity} Geometry=${d.componentGeometryCraft} Mobile/Layout=${d.layoutAndMobileRhythm} DropIn=${d.seamlessDropInBelonging}`
      );
      console.log(`Mobile 390px Fit:     ${mobileOverflow ? "OVERFLOW" : "CLEAN"}`);
    }
    if (iterationHistory.length > 1) {
      console.log("Iteration Evolution:");
      for (const it of iterationHistory) {
        console.log(
          `  - Iter ${it.iteration}: Hybrid=${it.hybridScore}/100 | PixelVisual=${it.visualIntegrationScore ?? "n/a"}/100 (${it.verdict}) | Mobile=${it.mobileOverflow ? "OVERFLOW" : "OK"}`
        );
      }
    }
    if ((currentVisualReport?.visualGaps ?? []).length > 0) {
      console.log("Top Visual Integration Gaps:");
      for (const g of currentVisualReport!.visualGaps.slice(0, 4)) {
        console.log(`  - [${g.area}] Real: ${g.realSiteDoes} | Got: ${g.generatedDoes}`);
      }
    }
    console.log(
      `Snapshots Saved:      data/eval-artifacts/{site-hero,site-mid,without-designner-desktop,with-designner-desktop,with-designner-mobile}.jpg`
    );
    console.log(`Target (>= ${targetScore}):     ${passedTarget ? "PASS" : "FAIL"}`);
    console.log("=======================================================\n");

    if (!passedTarget) {
      process.exitCode = 1;
    }
  } finally {
    if (createdSlug && !keepBrand) {
      try {
        await fetch(`${baseUrl}/api/brands/${createdSlug}`, {
          method: "DELETE",
        });
      } catch {
        // ignore cleanup error
      }
    }
    if (spawnedServer) {
      spawnedServer.kill("SIGTERM");
    }
  }
}

main().catch((err) => {
  console.error("[eval] Fatal error:", err);
  process.exit(1);
});
