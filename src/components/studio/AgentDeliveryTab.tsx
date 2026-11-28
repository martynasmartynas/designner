"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Loader2,
  Play,
  Terminal,
} from "lucide-react";
import type { FullBrandWorkspace } from "@/lib/types";
import type { TaskType } from "@/lib/context-compiler";

interface AgentDeliveryTabProps {
  workspace: FullBrandWorkspace;
  activeContextSlug: string | null;
  activeNodeId?: string | null;
}

type ExportFormat =
  | "json"
  | "skill"
  | "css"
  | "tailwind"
  | "tokens"
  | "figma"
  | "claude"
  | "cursor";

const FORMATS: Array<{
  id: ExportFormat;
  label: string;
  filename: (slug: string) => string;
}> = [
  {
    id: "skill",
    label: "Agent SKILL.md",
    filename: (s) => `${s}-SKILL.md`,
  },
  {
    id: "json",
    label: "Scoped MCP Context JSON",
    filename: (s) => `${s}-context.json`,
  },
  {
    id: "css",
    label: "CSS Variables",
    filename: (s) => `${s}-tokens.css`,
  },
  {
    id: "tailwind",
    label: "Tailwind v4 @theme",
    filename: (s) => `${s}-tailwind.theme.css`,
  },
  {
    id: "tokens",
    label: "W3C Design Tokens",
    filename: (s) => `${s}.tokens.json`,
  },
  {
    id: "figma",
    label: "Figma Variables JSON",
    filename: (s) => `${s}-figma-variables.json`,
  },
  {
    id: "claude",
    label: "CLAUDE.md",
    filename: () => "CLAUDE.md",
  },
  {
    id: "cursor",
    label: "Cursor .mdc Rule",
    filename: (s) => `${s}-brand.mdc`,
  },
];

