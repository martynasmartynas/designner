"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Boxes,
  Check,
  Code2,
  Copy,
  ExternalLink,
  Layers,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import type {
  BrandComponent,
  ComponentCategory,
  ComponentFramework,
  ComponentStatus,
  FullBrandWorkspace,
} from "@/lib/types";
import { buildApiHeaders } from "../GeminiKeyStore";

interface ComponentsTabProps {
  workspace: FullBrandWorkspace;
  onWorkspaceUpdated: (ws: FullBrandWorkspace) => void;
}

export function ComponentsTab({
  workspace,
  onWorkspaceUpdated,
}: ComponentsTabProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | ComponentStatus>(
    "all"
  );
  const [search, setSearch] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add component form state
  const [name, setName] = useState("");
  const [category, setCategory] = useState<ComponentCategory>("component");
  const [framework, setFramework] = useState<ComponentFramework>("react");
  const [importPath, setImportPath] = useState("");
  const [figmaNodeUrl, setFigmaNodeUrl] = useState("");
  const [storybookUrl, setStorybookUrl] = useState("");
  const [description, setDescription] = useState("");
  const [usageDo, setUsageDo] = useState("");
  const [usageDont, setUsageDont] = useState("");
  const [a11yRequirements, setA11yRequirements] = useState("");
  const [exampleCode, setExampleCode] = useState("");
  const [tokenKeysInput, setTokenKeysInput] = useState("");
  const [savingNew, setSavingNew] = useState(false);

  const components = workspace.components ?? [];
  const filtered = components.filter((c) => {
    if (statusFilter !== "all" && c.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase().trim();
    return (
      c.name.toLowerCase().includes(q) ||
      c.slug.toLowerCase().includes(q) ||
      c.importPath.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q)
    );
  });

  const copyText = (key: string, value: string) => {
    void navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSavingNew(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/brands/${workspace.brand.slug}/components`,
        {
          method: "POST",
          headers: buildApiHeaders(),
          body: JSON.stringify({
            name: name.trim(),
            category,
            framework,
            importPath: importPath.trim(),
            figmaNodeUrl: figmaNodeUrl.trim() || null,
            storybookUrl: storybookUrl.trim() || null,
            description: description.trim(),
            usageDo: usageDo.trim(),
            usageDont: usageDont.trim(),
            a11yRequirements: a11yRequirements.trim(),
            exampleCode: exampleCode.trim(),
            tokenKeys: tokenKeysInput
              .split(",")
              .map((k) => k.trim())
              .filter(Boolean),
          }),
        }
      );
      const data = (await res.json()) as {
        workspace?: FullBrandWorkspace;
        error?: string;
      };
      if (res.ok && data.workspace) {
        onWorkspaceUpdated(data.workspace);
        setName("");
        setImportPath("");
        setFigmaNodeUrl("");
        setStorybookUrl("");
        setDescription("");
        setUsageDo("");
        setUsageDont("");
        setA11yRequirements("");
        setExampleCode("");
        setTokenKeysInput("");
        setShowAddForm(false);
      } else {
        setError(data.error || "Failed to add component.");
      }
    } finally {
      setSavingNew(false);
    }
  };

  const handleDeprecate = async (comp: BrandComponent) => {
    setBusyId(comp.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/brands/${workspace.brand.slug}/components`,
        {
          method: "PATCH",
          headers: buildApiHeaders(),
          body: JSON.stringify({
            action: "deprecate",
            id: comp.id,
            reason:
              comp.deprecatedReason ||
              `Deprecated from ${workspace.brand.name} studio; migrate to canonical component.`,
          }),
        }
      );
      const data = (await res.json()) as {
        workspace?: FullBrandWorkspace;
        error?: string;
      };
      if (res.ok && data.workspace) {
        onWorkspaceUpdated(data.workspace);
      } else {
        setError(data.error || "Failed to deprecate component.");
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (comp: BrandComponent) => {
    setBusyId(comp.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/brands/${workspace.brand.slug}/components?id=${encodeURIComponent(comp.id)}`,
        {
          method: "DELETE",
          headers: buildApiHeaders(),
        }
      );
      const data = (await res.json()) as {
        workspace?: FullBrandWorkspace;
        error?: string;
      };
      if (res.ok && data.workspace) {
        onWorkspaceUpdated(data.workspace);
      } else {
        setError(data.error || "Failed to delete component.");
      }
    } finally {
      setBusyId(null);
    }
  };

  const stableCount = components.filter((c) => c.status === "stable").length;
  const deprecatedCount = components.filter(
    (c) => c.status === "deprecated"
  ).length;

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Boxes className="h-4 w-4 text-[#5B52D6]" />
            <h2 className="text-[15px] font-semibold text-[#111113]">
              Components & Code Connect
            </h2>
          </div>
          <p className="mt-1 text-[12px] text-[#5C5C66]">
            Canonical production imports, props, Figma/Storybook links, and a11y
            contracts exposed to agents via{" "}
            <code className="font-spec text-[11px] text-[#111113]">
              get_component
            </code>{" "}
            MCP tool.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#111113] px-3 py-1.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90"
        >
          {showAddForm ? (
            <>
              <X className="h-3.5 w-3.5" />
              <span>Cancel</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              <span>Register Component</span>
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">
          {error}
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBEBEF] bg-[#FAFAFA] p-2.5">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: "all", label: `All (${components.length})` },
              { id: "stable", label: `Stable (${stableCount})` },
              { id: "draft", label: "Draft" },
              { id: "deprecated", label: `Deprecated (${deprecatedCount})` },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStatusFilter(pill.id)}
              className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
                statusFilter === pill.id
                  ? "bg-white text-[#111113] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                  : "text-[#5C5C66] hover:text-[#111113]"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px] flex-1 sm:max-w-[280px]">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#8E8E98]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by name or import path..."
            className="w-full rounded-lg border border-[#E6E6EA] bg-white py-1.5 pl-8 pr-3 text-[12px] text-[#111113] placeholder:text-[#8E8E98] focus:border-[#111113] focus:outline-none"
          />
        </div>
      </div>

      {/* Add Component Form */}
      {showAddForm && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="space-y-4 rounded-xl border border-[#E6E6EA] bg-[#FAFAFA] p-5"
        >
          <div className="text-[13px] font-semibold text-[#111113]">
            Register Official Component or Pattern
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#5C5C66]">
                Component Name *
              </label>
              <input
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. PrimaryButton"
                className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-1.5 text-[12px] text-[#111113] focus:border-[#111113] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#5C5C66]">
                Category
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as ComponentCategory)
                }
                className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-1.5 text-[12px] text-[#111113] focus:border-[#111113] focus:outline-none"
              >
                <option value="component">Component</option>
                <option value="pattern">Pattern</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#5C5C66]">
                Framework
              </label>
              <select
                value={framework}
                onChange={(e) =>
                  setFramework(e.target.value as ComponentFramework)
                }
                className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-1.5 text-[12px] text-[#111113] focus:border-[#111113] focus:outline-none"
              >
                <option value="react">React</option>
                <option value="vue">Vue</option>
                <option value="swiftui">SwiftUI</option>
                <option value="web_components">Web Components</option>
                <option value="html">HTML / CSS</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#5C5C66]">
                Code Connect Import Path
              </label>
              <input
                type="text"
                value={importPath}
                onChange={(e) => setImportPath(e.target.value)}
                placeholder="@/components/ui/PrimaryButton"
                className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-1.5 font-spec text-[12px] text-[#111113] focus:border-[#111113] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#5C5C66]">
                Figma Node URL
              </label>
              <input
                type="url"
                value={figmaNodeUrl}
                onChange={(e) => setFigmaNodeUrl(e.target.value)}
                placeholder="https://www.figma.com/design/..."
                className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-1.5 text-[12px] text-[#111113] focus:border-[#111113] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#5C5C66]">
                Storybook URL
              </label>
              <input
                type="url"
                value={storybookUrl}
                onChange={(e) => setStorybookUrl(e.target.value)}
                placeholder="https://storybook.example.com/..."
                className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-1.5 text-[12px] text-[#111113] focus:border-[#111113] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#5C5C66]">
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="When and why this component exists..."
              className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-1.5 text-[12px] text-[#111113] focus:border-[#111113] focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#5C5C66]">
                Usage — Do
              </label>
              <textarea
                rows={2}
                value={usageDo}
                onChange={(e) => setUsageDo(e.target.value)}
                placeholder="Preferred usage scenarios..."
                className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-1.5 text-[12px] text-[#111113] focus:border-[#111113] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#5C5C66]">
                Usage — Don&apos;t
              </label>
              <textarea
                rows={2}
                value={usageDont}
                onChange={(e) => setUsageDont(e.target.value)}
                placeholder="Anti-patterns to avoid..."
                className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-1.5 text-[12px] text-[#111113] focus:border-[#111113] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#5C5C66]">
                Accessibility (a11y) Contract
              </label>
              <input
                type="text"
                value={a11yRequirements}
                onChange={(e) => setA11yRequirements(e.target.value)}
                placeholder="WCAG AA contrast, keyboard focus ring, ARIA roles..."
                className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-1.5 text-[12px] text-[#111113] focus:border-[#111113] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#5C5C66]">
                Linked Token Keys (comma-separated)
              </label>
              <input
                type="text"
                value={tokenKeysInput}
                onChange={(e) => setTokenKeysInput(e.target.value)}
                placeholder="color-accent, layout-radius, motion-primary"
                className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-1.5 font-spec text-[12px] text-[#111113] focus:border-[#111113] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#5C5C66]">
              Example Usage Code
            </label>
            <textarea
              rows={3}
              value={exampleCode}
              onChange={(e) => setExampleCode(e.target.value)}
              placeholder={`import { PrimaryButton } from "@/components/ui/PrimaryButton";`}
              className="w-full rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-1.5 font-spec text-[12px] text-[#111113] focus:border-[#111113] focus:outline-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingNew}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#111113] px-3.5 py-1.5 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {savingNew && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Save Component</span>
            </button>
          </div>
        </form>
      )}

      {/* Component Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DFDFE5] bg-[#FAFAFA] px-6 py-10 text-center">
          <p className="text-[13px] font-medium text-[#111113]">
            No components match this filter.
          </p>
          <p className="mt-1 text-[12px] text-[#8E8E98]">
            Register production components to map Figma nodes, Storybook
            stories, and real import paths for AI agents.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((comp) => {
            const isDeprecated = comp.status === "deprecated";
            return (
              <div
                key={comp.id}
                className={`rounded-xl border p-5 transition-colors ${
                  isDeprecated
                    ? "border-amber-200 bg-amber-50/30"
                    : "border-[#EBEBEF] bg-white"
                }`}
              >
                {/* Top Row */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className={`text-[15px] font-semibold ${
                          isDeprecated
                            ? "text-[#5C5C66] line-through"
                            : "text-[#111113]"
                        }`}
                      >
                        {comp.name}
                      </h3>
                      <span className="rounded-md bg-[#F4F4F6] px-2 py-0.5 font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
                        {comp.category}
                      </span>
                      <span className="rounded-md bg-[#F4F4F6] px-2 py-0.5 font-spec text-[10px] text-[#5C5C66]">
                        {comp.framework}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                          comp.status === "stable"
                            ? "bg-emerald-50 text-emerald-700"
                            : comp.status === "draft"
                              ? "bg-sky-50 text-sky-700"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {comp.status}
                      </span>
                    </div>
                    {comp.description && (
                      <p className="mt-1.5 text-[13px] text-[#5C5C66]">
                        {comp.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!isDeprecated && (
                      <button
                        type="button"
                        disabled={busyId === comp.id}
                        onClick={() => void handleDeprecate(comp)}
                        className="rounded-md border border-[#E6E6EA] bg-white px-2.5 py-1 text-[11px] font-medium text-[#5C5C66] hover:border-amber-400 hover:text-amber-800 disabled:opacity-50"
                      >
                        Deprecate
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === comp.id}
                      onClick={() => void handleDelete(comp)}
                      title="Delete component"
                      className="rounded-md p-1.5 text-[#8E8E98] hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Deprecation Notice */}
                {isDeprecated && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <div>
                      <span className="font-semibold">Deprecated:</span>{" "}
                      {comp.deprecatedReason || "Do not use in new code."}
                      {comp.replacementSlug && (
                        <>
                          {" "}
                          Migrate to{" "}
                          <code className="rounded bg-amber-100 px-1 py-0.5 font-spec text-[11px]">
                            {comp.replacementSlug}
                          </code>
                          .
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Code Connect & Links Bar */}
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-[#F0F0F3] bg-[#FAFAFA] px-3 py-2">
                  <Code2 className="h-3.5 w-3.5 shrink-0 text-[#5B52D6]" />
                  <code className="flex-1 truncate font-spec text-[12px] text-[#111113]">
                    {comp.importPath || `/* No import path mapped (${comp.slug}) */`}
                  </code>
                  {comp.importPath && (
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          `import-${comp.id}`,
                          `import { ${comp.name} } from "${comp.importPath}";`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#E6E6EA] bg-white px-2 py-0.5 text-[11px] text-[#5C5C66] hover:text-[#111113]"
                    >
                      {copiedKey === `import-${comp.id}` ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy Import</span>
                        </>
                      )}
                    </button>
                  )}
                  {comp.figmaNodeUrl && (
                    <a
                      href={comp.figmaNodeUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-[#E6E6EA] bg-white px-2 py-0.5 text-[11px] text-[#5C5C66] hover:text-[#111113]"
                    >
                      <Layers className="h-3 w-3" />
                      <span>Figma</span>
                    </a>
                  )}
                  {comp.storybookUrl && (
                    <a
                      href={comp.storybookUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-[#E6E6EA] bg-white px-2 py-0.5 text-[11px] text-[#5C5C66] hover:text-[#111113]"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>Storybook</span>
                    </a>
                  )}
                </div>

                {/* Props Table */}
                {comp.propsSchema.length > 0 && (
                  <div className="mt-3 overflow-x-auto rounded-lg border border-[#F0F0F3]">
                    <table className="w-full text-left text-[12px]">
                      <thead className="border-b border-[#F0F0F3] bg-[#FAFAFA] text-[10px] uppercase tracking-wider text-[#8E8E98]">
                        <tr>
                          <th className="px-3 py-1.5 font-medium">Prop</th>
                          <th className="px-3 py-1.5 font-medium">Type</th>
                          <th className="px-3 py-1.5 font-medium">Default</th>
                          <th className="px-3 py-1.5 font-medium">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F4F4F6]">
                        {comp.propsSchema.map((prop) => (
                          <tr key={prop.name}>
                            <td className="px-3 py-1.5 font-spec text-[11px] font-medium text-[#111113]">
                              {prop.name}
                              {prop.required && (
                                <span className="ml-0.5 text-red-500">*</span>
                              )}
                            </td>
                            <td className="px-3 py-1.5 font-spec text-[11px] text-[#5B52D6]">
                              {prop.type}
                            </td>
                            <td className="px-3 py-1.5 font-spec text-[11px] text-[#8E8E98]">
                              {prop.defaultValue || "—"}
                            </td>
                            <td className="px-3 py-1.5 text-[#5C5C66]">
                              {prop.description}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Do / Don't & A11y */}
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {comp.usageDo && (
                    <div className="rounded-lg border border-emerald-100 bg-emerald-50/40 px-3 py-2 text-[12px]">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                        Do
                      </div>
                      <p className="mt-0.5 text-[#27272A]">{comp.usageDo}</p>
                    </div>
                  )}
                  {comp.usageDont && (
                    <div className="rounded-lg border border-rose-100 bg-rose-50/40 px-3 py-2 text-[12px]">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-rose-700">
                        Don&apos;t
                      </div>
                      <p className="mt-0.5 text-[#27272A]">{comp.usageDont}</p>
                    </div>
                  )}
                </div>

                {comp.a11yRequirements && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[#F0F0F3] bg-[#FAFAFA] px-3 py-2 text-[12px] text-[#5C5C66]">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                    <span>
                      <strong className="font-medium text-[#111113]">
                        Accessibility:
                      </strong>{" "}
                      {comp.a11yRequirements}
                    </span>
                  </div>
                )}

                {/* Token pills & Example Code */}
                {comp.tokenKeys.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-[#8E8E98]">
                      Tokens:
                    </span>
                    {comp.tokenKeys.map((tk) => (
                      <span
                        key={tk}
                        className="rounded-md border border-[#E6E6EA] bg-[#FAFAFA] px-1.5 py-0.5 font-spec text-[10px] text-[#5C5C66]"
                      >
                        --{tk}
                      </span>
                    ))}
                  </div>
                )}

                {comp.exampleCode && (
                  <div className="mt-3 overflow-hidden rounded-lg border border-[#E6E6EA] bg-[#141416]">
                    <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5 text-[10px] text-[#A1A1AA]">
                      <span className="font-spec uppercase tracking-wider">
                        Example ({comp.framework})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          copyText(`code-${comp.id}`, comp.exampleCode)
                        }
                        className="inline-flex items-center gap-1 text-[#D4D4D8] hover:text-white"
                      >
                        {copiedKey === `code-${comp.id}` ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="overflow-x-auto p-3 font-spec text-[11px] leading-relaxed text-[#E4E4E7]">
                      <code>{comp.exampleCode}</code>
                    </pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
