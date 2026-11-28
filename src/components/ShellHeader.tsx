"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  KeyRound,
  Plug,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";
import type { Brand } from "@/lib/types";
import {
  buildApiHeaders,
  getSessionGeminiKey,
  setSessionGeminiKey,
} from "./GeminiKeyStore";

interface ShellHeaderProps {
  brands?: Brand[];
  activeSlug?: string;
}

export function ShellHeader(_props: ShellHeaderProps) {
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [showMcpModal, setShowMcpModal] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const refreshStatus = async () => {
    try {
      const res = await fetch("/api/status", {
        headers: buildApiHeaders(),
      });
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

  const copyText = async (label: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const stdioSnippet = JSON.stringify(
    {
      mcpServers: {
        designner: {
          command: "pnpm",
          args: ["--dir", "/Users/mb/dev/designner", "mcp"],
        },
      },
    },
    null,
    2
  );

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#EBEBEF] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-13 max-w-[1200px] items-center justify-between gap-4 px-6">
          <div className="flex items-center gap-5">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-md border border-[#E4E4E8] bg-[#FAFAFA] text-[11px] font-semibold text-[#111113]">
                D
              </span>
              <span className="text-[14px] font-semibold tracking-tight text-[#111113]">
                Designner
              </span>
              <span className="hidden rounded-full bg-[#F4F4F6] px-2 py-0.5 text-[11px] font-medium text-[#6E6E77] sm:inline-block">
                Brand OS
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowKeyModal(true)}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                geminiConfigured
                  ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                  : "border-[#E6E6EA] bg-[#FAFAFA] text-[#5C5C66] hover:bg-[#F4F4F6]"
              }`}
              title="Configure Gemini API key"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {geminiConfigured === null
                  ? "Gemini..."
                  : geminiConfigured
                    ? "Gemini Live"
                    : "Add Gemini Key"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowMcpModal(true)}
              className="flex items-center gap-1.5 rounded-lg bg-[#141416] px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#242429]"
            >
              <Terminal className="h-3.5 w-3.5 text-[#A1A1AA]" />
              <span className="hidden sm:inline">Use in Agent</span>
            </button>
          </div>
        </div>
      </header>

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
              key for this browser session. A Gemini API key is required to
              analyze inputs and add new brands.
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

      {showMcpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-xl rounded-2xl border border-[#E6E6EA] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <Plug className="h-4 w-4 text-[#5B52D6]" />
                <div>
                  <h3 className="text-[15px] font-semibold text-[#111113]">
                    Connect Any Agent via MCP
                  </h3>
                  <p className="mt-0.5 text-[12px] text-[#5C5C66]">
                    External coding &amp; content agents read live guidelines and
                    verify outputs via stdio or Streamable HTTP.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMcpModal(false)}
                className="rounded-md p-1 text-[#8E8E98] hover:bg-[#F4F4F6] hover:text-[#111113]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[#5C5C66]">
                    1. Local Stdio MCP (Claude Code / Cursor / Antigravity)
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText("stdio", stdioSnippet)}
                    className="flex items-center gap-1 text-[12px] font-medium text-[#5B52D6] hover:underline"
                  >
                    {copiedKey === "stdio" ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy JSON
                      </>
                    )}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-xl border border-[#E6E6EA] bg-[#141416] p-3.5 font-spec text-[11px] text-[#F4F4F6]">
                  {stdioSnippet}
                </pre>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[#5C5C66]">
                    2. Streamable HTTP MCP Endpoint
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        "http",
                        typeof window !== "undefined"
                          ? `${window.location.origin}/api/mcp`
                          : "http://localhost:3000/api/mcp"
                      )
                    }
                    className="flex items-center gap-1 text-[12px] font-medium text-[#5B52D6] hover:underline"
                  >
                    {copiedKey === "http" ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy URL
                      </>
                    )}
                  </button>
                </div>
                <div className="rounded-lg border border-[#E6E6EA] bg-[#FAFAFA] px-3 py-2 font-spec text-xs text-[#111113]">
                  {typeof window !== "undefined"
                    ? `${window.location.origin}/api/mcp`
                    : "http://localhost:3000/api/mcp"}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
