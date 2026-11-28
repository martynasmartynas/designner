"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  Bot,
  Building2,
  Check,
  ChevronsUpDown,
  Database,
  FilePlus2,
  HelpCircle,
  History,
  KeyRound,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type { Brand, BrandMode, FullBrandWorkspace } from "@/lib/types";
import {
  buildApiHeaders,
  getSessionGeminiKey,
  setSessionGeminiKey,
} from "../GeminiKeyStore";
import { DeleteBrandButton } from "../DeleteBrandButton";
import { BrandBookTab } from "./BrandBookTab";
import { RulesGovernanceTab } from "./RulesGovernanceTab";
import { PlaygroundVerifyTab } from "./PlaygroundVerifyTab";
import { AgentDeliveryTab } from "./AgentDeliveryTab";
import { ReviewQueueTab } from "./ReviewQueueTab";
import { VersionsTab } from "./VersionsTab";

interface StudioWorkspaceProps {
  initialWorkspace: FullBrandWorkspace;
  allBrands?: Brand[];
}

type StudioTab =
  | "book"
  | "queue"
  | "rules"
  | "versions"
  | "playground"
  | "delivery";

const COACH_QUICK_PROMPTS = [
  "Ban the word 'synergy'",
  "Shift primary accent to #0F766E",
  "Add a Developer Docs channel context",
];

