import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resetDbForTesting } from "@/db/client";
import { ensureSeeded } from "@/db/seed";
import {
  createReviewQueueItem,
  getBrandWorkspace,
  listBrands,
  mergeEnrichmentDraftIntoBrand,
  resolveReviewQueueItem,
} from "@/db/repository";
import { evaluateBlueprintCompleteness } from "@/lib/blueprint";
import {
  buildSafeFontStack,
  pickReadableForeground,
  sanitizeExemplarHtml,
} from "@/lib/exemplar-utils";
import { POST as enrichRoute } from "@/app/api/brands/[slug]/enrich/route";
import {
  extractSignalsFromHtml,
  validatePublicUrl,
} from "@/lib/url-ingestor";
import { analyzeOnboarding } from "@/lib/onboarding";
import { parseFigmaVariablesJson } from "@/lib/ingestors/figma-ingestor";
import { parseCssOrTailwindSource } from "@/lib/ingestors/code-ingestor";
import { parseBrandPdfOrDoc } from "@/lib/ingestors/pdf-ingestor";
import { POST as analyzeRoute } from "@/app/api/ingest/analyze/route";
import { POST as commitRoute } from "@/app/api/ingest/commit/route";
import {
  compileAgentSkill,
  compileCssTokens,
  compileCursorRules,
  compileFigmaVariablesJson,
  compileTailwindV4Theme,
  compileTaskContext,
  compileW3cTokens,
  resolveEffectiveBrand,
} from "@/lib/context-compiler";
import {
  checkFilesAgainstBrand,
  syncBrandToDirectory,
} from "@/cli/core";
import {
  runDeterministicChecks,
  runHybridVerification,
} from "@/lib/verifier";
import {
  autoFixArtifact,
  generateBrandArtifact,
} from "@/lib/generator";
import { applyStudioCoachInstruction } from "@/lib/studio-coach";
import { POST as mcpPost } from "@/app/api/mcp/route";
import { DELETE as deleteBrandRoute } from "@/app/api/brands/[slug]/route";
import {
  GET as getComponentsRoute,
  POST as postComponentRoute,
  PATCH as patchComponentRoute,
  DELETE as deleteComponentRoute,
} from "@/app/api/brands/[slug]/components/route";
import {
  GET as getVersionsRoute,
  POST as postVersionRoute,
} from "@/app/api/brands/[slug]/versions/route";

