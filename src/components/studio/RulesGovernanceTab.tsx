"use client";

import React, { useState } from "react";
import {
  Building2,
  Edit3,
  Lock,
  Plus,
  Sliders,
  Trash2,
  Unlock,
} from "lucide-react";
import type {
  BrandRule,
  ContextKind,
  FullBrandWorkspace,
  RuleCategory,
  RuleStrictness,
} from "@/lib/types";

interface RulesGovernanceTabProps {
  workspace: FullBrandWorkspace;
  onPatchBrand: (body: Record<string, unknown>) => Promise<void>;
}

const CATEGORIES: Array<{ value: RuleCategory | "all"; label: string }> = [
  { value: "all", label: "All Rules" },
  { value: "color", label: "Color" },
  { value: "typography", label: "Typography" },
  { value: "spacing_layout", label: "Spacing & Layout" },
  { value: "motion", label: "Motion" },
  { value: "imagery", label: "Imagery" },
  { value: "voice", label: "Voice" },
  { value: "logo", label: "Logo" },
];

export function RulesGovernanceTab({
  workspace,
  onPatchBrand,
}: RulesGovernanceTabProps) {
  const [selectedCat, setSelectedCat] = useState<RuleCategory | "all">("all");
  const [editingRule, setEditingRule] = useState<Partial<BrandRule> | null>(
    null
  );
  const [valueJsonInput, setValueJsonInput] = useState("{}");
  const [jsonError, setJsonError] = useState<string | null>(null);

  // New Sub-brand / Channel Context modal
  const [showContextForm, setShowContextForm] = useState(false);
  const [ctxName, setCtxName] = useState("");
  const [ctxKind, setCtxKind] = useState<ContextKind>("subbrand");
  const [ctxDesc, setCtxDesc] = useState("");
  const [ctxPhilosophy, setCtxPhilosophy] = useState("");
  const [ctxAccentHex, setCtxAccentHex] = useState("");

  const filteredRules = workspace.rules.filter(
    (r) => selectedCat === "all" || r.category === selectedCat
  );

  const startNewRule = () => {
    setJsonError(null);
    const defaultVal = { role: "custom", detail: "24px" };
    setValueJsonInput(JSON.stringify(defaultVal, null, 2));
    setEditingRule({
      category: selectedCat === "all" ? "color" : selectedCat,
      key: `rule-${Date.now().toString(36).slice(-4)}`,
      name: "",
      guidance: "",
      antiPattern: "",
      strictness: "guided",
      origin: "manual",
      confidence: 1,
    });
  };

  const startEditRule = (rule: BrandRule) => {
    setJsonError(null);
    setValueJsonInput(JSON.stringify(rule.value, null, 2));
    setEditingRule({ ...rule });
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRule) return;
    let parsedVal: Record<string, unknown> = {};
    try {
      parsedVal = JSON.parse(valueJsonInput) as Record<string, unknown>;
    } catch {
      setJsonError("Value payload must be valid JSON.");
      return;
    }

    await onPatchBrand({
      action: "upsert_rule",
      rule: {
        ...editingRule,
        value: parsedVal,
      },
    });
    setEditingRule(null);
  };

  const cycleStrictness = (rule: BrandRule) => {
    const order: RuleStrictness[] = ["locked", "guided", "flexible"];
    const next = order[(order.indexOf(rule.strictness) + 1) % order.length];
    void onPatchBrand({
      action: "upsert_rule",
      rule: { ...rule, strictness: next },
    });
  };

  const handleSaveContext = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ctxName.trim()) return;
    const accentRule = workspace.rules.find(
      (r) => r.category === "color" && r.value.role === "accent"
    );
    const overrides: Record<string, unknown> = {};
    if (ctxPhilosophy.trim()) overrides.philosophy = ctxPhilosophy.trim();
    if (ctxAccentHex.trim() && accentRule) {
      overrides.ruleOverrides = {
        [accentRule.key]: {
          value: { ...accentRule.value, hex: ctxAccentHex.trim() },
          guidance: `${ctxName.trim()} overrides accent to ${ctxAccentHex.trim()}.`,
          strictness: "flexible",
        },
      };
    }

    await onPatchBrand({
      action: "upsert_context",
      context: {
        name: ctxName.trim(),
        slug: ctxName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        kind: ctxKind,
        description: ctxDesc.trim(),
        overrides,
      },
    });
    setCtxName("");
    setCtxDesc("");
    setCtxPhilosophy("");
    setCtxAccentHex("");
    setShowContextForm(false);
  };

  return (
    <div className="space-y-8">
      {/* Governance Header & Category Filter */}
      <div className="rounded-xl border border-[#E6E6EA] bg-white/85 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
              Guardrails vs. Creative Freedom
            </span>
            <h3 className="font-editorial text-2xl text-[#111113]">
              Structured Rules &amp; Strictness Tiers
            </h3>
            <p className="mt-0.5 text-xs text-[#5C5C66]">
              Click any rule&apos;s strictness badge to cycle between{" "}
              <strong>Locked</strong> (hard fail), <strong>Guided</strong>{" "}
              (escalates warning), and <strong>Flexible</strong> (creative
              latitude).
            </p>
          </div>
          <button
            type="button"
            onClick={startNewRule}
            className="flex items-center gap-1.5 rounded-lg bg-[#111113] px-3.5 py-2 text-xs font-medium text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Add Brand Rule
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#E6E6EA] pt-4">
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => setSelectedCat(c.value)}
              className={`rounded-lg border px-2.5 py-1 font-spec text-[11px] transition-colors ${
                selectedCat === c.value
                  ? "border-[#111113] bg-[#111113] text-white"
                  : "border-[#E6E6EA] bg-[#FAFAFA] text-[#5C5C66] hover:text-[#111113]"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Rule Editor Drawer */}
      {editingRule && (
        <form
          onSubmit={handleSaveRule}
          className="space-y-4 rounded-xl border border-[#111113] bg-[#F4F4F6] p-5 shadow-md"
        >
          <div className="flex items-center justify-between">
            <h4 className="font-editorial text-xl">
              {editingRule.id ? "Edit Brand Rule" : "Create New Brand Rule"}
            </h4>
            <button
              type="button"
              onClick={() => setEditingRule(null)}
              className="font-spec text-xs text-[#5C5C66]"
            >
              Cancel
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block font-spec text-[10px] uppercase text-[#5C5C66]">
                Rule Name
              </label>
              <input
                type="text"
                required
                value={editingRule.name || ""}
                onChange={(e) =>
                  setEditingRule({ ...editingRule, name: e.target.value })
                }
                placeholder="Primary CTA Radius"
                className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block font-spec text-[10px] uppercase text-[#5C5C66]">
                Token Key
              </label>
              <input
                type="text"
                required
                value={editingRule.key || ""}
                onChange={(e) =>
                  setEditingRule({ ...editingRule, key: e.target.value })
                }
                className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-2 font-spec text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block font-spec text-[10px] uppercase text-[#5C5C66]">
                Category
              </label>
              <select
                value={editingRule.category || "color"}
                onChange={(e) =>
                  setEditingRule({
                    ...editingRule,
                    category: e.target.value as RuleCategory,
                  })
                }
                className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-2 text-xs"
              >
                {CATEGORIES.filter((c) => c.value !== "all").map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-spec text-[10px] uppercase text-[#5C5C66]">
                Strictness
              </label>
              <select
                value={editingRule.strictness || "guided"}
                onChange={(e) =>
                  setEditingRule({
                    ...editingRule,
                    strictness: e.target.value as RuleStrictness,
                  })
                }
                className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-2 text-xs"
              >
                <option value="locked">Locked (Hard Guardrail)</option>
                <option value="guided">Guided (Default Preference)</option>
                <option value="flexible">Flexible (Room for Taste)</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block font-spec text-[10px] uppercase text-[#5C5C66]">
                Agent Guidance (How &amp; Why to Apply)
              </label>
              <textarea
                rows={3}
                value={editingRule.guidance || ""}
                onChange={(e) =>
                  setEditingRule({ ...editingRule, guidance: e.target.value })
                }
                className="w-full rounded-lg border border-[#E6E6EA] bg-white p-2.5 text-xs"
              />
              <label className="mb-1 mt-2 block font-spec text-[10px] uppercase text-[#9E331D]">
                Anti-Pattern (What Agents Must Avoid)
              </label>
              <input
                type="text"
                value={editingRule.antiPattern || ""}
                onChange={(e) =>
                  setEditingRule({
                    ...editingRule,
                    antiPattern: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block font-spec text-[10px] uppercase text-[#5C5C66]">
                Structured Token Payload (JSON)
              </label>
              <textarea
                rows={6}
                value={valueJsonInput}
                onChange={(e) => setValueJsonInput(e.target.value)}
                className="w-full rounded-lg border border-[#E6E6EA] bg-[#111113] p-2.5 font-spec text-xs text-white"
              />
              {jsonError && (
                <p className="mt-1 text-xs text-[#5B52D6]">{jsonError}</p>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              className="rounded-lg bg-[#5B52D6] px-4 py-2 text-xs font-semibold text-white"
            >
              Save Rule
            </button>
          </div>
        </form>
      )}

      {/* Rules Grid */}
      <div className="grid gap-3.5 md:grid-cols-2">
        {filteredRules.map((rule) => (
          <div
            key={rule.id}
            className="flex flex-col justify-between rounded-xl border border-[#E6E6EA] bg-white/85 p-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-[#F4F4F6] px-1.5 py-0.5 font-spec text-[9px] uppercase text-[#5C5C66]">
                      {rule.category}
                    </span>
                    <code className="font-spec text-[11px] text-[#5C5C66]">
                      {rule.key}
                    </code>
                    <span className="font-spec text-[10px] text-[#5C5C66]">
                      · {rule.origin} ({Math.round(rule.confidence * 100)}%)
                    </span>
                  </div>
                  <h4 className="mt-1 text-sm font-semibold text-[#111113]">
                    {rule.name}
                  </h4>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => cycleStrictness(rule)}
                    title="Click to cycle strictness tier"
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-spec text-[10px] uppercase transition-colors ${
                      rule.strictness === "locked"
                        ? "bg-[#111113] text-white"
                        : rule.strictness === "guided"
                          ? "border border-[#B45309]/35 bg-[#B45309]/10 text-[#B45309]"
                          : "border border-[#15803D]/35 bg-[#15803D]/10 text-[#15803D]"
                    }`}
                  >
                    {rule.strictness === "locked" ? (
                      <Lock className="h-2.5 w-2.5" />
                    ) : rule.strictness === "guided" ? (
                      <Sliders className="h-2.5 w-2.5" />
                    ) : (
                      <Unlock className="h-2.5 w-2.5" />
                    )}
                    {rule.strictness}
                  </button>
                  <button
                    type="button"
                    onClick={() => startEditRule(rule)}
                    className="rounded-lg border border-[#E6E6EA] p-1 text-[#5C5C66] hover:text-[#111113]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void onPatchBrand({
                        action: "delete_rule",
                        ruleId: rule.id,
                      })
                    }
                    className="rounded-lg border border-[#E6E6EA] p-1 text-[#5C5C66] hover:text-[#5B52D6]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <pre className="mt-2.5 overflow-x-auto rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] px-2.5 py-1.5 font-spec text-[11px] text-[#111113]">
                {JSON.stringify(rule.value)}
              </pre>
              <p className="mt-2.5 text-xs leading-relaxed text-[#5C5C66]">
                {rule.guidance}
              </p>
            </div>

            {rule.antiPattern && (
              <div className="mt-2.5 border-t border-[#E6E6EA] pt-2 text-[11px] text-[#9E331D]">
                <strong>Never:</strong> {rule.antiPattern}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Enterprise Sub-Brand / Channel Contexts */}
      <section className="rounded-xl border border-[#E6E6EA] bg-white/85 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
              <Building2 className="h-3.5 w-3.5 text-[#5B52D6]" />
              <span>Multi-Product &amp; Channel Contexts (Startup → Enterprise Scale)</span>
            </div>
            <p className="mt-1 text-xs text-[#5C5C66]">
              Define sub-brands, experimental labs, or documentation channels
              that inherit canonical rules while flexing specific tokens or
              voice guardrails.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowContextForm((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg border border-[#111113] px-3 py-1.5 font-spec text-[11px] hover:bg-[#111113] hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Add Sub-Context
          </button>
        </div>

        {showContextForm && (
          <form
            onSubmit={handleSaveContext}
            className="mt-4 space-y-3 rounded-lg border border-[#111113] bg-[#FAFAFA] p-4"
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                value={ctxName}
                onChange={(e) => setCtxName(e.target.value)}
                placeholder="Context Name (e.g. Vespera Research)"
                className="rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs"
              />
              <select
                value={ctxKind}
                onChange={(e) => setCtxKind(e.target.value as ContextKind)}
                className="rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs"
              >
                <option value="subbrand">Sub-brand</option>
                <option value="channel">Marketing / Docs Channel</option>
                <option value="product">Product Surface</option>
              </select>
              <input
                type="text"
                value={ctxAccentHex}
                onChange={(e) => setCtxAccentHex(e.target.value)}
                placeholder="Optional Accent Override (#0D9488)"
                className="rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 font-spec text-xs"
              />
            </div>
            <input
              type="text"
              value={ctxDesc}
              onChange={(e) => setCtxDesc(e.target.value)}
              placeholder="When should agents activate this context?"
              className="w-full rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={ctxPhilosophy}
              onChange={(e) => setCtxPhilosophy(e.target.value)}
              placeholder="Optional point-of-view override..."
              className="w-full rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowContextForm(false)}
                className="px-3 py-1.5 text-xs text-[#5C5C66]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#111113] px-3.5 py-1.5 text-xs font-medium text-white"
              >
                Create Context
              </button>
            </div>
          </form>
        )}

        {workspace.contexts.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-[#E6E6EA] bg-[#FAFAFA] p-4 text-xs text-[#5C5C66]">
            Running in streamlined single-brand mode. Add a sub-brand or channel
            context above whenever your organization needs scoped overrides.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {workspace.contexts.map((ctx) => (
              <div
                key={ctx.id}
                className="flex flex-col justify-between rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded-md bg-[#111113]/10 px-1.5 py-0.5 font-spec text-[9px] uppercase">
                      {ctx.kind}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void onPatchBrand({
                          action: "delete_context",
                          contextId: ctx.id,
                        })
                      }
                      className="text-[#5C5C66] hover:text-[#5B52D6]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <h4 className="mt-1.5 text-sm font-semibold text-[#111113]">
                    {ctx.name}
                  </h4>
                  <code className="font-spec text-[10px] text-[#5C5C66]">
                    contextSlug: &quot;{ctx.slug}&quot;
                  </code>
                  <p className="mt-1.5 text-xs text-[#5C5C66]">
                    {ctx.description}
                  </p>
                </div>
                {ctx.overrides.ruleOverrides && (
                  <div className="mt-2.5 border-t border-[#E6E6EA] pt-2 font-spec text-[10px] text-[#15803D]">
                    Overrides:{" "}
                    {Object.keys(ctx.overrides.ruleOverrides).join(", ")}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