export function AgentDeliveryTab({
  workspace,
  activeContextSlug,
  activeNodeId,
}: AgentDeliveryTabProps) {
  const [format, setFormat] = useState<ExportFormat>("skill");
  const [taskType, setTaskType] = useState<TaskType>("full");
  const [detail, setDetail] = useState<"full" | "compact">("full");
  const [compiledOutput, setCompiledOutput] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  // Interactive Live MCP JSON-RPC Runner
  const [mcpTool, setMcpTool] = useState<
    | "list_brands"
    | "get_brand_context"
    | "get_component"
    | "search_brand_assets"
    | "verify_brand_output"
  >("get_brand_context");
  const [mcpResponse, setMcpResponse] = useState<string>("");
  const [mcpLoading, setMcpLoading] = useState(false);

  useEffect(() => {
    if (!activeNodeId) return;
    if (activeNodeId === "skill-md") {
      setFormat("skill");
      document
        .getElementById("delivery-section-compiler")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (activeNodeId === "tokens-css") {
      setFormat("css");
      document
        .getElementById("delivery-section-compiler")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (activeNodeId === "tokens-json") {
      setFormat("tokens");
      document
        .getElementById("delivery-section-compiler")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (activeNodeId === "mcp-config") {
      document
        .getElementById("delivery-section-mcp")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [activeNodeId]);

  useEffect(() => {
    let cancelled = false;
    const fetchCompiled = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          format,
          taskType,
          detail,
        });
        if (activeContextSlug) params.set("context", activeContextSlug);
        const res = await fetch(
          `/api/brands/${workspace.brand.slug}/context?${params.toString()}`
        );
        const text = await res.text();
        if (!cancelled) {
          if (format === "json" || format === "tokens" || format === "figma") {
            try {
              setCompiledOutput(JSON.stringify(JSON.parse(text), null, 2));
            } catch {
              setCompiledOutput(text);
            }
          } else {
            setCompiledOutput(text);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void fetchCompiled();
    return () => {
      cancelled = true;
    };
  }, [workspace.brand.slug, workspace.brand.updatedAt, format, taskType, detail, activeContextSlug]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(compiledOutput);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const meta = FORMATS.find((f) => f.id === format)!;
    const blob = new Blob([compiledOutput], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = meta.filename(workspace.brand.slug);
    a.click();
    URL.revokeObjectURL(url);
  };

  const runLiveMcpCall = async () => {
    setMcpLoading(true);
    try {
      let args: Record<string, unknown> = {};
      if (mcpTool === "get_brand_context") {
        args = {
          brandSlug: workspace.brand.slug,
          taskType: taskType === "full" ? "landing_page" : taskType,
          contextSlug: activeContextSlug || undefined,
          detailLevel: "compact",
        };
      } else if (mcpTool === "get_component") {
        args = {
          brandSlug: workspace.brand.slug,
        };
      } else if (mcpTool === "search_brand_assets") {
        args = { brandSlug: workspace.brand.slug, query: "logo" };
      } else if (mcpTool === "verify_brand_output") {
        args = {
          brandSlug: workspace.brand.slug,
          artifactType: "copy",
          content:
            workspace.exemplars.find((e) => e.verdict === "exemplary")
              ?.content || `${workspace.brand.name} — ${workspace.brand.tagline}`,
        };
      }

      const rpcPayload = {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: mcpTool,
          arguments: args,
        },
      };

      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify(rpcPayload),
      });
      const raw = await res.text();
      try {
        setMcpResponse(JSON.stringify(JSON.parse(raw), null, 2));
      } catch {
        setMcpResponse(raw);
      }
    } catch (err) {
      setMcpResponse(
        err instanceof Error ? err.message : "MCP HTTP call failed."
      );
    } finally {
      setMcpLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Live Task-Scoped Context Compiler */}
      <section
        id="delivery-section-compiler"
        className="scroll-mt-6 rounded-xl border border-[#E6E6EA] bg-white/90 p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
              Live Context Delivery Compiler
            </span>
            <h3 className="font-editorial text-2xl text-[#111113]">
              Task-Scoped Guidelines &amp; Portable Bundles
            </h3>
            <p className="mt-0.5 text-xs text-[#5C5C66]">
              Every edit in your Brand Studio compiles immediately into agent
              skills, CSS tokens, W3C tokens, and scoped MCP payloads.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={taskType}
              onChange={(e) => setTaskType(e.target.value as TaskType)}
              className="rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] px-2.5 py-1.5 font-spec text-xs"
            >
              <option value="full">Scope: Full System</option>
              <option value="landing_page">Scope: Landing Page</option>
              <option value="social_card">Scope: Social Card</option>
              <option value="email">Scope: Email</option>
              <option value="product_ui">Scope: Product UI</option>
              <option value="copy">Scope: Copy Only</option>
            </select>

            <select
              value={detail}
              onChange={(e) =>
                setDetail(e.target.value as "full" | "compact")
              }
              className="rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] px-2.5 py-1.5 font-spec text-xs"
            >
              <option value="full">Detail: Full</option>
              <option value="compact">Detail: Compact (Token-Saving)</option>
            </select>
          </div>
        </div>

        {/* Format Selector */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E6EA] pt-4">
          <div className="flex flex-wrap gap-1.5">
            {FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFormat(f.id)}
                className={`rounded-lg border px-3 py-1.5 font-spec text-[11px] transition-colors ${
                  format === f.id
                    ? "border-[#111113] bg-[#111113] text-white"
                    : "border-[#E6E6EA] bg-[#FAFAFA] text-[#5C5C66] hover:text-[#111113]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="flex items-center gap-1.5 rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] px-3 py-1.5 font-spec text-[11px] text-[#111113] hover:border-[#111113]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#15803D]" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> Copy
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center gap-1.5 rounded-lg bg-[#5B52D6] px-3 py-1.5 font-spec text-[11px] text-white"
            >
              <Download className="h-3.5 w-3.5" /> Download
            </button>
          </div>
        </div>

        <div className="relative mt-3">
          {loading && (
            <div className="absolute right-3 top-3 rounded-md bg-[#5B52D6] px-2 py-0.5 font-spec text-[10px] text-white">
              Compiling...
            </div>
          )}
          <pre className="max-h-[420px] overflow-auto rounded-lg border border-[#111113] bg-[#111113] p-4 font-spec text-xs leading-relaxed text-white">
            {compiledOutput}
          </pre>
        </div>
      </section>

      {/* Live Streamable HTTP MCP Inspector */}
      <section
        id="delivery-section-mcp"
        className="scroll-mt-6 rounded-xl border border-[#E6E6EA] bg-white/90 p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
              <Terminal className="h-3.5 w-3.5 text-[#5B52D6]" />
              <span>Model Context Protocol (Stdio + Streamable HTTP)</span>
            </div>
            <h4 className="font-editorial text-xl text-[#111113]">
              Live MCP Tool Call Tester (<code>POST /api/mcp</code>)
            </h4>
            <p className="mt-0.5 text-xs text-[#5C5C66]">
              Execute a real JSON-RPC 2.0 MCP tool call against Designner&apos;s
              Streamable HTTP endpoint right from the studio.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={mcpTool}
              onChange={(e) =>
                setMcpTool(e.target.value as typeof mcpTool)
              }
              className="rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] px-3 py-2 font-spec text-xs"
            >
              <option value="get_brand_context">tool: get_brand_context</option>
              <option value="get_component">tool: get_component</option>
              <option value="list_brands">tool: list_brands</option>
              <option value="search_brand_assets">
                tool: search_brand_assets
              </option>
              <option value="verify_brand_output">
                tool: verify_brand_output
              </option>
            </select>
            <button
              type="button"
              disabled={mcpLoading}
              onClick={() => void runLiveMcpCall()}
              className="flex items-center gap-1.5 rounded-lg bg-[#111113] px-3.5 py-2 font-spec text-xs text-white"
            >
              {mcpLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>Invoke MCP Tool</span>
            </button>
          </div>
        </div>

        {mcpResponse && (
          <pre className="mt-4 max-h-[320px] overflow-auto rounded-lg border border-[#E6E6EA] bg-[#111113] p-4 font-spec text-xs text-white">
            {mcpResponse}
          </pre>
        )}
      </section>
    </div>
  );
}
