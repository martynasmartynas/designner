"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Loader2,
  Sparkles,
  Trash2,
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

interface ComparisonRunSnapshot {
  id: string;
  runNumber: number;
  createdAt: string;
  prompt: string;
  artifactType: ArtifactType;
  contextSlug: string | null;
  genericHtml: string;
  onBrandHtml: string;
  genericReport: VerificationReport | null;
  onBrandReport: VerificationReport | null;
  autoFixed?: boolean;
}

const MAX_SAVED_COMPARISONS = 10;

export function getVerifyComparisonStorageKey(
  brandSlug: string,
  brandId: string
): string {
  return `designner:verify-comparisons:${brandSlug}:${brandId}`;
}

export function clearBrandSavedComparisons(
  brandSlug: string,
  brandId?: string
): void {
  if (typeof window === "undefined") return;
  try {
    const exactKey = `designner:verify-comparisons:${brandSlug}`;
    const prefix = `${exactKey}:`;
    const idSuffix = brandId ? `:${brandId}` : null;
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (
        k &&
        (k === exactKey ||
          k.startsWith(prefix) ||
          (idSuffix &&
            k.startsWith("designner:verify-comparisons:") &&
            k.endsWith(idSuffix)))
      ) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // ignore storage errors
  }
}

function buildBrandPresetPrompts(workspace: FullBrandWorkspace): Array<{
  label: string;
  prompt: string;
  artifactType: ArtifactType;
}> {
  const name = workspace.brand.name;
  const taglineHint = workspace.brand.tagline
    ? workspace.brand.tagline.replace(/\.$/, "")
    : "core platform";
  const topComponent = workspace.components.find(
    (c) => c.status !== "deprecated"
  )?.name;

  return [
    {
      label: "Feature Launch Hero",
      prompt: `${name} new feature launch hero section showcasing ${taglineHint}, primary + secondary CTA buttons, and product preview`,
      artifactType: "landing_page",
    },
    {
      label: "Pricing Cards",
      prompt: `3-tier pricing comparison cards for ${name} (Free, Pro, Enterprise) with monthly/annual billing toggle and highlighted recommended plan`,
      artifactType: "product_ui",
    },
    {
      label: "Feature Grid",
      prompt: `3-column capability showcase cards for ${name} with icon badges, concise headlines, and hover states`,
      artifactType: "landing_page",
    },
    {
      label: topComponent ? `${topComponent} Showcase` : "Signup Modal Card",
      prompt: topComponent
        ? `Interactive ${topComponent} component kit for ${name} showing default, active, and form states`
        : `Account signup & workspace onboarding card for ${name} with email input, SSO option, and trust row`,
      artifactType: "product_ui",
    },
    {
      label: "Release Email",
      prompt: `Product update announcement email for ${name} introducing a major workflow milestone`,
      artifactType: "email",
    },
  ];
}