describe("Designner Brand OS — End-to-End Domain & MCP Suite", () => {
  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    resetDbForTesting(":memory:");
    ensureSeeded(true);
  });

  it("seeds both Startup (Vespera) and Enterprise (Kinetix Cloud) studios", () => {
    const brands = listBrands();
    assert.equal(brands.length, 2);

    const vespera = getBrandWorkspace("vespera");
    assert.ok(vespera);
    assert.equal(vespera.brand.mode, "startup");
    assert.ok(vespera.rules.length >= 9);
    assert.ok(vespera.assets.length >= 2);

    const kinetix = getBrandWorkspace("kinetix-cloud");
    assert.ok(kinetix);
    assert.equal(kinetix.brand.mode, "enterprise");
    assert.equal(kinetix.contexts.length, 3);
    assert.equal(kinetix.reviewQueue.length, 2);
  });

  it("blocks SSRF private/loopback URLs and extracts CSS/DOM brand signals cleanly", () => {
    assert.throws(() => validatePublicUrl("http://localhost:3000/secret"));
    assert.throws(() => validatePublicUrl("http://127.0.0.1:8080"));
    assert.throws(() => validatePublicUrl("http://192.168.1.10"));
    assert.equal(
      validatePublicUrl("vespera.studio").toString(),
      "https://vespera.studio/"
    );

    const sampleHtml = `<!DOCTYPE html>
      <html>
        <head>
          <title>Solace Studio — Calm Hardware</title>
          <link href="https://fonts.googleapis.com/css2?family=Fraunces:wght@400;600&family=Inter:wght@400;500" rel="stylesheet" />
          <style>
            :root { --bg: #F5F2EB; --ink: #181715; --accent: #D94E34; }
            body { background: #F5F2EB; color: #181715; font-family: 'Fraunces', serif; }
            .cta { background: #D94E34; border-radius: 4px; transition: all 280ms cubic-bezier(0.22, 1, 0.36, 1); }
          </style>
        </head>
        <body>
          <header><svg width="48" height="48" viewBox="0 0 48 48"><title>Solace Mark</title><rect width="48" height="48" fill="#181715"/><circle cx="24" cy="24" r="10" fill="#D94E34"/></svg></header>
          <h1>Hardware built for quiet rooms.</h1>
          <p>Precision acoustics without the blinking LEDs or cloud subscriptions.</p>
          <button class="cta">Reserve Batch 01</button>
        </body>
      </html>`;

    const signals = extractSignalsFromHtml(sampleHtml, "https://solace.hardware");
    assert.ok(signals.fonts.includes("Fraunces"));
    assert.ok(signals.colors.some((c) => c.hex === "#F5F2EB"));
    assert.ok(signals.colors.some((c) => c.hex === "#D94E34"));
    assert.equal(signals.inlineSvgs.length, 1);
    assert.ok(signals.easings.includes("cubic-bezier(0.22, 1, 0.36, 1)"));

    // Verify UI icons (close X, nav sparkle) inside header are rejected while real home-link logo is kept
    const iconNoiseHtml = `<!DOCTYPE html>
      <html><body>
        <header>
          <button aria-label="Close banner"><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
          <button class="ai-btn"><svg class="lucide-sparkles" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor"><path d="M12 2l2 7h7l-5 4 2 7-6-4-6 4 2-7-5-4h7z"/></svg></button>
          <a href="/" class="site-logo"><svg width="120" height="32" viewBox="0 0 120 32"><title>Make Logo</title><rect width="120" height="32" fill="#6D00CC"/></svg></a>
        </header>
      </body></html>`;
    const iconSignals = extractSignalsFromHtml(iconNoiseHtml, "https://make.com");
    assert.equal(iconSignals.inlineSvgs.length, 1);
    assert.equal(iconSignals.inlineSvgs[0].title, "Make Logo");
  });

  it("blocks brand onboarding and creation when GEMINI_API_KEY is not configured", async () => {
    await assert.rejects(
      () =>
        analyzeOnboarding({
          mode: "url",
          rawHtml: `<h1>Quiet tools</h1>`,
          brandNameHint: "Atelier Note",
        }),
      /Gemini API key is required/i
    );

    const analyzeRes = await analyzeRoute(
      new Request("http://localhost:3000/api/ingest/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "interview",
          interview: {
            companyName: "Telemetry Grid",
            description: "Distributed tracing",
            warmVsSwiss: 85,
            restrainedVsExpressive: 30,
            dryVsPlayful: 15,
            mode: "enterprise",
          },
        }),
      })
    );
    assert.equal(analyzeRes.status, 401);

    const commitRes = await commitRoute(
      new Request("http://localhost:3000/api/ingest/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft: { name: "Blocked Brand" } }),
      })
    );
    assert.equal(commitRes.status, 401);
  });

  it("compiles task-scoped context and resolves Enterprise sub-brand overrides", () => {
    const kinetix = getBrandWorkspace("kinetix-cloud")!;
    const rootProfile = resolveEffectiveBrand(kinetix, null);
    const coreCobalt = rootProfile.rules.find((r) => r.key === "color-cobalt");
    assert.equal(coreCobalt?.value.hex, "#1D4ED8");

    const labsProfile = resolveEffectiveBrand(kinetix, "kinetix-labs");
    const labsCyan = labsProfile.rules.find((r) => r.key === "color-cobalt");
    assert.equal(labsCyan?.value.hex, "#06B6D4");
    assert.equal(labsCyan?.strictness, "flexible");

    const copyOnlyCtx = compileTaskContext(kinetix, {
      taskType: "copy",
      contextSlug: "docs-channel",
    }) as { rules: Array<{ category: string }>; logos: unknown[] };
    assert.ok(copyOnlyCtx.rules.every((r) => r.category === "voice"));
    assert.equal(copyOnlyCtx.logos.length, 0);

    const css = compileCssTokens(kinetix, "kinetix-labs");
    assert.ok(css.includes("--brand-accent: #06B6D4;"));

    const w3c = compileW3cTokens(kinetix) as { $schema: string };
    assert.equal(w3c.$schema, "https://tr.designtokens.org/format/");

    const skill = compileAgentSkill(kinetix);
    assert.ok(skill.includes("verify_brand_output"));
  });

  it("flags generic AI slop deterministically and repairs it via Auto-Fix", async () => {
    const vespera = getBrandWorkspace("vespera")!;

    const slop = await generateBrandArtifact({
      workspace: vespera,
      artifactType: "landing_page",
      prompt: "Section Cut Engine",
      mode: "generic_baseline",
    });

    const slopReport = await runHybridVerification(vespera, {
      content: slop.html,
      artifactType: "landing_page",
    });
    assert.equal(slopReport.passed, false);
    const failedIds = slopReport.deterministicChecks
      .filter((c) => c.status === "fail")
      .map((c) => c.id);
    assert.ok(failedIds.includes("det-color-compliance"));
    assert.ok(failedIds.includes("det-banned-lexicon"));
    assert.ok(failedIds.includes("det-motion"));

    const repaired = await autoFixArtifact({
      workspace: vespera,
      artifactType: "landing_page",
      html: slop.html,
      report: slopReport,
    });
    const repairedChecks = runDeterministicChecks(vespera, {
      content: repaired.html,
      artifactType: "landing_page",
    });
    assert.equal(
      repairedChecks.filter((c) => c.status === "fail").length,
      0,
      "Auto-fixed HTML should have zero deterministic failures"
    );

    // CSS custom property font tokens (var(--font-display)) must pass typography check
    const varFontChecks = runDeterministicChecks(vespera, {
      content: `<style>:root { --font-display: 'Newsreader', Georgia, serif; } h1 { font-family: var(--font-display); color: #161513; }</style><h1>Draft space cleanly.</h1>`,
      artifactType: "landing_page",
    });
    const typoCheck = varFontChecks.find((c) => c.id === "det-typography");
    assert.equal(typoCheck?.status, "pass");
  });

  it("applies live Studio Coach edits and materializes approved Review Queue proposals", async () => {
    const coachRes = await applyStudioCoachInstruction({
      slug: "vespera",
      instruction: "Ban 'paradigm' from copy",
    });
    assert.ok(
      coachRes.workspace.brand.tasteSummary.bannedWords.includes("paradigm")
    );

    const ws = getBrandWorkspace("kinetix-cloud")!;
    const pendingProposal = ws.reviewQueue.find(
      (q) => q.kind === "agent_proposal" && q.status === "pending"
    )!;
    assert.ok(pendingProposal);

    const resolved = resolveReviewQueueItem(
      ws.brand.id,
      pendingProposal.id,
      "approved",
      "Adopted for Kinetix telemetry cards"
    );
    assert.equal(resolved?.status, "approved");

    const updatedWs = getBrandWorkspace("kinetix-cloud")!;
    const materialized = updatedWs.rules.find(
      (r) => r.key === "layout-hairline-kx"
    );
    assert.ok(materialized);
    assert.equal(materialized.origin, "agent_proposed");

    // Also test creating a fresh proposal
    const customItem = createReviewQueueItem(ws.brand.id, {
      kind: "agent_proposal",
      title: "Code Block Padding",
      category: "spacing_layout",
      summary: "Consistent 16px code padding",
      payload: {},
      confidence: 0.9,
      submittedBy: "cursor-mcp",
    });
    assert.equal(customItem.status, "pending");
  });

  it("serves MCP tools over Streamable HTTP JSON-RPC", async () => {
    const req = new Request("http://localhost:3000/api/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 42,
        method: "tools/call",
        params: {
          name: "list_brands",
          arguments: {},
        },
      }),
    });

    const res = await mcpPost(req);
    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      result?: { content?: Array<{ text: string }> };
    };
    assert.ok(json.result?.content?.[0]?.text.includes("vespera"));
    assert.ok(json.result?.content?.[0]?.text.includes("kinetix-cloud"));
  });

  it("deletes a brand via DELETE /api/brands/[slug] and cascades cleanly", async () => {
    assert.ok(getBrandWorkspace("vespera"));

    const res = await deleteBrandRoute(
      new Request("http://localhost:3000/api/brands/vespera", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ slug: "vespera" }) }
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as { deleted?: boolean };
    assert.equal(body.deleted, true);

    assert.equal(getBrandWorkspace("vespera"), null);
    assert.equal(listBrands().length, 1);

    // Deleting a non-existent brand returns 404
    const notFound = await deleteBrandRoute(
      new Request("http://localhost:3000/api/brands/vespera", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ slug: "vespera" }) }
    );
    assert.equal(notFound.status, 404);
  });

  it("manages Component Registry & Code Connect via API, compiler, and MCP get_component", async () => {
    const kinetix = getBrandWorkspace("kinetix-cloud")!;
    assert.ok(kinetix.components.length >= 3);
    assert.ok(
      kinetix.components.some(
        (c) => c.slug === "legacy-banner" && c.status === "deprecated"
      )
    );

    // Compiled SKILL.md and Cursor rules include Code Connect imports + deprecation notices
    const skill = compileAgentSkill(kinetix);
    assert.ok(skill.includes("@kinetix/ui/TelemetryButton"));
    assert.ok(skill.includes("Deprecated (DO NOT USE)"));
    assert.ok(skill.includes("LegacyBanner"));

    const cursorRules = compileCursorRules(kinetix);
    assert.ok(cursorRules.includes("@kinetix/ui/TelemetryButton"));
    assert.ok(cursorRules.includes("NEVER use deprecated"));

    // Copy-only task context omits UI components
    const copyCtx = compileTaskContext(kinetix, { taskType: "copy" }) as {
      components: unknown[];
    };
    assert.equal(copyCtx.components.length, 0);

    // Register, deprecate, and delete via /api/brands/[slug]/components
    const createRes = await postComponentRoute(
      new Request("http://localhost:3000/api/brands/vespera/components", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "CoordinateBadge",
          category: "component",
          framework: "react",
          importPath: "@/components/ui/CoordinateBadge",
          usageDo: "Use for scale and section tags.",
          a11yRequirements: "Role status when live-updating.",
        }),
      }),
      { params: Promise.resolve({ slug: "vespera" }) }
    );
    assert.equal(createRes.status, 201);
    const createdBody = (await createRes.json()) as {
      component: { id: string; slug: string };
    };
    assert.equal(createdBody.component.slug, "coordinate-badge");

    const patchRes = await patchComponentRoute(
      new Request("http://localhost:3000/api/brands/vespera/components", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "deprecate",
          slug: "coordinate-badge",
          reason: "Consolidated into SpecSheetCard eyebrow.",
          replacementSlug: "spec-sheet-card",
        }),
      }),
      { params: Promise.resolve({ slug: "vespera" }) }
    );
    assert.equal(patchRes.status, 200);
    const patchedBody = (await patchRes.json()) as {
      component: { status: string; replacementSlug: string | null };
    };
    assert.equal(patchedBody.component.status, "deprecated");
    assert.equal(patchedBody.component.replacementSlug, "spec-sheet-card");

    // Verify MCP get_component tool over Streamable HTTP
    const mcpRes = await mcpPost(
      new Request("http://localhost:3000/api/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 99,
          method: "tools/call",
          params: {
            name: "get_component",
            arguments: {
              brandSlug: "vespera",
              componentSlug: "drafting-button",
            },
          },
        }),
      })
    );
    assert.equal(mcpRes.status, 200);
    const mcpJson = (await mcpRes.json()) as {
      result?: { content?: Array<{ text: string }> };
    };
    assert.ok(
      mcpJson.result?.content?.[0]?.text.includes(
        "@/components/ui/DraftingButton"
      )
    );

    const listRes = await getComponentsRoute(
      new Request("http://localhost:3000/api/brands/vespera/components"),
      { params: Promise.resolve({ slug: "vespera" }) }
    );
    assert.equal(listRes.status, 200);

    const delRes = await deleteComponentRoute(
      new Request(
        "http://localhost:3000/api/brands/vespera/components?slug=coordinate-badge",
        { method: "DELETE" }
      ),
      { params: Promise.resolve({ slug: "vespera" }) }
    );
    assert.equal(delRes.status, 200);
  });

  it("tracks SemVer releases, computes unreleased diffs, and tags compiled exports", async () => {
    const vespera = getBrandWorkspace("vespera")!;
    assert.equal(vespera.currentVersion, "1.0.0");
    assert.equal(vespera.versions.length, 1);

    // Mutate workspace: ban a word + register a new component
    await applyStudioCoachInstruction({
      slug: "vespera",
      instruction: "Ban 'disruptive' from copy",
    });
    await postComponentRoute(
      new Request("http://localhost:3000/api/brands/vespera/components", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "ScaleRuler",
          category: "component",
          framework: "react",
          importPath: "@/components/ui/ScaleRuler",
        }),
      }),
      { params: Promise.resolve({ slug: "vespera" }) }
    );

    // GET /api/brands/vespera/versions should report unreleased diff & minor bump
    const getRes = await getVersionsRoute(
      new Request("http://localhost:3000/api/brands/vespera/versions"),
      { params: Promise.resolve({ slug: "vespera" }) }
    );
    assert.equal(getRes.status, 200);
    const getBody = (await getRes.json()) as {
      currentVersion: string;
      unreleasedDiff: {
        hasChanges: boolean;
        suggestedBump: string;
        counts: { added: number };
      };
    };
    assert.equal(getBody.currentVersion, "1.0.0");
    assert.equal(getBody.unreleasedDiff.hasChanges, true);
    assert.equal(getBody.unreleasedDiff.suggestedBump, "minor");
    assert.ok(getBody.unreleasedDiff.counts.added >= 2);

    // Publish minor release -> v1.1.0
    const postRes = await postVersionRoute(
      new Request("http://localhost:3000/api/brands/vespera/versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bump: "minor",
          summary: "Add ScaleRuler component and tighten banned lexicon.",
          publishedBy: "test-suite",
        }),
      }),
      { params: Promise.resolve({ slug: "vespera" }) }
    );
    assert.equal(postRes.status, 201);
    const postBody = (await postRes.json()) as {
      version: { version: string; changelogMd: string };
    };
    assert.equal(postBody.version.version, "1.1.0");
    assert.ok(postBody.version.changelogMd.includes("ScaleRuler"));

    // Compiled SKILL.md and W3C tokens now reflect v1.1.0
    const updated = getBrandWorkspace("vespera")!;
    assert.equal(updated.currentVersion, "1.1.0");
    const skill = compileAgentSkill(updated);
    assert.ok(skill.includes("version: 1.1.0"));
    const w3c = compileW3cTokens(updated) as {
      $extensions: { designner: { version: string } };
    };
    assert.equal(w3c.$extensions.designner.version, "1.1.0");
  });

  it("extracts signals from Figma Variables JSON, CSS/Tailwind @theme, and Brand PDFs for AI synthesis", () => {
    const figma = parseFigmaVariablesJson(
      JSON.stringify({
        meta: {
          variableCollections: {
            c1: { name: "Brand", modes: [{ modeId: "m1", name: "Light" }] },
          },
          variables: {
            v1: {
              name: "color/background",
              resolvedType: "COLOR",
              valuesByMode: { m1: { r: 0.96, g: 0.95, b: 0.93, a: 1 } },
            },
            v2: {
              name: "color/accent",
              resolvedType: "COLOR",
              valuesByMode: { m1: { r: 0.06, g: 0.46, b: 0.43, a: 1 } },
            },
            v3: {
              name: "font/display",
              resolvedType: "STRING",
              valuesByMode: { m1: "Fraunces" },
            },
          },
        },
      }),
      "Nordic Forge"
    );
    assert.equal(figma.signals.title, "Nordic Forge");
    assert.ok(figma.signals.fonts.includes("Fraunces"));
    assert.ok(figma.signals.colors.length >= 2);

    const code = parseCssOrTailwindSource(
      `@theme {
        --color-background: #0D1117;
        --color-foreground: #F0F6FC;
        --color-accent: #2563EB;
        --font-display: "Geist", sans-serif;
        --radius-card: 6px;
      }`,
      "Helix Cloud"
    );
    assert.equal(code.signals.title, "Helix Cloud");
    assert.ok(code.signals.colors.some((c) => c.hex === "#2563EB"));
    assert.ok(code.signals.fonts.includes("Geist"));

    const pdf = parseBrandPdfOrDoc(
      "%PDF-1.4\n(Atelier Primary Palette #F6F3EC #161513 #C84B31)\n(Typography: Newsreader and Plus Jakarta Sans)",
      "atelier-brand-guide.pdf",
      "Atelier PDF"
    );
    assert.equal(pdf.signals.title, "Atelier PDF");
    assert.ok(pdf.signals.colors.some((c) => c.hex === "#C84B31"));
    assert.ok(pdf.signals.fonts.includes("Newsreader"));
  });

  it("compiles Tailwind v4 & Figma Variables and executes CLI sync + CI brand check", () => {
    const vespera = getBrandWorkspace("vespera")!;
    const tw = compileTailwindV4Theme(vespera);
    assert.ok(tw.includes("@theme {"));
    assert.ok(tw.includes("--color-accent: #C84B31;"));

    const figmaOut = compileFigmaVariablesJson(vespera) as {
      meta: { version: string; variables: Record<string, unknown> };
    };
    assert.equal(figmaOut.meta.version, "1.0.0");
    assert.ok(Object.keys(figmaOut.meta.variables).length >= 4);

    // Sync to a temp directory
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "designner-cli-"));
    try {
      const syncRes = syncBrandToDirectory({
        brandSlug: "vespera",
        outDir: tmpDir,
      });
      assert.equal(syncRes.filesWritten.length, 7);
      assert.ok(fs.existsSync(path.join(tmpDir, "tailwind.theme.css")));
      assert.ok(fs.existsSync(path.join(tmpDir, "figma-variables.json")));
      assert.ok(
        fs.existsSync(path.join(tmpDir, ".cursor", "rules", "vespera-brand.mdc"))
      );

      // Failing file: off-brand hex + banned AI cliché
      const badFile = path.join(tmpDir, "bad.html");
      fs.writeFileSync(
        badFile,
        `<section style="background:#3B82F6;color:#FFFFFF;"><h1>Unlock seamless next-gen synergy!</h1></section>`,
        "utf8"
      );
      const badReport = checkFilesAgainstBrand({
        brandSlug: "vespera",
        files: [badFile],
      });
      assert.equal(badReport.passed, false);
      assert.ok(badReport.results[0].failures.length > 0);

      // Deprecated component import check on Kinetix Cloud
      const legacyFile = path.join(tmpDir, "LegacyView.tsx");
      fs.writeFileSync(
        legacyFile,
        `import { LegacyBanner } from "@kinetix/ui-legacy/LegacyBanner";\nexport const View = () => <LegacyBanner message="ok" />;`,
        "utf8"
      );
      const legacyReport = checkFilesAgainstBrand({
        brandSlug: "kinetix-cloud",
        files: [legacyFile],
      });
      assert.equal(legacyReport.passed, false);
      assert.equal(legacyReport.results[0].deprecatedImports.length, 1);
      assert.equal(
        legacyReport.results[0].deprecatedImports[0].replacementSlug,
        "metric-panel"
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("evaluates 21-slot Blueprint completeness, extracts deep CSS/DOM signals, and merges enrichments safely", async () => {
    const vespera = getBrandWorkspace("vespera")!;
    const report = evaluateBlueprintCompleteness(vespera);
    assert.equal(report.totalSlots, 21);
    assert.ok(report.essentialFilled >= 10);
    assert.ok(report.slots.some((s) => s.id === "status-colors" && s.state === "missing"));
    assert.ok(report.slots.some((s) => s.id === "interaction-states" && s.state === "missing"));

    // Deep CSS & DOM extraction
    const richHtml = `<!doctype html>
      <html>
        <head><style>
          @font-face { font-family: 'Satoshi'; src: url('/satoshi.woff2'); }
          :root { --max: 1200px; }
          .dark { background: #0B0F17; }
          h1 { font-size: 48px; line-height: 1.08; }
          .card { max-width: 1120px; box-shadow: 0 4px 16px rgba(0,0,0,0.08); border-radius: 8px; }
        </style></head>
        <body>
          <header><nav><a href="/">Home</a></nav></header>
          <article class="card"><h1>Studio</h1><input type="email" /><button class="btn-primary">Join</button></article>
        </body>
      </html>`;
    const deep = extractSignalsFromHtml(richHtml, "https://small-site.dev");
    assert.ok(deep.fonts.includes("Satoshi"));
    assert.ok((deep.fontSizes ?? []).includes("48px"));
    assert.ok((deep.shadows ?? []).length >= 1);
    assert.ok((deep.containerWidths ?? []).includes("1120px"));
    assert.equal(deep.hasDarkMode, true);
    assert.ok((deep.componentSignatures ?? []).some((s) => s.kind === "button"));
    assert.ok((deep.componentSignatures ?? []).some((s) => s.kind === "input"));

    // Enrichment API requires GEMINI_API_KEY
    const enrichBlocked = await enrichRoute(
      new Request("http://localhost:3000/api/brands/vespera/enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "code", codeSource: ":root { --ok: #15803D; }" }),
      }),
      { params: Promise.resolve({ slug: "vespera" }) }
    );
    assert.equal(enrichBlocked.status, 401);

    // Safe merge: adds missing status color + component, does NOT overwrite locked color-accent
    const mergeSummary = mergeEnrichmentDraftIntoBrand("vespera", {
      name: "Vespera",
      slug: "vespera",
      sourceUrl: null,
      tagline: vespera.brand.tagline,
      mode: "startup",
      tasteSummary: {
        ...vespera.brand.tasteSummary,
        visualDna: {
          fontFaceCss: `@font-face { font-family: "Newsreader"; src: url("https://cdn.example.com/newsreader.woff2"); }`,
          loadedFonts: ["Newsreader", "Plus Jakarta Sans"],
          gradients: ["linear-gradient(135deg, #F6F3EC 0%, #EAE4D7 100%)"],
          radiusScale: [
            { value: "4px", usage: "primary buttons" },
            { value: "9999px", usage: "pills & badges" },
          ],
          spacingRhythm: {
            baseUnitPx: 8,
            containerMaxWidth: "1200px",
            headerHeight: "68px",
            sectionPaddingY: "72px",
            cardPadding: "24px",
            gridGap: "24px",
          },
          surfaceBands: [
            {
              index: 0,
              backgroundColor: "rgb(246, 243, 236)",
              textColor: "rgb(22, 21, 19)",
              padding: "72px 24px 72px 24px",
              layout: "hero-centered",
            },
            {
              index: 1,
              backgroundColor: "rgb(234, 228, 215)",
              textColor: "rgb(22, 21, 19)",
              padding: "64px 24px 64px 24px",
              layout: "card-grid",
            },
          ],
          measuredRecipes: [
            {
              tag: "primary_cta",
              backgroundColor: "rgb(200, 75, 49)",
              color: "rgb(255, 255, 255)",
              fontFamily: "Plus Jakarta Sans, sans-serif",
              fontSize: "14px",
              fontWeight: "600",
              lineHeight: "20px",
              letterSpacing: "0px",
              padding: "12px 22px",
              borderRadius: "4px",
              boxShadow: "none",
              hoverBackgroundColor: "rgb(176, 60, 38)",
            },
          ],
          componentBlueprints: [
            {
              role: "primary_cta",
              label: "Primary CTA Button",
              htmlSnippet: `<button>Start Project</button>`,
              cssSummary: "bg:rgb(200, 75, 49) | radius:4px",
              hoverSummary: "bg:rgb(176, 60, 38)",
            },
            {
              role: "card",
              label: "Feature Card",
              htmlSnippet: `<article><h3>Draft</h3><p>Precision spacing.</p></article>`,
              cssSummary: "bg:rgb(255, 255, 255) | radius:4px",
            },
          ],
        },
      },
      rules: [
        {
          category: "color",
          key: "color-accent",
          name: "Attempted Override",
          value: { hex: "#0000FF", role: "accent" },
          guidance: "Should be ignored because color-accent is locked.",
          antiPattern: "",
          strictness: "guided",
          origin: "observed",
          confidence: 0.99,
          sourceNote: "test",
          sortOrder: 3,
        },
        {
          category: "color",
          key: "color-status-success",
          name: "Status Success",
          value: { hex: "#15803D", role: "success" },
          guidance: "Success confirmation states.",
          antiPattern: "Never use neon green.",
          strictness: "guided",
          origin: "observed",
          confidence: 0.95,
          sourceNote: "enriched tokens",
          sortOrder: 15,
        },
      ],
      components: [
        {
          name: "TextInput",
          slug: "text-input",
          category: "component",
          description: "Hairline architectural input field.",
          status: "stable",
          framework: "react",
          importPath: "@/components/ui/TextInput",
          propsSchema: [],
          usageDo: "Pair with explicit visible label.",
          usageDont: "Never rely on placeholder alone.",
          a11yRequirements: "Associated <label> and aria-invalid on error.",
          tokenKeys: ["color-ink", "layout-radius"],
          exampleCode: "",
        },
      ],
      assets: [],
      exemplars: [],
      candidates: [],
      crawlReport: {
        status: "ok",
        message: "ok",
        pagesCrawled: [],
        extractedFonts: [],
        extractedColors: [],
        extractedSvgsCount: 0,
        extractedImagesCount: 0,
        usedGemini: true,
      },
    });
    assert.equal(mergeSummary?.addedRules, 1);
    assert.equal(mergeSummary?.addedComponents, 1);

    const after = getBrandWorkspace("vespera")!;
    assert.equal(
      after.rules.find((r) => r.key === "color-accent")?.value.hex,
      "#C84B31",
      "Locked rule must not be overwritten during enrichment"
    );
    assert.ok(after.rules.some((r) => r.key === "color-status-success"));
    assert.ok(after.components.some((c) => c.slug === "text-input"));
    const afterReport = evaluateBlueprintCompleteness(after);
    assert.ok(
      afterReport.slots.some(
        (s) => s.id === "status-colors" && s.state === "observed"
      )
    );
    assert.ok(
      afterReport.slots.some(
        (s) => s.id === "surfaces-gradients" && s.state === "observed"
      )
    );
    assert.ok(
      afterReport.slots.some(
        (s) => s.id === "loaded-webfonts" && s.state === "observed"
      )
    );
    assert.ok(
      afterReport.slots.some(
        (s) => s.id === "component-anatomy" && s.state === "observed"
      )
    );
    assert.ok(
      afterReport.slots.some(
        (s) => s.id === "interaction-states" && s.state === "observed"
      )
    );

    // Compiled CSS tokens must emit captured @font-face, gradients, per-role radii, and container max-width
    const compiledCss = compileCssTokens(after);
    assert.ok(compiledCss.includes("@font-face"));
    assert.ok(compiledCss.includes("--radius-pills-badges: 9999px;"));
    assert.ok(compiledCss.includes("--brand-gradient-1:"));
    assert.ok(compiledCss.includes("--container-max-width: 1200px;"));

    // Injected @font-face blocks with variant font names must not cause false-positive typography failures
    const fontFaceChecks = runDeterministicChecks(after, {
      content: `<style>@font-face { font-family: "Newsreader Variable"; src: url("https://cdn.example.com/nr.woff2"); } h1 { font-family: "Newsreader Variable", Georgia, serif; color: #161513; }</style><h1>Measured craft.</h1>`,
      artifactType: "landing_page",
    });
    assert.equal(
      fontFaceChecks.find((c) => c.id === "det-typography")?.status,
      "pass"
    );

    // Exemplar contrast, font fallback & HTML sanitization guards
    assert.equal(
      pickReadableForeground("#1F043B", ["#161513", "#2A0A4A"]),
      "#FFFFFF",
      "Dark violet background must never fall back to unreadable dark ink"
    );
    assert.ok(
      buildSafeFontStack("Plus Jakarta Sans").includes("sans-serif") &&
        !buildSafeFontStack("Plus Jakarta Sans").includes(", serif")
    );
    assert.ok(buildSafeFontStack("Newsreader").includes("serif"));
    const clean = sanitizeExemplarHtml(
      `<section onclick="alert(1)"><script>evil()</script><h1>Make</h1></section>`
    );
    assert.equal(clean, `<section><h1>Make</h1></section>`);
  });
});