export function StudioWorkspace({
  initialWorkspace,
  allBrands = [],
}: StudioWorkspaceProps) {
  const [workspace, setWorkspace] =
    useState<FullBrandWorkspace>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<StudioTab>("book");
  const [activeContextSlug, setActiveContextSlug] = useState<string | null>(
    null
  );
  const [saving, setSaving] = useState(false);

  // Shell chrome UI state
  const [showBrandSwitcher, setShowBrandSwitcher] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showCoachBar, setShowCoachBar] = useState(false);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(
    null
  );
  const [keyInput, setKeyInput] = useState("");

  // Live Studio Brand Coach state
  const [coachInput, setCoachInput] = useState("");
  const [coachBusy, setCoachBusy] = useState(false);
  const [coachFeedback, setCoachFeedback] = useState<string | null>(null);

  const refreshStatus = async () => {
    try {
      const res = await fetch("/api/status", { headers: buildApiHeaders() });
      if (res.ok) {
        const data = (await res.json()) as { geminiConfigured: boolean };
        setGeminiConfigured(data.geminiConfigured);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    setKeyInput(getSessionGeminiKey());
    void refreshStatus();
  }, []);

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setSessionGeminiKey(keyInput);
    await refreshStatus();
    setShowKeyModal(false);
  };

  const pendingQueueCount = workspace.reviewQueue.filter(
    (q) => q.status === "pending"
  ).length;

  const handlePatchBrand = async (body: Record<string, unknown>) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/brands/${workspace.brand.slug}`, {
        method: "PATCH",
        headers: buildApiHeaders(),
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const updated = (await res.json()) as FullBrandWorkspace;
        setWorkspace(updated);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCoachSubmit = async (
    e: React.FormEvent,
    overridePrompt?: string
  ) => {
    e.preventDefault();
    const instruction = (overridePrompt ?? coachInput).trim();
    if (!instruction) return;
    setCoachBusy(true);
    setCoachFeedback(null);
    try {
      const res = await fetch(`/api/brands/${workspace.brand.slug}/coach`, {
        method: "POST",
        headers: buildApiHeaders(),
        body: JSON.stringify({ instruction }),
      });
      const data = (await res.json()) as {
        summary?: string;
        workspace?: FullBrandWorkspace;
        error?: string;
      };
      if (res.ok && data.workspace) {
        setWorkspace(data.workspace);
        setCoachFeedback(data.summary || "Brand guidelines updated.");
        setCoachInput("");
      } else {
        setCoachFeedback(data.error || "Failed to apply instruction.");
      }
    } finally {
      setCoachBusy(false);
    }
  };

  const toggleGovernanceMode = (mode: BrandMode) => {
    void handlePatchBrand({ action: "update_brand", mode });
  };

  const tabBreadcrumb =
    activeTab === "book"
      ? { folder: workspace.brand.slug, file: "brand-book.md" }
      : activeTab === "delivery"
        ? { folder: "delivery", file: "SKILL.md" }
        : activeTab === "queue"
          ? { folder: "governance", file: "review-queue.md" }
          : activeTab === "rules"
            ? { folder: "governance", file: "rules-registry.md" }
            : activeTab === "versions"
              ? { folder: "governance", file: "changelog.md" }
              : { folder: "governance", file: "before-after-lab.md" };

  const brandInitial = workspace.brand.name.trim().charAt(0).toUpperCase() || "D";
  const brandsForSwitcher =
    allBrands.length > 0 ? allBrands : [workspace.brand];

  return (
    <div className="flex h-screen w-full overflow-hidden bg-white text-[#111113]">
      {/* 1. Far-Left Primary Navigation Rail */}
      <aside className="flex w-[224px] shrink-0 flex-col justify-between border-r border-[#EBEBEF] bg-[#FAFAFA]">
        <div>
          {/* Workspace Switcher Row */}
          <div className="relative flex h-12 items-center justify-between px-3">
            <button
              type="button"
              onClick={() => setShowBrandSwitcher((v) => !v)}
              className="flex min-w-0 items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-[#EFEFF2]"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#E4E4E8] bg-white text-[11px] font-semibold text-[#111113] shadow-[0_1px_1px_rgba(0,0,0,0.03)]">
                {brandInitial}
              </span>
              <span className="truncate text-[13px] font-semibold tracking-tight text-[#111113]">
                {workspace.brand.name}
              </span>
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#8E8E98]" />
            </button>

            {showBrandSwitcher && (
              <div className="absolute left-3 right-3 top-12 z-40 rounded-xl border border-[#E6E6EA] bg-white p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.08)]">
                <div className="px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-[#8E8E98]">
                  Brand Workspaces
                </div>
                <div className="max-h-56 space-y-0.5 overflow-y-auto">
                  {brandsForSwitcher.map((b) => {
                    const isCurrent = b.slug === workspace.brand.slug;
                    return (
                      <Link
                        key={b.id}
                        href={`/studio/${b.slug}`}
                        onClick={() => setShowBrandSwitcher(false)}
                        className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-[12px] transition-colors ${
                          isCurrent
                            ? "bg-[#F3F3F6] font-medium text-[#111113]"
                            : "text-[#5C5C66] hover:bg-[#F7F7F9] hover:text-[#111113]"
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full border border-black/10"
                            style={{
                              backgroundColor:
                                b.tasteSummary.colorProportions?.[2]?.hex ||
                                "#5B52D6",
                            }}
                          />
                          <span className="truncate">{b.name}</span>
                        </span>
                        {isCurrent && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[#111113]" />
                        )}
                      </Link>
                    );
                  })}
                </div>
                <div className="mt-1 border-t border-[#F0F0F3] pt-1">
                  <Link
                    href="/"
                    onClick={() => setShowBrandSwitcher(false)}
                    className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[12px] font-medium text-[#5B52D6] hover:bg-[#F4F3FF]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>New brand studio</span>
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Primary Nav List */}
          <nav className="mt-1 space-y-0.5 px-2.5">
            <button
              type="button"
              onClick={() => setActiveTab("book")}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] transition-colors ${
                activeTab === "book"
                  ? "bg-[#ECECEF] font-medium text-[#111113]"
                  : "text-[#5C5C66] hover:bg-[#F2F2F5] hover:text-[#111113]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <BookOpen className="h-4 w-4 stroke-[1.75]" />
                <span>Context</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("queue")}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] transition-colors ${
                activeTab === "queue"
                  ? "bg-[#ECECEF] font-medium text-[#111113]"
                  : "text-[#5C5C66] hover:bg-[#F2F2F5] hover:text-[#111113]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FilePlus2 className="h-4 w-4 stroke-[1.75]" />
                <span>Changes</span>
              </span>
              {pendingQueueCount > 0 && (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#ECEAFE] px-1.5 text-[11px] font-semibold text-[#5B52D6]">
                  {pendingQueueCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("rules")}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] transition-colors ${
                activeTab === "rules"
                  ? "bg-[#ECECEF] font-medium text-[#111113]"
                  : "text-[#5C5C66] hover:bg-[#F2F2F5] hover:text-[#111113]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Database className="h-4 w-4 stroke-[1.75]" />
                <span>Sources</span>
              </span>
              <span className="text-[11px] text-[#8E8E98]">
                {workspace.rules.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("versions")}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] transition-colors ${
                activeTab === "versions"
                  ? "bg-[#ECECEF] font-medium text-[#111113]"
                  : "text-[#5C5C66] hover:bg-[#F2F2F5] hover:text-[#111113]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <History className="h-4 w-4 stroke-[1.75]" />
                <span>Releases</span>
              </span>
              <span className="font-spec text-[11px] text-[#8E8E98]">
                v{workspace.currentVersion || "0.1.0"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("playground")}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] transition-colors ${
                activeTab === "playground"
                  ? "bg-[#ECECEF] font-medium text-[#111113]"
                  : "text-[#5C5C66] hover:bg-[#F2F2F5] hover:text-[#111113]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 stroke-[1.75]" />
                <span>Verify</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("delivery")}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] transition-colors ${
                activeTab === "delivery"
                  ? "bg-[#ECECEF] font-medium text-[#111113]"
                  : "text-[#5C5C66] hover:bg-[#F2F2F5] hover:text-[#111113]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Bot className="h-4 w-4 stroke-[1.75]" />
                <span>Clients</span>
              </span>
            </button>
          </nav>
        </div>

        {/* Bottom Status & Workspace Footer */}
        <div className="border-t border-[#EBEBEF] p-3">
          <button
            type="button"
            onClick={() => setShowKeyModal(true)}
            className="mb-3 flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-[12px] transition-colors hover:bg-[#EFEFF2]"
          >
            <span className="flex items-center gap-2 text-[#5C5C66]">
              <Sparkles className="h-3.5 w-3.5 text-[#8E8E98]" />
              <span>Gemini</span>
            </span>
            <span
              className={`font-spec text-[11px] font-medium ${
                geminiConfigured ? "text-[#15803D]" : "text-[#8E8E98]"
              }`}
            >
              {geminiConfigured === null
                ? "..."
                : geminiConfigured
                  ? "Live"
                  : "Demo"}
            </span>
          </button>

          <div className="flex items-center justify-between px-1">
            <Link href="/" className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#E4E4E8] bg-white text-[11px] font-semibold text-[#111113]">
                DS
              </span>
              <div className="min-w-0 leading-tight">
                <div className="truncate text-[12px] font-medium text-[#111113]">
                  Designner
                </div>
                <div className="truncate text-[11px] text-[#8E8E98]">
                  {workspace.brand.mode === "enterprise"
                    ? "Enterprise OS"
                    : "Startup OS"}
                </div>
              </div>
            </Link>
            <Link
              href="/"
              title="All Brand Studios"
              className="rounded-md p-1 text-[#8E8E98] transition-colors hover:bg-[#EFEFF2] hover:text-[#111113]"
            >
              <HelpCircle className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </aside>

      {/* 2. Right Main Document Canvas */}
      <div className="relative flex min-w-0 flex-1 flex-col bg-white">
        {/* Top Breadcrumb Bar */}
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-[#F2F2F5] px-6">
          <div className="flex min-w-0 items-center gap-2 text-[13px]">
            <span className="truncate text-[#8E8E98]">
              {tabBreadcrumb.folder}
            </span>
            <span className="text-[#D4D4DC]">/</span>
            <span className="truncate font-medium text-[#111113]">
              {tabBreadcrumb.file}
            </span>
            {activeContextSlug && (
              <span className="ml-1 rounded-full bg-[#ECEAFE] px-2 py-0.5 text-[11px] font-medium text-[#5B52D6]">
                {activeContextSlug}
              </span>
            )}
            {saving && (
              <span className="ml-2 inline-flex items-center gap-1 text-[11px] text-[#8E8E98]">
                <Loader2 className="h-3 w-3 animate-spin" /> Saving
              </span>
            )}
          </div>

          <div className="relative flex items-center gap-1">
            <Link
              href={`/portal/${workspace.brand.slug}`}
              target="_blank"
              title="Open read-only shareable Brand Portal"
              className="mr-1 inline-flex items-center gap-1 rounded-md border border-[#E6E6EA] bg-white px-2.5 py-1 text-[11px] font-medium text-[#5C5C66] transition-colors hover:border-[#111113] hover:text-[#111113]"
            >
              <span>Share Portal</span>
              <ArrowUpRight className="h-3 w-3" />
            </Link>
            <button
              type="button"
              onClick={() => setShowMoreMenu((v) => !v)}
              title="Workspace options"
              className="rounded-md p-1.5 text-[#6E6E77] transition-colors hover:bg-[#F4F4F6] hover:text-[#111113]"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowCoachBar((v) => !v)}
              title="Toggle Live Brand Coach"
              className={`rounded-md p-1.5 transition-colors ${
                showCoachBar
                  ? "bg-[#ECEAFE] text-[#5B52D6]"
                  : "text-[#6E6E77] hover:bg-[#F4F4F6] hover:text-[#111113]"
              }`}
            >
              <MessageCircle className="h-4 w-4" />
            </button>

            {showMoreMenu && (
              <div className="absolute right-0 top-10 z-40 w-72 rounded-xl border border-[#E6E6EA] bg-white p-3 shadow-[0_12px_32px_rgba(0,0,0,0.08)]">
                <div className="mb-2 text-[11px] font-medium text-[#8E8E98]">
                  Governance Mode
                </div>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#F4F4F6] p-1 text-[11px] font-medium">
                  <button
                    type="button"
                    onClick={() => toggleGovernanceMode("startup")}
                    className={`rounded-md py-1.5 transition-colors ${
                      workspace.brand.mode === "startup"
                        ? "bg-white text-[#111113] shadow-xs"
                        : "text-[#6E6E77] hover:text-[#111113]"
                    }`}
                  >
                    Startup
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleGovernanceMode("enterprise")}
                    className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 transition-colors ${
                      workspace.brand.mode === "enterprise"
                        ? "bg-white text-[#111113] shadow-xs"
                        : "text-[#6E6E77] hover:text-[#111113]"
                    }`}
                  >
                    <Building2 className="h-3 w-3" /> Enterprise
                  </button>
                </div>

                {workspace.contexts.length > 0 && (
                  <div className="mt-3 border-t border-[#F0F0F3] pt-3">
                    <div className="mb-1.5 text-[11px] font-medium text-[#8E8E98]">
                      Active Context Lens
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => setActiveContextSlug(null)}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                          activeContextSlug === null
                            ? "bg-[#111113] text-white"
                            : "bg-[#F4F4F6] text-[#5C5C66]"
                        }`}
                      >
                        Root
                      </button>
                      {workspace.contexts.map((ctx) => (
                        <button
                          key={ctx.id}
                          type="button"
                          onClick={() => setActiveContextSlug(ctx.slug)}
                          className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                            activeContextSlug === ctx.slug
                              ? "bg-[#5B52D6] text-white"
                              : "bg-[#F4F4F6] text-[#5C5C66]"
                          }`}
                        >
                          {ctx.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-3 flex items-center justify-between border-t border-[#F0F0F3] pt-3">
                  <DeleteBrandButton
                    slug={workspace.brand.slug}
                    brandName={workspace.brand.name}
                    redirectHome
                  />
                  <button
                    type="button"
                    onClick={() => setShowMoreMenu(false)}
                    className="text-[11px] text-[#8E8E98] hover:text-[#111113]"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Collapsible Brand Coach Bar */}
        {showCoachBar && (
          <form
            onSubmit={(e) => void handleCoachSubmit(e)}
            className="border-b border-[#EBEBEF] bg-[#FAFAFA] px-6 py-3"
          >
            <div className="mx-auto max-w-[960px]">
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E6E6EA] bg-white px-3 py-2">
                <Sparkles className="h-4 w-4 shrink-0 text-[#5B52D6]" />
                <input
                  type="text"
                  value={coachInput}
                  onChange={(e) => setCoachInput(e.target.value)}
                  placeholder="Ask the Brand Coach to refine guidelines live (e.g. 'Shift accent color to #0F766E' or 'Ban the word synergy')..."
                  className="min-w-[240px] flex-1 bg-transparent text-[13px] text-[#111113] placeholder:text-[#8E8E98] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={coachBusy}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#111113] px-3 py-1.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {coachBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>Apply</span>
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#8E8E98]">Quick edits:</span>
                  {COACH_QUICK_PROMPTS.map((qp) => (
                    <button
                      key={qp}
                      type="button"
                      onClick={(e) => void handleCoachSubmit(e, qp)}
                      className="rounded-md border border-[#E6E6EA] bg-white px-2 py-0.5 text-[11px] text-[#5C5C66] transition-colors hover:border-[#111113] hover:text-[#111113]"
                    >
                      {qp}
                    </button>
                  ))}
                </div>
                {coachFeedback && (
                  <span className="text-[12px] font-medium text-[#15803D]">
                    ✓ {coachFeedback}
                  </span>
                )}
              </div>
            </div>
          </form>
        )}

        {/* Main Scrollable Document Area */}
        <main className="flex-1 overflow-y-auto px-6 py-7 pb-24 sm:px-10">
          <div className="mx-auto max-w-[960px]">
            {/* Compact Document Title Header */}
            <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3 border-b border-[#F0F0F3] pb-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-[#111113]">
                  {workspace.brand.name}
                </h1>
                <p className="mt-1 text-[13px] text-[#5C5C66]">
                  {workspace.brand.tagline}
                </p>
              </div>
              {workspace.brand.sourceUrl && (
                <span className="font-spec text-[11px] text-[#8E8E98]">
                  {workspace.brand.sourceUrl}
                </span>
              )}
            </div>

            {activeTab === "book" && (
              <BrandBookTab
                workspace={workspace}
                activeContextSlug={activeContextSlug}
                saving={saving}
                onPatchBrand={handlePatchBrand}
                onWorkspaceUpdated={setWorkspace}
              />
            )}

            {activeTab === "rules" && (
              <RulesGovernanceTab
                workspace={workspace}
                onPatchBrand={handlePatchBrand}
              />
            )}

            {activeTab === "versions" && (
              <VersionsTab
                workspace={workspace}
                onWorkspaceUpdated={setWorkspace}
              />
            )}

            {activeTab === "playground" && (
              <PlaygroundVerifyTab
                workspace={workspace}
                activeContextSlug={activeContextSlug}
                onWorkspaceUpdated={setWorkspace}
                onPatchBrand={handlePatchBrand}
              />
            )}

            {activeTab === "delivery" && (
              <AgentDeliveryTab
                workspace={workspace}
                activeContextSlug={activeContextSlug}
              />
            )}

            {activeTab === "queue" && (
              <ReviewQueueTab
                workspace={workspace}
                onWorkspaceUpdated={setWorkspace}
              />
            )}
          </div>
        </main>
      </div>

      {/* Gemini Key Modal */}
      {showKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-[#E6E6EA] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#5B52D6]" />
                <h3 className="text-[15px] font-semibold text-[#111113]">
                  Gemini API Configuration
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowKeyModal(false)}
                className="rounded-md p-1 text-[#8E8E98] hover:bg-[#F4F4F6] hover:text-[#111113]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-[#5C5C66]">
              Set <code className="font-spec text-[12px]">GEMINI_API_KEY</code> in{" "}
              <code className="font-spec text-[12px]">.env.local</code> or paste a
              key for this browser session. Without a key, Designner runs in
              deterministic demo mode.
            </p>
            <form onSubmit={handleSaveKey} className="mt-4 space-y-3">
              <input
                type="password"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 font-spec text-xs text-[#111113] focus:border-[#111113] focus:outline-none"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setKeyInput("");
                    setSessionGeminiKey("");
                    void refreshStatus();
                    setShowKeyModal(false);
                  }}
                  className="rounded-lg border border-[#E6E6EA] px-3 py-1.5 text-xs font-medium text-[#5C5C66] hover:bg-[#F4F4F6] hover:text-[#111113]"
                >
                  Clear Key
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#111113] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#242429]"
                >
                  Save Key
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
