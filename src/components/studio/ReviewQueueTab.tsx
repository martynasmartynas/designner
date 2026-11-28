"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  GitPullRequest,
  Plus,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { FullBrandWorkspace, RuleCategory } from "@/lib/types";
import { buildApiHeaders } from "../GeminiKeyStore";

interface ReviewQueueTabProps {
  workspace: FullBrandWorkspace;
  onWorkspaceUpdated: (ws: FullBrandWorkspace) => void;
}

export function ReviewQueueTab({
  workspace,
  onWorkspaceUpdated,
}: ReviewQueueTabProps) {
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  // Simulate / Propose brand extension form
  const [showPropose, setShowPropose] = useState(false);
  const [propTitle, setPropTitle] = useState("");
  const [propCategory, setPropCategory] =
    useState<RuleCategory>("spacing_layout");
  const [propSummary, setPropSummary] = useState("");
  const [propCssValue, setPropCssValue] = useState("1px solid #DDD6C9");
  const [submitting, setSubmitting] = useState(false);

  const pending = workspace.reviewQueue.filter((q) => q.status === "pending");
  const resolved = workspace.reviewQueue.filter((q) => q.status !== "pending");

  const handleResolve = async (
    itemId: string,
    decision: "approved" | "rejected"
  ) => {
    setBusyId(itemId);
    try {
      const res = await fetch(`/api/brands/${workspace.brand.slug}/queue`, {
        method: "PATCH",
        headers: buildApiHeaders(),
        body: JSON.stringify({
          itemId,
          decision,
          resolutionNote: notesById[itemId] || undefined,
        }),
      });
      const data = (await res.json()) as { workspace?: FullBrandWorkspace };
      if (res.ok && data.workspace) {
        onWorkspaceUpdated(data.workspace);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propTitle.trim() || !propSummary.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/brands/${workspace.brand.slug}/queue`, {
        method: "POST",
        headers: buildApiHeaders(),
        body: JSON.stringify({
          kind: "agent_proposal",
          title: propTitle.trim(),
          category: propCategory,
          summary: propSummary.trim(),
          confidence: 0.88,
          submittedBy: "studio-agent-simulation",
          payload: {
            proposedRule: {
              category: propCategory,
              key: propTitle
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-"),
              name: propTitle.trim(),
              value: { cssValue: propCssValue.trim() },
              guidance: propSummary.trim(),
              antiPattern: "Avoid uncalibrated ad-hoc values.",
              strictness: "guided",
            },
          },
        }),
      });
      const data = (await res.json()) as { workspace?: FullBrandWorkspace };
      if (res.ok && data.workspace) {
        onWorkspaceUpdated(data.workspace);
        setPropTitle("");
        setPropSummary("");
        setShowPropose(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E6E6EA] bg-white/85 p-5">
        <div>
          <span className="font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
            Human Judgment in the Loop
          </span>
          <h3 className="font-editorial text-2xl text-[#111113]">
            Escalations &amp; Agent Pattern Proposals
          </h3>
          <p className="mt-0.5 max-w-[68ch] text-xs text-[#5C5C66]">
            Agents never silently overwrite canonical taste. Low-confidence
            subjective verification calls escalate here, and approved{" "}
            <code className="font-spec">propose_brand_extension</code> items
            materialize directly into your live brand rules.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowPropose((v) => !v)}
          className="flex items-center gap-1.5 rounded-lg border border-[#111113] px-3.5 py-2 font-spec text-[11px] hover:bg-[#111113] hover:text-white"
        >
          <Plus className="h-3.5 w-3.5" /> Simulate Agent Proposal
        </button>
      </div>

      {showPropose && (
        <form
          onSubmit={handleCreateProposal}
          className="space-y-3 rounded-xl border border-[#111113] bg-[#F4F4F6] p-5"
        >
          <div className="font-editorial text-lg">
            Submit Proposed Brand Extension (as MCP Agent)
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={propTitle}
              onChange={(e) => setPropTitle(e.target.value)}
              placeholder="Rule Title (e.g. Data Table Cell Padding)"
              className="rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs"
            />
            <select
              value={propCategory}
              onChange={(e) => setPropCategory(e.target.value as RuleCategory)}
              className="rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs"
            >
              <option value="spacing_layout">Spacing &amp; Layout</option>
              <option value="color">Color</option>
              <option value="typography">Typography</option>
              <option value="motion">Motion</option>
              <option value="voice">Voice</option>
            </select>
            <input
              type="text"
              value={propCssValue}
              onChange={(e) => setPropCssValue(e.target.value)}
              placeholder="Token value (e.g. 10px 14px)"
              className="rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 font-spec text-xs"
            />
          </div>
          <textarea
            rows={2}
            required
            value={propSummary}
            onChange={(e) => setPropSummary(e.target.value)}
            placeholder="Why did the agent propose this rule while shipping work?"
            className="w-full rounded-lg border border-[#E6E6EA] bg-white p-2.5 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowPropose(false)}
              className="px-3 py-1.5 text-xs text-[#5C5C66]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#111113] px-4 py-1.5 text-xs font-medium text-white"
            >
              {submitting ? "Queueing..." : "Queue for Human Review"}
            </button>
          </div>
        </form>
      )}

      {/* Pending Queue */}
      <section className="space-y-4">
        <h4 className="font-spec text-xs font-semibold uppercase tracking-wider text-[#111113]">
          Pending Human Decisions ({pending.length})
        </h4>

        {pending.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E6E6EA] bg-white/60 p-8 text-center text-xs text-[#5C5C66]">
            No pending escalations or proposals. Run a borderline verification in
            the Playground or submit an MCP{" "}
            <code className="font-spec">propose_brand_extension</code> call to
            see items land here.
          </div>
        ) : (
          <div className="space-y-4">
            {pending.map((item) => {
              const isProposal = item.kind === "agent_proposal";
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#111113] bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-spec text-[10px] uppercase ${
                          isProposal
                            ? "bg-[#15803D]/15 text-[#15803D]"
                            : "bg-[#B45309]/15 text-[#B45309]"
                        }`}
                      >
                        {isProposal ? (
                          <GitPullRequest className="h-3 w-3" />
                        ) : (
                          <AlertTriangle className="h-3 w-3" />
                        )}
                        {isProposal
                          ? "Agent Extension Proposal"
                          : "Subjective Taste Escalation"}
                      </span>
                      <span className="font-spec text-[11px] text-[#5C5C66]">
                        from <strong>{item.submittedBy}</strong> · confidence{" "}
                        {Math.round(item.confidence * 100)}%
                      </span>
                    </div>
                    <span className="font-spec text-[10px] uppercase text-[#5C5C66]">
                      {item.category}
                    </span>
                  </div>

                  <h5 className="mt-2 font-editorial text-xl text-[#111113]">
                    {item.title}
                  </h5>
                  <p className="mt-1 text-xs leading-relaxed text-[#5C5C66]">
                    {item.summary}
                  </p>

                  {Object.keys(item.payload).length > 0 && (
                    <pre className="mt-3 max-h-44 overflow-auto rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] p-3 font-spec text-[11px] text-[#111113]">
                      {JSON.stringify(item.payload, null, 2)}
                    </pre>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E6EA] pt-3">
                    <input
                      type="text"
                      value={notesById[item.id] || ""}
                      onChange={(e) =>
                        setNotesById({
                          ...notesById,
                          [item.id]: e.target.value,
                        })
                      }
                      placeholder="Optional steward note (e.g. Approved for core & docs)..."
                      className="min-w-[240px] flex-1 rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] px-3 py-1.5 text-xs"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleResolve(item.id, "rejected")}
                        className="flex items-center gap-1 rounded-lg border border-[#E6E6EA] px-3 py-1.5 text-xs text-[#5C5C66] hover:border-[#5B52D6] hover:text-[#5B52D6]"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleResolve(item.id, "approved")}
                        className="flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-1.5 text-xs font-medium text-white"
                      >
                        {isProposal ? (
                          <>
                            <Sparkles className="h-3.5 w-3.5" /> Approve &amp;
                            Materialize Rule
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                            Exception
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Resolved Audit Log */}
      {resolved.length > 0 && (
        <section className="space-y-2.5">
          <h4 className="font-spec text-xs font-semibold uppercase tracking-wider text-[#5C5C66]">
            Resolved Steward Decisions ({resolved.length})
          </h4>
          {resolved.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] px-4 py-3 text-xs"
            >
              <div>
                <span className="font-medium text-[#111113]">{item.title}</span>
                {item.resolutionNote && (
                  <span className="ml-2 text-[#5C5C66]">
                    — “{item.resolutionNote}”
                  </span>
                )}
              </div>
              <span
                className={`rounded-md px-2 py-0.5 font-spec text-[10px] uppercase ${
                  item.status === "approved"
                    ? "bg-[#15803D]/15 text-[#15803D]"
                    : "bg-[#5B52D6]/15 text-[#5B52D6]"
                }`}
              >
                {item.status}
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