function loadSavedComparisons(
  brandSlug: string,
  brandId: string
): ComparisonRunSnapshot[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(
      getVerifyComparisonStorageKey(brandSlug, brandId)
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ComparisonRunSnapshot[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistComparisons(
  brandSlug: string,
  brandId: string,
  runs: ComparisonRunSnapshot[]
): void {
  if (typeof window === "undefined") return;
  const key = getVerifyComparisonStorageKey(brandSlug, brandId);
  const trimmed = runs.slice(0, MAX_SAVED_COMPARISONS);
  if (trimmed.length === 0) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(trimmed));
  } catch {
    // If localStorage quota is tight because of large HTML/SVGs, keep the 4 most recent
    try {
      window.localStorage.setItem(key, JSON.stringify(trimmed.slice(0, 4)));
    } catch {
      // keep in-memory state gracefully
    }
  }
}

export function PlaygroundVerifyTab({
  workspace,
  activeContextSlug,
  onWorkspaceUpdated,
  onPatchBrand,
}: PlaygroundVerifyTabProps) {
  const presets = useMemo(
    () => buildBrandPresetPrompts(workspace),
    [workspace.brand.slug, workspace.brand.name, workspace.brand.tagline, workspace.components]
  );

  const [prompt, setPrompt] = useState<string>(presets[0].prompt);
  const [artifactType, setArtifactType] = useState<ArtifactType>(
    presets[0].artifactType
  );

  // Saved comparison runs (persisted in memory + localStorage per brand)
  const [savedRuns, setSavedRuns] = useState<ComparisonRunSnapshot[]>([]);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [expandedRunIds, setExpandedRunIds] = useState<Record<string, boolean>>({});

  // Active comparison HTML & reports (start empty until a comparison run exists)
  const [onBrandHtml, setOnBrandHtml] = useState<string>("");
  const [genericHtml, setGenericHtml] = useState<string>("");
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

  // Hydrate saved runs & brand-relevant default prompt when brand switches or is recreated
  useEffect(() => {
    const loaded = loadSavedComparisons(workspace.brand.slug, workspace.brand.id);
    setSavedRuns(loaded);
    setPrompt(presets[0].prompt);
    setArtifactType(presets[0].artifactType);
    if (loaded.length > 0) {
      const latest = loaded[0];
      setActiveRunId(latest.id);
      setGenericHtml(latest.genericHtml);
      setOnBrandHtml(latest.onBrandHtml);
      setGenericReport(latest.genericReport);
      setOnBrandReport(latest.onBrandReport);
    } else {
      setActiveRunId(null);
      setGenericHtml("");
      setGenericReport(null);
      setOnBrandReport(null);
      setOnBrandHtml("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace.brand.slug, workspace.brand.id]);

  const runVerifyRequest = async (
    content: string,
    label: string
  ): Promise<VerificationReport | null> => {
    const res = await fetch(`/api/brands/${workspace.brand.slug}/verify`, {
      method: "POST",
      headers: buildApiHeaders(),
      body: JSON.stringify({
        content,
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
    const trimmedPrompt = prompt.trim() || presets[0].prompt;
    setError(null);
    setGenerating(true);
    try {
      const [genBaseRes, genBrandRes] = await Promise.all([
        fetch(`/api/brands/${workspace.brand.slug}/generate`, {
          method: "POST",
          headers: buildApiHeaders(),
          body: JSON.stringify({
            artifactType,
            prompt: trimmedPrompt,
            contextSlug: activeContextSlug,
            mode: "generic_baseline",
          }),
        }),
        fetch(`/api/brands/${workspace.brand.slug}/generate`, {
          method: "POST",
          headers: buildApiHeaders(),
          body: JSON.stringify({
            artifactType,
            prompt: trimmedPrompt,
            contextSlug: activeContextSlug,
            mode: "on_brand",
          }),
        }),
      ]);

      const baseData = (await genBaseRes.json()) as { html?: string; error?: string };
      const brandData = (await genBrandRes.json()) as { html?: string; error?: string };
      if (!genBaseRes.ok || !baseData.html) {
        throw new Error(baseData.error || "Baseline generation failed.");
      }
      if (!genBrandRes.ok || !brandData.html) {
        throw new Error(brandData.error || "On-brand generation failed.");
      }

      setGenericHtml(baseData.html);
      setOnBrandHtml(brandData.html);

      // Automatically verify both side-by-side
      setVerifying(true);
      const [repGeneric, repBrand] = await Promise.all([
        runVerifyRequest(baseData.html, `${trimmedPrompt} (Without Designner)`),
        runVerifyRequest(brandData.html, `${trimmedPrompt} (Designner On-Brand)`),
      ]);
      setGenericReport(repGeneric);
      setOnBrandReport(repBrand);

      // Save this comparison snapshot so prior runs are preserved for evolution tracking
      setSavedRuns((prev) => {
        const nextNum =
          prev.length > 0 ? Math.max(...prev.map((r) => r.runNumber)) + 1 : 1;
        const snapshot: ComparisonRunSnapshot = {
          id: `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          runNumber: nextNum,
          createdAt: new Date().toISOString(),
          prompt: trimmedPrompt,
          artifactType,
          contextSlug: activeContextSlug,
          genericHtml: baseData.html!,
          onBrandHtml: brandData.html!,
          genericReport: repGeneric,
          onBrandReport: repBrand,
        };
        const updated = [snapshot, ...prev].slice(0, MAX_SAVED_COMPARISONS);
        setActiveRunId(snapshot.id);
        persistComparisons(workspace.brand.slug, workspace.brand.id, updated);
        return updated;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed.");
    } finally {
      setGenerating(false);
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

      const nextGenericHtml = targetSlot === "generic" ? data.html : genericHtml;
      const nextOnBrandHtml = targetSlot === "on_brand" ? data.html : onBrandHtml;
      const nextGenericReport =
        targetSlot === "generic" ? data.report : genericReport;
      const nextOnBrandReport =
        targetSlot === "on_brand" ? data.report : onBrandReport;

      setGenericHtml(nextGenericHtml);
      setOnBrandHtml(nextOnBrandHtml);
      setGenericReport(nextGenericReport);
      setOnBrandReport(nextOnBrandReport);

      // Save the auto-fixed iteration as a new snapshot so evolution before/after Auto-Fix is visible
      setSavedRuns((prev) => {
        const nextNum =
          prev.length > 0 ? Math.max(...prev.map((r) => r.runNumber)) + 1 : 1;
        const snapshot: ComparisonRunSnapshot = {
          id: `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          runNumber: nextNum,
          createdAt: new Date().toISOString(),
          prompt: prompt.trim() || presets[0].prompt,
          artifactType,
          contextSlug: activeContextSlug,
          genericHtml: nextGenericHtml,
          onBrandHtml: nextOnBrandHtml,
          genericReport: nextGenericReport,
          onBrandReport: nextOnBrandReport,
          autoFixed: true,
        };
        const updated = [snapshot, ...prev].slice(0, MAX_SAVED_COMPARISONS);
        setActiveRunId(snapshot.id);
        persistComparisons(workspace.brand.slug, workspace.brand.id, updated);
        return updated;
      });

      if (data.workspace) onWorkspaceUpdated(data.workspace);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auto-fix failed.");
    } finally {
      setAutoFixing(false);
    }
  };

  const handleLoadSavedRun = (run: ComparisonRunSnapshot) => {
    setActiveRunId(run.id);
    setPrompt(run.prompt);
    setArtifactType(run.artifactType);
    setGenericHtml(run.genericHtml);
    setOnBrandHtml(run.onBrandHtml);
    setGenericReport(run.genericReport);
    setOnBrandReport(run.onBrandReport);
  };

  const handleDeleteSavedRun = (id: string) => {
    setSavedRuns((prev) => {
      const updated = prev.filter((r) => r.id !== id);
      persistComparisons(workspace.brand.slug, workspace.brand.id, updated);
      return updated;
    });
  };

  const handleClearSavedRuns = () => {
    setSavedRuns([]);
    setActiveRunId(null);
    persistComparisons(workspace.brand.slug, workspace.brand.id, []);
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
    <div className="space-y-6">
      {/* Controls Bar */}
      <div className="rounded-xl border border-[#E6E6EA] bg-white p-5 shadow-xs">
        <div className="mb-4 border-b border-[#F0F0F3] pb-3">
          <span className="font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
            Before / After Contrast Lab &amp; Hybrid Multimodal Verifier
          </span>
          <h3 className="font-editorial text-2xl text-[#111113]">
            Compare Unguided AI vs. Designner Brand Context
          </h3>
        </div>

        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-[1fr_auto]">
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={`Describe any component or section to build for ${workspace.brand.name} (e.g. Pricing cards with billing toggle, Hero section, Login modal...)`}
              className="resize-none rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] px-3.5 py-2.5 text-xs leading-relaxed text-[#111113] focus:border-[#111113] focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              disabled={generating || verifying}
              onClick={() => void handleGenerateAndCompare()}
              className="flex self-start items-center justify-center gap-1.5 rounded-lg bg-[#5B52D6] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              {generating || verifying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>
                {generating
                  ? "Generating..."
                  : verifying
                    ? "Verifying..."
                    : "Run Before / After Test"}
              </span>
            </button>
          </div>

          {/* One-click Brand-Relevant Component Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 font-spec text-[10px] uppercase tracking-wider text-[#8E8E98]">
              Quick presets:
            </span>
            {presets.map((p) => {
              const isSelected = prompt.trim() === p.prompt.trim();
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setPrompt(p.prompt);
                    setArtifactType(p.artifactType);
                  }}
                  className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                    isSelected
                      ? "border-[#111113] bg-[#111113] text-white"
                      : "border-[#E6E6EA] bg-[#FAFAFA] text-[#5C5C66] hover:border-[#111113]/40 hover:text-[#111113]"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-[#5B52D6]/40 bg-[#5B52D6]/10 px-3 py-2 text-xs text-[#9E331D]">
            {error}
          </div>
        )}
      </div>

      {/* Full-Width Side-by-Side Comparison */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left: Unguided Baseline */}
        <div className="rounded-xl border border-[#E6E6EA] bg-white/90 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="rounded-md bg-[#F4F4F6] px-2 py-0.5 font-spec text-[10px] uppercase text-[#5C5C66]">
              Without Designner (Website Ref Only)
            </span>
            <span className="font-spec text-[10px] text-[#8E8E98]">
              No Brand OS tokens or guardrails
            </span>
          </div>

          {genericHtml ? (
            <iframe
              title="Generic Baseline Preview"
              sandbox="allow-same-origin"
              srcDoc={genericHtml}
              className="h-[540px] w-full rounded-lg border border-[#E6E6EA] bg-white"
            />
          ) : (
            <div className="flex h-[540px] flex-col items-center justify-center rounded-lg border border-dashed border-[#E6E6EA] bg-[#FAFAFA] p-6 text-center text-xs text-[#5C5C66]">
              Click <strong>Run Before / After Test</strong> above to compare
              unguided AI output (website reference only) against
              Designner-governed output side-by-side.
            </div>
          )}

          {renderScoreCard(
            "Without Designner",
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

          {onBrandHtml ? (
            <iframe
              title="Designner On-Brand Preview"
              sandbox="allow-same-origin"
              srcDoc={onBrandHtml}
              className="h-[540px] w-full rounded-lg border border-[#E6E6EA] bg-[#FAFAFA]"
            />
          ) : (
            <div className="flex h-[540px] flex-col items-center justify-center rounded-lg border border-dashed border-[#E6E6EA] bg-[#FAFAFA] p-6 text-center text-xs text-[#5C5C66]">
              Click <strong>Run Before / After Test</strong> above to generate
              and verify an on-brand preview for{" "}
              <strong>{workspace.brand.name}</strong>.
            </div>
          )}

          {renderScoreCard(
            "Designner Output",
            onBrandReport,
            onBrandHtml,
            "on_brand"
          )}
        </div>
      </div>

      {/* Saved Comparison Evolution History (persisted in memory + localStorage) */}
      {savedRuns.length > 0 && (
        <section className="rounded-xl border border-[#E6E6EA] bg-white p-5 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F0F3] pb-3">
            <div>
              <div className="font-spec text-[10px] uppercase tracking-wider text-[#5B52D6]">
                Saved Comparison Evolution ({savedRuns.length} run
                {savedRuns.length === 1 ? "" : "s"} saved)
              </div>
              <p className="mt-0.5 text-xs text-[#5C5C66]">
                Every Before / After render is kept here so you can compare
                visual progress across iterations.
              </p>
            </div>
            <button
              type="button"
              onClick={handleClearSavedRuns}
              className="inline-flex items-center gap-1 rounded-md border border-[#E6E6EA] bg-[#FAFAFA] px-2.5 py-1 text-[11px] text-[#5C5C66] hover:border-rose-300 hover:text-rose-700"
            >
              <Trash2 className="h-3 w-3" />
              <span>Clear History</span>
            </button>
          </div>

          <div className="space-y-3">
            {savedRuns.map((run) => {
              const isActive = run.id === activeRunId;
              const isExpanded = Boolean(expandedRunIds[run.id]);
              const baseScore = run.genericReport?.overallScore ?? null;
              const brandScore = run.onBrandReport?.overallScore ?? null;
              const delta =
                baseScore !== null && brandScore !== null
                  ? brandScore - baseScore
                  : null;

              return (
                <div
                  key={run.id}
                  className={`rounded-xl border transition ${
                    isActive
                      ? "border-[#111113] bg-[#FAFAFA]"
                      : "border-[#E6E6EA] bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#111113] px-2 py-0.5 font-spec text-[10px] font-bold text-white">
                          Run #{run.runNumber}
                        </span>
                        {isActive && (
                          <span className="rounded-md bg-[#5B52D6]/15 px-2 py-0.5 font-spec text-[10px] font-semibold text-[#5B52D6]">
                            Active
                          </span>
                        )}
                        {run.autoFixed && (
                          <span className="rounded-md bg-amber-100 px-2 py-0.5 font-spec text-[10px] font-semibold text-amber-800">
                            Auto-Fixed
                          </span>
                        )}
                        {baseScore !== null && brandScore !== null && (
                          <span className="font-spec text-[11px] font-semibold text-[#111113]">
                            {baseScore} →{" "}
                            <span className="text-[#15803D]">
                              {brandScore}/100
                            </span>{" "}
                            {delta !== null && (
                              <span
                                className={
                                  delta >= 0
                                    ? "text-[#15803D]"
                                    : "text-rose-700"
                                }
                              >
                                ({delta >= 0 ? `+${delta}` : delta})
                              </span>
                            )}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 font-spec text-[10px] text-[#8E8E98]">
                          <Clock className="h-3 w-3" />
                          {new Date(run.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs font-medium text-[#111113]">
                        {run.prompt}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleLoadSavedRun(run)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E6E6EA] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#111113] hover:border-[#111113]"
                      >
                        <Eye className="h-3 w-3" />
                        <span>Load Top</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedRunIds((prev) => ({
                            ...prev,
                            [run.id]: !prev[run.id],
                          }))
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#E6E6EA] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#5C5C66] hover:text-[#111113]"
                      >
                        <span>{isExpanded ? "Hide Preview" : "Compare Inline"}</span>
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete Run #${run.runNumber}`}
                        onClick={() => handleDeleteSavedRun(run.id)}
                        className="rounded-md p-1.5 text-[#8E8E98] hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="grid gap-4 border-t border-[#E6E6EA] p-4 lg:grid-cols-2">
                      <div>
                        <div className="mb-1.5 flex items-center justify-between font-spec text-[10px] uppercase text-[#5C5C66]">
                          <span>Without Designner</span>
                          <strong>
                            {baseScore !== null ? `${baseScore}/100` : "—"}
                          </strong>
                        </div>
                        <iframe
                          title={`Run ${run.runNumber} Without Designner`}
                          sandbox="allow-same-origin"
                          srcDoc={run.genericHtml}
                          className="h-[360px] w-full rounded-lg border border-[#E6E6EA] bg-white"
                        />
                      </div>
                      <div>
                        <div className="mb-1.5 flex items-center justify-between font-spec text-[10px] uppercase text-[#15803D]">
                          <span>With Designner</span>
                          <strong>
                            {brandScore !== null ? `${brandScore}/100` : "—"}
                          </strong>
                        </div>
                        <iframe
                          title={`Run ${run.runNumber} With Designner`}
                          sandbox="allow-same-origin"
                          srcDoc={run.onBrandHtml}
                          className="h-[360px] w-full rounded-lg border border-[#111113]/25 bg-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
