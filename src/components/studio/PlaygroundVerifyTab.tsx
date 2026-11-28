"use client";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  Code2,
  Columns2,
  Eye,
  Globe,
  Loader2,
  ShieldCheck,
  Sparkles,
  Wand2,
  XCircle,
} from "lucide-react";
import type {
  ArtifactType,
  FullBrandWorkspace,
  VerificationReport,
} from "@/lib/types";
import { buildApiHeaders } from "../GeminiKeyStore";

interface PlaygroundVerifyTabProps {
  workspace: FullBrandWorkspace;
  activeContextSlug: string | null;
  onWorkspaceUpdated: (ws: FullBrandWorkspace) => void;
  onPatchBrand: (body: Record<string, unknown>) => Promise<void>;
}

export function PlaygroundVerifyTab({
  workspace,
  activeContextSlug,
  onWorkspaceUpdated,
  onPatchBrand,
}: PlaygroundVerifyTabProps) {
  const [prompt, setPrompt] = useState(
    workspace.brand.slug === "kinetix-cloud"
      ? "Global Edge Replay v4.8 Release"
      : "Autumn Section Engine 2.0 Launch"
  );
  const [artifactType, setArtifactType] =
    useState<ArtifactType>("landing_page");
  const [viewMode, setViewMode] = useState<"single" | "compare">("compare");
  const [inspectSource, setInspectSource] = useState(false);

  // Artifact HTML / Copy states
  const [onBrandHtml, setOnBrandHtml] = useState<string>(
    workspace.exemplars.find((e) => e.verdict === "exemplary")?.content || ""
  );
  const [genericHtml, setGenericHtml] = useState<string>("");
  const [targetUrl, setTargetUrl] = useState<string>("");

  // Reports
  const [onBrandReport, setOnBrandReport] =
    useState<VerificationReport | null>(null);
  const [genericReport, setGenericReport] =
    useState<VerificationReport | null>(null);

  // Loading states
  const [generating, setGenerating] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [autoFixing, setAutoFixing] = useState(false);
  const [savedExemplarToast, setSavedExemplarToast] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewCaptureRef = useRef<HTMLDivElement | null>(null);

  const captureOptionalSnapshot = async (): Promise<string | null> => {
    if (!previewCaptureRef.current) return null;
    try {
      const { domToPng } = await import("modern-screenshot");
      return await domToPng(previewCaptureRef.current, {
        scale: 1,
        backgroundColor: "#F7F5F0",
      });
    } catch {
      return null;
    }
  };

  const runVerifyRequest = async (
    content: string,
    label: string,
    includeSnapshot = false
  ): Promise<VerificationReport | null> => {
    const screenshotBase64 = includeSnapshot
      ? await captureOptionalSnapshot()
      : null;
    const res = await fetch(`/api/brands/${workspace.brand.slug}/verify`, {
      method: "POST",
      headers: buildApiHeaders(),
      body: JSON.stringify({
        content,
        screenshotBase64,
        artifactType,
        contextSlug: activeContextSlug,
        prompt: label,
      }),
    });
    const data = (await res.json()) as {
      report?: VerificationReport;
      workspace?: FullBrandWorkspace;
      error?: string;
    };
    if (!res.ok || !data.report) {
      throw new Error(data.error || "Verification failed.");
    }
    if (data.workspace) {
      onWorkspaceUpdated(data.workspace);
    }
    return data.report;
  };

  const handleGenerateAndCompare = async () => {
    setError(null);
    setGenerating(true);
    try {
      const [genBaseRes, genBrandRes] = await Promise.all([
        fetch(`/api/brands/${workspace.brand.slug}/generate`, {
          method: "POST",
          headers: buildApiHeaders(),
          body: JSON.stringify({
            artifactType,
            prompt,
            contextSlug: activeContextSlug,
            mode: "generic_baseline",
          }),
        }),
        fetch(`/api/brands/${workspace.brand.slug}/generate`, {
          method: "POST",
          headers: buildApiHeaders(),
          body: JSON.stringify({
            artifactType,
            prompt,
            contextSlug: activeContextSlug,
            mode: "on_brand",
          }),
        }),
      ]);

      const baseData = (await genBaseRes.json()) as { html: string };
      const brandData = (await genBrandRes.json()) as { html: string };

      setGenericHtml(baseData.html);
      setOnBrandHtml(brandData.html);
      setViewMode("compare");

      // Automatically verify both side-by-side!
      setVerifying(true);
      const [repGeneric, repBrand] = await Promise.all([
        runVerifyRequest(baseData.html, `${prompt} (Generic Unscoped AI)`),
        runVerifyRequest(brandData.html, `${prompt} (Designner On-Brand)`),
      ]);
      setGenericReport(repGeneric);
      setOnBrandReport(repBrand);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed.");
    } finally {
      setGenerating(false);
      setVerifying(false);
    }
  };

  const handleVerifyCurrent = async () => {
    setError(null);
    setVerifying(true);
    try {
      if (targetUrl.trim()) {
        const res = await fetch(`/api/brands/${workspace.brand.slug}/verify`, {
          method: "POST",
          headers: buildApiHeaders(),
          body: JSON.stringify({
            targetUrl: targetUrl.trim(),
            artifactType,
            contextSlug: activeContextSlug,
            prompt: `External URL Audit: ${targetUrl.trim()}`,
          }),
        });
        const data = (await res.json()) as {
          report?: VerificationReport;
          workspace?: FullBrandWorkspace;
          error?: string;
        };
        if (!res.ok || !data.report) {
          throw new Error(data.error || "Failed to audit URL.");
        }
        setOnBrandReport(data.report);
        if (data.workspace) onWorkspaceUpdated(data.workspace);
        setViewMode("single");
      } else {
        const rep = await runVerifyRequest(
          onBrandHtml,
          prompt || "Studio Artifact Audit",
          true
        );
        setOnBrandReport(rep);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setVerifying(false);
    }
  };

  const handleAutoFix = async (
    sourceHtml: string,
    sourceReport: VerificationReport,
    targetSlot: "generic" | "on_brand"
  ) => {
    setError(null);
    setAutoFixing(true);
    try {
      const res = await fetch(`/api/brands/${workspace.brand.slug}/autofix`, {
        method: "POST",
        headers: buildApiHeaders(),
        body: JSON.stringify({
          html: sourceHtml,
          report: sourceReport,
          artifactType,
          contextSlug: activeContextSlug,
          prompt,
        }),
      });
      const data = (await res.json()) as {
        html?: string;
        report?: VerificationReport;
        workspace?: FullBrandWorkspace;
        error?: string;
      };
      if (!res.ok || !data.html || !data.report) {
        throw new Error(data.error || "Auto-fix failed.");
      }
      if (targetSlot === "generic") {
        setGenericHtml(data.html);
        setGenericReport(data.report);
      } else {
        setOnBrandHtml(data.html);
        setOnBrandReport(data.report);
      }
      if (data.workspace) onWorkspaceUpdated(data.workspace);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auto-fix failed.");
    } finally {
      setAutoFixing(false);
    }
  };

  const handlePromoteExemplar = async () => {
    if (!onBrandHtml.trim()) return;
    await onPatchBrand({
      action: "upsert_exemplar",
      exemplar: {
        title: `${prompt} (Verified Studio Exemplar)`,
        artifactType,
        verdict: "exemplary",
        content: onBrandHtml,
        annotations: [
          {
            label: "Verified On-Brand Output",
            rationale: onBrandReport
              ? `Scored ${onBrandReport.overallScore}/100 across deterministic & taste checks.`
              : "Promoted from Studio Playground.",
          },
        ],
      },
    });
    setSavedExemplarToast(true);
    setTimeout(() => setSavedExemplarToast(false), 2400);
  };

  const renderScoreCard = (
    title: string,
    report: VerificationReport | null,
    html: string,
    slot: "generic" | "on_brand"
  ) => {
    if (!report) return null;
    const scoreColor = report.passed
      ? "text-[#15803D] border-[#15803D]/40 bg-[#15803D]/10"
      : report.needsHumanReview
        ? "text-[#B45309] border-[#B45309]/40 bg-[#B45309]/10"
        : "text-[#5B52D6] border-[#5B52D6]/40 bg-[#5B52D6]/10";

    return (
      <div className="mt-3 space-y-3 rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={`rounded-lg border px-2.5 py-1 font-spec text-sm font-bold ${scoreColor}`}
            >
              {report.overallScore}/100
            </span>
            <div>
              <div className="text-xs font-semibold text-[#111113]">
                {title}:{" "}
                {report.passed
                  ? "Verified On-Brand"
                  : report.needsHumanReview
                    ? "Escalated to Human Review"
                    : "Violations Flagged"}
              </div>
              <div className="font-spec text-[10px] text-[#5C5C66]">
                Critic: {report.judgeMode} · confidence{" "}
                {Math.round(report.judgeConfidence * 100)}%
              </div>
            </div>
          </div>

          {!report.passed && (
            <button
              type="button"
              disabled={autoFixing}
              onClick={() => void handleAutoFix(html, report, slot)}
              className="flex items-center gap-1.5 rounded-lg bg-[#5B52D6] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {autoFixing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" />
              )}
              <span>Auto-Fix to Brand System</span>
            </button>
          )}
        </div>

        <p className="text-xs text-[#5C5C66]">{report.summary}</p>

        {report.needsHumanReview && report.escalationReason && (
          <div className="flex items-start gap-2 rounded-lg border border-[#B45309]/40 bg-[#B45309]/10 p-2.5 text-[11px] text-[#92400E]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              <strong>Queued for Human Steward:</strong>{" "}
              {report.escalationReason}
            </span>
          </div>
        )}

        {/* 4 Subjective Taste Dimensions */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: "Visual", val: report.tasteScores.visualCoherence },
            { label: "Voice", val: report.tasteScores.voiceAuthenticity },
            { label: "Restraint", val: report.tasteScores.craftAndRestraint },
            { label: "Unmistakable", val: report.tasteScores.unmistakablyBrand },
          ].map((dim) => (
            <div
              key={dim.label}
              className="rounded-md border border-[#E6E6EA] bg-white p-2"
            >
              <div className="flex justify-between font-spec text-[10px] text-[#5C5C66]">
                <span>{dim.label}</span>
                <strong className="text-[#111113]">{dim.val}</strong>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#F4F4F6]">
                <div
                  className="h-full bg-[#111113]"
                  style={{ width: `${dim.val}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Deterministic Checks */}
        <div className="space-y-1.5">
          {report.deterministicChecks.map((chk) => (
            <div
              key={chk.id}
              className="flex items-start justify-between gap-2 rounded-md border border-[#E6E6EA] bg-white px-2.5 py-2 text-xs"
            >
              <div className="flex items-start gap-2">
                {chk.status === "pass" ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                ) : chk.status === "warn" ? (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B45309]" />
                ) : (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5B52D6]" />
                )}
                <div>
                  <span className="font-medium text-[#111113]">
                    {chk.label}:
                  </span>{" "}
                  <span className="text-[#5C5C66]">{chk.detail}</span>
                  {chk.found && chk.status !== "pass" && (
                    <div className="mt-0.5 font-spec text-[10px] text-[#9E331D]">
                      Found: {chk.found} | Expected: {chk.expected}
                    </div>
                  )}
                </div>
              </div>
              <span className="shrink-0 font-spec text-[9px] uppercase text-[#5C5C66]">
                {chk.strictness}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      {/* Controls Bar */}
      <div className="rounded-xl border border-[#111113] bg-white p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
              Before / After Contrast Lab &amp; Hybrid Multimodal Verifier
            </span>
            <h3 className="font-editorial text-2xl text-[#111113]">
              Generate, Audit &amp; Auto-Fix Brand Outputs
            </h3>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode("compare")}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 font-spec text-[11px] ${
                viewMode === "compare"
                  ? "border-[#111113] bg-[#111113] text-white"
                  : "border-[#E6E6EA] text-[#5C5C66]"
              }`}
            >
              <Columns2 className="h-3 w-3" /> Before / After
            </button>
            <button
              type="button"
              onClick={() => setViewMode("single")}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 font-spec text-[11px] ${
                viewMode === "single"
                  ? "border-[#111113] bg-[#111113] text-white"
                  : "border-[#E6E6EA] text-[#5C5C66]"
              }`}
            >
              <Eye className="h-3 w-3" /> Custom / URL Verifier
            </button>
            <button
              type="button"
              onClick={() => setInspectSource((v) => !v)}
              className="flex items-center gap-1 rounded-lg border border-[#E6E6EA] px-2.5 py-1 font-spec text-[11px] text-[#5C5C66] hover:text-[#111113]"
            >
              <Code2 className="h-3 w-3" /> {inspectSource ? "Preview" : "HTML"}
            </button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr_180px_auto]">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Brief / Campaign Prompt (e.g. Q4 Enterprise Launch Hero)"
            className="rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] px-3.5 py-2.5 text-xs text-[#111113] focus:border-[#111113] focus:outline-none"
          />
          <select
            value={artifactType}
            onChange={(e) => setArtifactType(e.target.value as ArtifactType)}
            className="rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] px-3 py-2.5 text-xs text-[#111113]"
          >
            <option value="landing_page">Landing Page</option>
            <option value="social_card">Social Card</option>
            <option value="email">Release Email</option>
            <option value="product_ui">Product UI</option>
            <option value="copy">Copy Only</option>
          </select>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={generating || verifying}
              onClick={() => void handleGenerateAndCompare()}
              className="flex items-center gap-1.5 rounded-lg bg-[#5B52D6] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {generating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Generating Both...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Run Before / After Test</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={verifying}
              onClick={() => void handleVerifyCurrent()}
              className="flex items-center gap-1.5 rounded-lg bg-[#111113] px-3.5 py-2.5 text-xs font-medium text-white disabled:opacity-60"
            >
              {verifying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              <span>Verify Output</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-[#5B52D6]/40 bg-[#5B52D6]/10 px-3 py-2 text-xs text-[#9E331D]">
            {error}
          </div>
        )}
      </div>

      {/* Compare Mode vs Single Custom Audit */}
      {viewMode === "compare" ? (
        <div className="grid gap-6 xl:grid-cols-2">
          {/* Left: Generic Unscoped AI Baseline */}
          <div className="rounded-xl border border-[#E6E6EA] bg-white/90 p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="rounded-md bg-[#5B52D6]/15 px-2 py-0.5 font-spec text-[10px] uppercase text-[#5B52D6]">
                Without Designner (Generic AI Slop)
              </span>
              <span className="font-spec text-[10px] text-[#5C5C66]">
                Unscoped defaults &amp; hype clichés
              </span>
            </div>

            {genericHtml ? (
              inspectSource ? (
                <textarea
                  rows={14}
                  value={genericHtml}
                  onChange={(e) => setGenericHtml(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E6EA] bg-[#111113] p-3 font-spec text-xs text-white"
                />
              ) : (
                <iframe
                  title="Generic Baseline Preview"
                  sandbox="allow-same-origin"
                  srcDoc={genericHtml}
                  className="h-[360px] w-full rounded-lg border border-[#E6E6EA] bg-white"
                />
              )
            ) : (
              <div className="flex h-[360px] flex-col items-center justify-center rounded-lg border border-dashed border-[#E6E6EA] bg-[#FAFAFA] p-6 text-center text-xs text-[#5C5C66]">
                Click <strong>Run Before / After Test</strong> above to generate
                generic unscoped output alongside Designner-governed output and
                audit both automatically.
              </div>
            )}

            {renderScoreCard(
              "Generic Baseline",
              genericReport,
              genericHtml,
              "generic"
            )}
          </div>

          {/* Right: Designner On-Brand Output */}
          <div className="rounded-xl border border-[#111113] bg-white p-4 shadow-sm">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="rounded-md bg-[#15803D]/15 px-2 py-0.5 font-spec text-[10px] uppercase text-[#15803D]">
                With Designner Context ({activeContextSlug || "canonical"})
              </span>
              <button
                type="button"
                onClick={() => void handlePromoteExemplar()}
                className="flex items-center gap-1 font-spec text-[10px] text-[#111113] hover:text-[#5B52D6]"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                {savedExemplarToast
                  ? "Saved to Brand Book!"
                  : "Save as Golden Exemplar"}
              </button>
            </div>

            <div ref={previewCaptureRef}>
              {inspectSource ? (
                <textarea
                  rows={14}
                  value={onBrandHtml}
                  onChange={(e) => setOnBrandHtml(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E6EA] bg-[#111113] p-3 font-spec text-xs text-white"
                />
              ) : (
                <iframe
                  title="Designner On-Brand Preview"
                  sandbox="allow-same-origin"
                  srcDoc={onBrandHtml}
                  className="h-[360px] w-full rounded-lg border border-[#E6E6EA] bg-[#FAFAFA]"
                />
              )}
            </div>

            {renderScoreCard(
              "Designner Output",
              onBrandReport,
              onBrandHtml,
              "on_brand"
            )}
          </div>
        </div>
      ) : (
        /* Custom Paste or External URL Verifier */
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-xl border border-[#E6E6EA] bg-white/90 p-5">
            <div>
              <label className="mb-1 flex items-center gap-1.5 font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
                <Globe className="h-3 w-3" /> Option A: Audit Live External URL
              </label>
              <input
                type="text"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="https://staging.company.com (leave blank to audit HTML/copy below)"
                className="w-full rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] px-3 py-2 font-spec text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
                Option B: Paste Agent-Generated HTML, CSS, SVG, or Marketing Copy
              </label>
              <textarea
                rows={12}
                value={onBrandHtml}
                onChange={(e) => {
                  setTargetUrl("");
                  setOnBrandHtml(e.target.value);
                }}
                className="w-full rounded-lg border border-[#E6E6EA] bg-[#111113] p-3 font-spec text-xs text-white"
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#E6E6EA] bg-white/90 p-5">
            <div className="mb-2 font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
              Rendered Preview &amp; Verification Report
            </div>
            <div ref={previewCaptureRef}>
              <iframe
                title="Custom Audit Preview"
                sandbox="allow-same-origin"
                srcDoc={onBrandHtml}
                className="h-[260px] w-full rounded-lg border border-[#E6E6EA] bg-[#FAFAFA]"
              />
            </div>
            {renderScoreCard(
              "Custom Artifact",
              onBrandReport,
              onBrandHtml,
              "on_brand"
            )}
          </div>
        </div>
      )}

      {/* Recent Verification Run Telemetry */}
      {workspace.verificationRuns.length > 0 && (
        <section className="rounded-xl border border-[#E6E6EA] bg-white/85 p-5">
          <div className="mb-3 font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
            Recent Verification Audit Log ({workspace.verificationRuns.length})
          </div>
          <div className="space-y-2">
            {workspace.verificationRuns.slice(0, 6).map((run) => (
              <div
                key={run.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] px-3.5 py-2 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`rounded-md px-2 py-0.5 font-spec text-[10px] font-bold ${
                      run.report.passed
                        ? "bg-[#15803D]/15 text-[#15803D]"
                        : "bg-[#5B52D6]/15 text-[#5B52D6]"
                    }`}
                  >
                    {run.report.overallScore}/100
                  </span>
                  <span className="font-medium text-[#111113]">
                    {run.prompt}
                  </span>
                  {run.autoFixed && (
                    <span className="rounded-md bg-[#111113] px-1.5 py-0.5 font-spec text-[9px] uppercase text-white">
                      Auto-Fixed
                    </span>
                  )}
                </div>
                <span className="font-spec text-[10px] text-[#5C5C66]">
                  {run.artifactType} · {run.report.judgeMode}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
