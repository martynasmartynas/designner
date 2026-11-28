"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  GitCommitHorizontal,
  History,
  Loader2,
  Tag,
} from "lucide-react";
import type { FullBrandWorkspace, SemverBump } from "@/lib/types";
import {
  buildVersionSnapshot,
  bumpSemver,
  computeVersionDiff,
} from "@/lib/versioning";
import { buildApiHeaders } from "../GeminiKeyStore";

interface VersionsTabProps {
  workspace: FullBrandWorkspace;
  onWorkspaceUpdated: (ws: FullBrandWorkspace) => void;
}

export function VersionsTab({
  workspace,
  onWorkspaceUpdated,
}: VersionsTabProps) {
  const versions = workspace.versions ?? [];
  const latest = versions[0] ?? null;

  const unreleasedDiff = useMemo(() => {
    const currentSnapshot = buildVersionSnapshot(workspace);
    return computeVersionDiff(latest?.snapshot ?? null, currentSnapshot);
  }, [workspace, latest]);

  const [bump, setBump] = useState<SemverBump>(unreleasedDiff.suggestedBump);
  const [summary, setSummary] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const nextVersionPreview = bumpSemver(latest?.version ?? null, bump);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishing(true);
    setError(null);
    try {
      const res = await fetch(`/api/brands/${workspace.brand.slug}/versions`, {
        method: "POST",
        headers: buildApiHeaders(),
        body: JSON.stringify({
          bump,
          summary: summary.trim(),
          publishedBy: "studio",
        }),
      });
      const data = (await res.json()) as {
        workspace?: FullBrandWorkspace;
        error?: string;
      };
      if (res.ok && data.workspace) {
        onWorkspaceUpdated(data.workspace);
        setSummary("");
      } else {
        setError(data.error || "Failed to publish release.");
      }
    } finally {
      setPublishing(false);
    }
  };

  const copyMarkdown = (id: string, md: string) => {
    void navigator.clipboard.writeText(md);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#5B52D6]" />
            <h2 className="text-[15px] font-semibold text-[#111113]">
              Releases, SemVer Snapshots &amp; Changelog
            </h2>
          </div>
          <p className="mt-1 text-[12px] text-[#5C5C66]">
            Freeze canonical rules, components, and deprecations into immutable
            SemVer releases tagged across{" "}
            <code className="font-spec text-[11px] text-[#111113]">
              SKILL.md
            </code>
            ,{" "}
            <code className="font-spec text-[11px] text-[#111113]">
              tokens.json
            </code>
            , and MCP{" "}
            <code className="font-spec text-[11px] text-[#111113]">
              brand://{workspace.brand.slug}/changelog
            </code>
            .
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E6EA] bg-[#FAFAFA] px-3 py-1 font-spec text-[12px] font-semibold text-[#111113]">
          <Tag className="h-3.5 w-3.5 text-[#5B52D6]" />
          <span>Current: v{workspace.currentVersion || "0.1.0"}</span>
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">
          {error}
        </div>
      )}

      {/* Unreleased Changes + Publish Card */}
      <section className="rounded-xl border border-[#EBEBEF] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8E8E98]">
              Unreleased Working Diff
            </div>
            <p className="mt-0.5 text-[13px] text-[#5C5C66]">
              {unreleasedDiff.hasChanges
                ? `${unreleasedDiff.items.length} change(s) since ${latest ? `v${latest.version}` : "initial setup"} — suggested bump: ${unreleasedDiff.suggestedBump}`
                : `Working tree matches latest release v${latest?.version ?? workspace.currentVersion}.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 font-spec text-[11px]">
            <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-700">
              +{unreleasedDiff.counts.added} added
            </span>
            <span className="rounded-md bg-sky-50 px-2 py-0.5 text-sky-700">
              ~{unreleasedDiff.counts.modified} changed
            </span>
            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-amber-800">
              !{unreleasedDiff.counts.deprecated} deprecated
            </span>
            <span className="rounded-md bg-rose-50 px-2 py-0.5 text-rose-700">
              -{unreleasedDiff.counts.removed} removed
            </span>
          </div>
        </div>

        {unreleasedDiff.items.length > 0 && (
          <div className="mt-4 divide-y divide-[#F4F4F6] rounded-lg border border-[#F0F0F3] bg-[#FAFAFA]">
            {unreleasedDiff.items.map((item, idx) => (
              <div
                key={`${item.kind}-${item.key}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[12px]"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 font-spec text-[10px] font-semibold uppercase ${
                      item.action === "added"
                        ? "bg-emerald-100 text-emerald-800"
                        : item.action === "modified"
                          ? "bg-sky-100 text-sky-800"
                          : item.action === "deprecated"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {item.action}
                  </span>
                  <span className="font-medium text-[#111113]">
                    {item.label}
                  </span>
                  <code className="font-spec text-[11px] text-[#8E8E98]">
                    {item.kind}:{item.key}
                  </code>
                </div>
                <span className="text-[#5C5C66]">{item.detail}</span>
              </div>
            ))}
          </div>
        )}

        {/* Publish Release Form */}
        <form
          onSubmit={(e) => void handlePublish(e)}
          className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-[#F0F0F3] pt-4"
        >
          <div className="inline-flex rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] p-0.5">
            {(["patch", "minor", "major"] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBump(b)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                  bump === b
                    ? "bg-white text-[#111113] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "text-[#5C5C66] hover:text-[#111113]"
                }`}
              >
                {b}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder={`Release summary for v${nextVersionPreview} (optional)...`}
            className="min-w-[220px] flex-1 rounded-lg border border-[#E6E6EA] bg-white px-3 py-1.5 text-[12px] text-[#111113] placeholder:text-[#8E8E98] focus:border-[#111113] focus:outline-none"
          />

          <button
            type="submit"
            disabled={publishing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#111113] px-3.5 py-1.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {publishing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Tag className="h-3.5 w-3.5" />
            )}
            <span>Publish v{nextVersionPreview}</span>
          </button>
        </form>
      </section>

      {/* Release History */}
      <section className="space-y-3">
        <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#8E8E98]">
          Published Releases ({versions.length})
        </h3>

        {versions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DFDFE5] bg-[#FAFAFA] px-6 py-8 text-center text-[12px] text-[#8E8E98]">
            No releases published yet. Click <strong>Publish</strong> above to
            cut your first SemVer snapshot.
          </div>
        ) : (
          versions.map((ver, index) => (
            <div
              key={ver.id}
              className="rounded-xl border border-[#EBEBEF] bg-white p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#111113] px-2.5 py-0.5 font-spec text-[12px] font-semibold text-white">
                    <GitCommitHorizontal className="h-3.5 w-3.5 text-[#A1A1AA]" />
                    v{ver.version}
                  </span>
                  {index === 0 && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                      Latest
                    </span>
                  )}
                  <span className="font-spec text-[11px] text-[#8E8E98]">
                    by {ver.publishedBy} ·{" "}
                    {new Date(ver.createdAt).toLocaleString()}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => copyMarkdown(ver.id, ver.changelogMd)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E6E6EA] bg-white px-2.5 py-1 text-[11px] text-[#5C5C66] hover:text-[#111113]"
                >
                  {copiedId === ver.id ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy Markdown</span>
                    </>
                  )}
                </button>
              </div>

              {ver.summary && (
                <p className="mt-2.5 text-[13px] text-[#27272A]">
                  {ver.summary}
                </p>
              )}

              <pre className="mt-3 overflow-x-auto rounded-lg border border-[#F0F0F3] bg-[#FAFAFA] p-3 font-spec text-[11px] leading-relaxed text-[#3F3F46]">
                {ver.changelogMd}
              </pre>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
