"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  ShieldCheck,
  Sparkles,
  Tag,
} from "lucide-react";
import type { FullBrandWorkspace, VerificationReport } from "@/lib/types";
import { resolveEffectiveBrand } from "@/lib/context-compiler";
import { buildApiHeaders } from "../GeminiKeyStore";

interface BrandPortalViewProps {
  workspace: FullBrandWorkspace;
}

export function BrandPortalView({ workspace }: BrandPortalViewProps) {
  const [activeContextSlug, setActiveContextSlug] = useState<string | null>(
    null
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Standalone Copy & Voice Linter state
  const [copyDraft, setCopyDraft] = useState("");
  const [verifyingCopy, setVerifyingCopy] = useState(false);
  const [copyReport, setCopyReport] = useState<VerificationReport | null>(null);

  const resolved = useMemo(
    () => resolveEffectiveBrand(workspace, activeContextSlug),
    [workspace, activeContextSlug]
  );

  const colorRules = resolved.rules.filter((r) => r.category === "color");
  const typeRules = resolved.rules.filter((r) => r.category === "typography");
  const motionRules = resolved.rules.filter((r) => r.category === "motion");
  const logoAssets = workspace.assets.filter((a) => a.kind.startsWith("logo"));

  // Instant client-side deterministic lexicon scan as user types
  const liveLexiconHits = useMemo(() => {
    if (!copyDraft.trim()) return [];
    const lower = copyDraft.toLowerCase();
    return resolved.effectiveTaste.bannedWords.filter((w) =>
      new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(
        lower
      )
    );
  }, [copyDraft, resolved.effectiveTaste.bannedWords]);

  const exclamationCount = (copyDraft.match(/!/g) || []).length;

  const handleCopy = (key: string, val: string) => {
    void navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleDownloadSvg = (title: string, svg: string) => {
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunFullCopyCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!copyDraft.trim()) return;
    setVerifyingCopy(true);
    try {
      const res = await fetch(`/api/brands/${workspace.brand.slug}/verify`, {
        method: "POST",
        headers: buildApiHeaders(),
        body: JSON.stringify({
          content: copyDraft,
          artifactType: "copy",
          contextSlug: activeContextSlug,
          prompt: "Portal Copy & Voice Linter",
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { report: VerificationReport };
        setCopyReport(data.report);
      }
    } finally {
      setVerifyingCopy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111113]">
      {/* Sticky Minimal Portal Header */}
      <header className="sticky top-0 z-20 border-b border-[#EBEBEF] bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] text-xs font-semibold">
              {workspace.brand.name.charAt(0).toUpperCase()}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-[15px] font-semibold tracking-tight">
                  {workspace.brand.name} Brand Portal
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#E6E6EA] bg-[#FAFAFA] px-2 py-0.5 font-spec text-[10px] font-medium text-[#5C5C66]">
                  <Tag className="h-2.5 w-2.5 text-[#5B52D6]" />v
                  {workspace.currentVersion || "0.1.0"}
                </span>
              </div>
              <p className="text-[12px] text-[#5C5C66]">
                {workspace.brand.tagline}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {workspace.contexts.length > 0 && (
              <div className="inline-flex rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setActiveContextSlug(null)}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    activeContextSlug === null
                      ? "bg-white text-[#111113] shadow-xs"
                      : "text-[#5C5C66]"
                  }`}
                >
                  Canonical
                </button>
                {workspace.contexts.map((ctx) => (
                  <button
                    key={ctx.id}
                    type="button"
                    onClick={() => setActiveContextSlug(ctx.slug)}
                    className={`rounded-md px-2.5 py-1 font-medium ${
                      activeContextSlug === ctx.slug
                        ? "bg-white text-[#111113] shadow-xs"
                        : "text-[#5C5C66]"
                    }`}
                  >
                    {ctx.name}
                  </button>
                ))}
              </div>
            )}

            <Link
              href={`/studio/${workspace.brand.slug}`}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E6E6EA] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111113] hover:bg-[#F4F4F6]"
            >
              <span>Open Studio</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#8E8E98]" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-10 px-6 py-10">
        {/* 01. Point of View & Pillars */}
        <section className="rounded-2xl border border-[#EBEBEF] bg-white p-7">
          <div className="font-spec text-[10px] uppercase tracking-wider text-[#8E8E98]">
            01 // Brand Philosophy &amp; Creative Tension
          </div>
          <p className="mt-3 font-editorial text-2xl leading-snug text-[#111113]">
            “{resolved.effectivePhilosophy}”
          </p>
          <p className="mt-3 text-[13px] text-[#5C5C66]">
            <strong className="font-medium text-[#111113]">Audience:</strong>{" "}
            {resolved.effectiveAudience}
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 font-spec text-[10px] uppercase tracking-wider text-emerald-700">
                Always Feel Like
              </div>
              <div className="flex flex-wrap gap-1.5">
                {resolved.effectiveTaste.keywords.map((kw) => (
                  <span
                    key={kw}
                    className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[12px] text-emerald-800"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1.5 font-spec text-[10px] uppercase tracking-wider text-rose-700">
                Never Feel Like
              </div>
              <div className="flex flex-wrap gap-1.5">
                {resolved.effectiveTaste.antiKeywords.map((kw) => (
                  <span
                    key={kw}
                    className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[12px] text-rose-800"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 02. Official Logos & Downloadable Assets */}
        {logoAssets.length > 0 && (
          <section className="space-y-4">
            <div className="font-spec text-[10px] uppercase tracking-wider text-[#8E8E98]">
              02 // Official Logos &amp; Usage Guardrails
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {logoAssets.map((asset) => (
                <div
                  key={asset.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#EBEBEF] bg-white p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[14px] font-semibold">
                        {asset.title}
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadSvg(asset.title, asset.content)
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#E6E6EA] bg-[#FAFAFA] px-2.5 py-1 text-[11px] font-medium text-[#111113] hover:bg-[#F0F0F3]"
                      >
                        <Download className="h-3 w-3" />
                        <span>Download SVG</span>
                      </button>
                    </div>
                    <div
                      className="mt-4 flex h-24 items-center justify-center rounded-xl border border-[#F0F0F3] bg-[#FAFAFA] p-4"
                      dangerouslySetInnerHTML={{ __html: asset.content }}
                    />
                  </div>
                  <div className="mt-4 space-y-1.5 text-[12px]">
                    <p className="text-[#3F3F46]">
                      <strong className="text-emerald-700">Use:</strong>{" "}
                      {asset.usageGuidance}
                    </p>
                    <p className="text-[#5C5C66]">
                      <strong className="text-rose-700">Avoid:</strong>{" "}
                      {asset.doNotRules}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 03. Color Architecture & Click-to-Copy Swatches */}
        <section className="rounded-2xl border border-[#EBEBEF] bg-white p-7">
          <div className="font-spec text-[10px] uppercase tracking-wider text-[#8E8E98]">
            03 // Color Architecture &amp; Surface Proportions
          </div>

          {resolved.effectiveTaste.colorProportions.length > 0 && (
            <div className="mt-4 flex h-9 overflow-hidden rounded-lg border border-black/10">
              {resolved.effectiveTaste.colorProportions.map((p) => (
                <div
                  key={p.role}
                  style={{
                    width: `${p.percentage}%`,
                    backgroundColor: p.hex,
                  }}
                  title={`${p.name} (${p.hex}) — ${p.percentage}%`}
                  className="h-full"
                />
              ))}
            </div>
          )}

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {colorRules.map((rule) => {
              const hex = String(rule.value.hex || "#111113");
              return (
                <button
                  key={rule.id}
                  type="button"
                  onClick={() => handleCopy(rule.id, hex)}
                  className="group rounded-xl border border-[#EBEBEF] bg-[#FAFAFA] p-3 text-left transition-colors hover:border-[#111113]"
                >
                  <div
                    className="h-16 w-full rounded-lg border border-black/10"
                    style={{ backgroundColor: hex }}
                  />
                  <div className="mt-2.5 flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-[#111113]">
                      {rule.name}
                    </span>
                    {copiedKey === rule.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-[#8E8E98] opacity-0 group-hover:opacity-100" />
                    )}
                  </div>
                  <div className="mt-0.5 font-spec text-[11px] text-[#5C5C66]">
                    {hex} · --{rule.key}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-[#5C5C66]">
                    {rule.guidance}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* 04. Typography & Motion */}
        <section className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
          <div className="rounded-2xl border border-[#EBEBEF] bg-white p-7">
            <div className="font-spec text-[10px] uppercase tracking-wider text-[#8E8E98]">
              04 // Typography Hierarchy
            </div>
            <div className="mt-4 space-y-5">
              {typeRules.map((rule) => (
                <div
                  key={rule.id}
                  className="border-b border-[#F2F2F5] pb-4 last:border-b-0 last:pb-0"
                >
                  <div className="flex items-center justify-between text-[11px] text-[#8E8E98]">
                    <span className="font-semibold text-[#111113]">
                      {rule.name}
                    </span>
                    <span className="font-spec">
                      {String(rule.value.fontFamily || "")}
                    </span>
                  </div>
                  <p
                    className="mt-1.5 text-xl text-[#111113]"
                    style={{
                      fontFamily: String(
                        rule.value.fallbackStack ||
                          rule.value.fontFamily ||
                          "inherit"
                      ),
                    }}
                  >
                    {String(
                      rule.value.sampleText ||
                        "Precision craft without the visual noise."
                    )}
                  </p>
                  <p className="mt-1 text-[12px] text-[#5C5C66]">
                    {rule.guidance}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#EBEBEF] bg-white p-7">
            <div className="font-spec text-[10px] uppercase tracking-wider text-[#8E8E98]">
              05 // Motion &amp; Voice Rules
            </div>
            <div className="mt-4 space-y-4 text-[12px]">
              {motionRules.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-[#F0F0F3] bg-[#FAFAFA] p-3"
                >
                  <div className="font-semibold text-[#111113]">{m.name}</div>
                  <code className="mt-1 block font-spec text-[11px] text-[#5B52D6]">
                    {String(m.value.cubicBezier || "")} ·{" "}
                    {String(m.value.durationMs || 240)}ms
                  </code>
                  <p className="mt-1 text-[#5C5C66]">{m.guidance}</p>
                </div>
              ))}

              <div>
                <div className="font-spec text-[10px] uppercase tracking-wider text-emerald-700">
                  Voice Do
                </div>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-[#3F3F46]">
                  {resolved.effectiveTaste.voiceDo.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-spec text-[10px] uppercase tracking-wider text-rose-700">
                  Voice Don&apos;t
                </div>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-[#5C5C66]">
                  {resolved.effectiveTaste.voiceDont.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 06. Standalone Copy & Voice Linter (Marketing / PMs / Writers) */}
        <section className="rounded-2xl border border-[#EBEBEF] bg-white p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 font-spec text-[10px] uppercase tracking-wider text-[#5B52D6]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>06 // Live Copy &amp; Voice Linter</span>
              </div>
              <h2 className="mt-1 text-[16px] font-semibold">
                Check Headlines, Emails &amp; Launch Copy Against{" "}
                {workspace.brand.name}
              </h2>
            </div>
            <span className="font-spec text-[11px] text-[#8E8E98]">
              {resolved.effectiveTaste.bannedWords.length} banned clichés active
            </span>
          </div>

          <form
            onSubmit={(e) => void handleRunFullCopyCheck(e)}
            className="mt-4 space-y-3"
          >
            <textarea
              rows={4}
              value={copyDraft}
              onChange={(e) => {
                setCopyDraft(e.target.value);
                setCopyReport(null);
              }}
              placeholder={`Paste a headline, email, or announcement to lint against ${workspace.brand.name}'s tone of voice...`}
              className="w-full rounded-xl border border-[#E6E6EA] bg-[#FAFAFA] p-3.5 text-[13px] text-[#111113] placeholder:text-[#8E8E98] focus:border-[#111113] focus:bg-white focus:outline-none"
            />

            {/* Instant live feedback */}
            {copyDraft.trim() && (
              <div className="flex flex-wrap items-center gap-2 text-[12px]">
                {liveLexiconHits.length === 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Zero banned clichés detected
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 font-medium text-rose-700">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Banned words found: {liveLexiconHits.join(", ")}
                  </span>
                )}
                {exclamationCount >= 2 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 font-medium text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {exclamationCount} exclamation marks (risks hype tone)
                  </span>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {resolved.effectiveTaste.bannedWords.slice(0, 8).map((w) => (
                  <span
                    key={w}
                    className="rounded bg-[#F4F4F6] px-1.5 py-0.5 font-spec text-[10px] text-[#5C5C66]"
                  >
                    ✕ {w}
                  </span>
                ))}
              </div>
              <button
                type="submit"
                disabled={verifyingCopy || !copyDraft.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#111113] px-4 py-2 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                {verifyingCopy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                <span>Run Full Voice Audit</span>
              </button>
            </div>
          </form>

          {copyReport && (
            <div className="mt-4 rounded-xl border border-[#E6E6EA] bg-[#FAFAFA] p-4 text-[12px]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#111113]">
                  Voice Audit Score: {copyReport.overallScore}/100 (
                  {copyReport.passed ? "Pass" : "Needs Revision"})
                </span>
                <span className="font-spec text-[10px] uppercase text-[#8E8E98]">
                  {copyReport.judgeMode}
                </span>
              </div>
              <p className="mt-1.5 text-[#3F3F46]">{copyReport.summary}</p>
              {copyReport.issues.length > 0 && (
                <ul className="mt-2.5 space-y-1">
                  {copyReport.issues.map((issue, idx) => (
                    <li key={idx} className="text-rose-700">
                      • <strong>{issue.area}:</strong> {issue.message} —{" "}
                      <span className="text-[#5C5C66]">{issue.fixHint}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
