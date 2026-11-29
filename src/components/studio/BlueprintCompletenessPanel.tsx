"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleDashed,
  Code2,
  FileText,
  Globe,
  Loader2,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import type { FullBrandWorkspace } from "@/lib/types";
import { evaluateBlueprintCompleteness } from "@/lib/blueprint";
import { buildApiHeaders } from "../GeminiKeyStore";

interface BlueprintCompletenessPanelProps {
  workspace: FullBrandWorkspace;
  onWorkspaceUpdated?: (ws: FullBrandWorkspace) => void;
}

export function BlueprintCompletenessPanel({
  workspace,
  onWorkspaceUpdated,
}: BlueprintCompletenessPanelProps) {
  const report = useMemo(
    () => evaluateBlueprintCompleteness(workspace),
    [workspace]
  );
  const [expanded, setExpanded] = useState(false);
  const [showEnrich, setShowEnrich] = useState(false);
  const [enrichMode, setEnrichMode] = useState<"url" | "figma" | "code" | "notes">(
    "url"
  );
  const [inputVal, setInputVal] = useState("");
  const [enriching, setEnriching] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleEnrich = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputVal.trim()) return;
    setEnriching(true);
    setError(null);
    setFeedback(null);
    try {
      const payload =
        enrichMode === "url"
          ? { mode: "url", url: inputVal.trim() }
          : enrichMode === "figma"
            ? { mode: "figma", figmaJson: inputVal.trim() }
            : enrichMode === "code"
              ? { mode: "code", codeSource: inputVal.trim() }
              : { mode: "files", notes: inputVal.trim() };

      const res = await fetch(`/api/brands/${workspace.brand.slug}/enrich`, {
        method: "POST",
        headers: buildApiHeaders(),
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        summary?: {
          addedRules: number;
          upgradedRules: number;
          addedComponents: number;
          addedAssets: number;
        };
        workspace?: FullBrandWorkspace;
        error?: string;
      };
      if (!res.ok || !data.workspace) {
        setError(data.error || "Failed to enrich brand.");
        return;
      }
      onWorkspaceUpdated?.(data.workspace);
      const s = data.summary;
      setFeedback(
        s
          ? `Enriched: +${s.addedRules} rules, ${s.upgradedRules} upgraded, +${s.addedComponents} components, +${s.addedAssets} assets (locked rules untouched).`
          : "Brand enriched."
      );
      setInputVal("");
      setShowEnrich(false);
    } finally {
      setEnriching(false);
    }
  };

  return (
    <section className="rounded-xl border border-[#E6E6EA] bg-[#FAFAFA] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-spec text-[10px] font-semibold uppercase tracking-wider text-[#5B52D6]">
              Design System Blueprint
            </span>
            <span className="rounded-full bg-white px-2 py-0.5 font-spec text-[11px] font-semibold text-[#111113] shadow-2xs">
              Essential {report.essentialFilled}/{report.essentialTotal} (
              {report.essentialPct}%)
            </span>
            <span className="font-spec text-[11px] text-[#5C5C66]">
              Total {report.filledSlots}/{report.totalSlots} ·{" "}
              <span className="text-emerald-700">
                {report.observedCount} observed
              </span>{" "}
              ·{" "}
              <span className="text-amber-700">
                {report.inferredCount} inferred
              </span>{" "}
              ·{" "}
              <span className="text-[#8E8E98]">
                {report.missingCount} missing
              </span>
            </span>
          </div>

          <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-[#E6E6EA]">
            <div
              style={{
                width: `${(report.observedCount / report.totalSlots) * 100}%`,
              }}
              className="bg-emerald-600 transition-all"
            />
            <div
              style={{
                width: `${(report.inferredCount / report.totalSlots) * 100}%`,
              }}
              className="bg-amber-400 transition-all"
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowEnrich((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#111113] px-2.5 py-1.5 text-[11px] font-medium text-white hover:opacity-90"
          >
            {showEnrich ? (
              <>
                <X className="h-3 w-3" />
                <span>Close</span>
              </>
            ) : (
              <>
                <Plus className="h-3 w-3" />
                <span>Enrich Brand</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#5C5C66] hover:text-[#111113]"
          >
            <span>{expanded ? "Hide Slots" : `View ${report.totalSlots} Slots`}</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] text-emerald-800">
          ✓ {feedback}
        </div>
      )}
      {error && (
        <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-700">
          {error}
        </div>
      )}

      {/* Multi-Input Enrich Drawer */}
      {showEnrich && (
        <form
          onSubmit={(e) => void handleEnrich(e)}
          className="mt-4 space-y-3 rounded-xl border border-[#E6E6EA] bg-white p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-[#111113]">
              Layer Additional Input (fills missing slots · preserves locked rules)
            </span>
            <div className="inline-flex rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] p-0.5 text-[11px]">
              {(
                [
                  { id: "url", label: "URL", icon: Globe },
                  { id: "figma", label: "Figma JSON", icon: Code2 },
                  { id: "code", label: "CSS / Tailwind", icon: Code2 },
                  { id: "notes", label: "Notes / Spec", icon: FileText },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setEnrichMode(m.id)}
                  className={`rounded-md px-2 py-1 font-medium ${
                    enrichMode === m.id
                      ? "bg-[#111113] text-white"
                      : "text-[#5C5C66] hover:text-[#111113]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {enrichMode === "url" ? (
            <input
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder="https://example.com/design-system or /about"
              className="w-full rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] px-3 py-2 text-xs text-[#111113] focus:border-[#111113] focus:bg-white focus:outline-none"
            />
          ) : (
            <textarea
              rows={4}
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder={
                enrichMode === "figma"
                  ? "Paste Figma Variables JSON or W3C Design Tokens JSON..."
                  : enrichMode === "code"
                    ? "Paste globals.css (:root / @theme) or tailwind.config..."
                    : "Paste missing brand rules, status colors, spacing grid, or voice notes..."
              }
              className="w-full rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] p-2.5 font-spec text-xs text-[#111113] focus:border-[#111113] focus:bg-white focus:outline-none"
            />
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={enriching || !inputVal.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B52D6] px-3.5 py-1.5 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {enriching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>Enrich with Gemini</span>
            </button>
          </div>
        </form>
      )}

      {/* Expandable 17-Slot Checklist */}
      {expanded && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {report.slots.map((slot) => (
            <div
              key={slot.id}
              className="flex items-start justify-between gap-2 rounded-lg border border-[#EBEBEF] bg-white px-3 py-2 text-[11px]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-medium text-[#111113]">
                  {slot.state === "observed" ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : slot.state === "inferred" ? (
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                  ) : (
                    <CircleDashed className="h-3.5 w-3.5 shrink-0 text-[#A1A1AA]" />
                  )}
                  <span className="truncate">{slot.name}</span>
                </div>
                <p className="mt-0.5 truncate text-[#5C5C66]">{slot.evidence}</p>
              </div>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 font-spec text-[9px] uppercase ${
                  slot.tier === "essential"
                    ? "bg-[#F4F4F6] text-[#3F3F46]"
                    : "bg-[#FAFAFA] text-[#8E8E98]"
                }`}
              >
                {slot.tier}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
