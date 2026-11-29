"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Loader2,
  Play,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import type {
  AssetKind,
  ArtifactType,
  FullBrandWorkspace,
  TasteSummary,
} from "@/lib/types";
import { resolveEffectiveBrand } from "@/lib/context-compiler";
import { BlueprintCompletenessPanel } from "./BlueprintCompletenessPanel";

interface BrandBookTabProps {
  workspace: FullBrandWorkspace;
  activeContextSlug: string | null;
  activeSectionId?: string | null;
  saving: boolean;
  onPatchBrand: (body: Record<string, unknown>) => Promise<void>;
  onWorkspaceUpdated?: (ws: FullBrandWorkspace) => void;
}

export function BrandBookTab({
  workspace,
  activeContextSlug,
  activeSectionId,
  saving,
  onPatchBrand,
  onWorkspaceUpdated,
}: BrandBookTabProps) {
  const resolved = resolveEffectiveBrand(workspace, activeContextSlug);
  const [taste, setTaste] = useState<TasteSummary>(workspace.brand.tasteSummary);
  const [dirty, setDirty] = useState(false);
  const [newBannedWord, setNewBannedWord] = useState("");
  const [newKeyword, setNewKeyword] = useState("");
  const [motionToggle, setMotionToggle] = useState(false);

  // Add SVG Asset form state
  const [showAddAsset, setShowAddAsset] = useState(false);
  const [assetTitle, setAssetTitle] = useState("");
  const [assetKind, setAssetKind] = useState<AssetKind>("logo_mark");
  const [assetSvg, setAssetSvg] = useState("");
  const [assetGuidance, setAssetGuidance] = useState("");
  const [assetDoNot, setAssetDoNot] = useState("");

  // Espresso SVG Generator state
  const [showSvgGen, setShowSvgGen] = useState(false);
  const [svgPrompt, setSvgPrompt] = useState(
    `Minimal geometric icon for ${workspace.brand.name}`
  );
  const [generatingSvg, setGeneratingSvg] = useState(false);
  const [generatedSvg, setGeneratedSvg] = useState("");
  const [svgGenError, setSvgGenError] = useState<string | null>(null);
  const [copiedSvg, setCopiedSvg] = useState(false);

  const handleGenerateBrandSvg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!svgPrompt.trim()) return;
    setGeneratingSvg(true);
    setSvgGenError(null);
    try {
      const res = await fetch(`/api/brands/${workspace.brand.slug}/svg`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: svgPrompt.trim(),
          contextSlug: activeContextSlug,
        }),
      });
      const data = (await res.json()) as { svg?: string; error?: string };
      if (!res.ok || !data.svg) {
        setSvgGenError(data.error || "Failed to generate SVG.");
        return;
      }
      setGeneratedSvg(data.svg);
    } catch {
      setSvgGenError("Network error while calling SVG generator.");
    } finally {
      setGeneratingSvg(false);
    }
  };

  const handleSaveGeneratedSvg = async () => {
    if (!generatedSvg) return;
    await onPatchBrand({
      action: "upsert_asset",
      asset: {
        kind: "logo_mark" as AssetKind,
        title: svgPrompt.trim().slice(0, 60) || `${workspace.brand.name} Generated SVG`,
        mimeType: "image/svg+xml",
        content: generatedSvg,
        usageGuidance: `Generated on-brand SVG via Espresso for: ${svgPrompt.trim()}`,
        doNotRules: "Preserve brand palette and aspect ratio.",
      },
    });
    setGeneratedSvg("");
    setShowSvgGen(false);
  };

  // Add Exemplar form state
  const [showAddExemplar, setShowAddExemplar] = useState(false);
  const [exTitle, setExTitle] = useState("");
  const [exType, setExType] = useState<ArtifactType>("landing_page");
  const [exVerdict, setExVerdict] = useState<"exemplary" | "anti_pattern">(
    "exemplary"
  );
  const [exContent, setExContent] = useState("");
  const [exNote, setExNote] = useState("");

  useEffect(() => {
    setTaste(workspace.brand.tasteSummary);
    setDirty(false);
  }, [workspace.brand.tasteSummary, workspace.brand.updatedAt]);

  useEffect(() => {
    if (!activeSectionId) return;
    const el = document.getElementById(`brand-section-${activeSectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [activeSectionId]);

  const updateTaste = (patch: Partial<TasteSummary>) => {
    setTaste((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  };

  const handleSaveTaste = async () => {
    await onPatchBrand({
      action: "update_brand",
      tasteSummary: taste,
    });
    setDirty(false);
  };

  const handleAddBanned = (e: React.FormEvent) => {
    e.preventDefault();
    const w = newBannedWord.trim().toLowerCase();
    if (!w || taste.bannedWords.includes(w)) return;
    const next = { ...taste, bannedWords: [...taste.bannedWords, w] };
    setTaste(next);
    setNewBannedWord("");
    void onPatchBrand({ action: "update_brand", tasteSummary: next });
  };

  const handleRemoveBanned = (word: string) => {
    const next = {
      ...taste,
      bannedWords: taste.bannedWords.filter((b) => b !== word),
    };
    setTaste(next);
    void onPatchBrand({ action: "update_brand", tasteSummary: next });
  };

  const handleAddKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    const kw = newKeyword.trim().toLowerCase();
    if (!kw || taste.keywords.includes(kw)) return;
    const next = { ...taste, keywords: [...taste.keywords, kw] };
    setTaste(next);
    setNewKeyword("");
    void onPatchBrand({ action: "update_brand", tasteSummary: next });
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetSvg.trim()) return;
    await onPatchBrand({
      action: "upsert_asset",
      asset: {
        title: assetTitle.trim() || "Brand Mark",
        kind: assetKind,
        mimeType: "image/svg+xml",
        content: assetSvg.trim(),
        usageGuidance:
          assetGuidance.trim() || "Maintain clear space and aspect ratio.",
        doNotRules: assetDoNot.trim() || "Do not distort or recolor.",
      },
    });
    setAssetTitle("");
    setAssetSvg("");
    setAssetGuidance("");
    setAssetDoNot("");
    setShowAddAsset(false);
  };

  const handleCreateExemplar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exContent.trim()) return;
    await onPatchBrand({
      action: "upsert_exemplar",
      exemplar: {
        title: exTitle.trim() || "Reference Artifact",
        artifactType: exType,
        verdict: exVerdict,
        content: exContent.trim(),
        annotations: exNote.trim()
          ? [{ label: "Curator Note", rationale: exNote.trim() }]
          : [],
      },
    });
    setExTitle("");
    setExContent("");
    setExNote("");
    setShowAddExemplar(false);
  };

  const typeRules = resolved.rules.filter((r) => r.category === "typography");
  const colorRules = resolved.rules.filter((r) => r.category === "color");
  const motionRules = resolved.rules.filter((r) => r.category === "motion");
  const imageryRules = resolved.rules.filter((r) => r.category === "imagery");

  return (
    <div className="space-y-8">
      {/* Save Bar when Taste DNA has unsaved slider/text edits */}
      {dirty && (
        <div className="sticky top-16 z-20 flex items-center justify-between rounded-xl border border-[#111113] bg-[#111113] px-4 py-2.5 text-xs text-white shadow-lg">
          <span className="font-spec">
            Unsaved edits to Point of View, Tensions, or Proportions
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveTaste()}
            className="flex items-center gap-1.5 rounded-lg bg-[#5B52D6] px-3.5 py-1.5 font-medium text-white"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? "Saving..." : "Save Living Guidelines"}</span>
          </button>
        </div>
      )}

      {/* Active Sub-Context Notice */}
      {resolved.activeContext && (
        <div className="rounded-xl border border-[#15803D]/40 bg-[#15803D]/10 px-4 py-3 text-xs text-[#111113]">
          <strong className="font-spec uppercase text-[#15803D]">
            Active Context Override ({resolved.activeContext.name}):
          </strong>{" "}
          {resolved.activeContext.description} — Effective philosophy:{" "}
          <em>“{resolved.effectivePhilosophy}”</em>
        </div>
      )}

      {/* Blueprint Completeness & Multi-Input Enrichment */}
      <BlueprintCompletenessPanel
        workspace={workspace}
        onWorkspaceUpdated={onWorkspaceUpdated}
      />

      {/* 01. Point of View & Tension Sliders */}
      <section
        id="brand-section-point-of-view"
        className="grid scroll-mt-6 gap-6 lg:grid-cols-[1.15fr_0.85fr]"
      >
        <div className="rounded-xl border border-[#E6E6EA] bg-white/85 p-6">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
              01 // Point of View &amp; Brand Philosophy
            </span>
            <span className="font-spec text-[10px] text-[#5C5C66]">
              Editable live
            </span>
          </div>
          <textarea
            rows={3}
            value={taste.philosophy}
            onChange={(e) => updateTaste({ philosophy: e.target.value })}
            className="w-full rounded-lg border border-[#E6E6EA] bg-[#FAFAFA]/70 p-3 font-editorial text-lg leading-snug text-[#111113] focus:border-[#111113] focus:outline-none"
          />

          <div className="mt-4">
            <label className="mb-1 block font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
              Target Audience
            </label>
            <input
              type="text"
              value={taste.audience}
              onChange={(e) => updateTaste({ audience: e.target.value })}
              className="w-full rounded-lg border border-[#E6E6EA] bg-[#FAFAFA]/70 px-3 py-2 text-xs text-[#111113] focus:border-[#111113] focus:outline-none"
            />
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 font-spec text-[10px] uppercase tracking-wider text-[#15803D]">
                Always Feel Like
              </div>
              <div className="flex flex-wrap gap-1.5">
                {taste.keywords.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 rounded-md border border-[#15803D]/30 bg-[#15803D]/10 px-2 py-0.5 font-spec text-[11px] text-[#15803D]"
                  >
                    {kw}
                    <button
                      type="button"
                      onClick={() => {
                        const next = {
                          ...taste,
                          keywords: taste.keywords.filter((x) => x !== kw),
                        };
                        setTaste(next);
                        void onPatchBrand({
                          action: "update_brand",
                          tasteSummary: next,
                        });
                      }}
                      className="opacity-60 hover:opacity-100"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
              </div>
              <form onSubmit={handleAddKeyword} className="mt-2 flex gap-1.5">
                <input
                  type="text"
                  value={newKeyword}
                  onChange={(e) => setNewKeyword(e.target.value)}
                  placeholder="+ add trait"
                  className="w-full rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] px-2 py-1 font-spec text-[11px]"
                />
                <button
                  type="submit"
                  className="rounded-lg border border-[#E6E6EA] bg-white px-2 py-1 font-spec text-[10px]"
                >
                  Add
                </button>
              </form>
            </div>

            <div>
              <div className="mb-1.5 font-spec text-[10px] uppercase tracking-wider text-[#5B52D6]">
                Anti-Keywords (Never Feel Like)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {taste.antiKeywords.map((ak) => (
                  <span
                    key={ak}
                    className="rounded-md border border-[#5B52D6]/30 bg-[#5B52D6]/10 px-2 py-0.5 font-spec text-[11px] text-[#5B52D6]"
                  >
                    ¬ {ak}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Aesthetic Tension Spectrums */}
        <div className="rounded-xl border border-[#E6E6EA] bg-white/85 p-6">
          <div className="mb-4 font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
            02 // Creative Tension Calibration
          </div>
          <div className="space-y-5">
            {taste.tensions.map((t, idx) => (
              <div key={`${t.left}-${idx}`}>
                <div className="mb-1 flex items-center justify-between font-spec text-[11px]">
                  <span className="font-medium text-[#111113]">{t.left}</span>
                  <span className="text-[10px] text-[#5C5C66]">
                    {t.position}/100
                  </span>
                  <span className="font-medium text-[#111113]">{t.right}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={t.position}
                  onChange={(e) => {
                    const nextTensions = [...taste.tensions];
                    nextTensions[idx] = {
                      ...t,
                      position: Number(e.target.value),
                    };
                    updateTaste({ tensions: nextTensions });
                  }}
                  className="w-full accent-[#5B52D6]"
                />
                <p className="mt-1 text-[11px] text-[#5C5C66]">{t.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 03. Color Proportions & Semantic Palette */}
      <section
        id="brand-section-color-proportions"
        className="scroll-mt-6 rounded-xl border border-[#E6E6EA] bg-white/85 p-6"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
              03 // Color Architecture &amp; Surface Proportions
            </span>
            <p className="mt-0.5 text-xs text-[#5C5C66]">
              Agents receive explicit surface-area budgets so accent colors never
              flood calm backgrounds.
            </p>
          </div>
        </div>

        {/* Visual Proportion Bar */}
        <div className="flex h-12 w-full overflow-hidden rounded-lg border border-[#111113]/25">
          {taste.colorProportions.map((cp, idx) => (
            <div
              key={`${cp.role}-${idx}`}
              style={{
                width: `${Math.max(cp.percentage, 5)}%`,
                backgroundColor: cp.hex,
              }}
              className="flex items-end p-2 transition-all duration-300"
              title={`${cp.name} (${cp.hex}) — ${cp.percentage}%`}
            >
              {cp.percentage >= 14 && (
                <span className="rounded-md bg-black/55 px-1.5 py-0.5 font-spec text-[10px] text-white">
                  {cp.percentage}% {cp.name}
                </span>
              )}
            </div>
          ))}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {colorRules.map((rule) => {
            const hex = String(rule.value.hex || "#141413");
            return (
              <div
                key={rule.id}
                className="flex flex-col justify-between rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-6 w-6 rounded-lg border border-black/20"
                        style={{ backgroundColor: hex }}
                      />
                      <div>
                        <div className="text-xs font-semibold text-[#111113]">
                          {rule.name}
                        </div>
                        <div className="font-spec text-[10px] text-[#5C5C66]">
                          {hex}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-spec text-[9px] uppercase ${
                        rule.strictness === "locked"
                          ? "bg-[#111113] text-white"
                          : "bg-[#DDD6C9] text-[#111113]"
                      }`}
                    >
                      {rule.strictness}
                    </span>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-[#5C5C66]">
                    {rule.guidance}
                  </p>
                </div>
                {rule.antiPattern && (
                  <div className="mt-2.5 border-t border-[#E6E6EA] pt-2 text-[11px] text-[#9E331D]">
                    <strong>Avoid:</strong> {rule.antiPattern}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 04. Typography Specimen & 05. Motion Physics */}
      <section
        id="brand-section-typography-motion"
        className="grid scroll-mt-6 gap-6 lg:grid-cols-[1.2fr_0.8fr]"
      >
        {/* Typography */}
        <div className="rounded-xl border border-[#E6E6EA] bg-white/85 p-6">
          <div className="mb-4 font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
            04 // Typographic Hierarchy &amp; Cadence
          </div>
          <div className="space-y-4">
            {typeRules.map((tr) => {
              const family = String(tr.value.fontFamily || "Plus Jakarta Sans");
              const role = String(tr.value.role || "display");
              const sample = String(
                tr.value.sampleText ||
                  `${workspace.brand.name} — unmistakable clarity.`
              );
              return (
                <div
                  key={tr.id}
                  className="rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] p-4"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-spec text-[10px] text-[#5C5C66]">
                    <span className="uppercase text-[#111113]">
                      {tr.name} · <strong>{family}</strong>
                    </span>
                    <span>
                      {String(tr.value.scaleRem || "1rem")} / leading{" "}
                      {String(tr.value.lineHeight || "1.4")} / tracking{" "}
                      {String(tr.value.letterSpacing || "0")}
                    </span>
                  </div>
                  <div
                    style={{
                      fontFamily:
                        role === "display"
                          ? `'${family}', var(--font-serif), serif`
                          : role === "mono"
                            ? `'${family}', var(--font-mono), monospace`
                            : `'${family}', var(--font-sans), sans-serif`,
                      letterSpacing: String(tr.value.letterSpacing || "normal"),
                      lineHeight: String(tr.value.lineHeight || "1.3"),
                    }}
                    className={
                      role === "display"
                        ? "text-2xl text-[#111113] sm:text-3xl"
                        : role === "mono"
                          ? "text-xs uppercase text-[#111113]"
                          : "text-sm text-[#111113]"
                    }
                  >
                    {sample}
                  </div>
                  <p className="mt-2 text-xs text-[#5C5C66]">{tr.guidance}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Motion & Art Direction */}
        <div className="space-y-6">
          <div className="rounded-xl border border-[#E6E6EA] bg-white/85 p-6">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
                05 // Motion Physics Simulator
              </span>
              <button
                type="button"
                onClick={() => setMotionToggle((v) => !v)}
                className="flex items-center gap-1 rounded-lg border border-[#111113] bg-[#111113] px-2.5 py-1 font-spec text-[10px] text-white"
              >
                <Play className="h-3 w-3" /> Trigger Curve
              </button>
            </div>
            {motionRules.map((mr) => {
              const bezier = String(
                mr.value.cubicBezier || "cubic-bezier(0.22, 1, 0.36, 1)"
              );
              const duration = Number(mr.value.durationMs || 280);
              return (
                <div key={mr.id} className="space-y-3">
                  <div className="font-spec text-xs text-[#111113]">
                    {mr.name}: <code>{bezier}</code> ({duration}ms)
                  </div>
                  <div className="bg-drafting-grid relative h-14 overflow-hidden rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] p-2">
                    <div
                      style={{
                        transform: motionToggle
                          ? "translateX(calc(100% + 140px))"
                          : "translateX(0px)",
                        transition: `transform ${duration}ms ${bezier}`,
                      }}
                      className="flex h-9 w-28 items-center justify-center rounded-lg bg-[#5B52D6] font-spec text-[10px] font-medium text-white"
                    >
                      {duration}ms
                    </div>
                  </div>
                  <p className="text-xs text-[#5C5C66]">{mr.guidance}</p>
                  {mr.antiPattern && (
                    <p className="text-[11px] text-[#9E331D]">
                      <strong>Avoid:</strong> {mr.antiPattern}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {imageryRules[0] && (
            <div className="rounded-xl border border-[#E6E6EA] bg-white/85 p-6">
              <div className="mb-2 font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
                06 // Imagery &amp; Material Direction
              </div>
              <div className="text-sm font-semibold text-[#111113]">
                {imageryRules[0].name}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5C5C66]">
                {imageryRules[0].guidance}
              </p>
              <p className="mt-2 text-[11px] text-[#9E331D]">
                <strong>Avoid:</strong> {imageryRules[0].antiPattern}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* 07. Tone of Voice & Banned AI Cliché Lexicon */}
      <section
        id="brand-section-tone-of-voice"
        className="scroll-mt-6 rounded-xl border border-[#E6E6EA] bg-white/85 p-6"
      >
        <div className="mb-4 font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
          07 // Tone of Voice &amp; Banned AI Cliché Filter
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <div>
            <h4 className="mb-2 font-spec text-[11px] font-semibold uppercase text-[#15803D]">
              Voice Do
            </h4>
            <ul className="space-y-2 text-xs text-[#111113]">
              {resolved.effectiveTaste.voiceDo.map((item, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] p-2.5"
                >
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="mb-2 font-spec text-[11px] font-semibold uppercase text-[#5B52D6]">
              Voice Don&apos;t
            </h4>
            <ul className="space-y-2 text-xs text-[#111113]">
              {resolved.effectiveTaste.voiceDont.map((item, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] p-2.5"
                >
                  <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5B52D6]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="mb-2 font-spec text-[11px] font-semibold uppercase text-[#111113]">
              Hard-Blocked Words (Deterministic Verifier)
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {taste.bannedWords.map((bw) => (
                <span
                  key={bw}
                  className="inline-flex items-center gap-1 rounded-md border border-[#111113]/25 bg-[#F4F4F6] px-2 py-1 font-spec text-[11px] text-[#111113]"
                >
                  <span className="line-through decoration-[#C84B31]">
                    {bw}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveBanned(bw)}
                    className="text-[#5C5C66] hover:text-[#5B52D6]"
                    title="Remove word"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <form onSubmit={handleAddBanned} className="mt-3 flex gap-1.5">
              <input
                type="text"
                value={newBannedWord}
                onChange={(e) => setNewBannedWord(e.target.value)}
                placeholder="Add banned cliché (e.g. synergy)"
                className="w-full rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] px-2.5 py-1.5 font-spec text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#111113] px-3 py-1.5 font-spec text-[11px] text-white"
              >
                Ban
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* 08. Logos & Brand Assets */}
      <section
        id="brand-section-logos-assets"
        className="scroll-mt-6 rounded-xl border border-[#E6E6EA] bg-white/85 p-6"
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <span className="font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
              08 // Official Logos, Marks &amp; Usage Guardrails
            </span>
            <p className="mt-0.5 text-xs text-[#5C5C66]">
              Served directly to coding &amp; design agents via{" "}
              <code className="font-spec">search_brand_assets</code>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowSvgGen((v) => !v);
                setShowAddAsset(false);
              }}
              className="flex items-center gap-1.5 rounded-lg bg-[#5B52D6] px-3 py-1.5 font-spec text-[11px] font-medium text-white hover:opacity-90"
            >
              <Sparkles className="h-3.5 w-3.5" /> Generate Brand SVG
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddAsset((v) => !v);
                setShowSvgGen(false);
              }}
              className="flex items-center gap-1.5 rounded-lg border border-[#111113] px-3 py-1.5 font-spec text-[11px] hover:bg-[#111113] hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add SVG Mark
            </button>
          </div>
        </div>

        {showSvgGen && (
          <div className="mb-5 space-y-3 rounded-lg border border-[#5B52D6]/40 bg-[#FAFAFA] p-4">
            <div className="flex items-center justify-between">
              <span className="font-spec text-[10px] font-semibold uppercase tracking-wider text-[#5B52D6]">
                Espresso On-Brand SVG Generator (uses {workspace.brand.name} palette &amp; style)
              </span>
              <button
                type="button"
                onClick={() => setShowSvgGen(false)}
                className="text-[#8E8E98] hover:text-[#111113]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleGenerateBrandSvg(e)}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="text"
                required
                value={svgPrompt}
                onChange={(e) => setSvgPrompt(e.target.value)}
                placeholder="Describe any icon, mark, or illustration (e.g. connected workflow nodes)"
                className="flex-1 rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs text-[#111113] focus:border-[#111113] focus:outline-none"
              />
              <button
                type="submit"
                disabled={generatingSvg || !svgPrompt.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#111113] px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-60"
              >
                {generatingSvg ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>{generatingSvg ? "Generating..." : "Generate SVG"}</span>
              </button>
            </form>

            {svgGenError && (
              <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {svgGenError}
              </div>
            )}

            {generatedSvg && (
              <div className="space-y-3 rounded-lg border border-[#E6E6EA] bg-white p-4">
                <div
                  className="flex min-h-[160px] items-center justify-center rounded-md border border-[#F0F0F3] p-4 [&_svg]:max-h-[140px] [&_svg]:max-w-full"
                  style={{
                    backgroundImage:
                      "radial-gradient(#E6E6EA 1px, transparent 1px)",
                    backgroundSize: "12px 12px",
                  }}
                  dangerouslySetInnerHTML={{ __html: generatedSvg }}
                />
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(generatedSvg);
                      setCopiedSvg(true);
                      setTimeout(() => setCopiedSvg(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E6E6EA] bg-white px-3 py-1.5 text-xs text-[#111113] hover:border-[#111113]"
                  >
                    {copiedSvg ? (
                      <Check className="h-3.5 w-3.5 text-[#15803D]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedSvg ? "Copied!" : "Copy SVG"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveGeneratedSvg()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#5B52D6] px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save to Brand Assets</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {showAddAsset && (
          <form
            onSubmit={handleCreateAsset}
            className="mb-5 space-y-3 rounded-lg border border-[#111113] bg-[#FAFAFA] p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                value={assetTitle}
                onChange={(e) => setAssetTitle(e.target.value)}
                placeholder="Asset title (e.g. Monochrome Wordmark)"
                className="rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs"
              />
              <select
                value={assetKind}
                onChange={(e) => setAssetKind(e.target.value as AssetKind)}
                className="rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs"
              >
                <option value="logo_primary">Primary Logo Lockup</option>
                <option value="logo_mark">Icon / Emblem Mark</option>
                <option value="logo_mono">Monochrome Variant</option>
              </select>
            </div>
            <textarea
              rows={3}
              required
              value={assetSvg}
              onChange={(e) => setAssetSvg(e.target.value)}
              placeholder="<svg xmlns='http://www.w3.org/2000/svg' viewBox='...'>...</svg>"
              className="w-full rounded-lg border border-[#E6E6EA] bg-white p-2.5 font-spec text-xs"
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={assetGuidance}
                onChange={(e) => setAssetGuidance(e.target.value)}
                placeholder="Usage guidance (clear space, backgrounds)"
                className="rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={assetDoNot}
                onChange={(e) => setAssetDoNot(e.target.value)}
                placeholder="Do-not rules (never skew, recolor, etc.)"
                className="rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddAsset(false)}
                className="px-3 py-1.5 text-xs text-[#5C5C66]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#111113] px-3.5 py-1.5 text-xs font-medium text-white"
              >
                Save Asset
              </button>
            </div>
          </form>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {workspace.assets.map((asset) => (
            <div
              key={asset.id}
              className="rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] p-4"
            >
              <div className="mb-2.5 flex items-center justify-between">
                <div>
                  <span className="font-spec text-[10px] uppercase text-[#5C5C66]">
                    {asset.kind.replace("_", " ")}
                  </span>
                  <h4 className="text-sm font-semibold text-[#111113]">
                    {asset.title}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void onPatchBrand({
                      action: "delete_asset",
                      assetId: asset.id,
                    })
                  }
                  className="text-[#5C5C66] hover:text-[#5B52D6]"
                  title="Delete asset"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <div
                className="checkerboard-surface flex min-h-[88px] items-center justify-center rounded-lg border border-[#E6E6EA] p-4 [&_svg]:max-h-12 [&_svg]:w-auto"
                dangerouslySetInnerHTML={{ __html: asset.content }}
              />
              <p className="mt-2.5 text-xs text-[#5C5C66]">
                <strong>Use:</strong> {asset.usageGuidance}
              </p>
              {asset.doNotRules && (
                <p className="mt-1 text-[11px] text-[#9E331D]">
                  <strong>Never:</strong> {asset.doNotRules}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 09. Golden Exemplars & Anti-Patterns */}
      <section
        id="brand-section-exemplars"
        className="scroll-mt-6 rounded-xl border border-[#E6E6EA] bg-white/85 p-6"
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <span className="font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
              09 // Annotated Exemplary Work &amp; Anti-Patterns
            </span>
            <p className="mt-0.5 text-xs text-[#5C5C66]">
              Concrete golden references calibrate agent judgment far better than
              abstract adjectives alone.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddExemplar((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg border border-[#111113] px-3 py-1.5 font-spec text-[11px] hover:bg-[#111113] hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Add Exemplar
          </button>
        </div>

        {showAddExemplar && (
          <form
            onSubmit={handleCreateExemplar}
            className="mb-5 space-y-3 rounded-lg border border-[#111113] bg-[#FAFAFA] p-4"
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                value={exTitle}
                onChange={(e) => setExTitle(e.target.value)}
                placeholder="Exemplar title"
                className="rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs"
              />
              <select
                value={exType}
                onChange={(e) => setExType(e.target.value as ArtifactType)}
                className="rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs"
              >
                <option value="landing_page">Landing Page</option>
                <option value="social_card">Social Card</option>
                <option value="email">Email</option>
                <option value="copy">Copy</option>
                <option value="product_ui">Product UI</option>
              </select>
              <select
                value={exVerdict}
                onChange={(e) =>
                  setExVerdict(e.target.value as "exemplary" | "anti_pattern")
                }
                className="rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs"
              >
                <option value="exemplary">Golden Exemplar (Follow)</option>
                <option value="anti_pattern">Anti-Pattern (Avoid)</option>
              </select>
            </div>
            <textarea
              rows={4}
              required
              value={exContent}
              onChange={(e) => setExContent(e.target.value)}
              placeholder="Paste HTML snippet or exemplary copy..."
              className="w-full rounded-lg border border-[#E6E6EA] bg-white p-2.5 font-spec text-xs"
            />
            <input
              type="text"
              value={exNote}
              onChange={(e) => setExNote(e.target.value)}
              placeholder="Why does this work (or fail)? Annotation for agents..."
              className="w-full rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddExemplar(false)}
                className="px-3 py-1.5 text-xs text-[#5C5C66]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#111113] px-3.5 py-1.5 text-xs font-medium text-white"
              >
                Save Reference
              </button>
            </div>
          </form>
        )}

        <div className="grid gap-5 lg:grid-cols-2">
          {workspace.exemplars.map((ex) => {
            const isGood = ex.verdict === "exemplary";
            const looksLikeHtml = /<[a-z][\s\S]*>/i.test(ex.content);
            const isWideLayout =
              ex.artifactType === "landing_page" ||
              ex.artifactType === "product_ui" ||
              Boolean(ex.previewDataUrl);
            return (
              <div
                key={ex.id}
                className={`flex flex-col justify-between rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] p-4 ${
                  isWideLayout ? "lg:col-span-2" : ""
                }`}
              >
                <div>
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-spec text-[10px] uppercase ${
                          isGood
                            ? "bg-[#15803D]/15 text-[#15803D]"
                            : "bg-[#5B52D6]/15 text-[#5B52D6]"
                        }`}
                      >
                        {isGood ? (
                          <Sparkles className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {isGood ? "Golden Exemplar" : "Anti-Pattern"}
                      </span>
                      <span className="font-spec text-[10px] uppercase text-[#5C5C66]">
                        {ex.artifactType.replace("_", " ")}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void onPatchBrand({
                          action: "delete_exemplar",
                          exemplarId: ex.id,
                        })
                      }
                      className="text-[#5C5C66] hover:text-[#5B52D6]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <h4 className="mb-2 text-sm font-semibold text-[#111113]">
                    {ex.title}
                  </h4>

                  {ex.previewDataUrl ? (
                    <div className="space-y-3">
                      <div className="overflow-hidden rounded-lg border border-[#E6E6EA] bg-white">
                        <div className="border-b border-[#F0F0F3] bg-[#FAFAFA] px-3 py-1.5 font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
                          Live Captured Website Reference (1440×900)
                        </div>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={ex.previewDataUrl}
                          alt={ex.title}
                          className="max-h-[480px] w-full object-cover object-top"
                        />
                      </div>
                      {looksLikeHtml && (
                        <details className="rounded-lg border border-[#E6E6EA] bg-white">
                          <summary className="cursor-pointer px-3 py-2 font-spec text-[10px] uppercase tracking-wider text-[#5C5C66] hover:text-[#111113]">
                            View Synthesized HTML Specimen
                          </summary>
                          <div
                            className="overflow-x-auto border-t border-[#F0F0F3] text-xs"
                            dangerouslySetInnerHTML={{ __html: ex.content }}
                          />
                        </details>
                      )}
                    </div>
                  ) : looksLikeHtml ? (
                    <div
                      className="overflow-x-auto rounded-lg border border-[#E6E6EA] bg-white text-xs"
                      dangerouslySetInnerHTML={{ __html: ex.content }}
                    />
                  ) : (
                    <blockquote className="rounded-lg border border-[#E6E6EA] bg-white p-3.5 text-xs italic text-[#111113]">
                      “{ex.content}”
                    </blockquote>
                  )}
                </div>

                {ex.annotations.length > 0 && (
                  <div className="mt-3 space-y-1.5 border-t border-[#E6E6EA] pt-2.5">
                    {ex.annotations.map((ann, idx) => (
                      <div key={idx} className="text-[11px] text-[#5C5C66]">
                        <strong className="text-[#111113]">{ann.label}:</strong>{" "}
                        {ann.rationale}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 10. Ingestion Signal vs Noise Provenance */}
      {workspace.ingestionCandidates.length > 0 && (
        <section
          id="brand-section-provenance"
          className="scroll-mt-6 rounded-xl border border-[#E6E6EA] bg-white/85 p-6"
        >
          <div className="mb-3 flex items-center gap-2">
            <Eye className="h-4 w-4 text-[#5C5C66]" />
            <span className="font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
              10 // Ingestion Provenance (Observed vs. Inferred vs. Filtered Noise)
            </span>
          </div>
          <div className="grid gap-2.5 md:grid-cols-2">
            {workspace.ingestionCandidates.map((cand) => (
              <div
                key={cand.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] p-3"
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-spec text-[9px] uppercase ${
                        cand.bucket === "observed"
                          ? "bg-[#15803D]/15 text-[#15803D]"
                          : cand.bucket === "inferred"
                            ? "bg-[#B45309]/15 text-[#B45309]"
                            : "bg-[#5B52D6]/15 text-[#5B52D6]"
                      }`}
                    >
                      {cand.bucket.replace("_", " ")}
                    </span>
                    <span className="text-xs font-medium text-[#111113]">
                      {cand.title}
                    </span>
                  </div>
                  <div className="mt-0.5 font-spec text-[10px] text-[#5C5C66]">
                    {cand.rawValue}
                  </div>
                  <div className="mt-1 text-[11px] text-[#5C5C66]">
                    {cand.reason}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void onPatchBrand({
                      action: "update_candidate",
                      candidateId: cand.id,
                      status:
                        cand.status === "accepted" ? "rejected" : "accepted",
                    })
                  }
                  className="shrink-0 font-spec text-[10px] text-[#5C5C66] hover:text-[#111113]"
                >
                  {cand.status === "accepted" ? (
                    <span className="inline-flex items-center gap-1 text-[#15803D]">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Active
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[#5C5C66]">
                      <XCircle className="h-3.5 w-3.5" /> Filtered
                    </span>
                  )}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
