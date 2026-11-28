"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  FileText,
  FileUp,
  Globe,
  Loader2,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { OnboardingDraft } from "@/lib/types";
import type {
  OnboardingRequest,
  UploadedOnboardingFile,
} from "@/lib/onboarding";
import { buildApiHeaders } from "./GeminiKeyStore";

export function OnboardingIntake() {
  const router = useRouter();

  // Unified multi-source context state (URL + Files + Pasted Text/Tokens all at once)
  const [brandNameHint, setBrandNameHint] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState<UploadedOnboardingFile[]>(
    []
  );
  const [pastedContext, setPastedContext] = useState("");

  // Submission & Gemini key status
  const [phase, setPhase] = useState<"idle" | "analyzing" | "creating">("idle");
  const [error, setError] = useState<string | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(
    null
  );

  useEffect(() => {
    const checkStatus = async () => {
      try {
        const res = await fetch("/api/status", { headers: buildApiHeaders() });
        if (res.ok) {
          const data = (await res.json()) as { geminiConfigured: boolean };
          setGeminiConfigured(data.geminiConfigured);
        }
      } catch {
        setGeminiConfigured(false);
      }
    };
    void checkStatus();
    const onKeyUpdate = () => void checkStatus();
    window.addEventListener("designner:gemini-key-updated", onKeyUpdate);
    return () => {
      window.removeEventListener("designner:gemini-key-updated", onKeyUpdate);
    };
  }, []);

  const aiLocked = geminiConfigured === false;
  const busy = phase !== "idle";

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list?.length) return;
    const next: UploadedOnboardingFile[] = [...uploadedFiles];

    for (const file of Array.from(list).slice(0, 8)) {
      const isSvg =
        file.type === "image/svg+xml" ||
        file.name.toLowerCase().endsWith(".svg");
      const isPdf =
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf");
      const isText =
        isSvg ||
        file.type.startsWith("text/") ||
        /\.(md|txt|json|css|html|js|ts)$/i.test(file.name);

      if (isText) {
        const text = await file.text();
        next.push({
          name: file.name,
          mimeType: isSvg ? "image/svg+xml" : file.type || "text/plain",
          content: text.slice(0, 80_000),
        });
      } else if (file.type.startsWith("image/") || isPdf) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("Failed reading file"));
          reader.readAsDataURL(file);
        });
        next.push({
          name: file.name,
          mimeType: isPdf ? "application/pdf" : file.type,
          content: dataUrl,
        });
      }
    }
    setUploadedFiles(next);
    e.target.value = "";
  };

  const handleCreateStudio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (aiLocked) {
      setError(
        "A Gemini API key is required to analyze and add a brand. Click Add Gemini Key in the top-right header first."
      );
      return;
    }

    setError(null);
    setPhase("analyzing");

    try {
      const hasUrl = Boolean(urlInput.trim());
      const hasFiles = uploadedFiles.length > 0;
      const hasText = Boolean(pastedContext.trim());
      if (!hasUrl && !hasFiles && !hasText) {
        throw new Error(
          "Provide at least one input: a website URL, uploaded files, or pasted text/tokens."
        );
      }

      const payload: OnboardingRequest = {
        mode: hasUrl ? "url" : "files",
        url: urlInput.trim() || undefined,
        files: hasFiles ? uploadedFiles : undefined,
        notes: pastedContext.trim() || undefined,
        brandNameHint: brandNameHint.trim() || undefined,
        preferredMode: "startup",
      };

      // 1. Analyze all provided inputs into the 17-slot Blueprint
      const analyzeRes = await fetch("/api/ingest/analyze", {
        method: "POST",
        headers: buildApiHeaders(),
        body: JSON.stringify(payload),
      });
      const analyzeData = (await analyzeRes.json()) as {
        draft?: OnboardingDraft;
        error?: string;
      };
      if (!analyzeRes.ok || !analyzeData.draft) {
        throw new Error(analyzeData.error || "Failed to analyze brand inputs.");
      }

      // 2. Commit immediately and jump straight into the Studio
      setPhase("creating");
      const commitRes = await fetch("/api/ingest/commit", {
        method: "POST",
        headers: buildApiHeaders(),
        body: JSON.stringify({ draft: analyzeData.draft }),
      });
      const commitData = (await commitRes.json()) as {
        brand?: { slug: string };
        error?: string;
      };
      if (!commitRes.ok || !commitData.brand) {
        throw new Error(commitData.error || "Failed to create brand studio.");
      }

      router.push(`/studio/${commitData.brand.slug}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Onboarding failed.");
      setPhase("idle");
    }
  };

  return (
    <div className="rounded-xl border border-[#E6E6EA] bg-[#FAFAFA] shadow-[0_10px_30px_rgba(20,20,19,0.05)]">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-[#EBEBEF] bg-white px-5 py-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#111113]">
          <Sparkles className="h-3.5 w-3.5 text-[#5B52D6]" />
          <span>Ingest Brand Context (URL + Files + Text)</span>
        </div>

        <span className="font-spec text-[10px] uppercase tracking-wider text-[#8E8E98]">
          Fills 17-Slot Blueprint → Opens Studio Directly
        </span>
      </div>

      <form onSubmit={handleCreateStudio} className="space-y-5 p-6">
        {aiLocked && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <strong className="font-semibold">
                Gemini API key required to add brands.
              </strong>{" "}
              Click <strong>Add Gemini Key</strong> in the top-right header (or
              set <code className="font-spec">GEMINI_API_KEY</code> in{" "}
              <code className="font-spec">.env.local</code>) to enable AI brand
              onboarding.
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            {error}
          </div>
        )}

        {/* Row 1: Website URL + Optional Brand Name */}
        <div className="grid gap-4 md:grid-cols-[1.5fr_0.9fr]">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
              <Globe className="h-3.5 w-3.5 text-[#5B52D6]" />
              <span>1. Website URL (optional)</span>
            </label>
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.com"
              className="w-full rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs text-[#111113] placeholder:text-[#8E8E98] focus:border-[#111113] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
              Brand Name (optional)
            </label>
            <input
              type="text"
              value={brandNameHint}
              onChange={(e) => setBrandNameHint(e.target.value)}
              placeholder="Auto-detected if left blank"
              className="w-full rounded-lg border border-[#E6E6EA] bg-white px-3 py-2 text-xs text-[#111113] placeholder:text-[#8E8E98] focus:border-[#111113] focus:outline-none"
            />
          </div>
        </div>

        {/* Row 2: Upload Files + Paste Text / Tokens side-by-side */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-col">
            <label className="mb-1.5 flex items-center gap-1.5 font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
              <FileUp className="h-3.5 w-3.5 text-[#5B52D6]" />
              <span>2. Upload Files (optional)</span>
            </label>
            <label className="flex flex-1 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#D4D4DC] bg-white px-4 py-6 text-center transition-colors hover:border-[#111113]">
              <FileUp className="h-5 w-5 text-[#8E8E98]" />
              <span className="mt-2 text-xs font-medium text-[#111113]">
                Drop screenshots, SVG logos, Brand PDFs, Figma JSON, or CSS
              </span>
              <span className="mt-1 text-[11px] text-[#8E8E98]">
                PNG, JPG, WebP, SVG, PDF, JSON, CSS, MD, TXT (up to 8 files)
              </span>
              <input
                type="file"
                multiple
                accept=".svg,.png,.jpg,.jpeg,.webp,.pdf,.json,.css,.md,.txt,.html,.js,.ts"
                onChange={(e) => void handleFileUpload(e)}
                className="hidden"
              />
            </label>

            {uploadedFiles.length > 0 && (
              <ul className="mt-2.5 space-y-1.5">
                {uploadedFiles.map((f, idx) => (
                  <li
                    key={`${f.name}-${idx}`}
                    className="flex items-center justify-between rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-1.5 font-spec text-[11px]"
                  >
                    <span className="truncate">
                      {f.name}{" "}
                      <span className="text-[#8E8E98]">({f.mimeType})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setUploadedFiles(
                          uploadedFiles.filter((_, i) => i !== idx)
                        )
                      }
                      className="text-[#8E8E98] hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-col">
            <label className="mb-1.5 flex items-center gap-1.5 font-spec text-[10px] uppercase tracking-wider text-[#5C5C66]">
              <FileText className="h-3.5 w-3.5 text-[#5B52D6]" />
              <span>
                3. Paste Text, CSS / Tailwind, or Figma JSON (optional)
              </span>
            </label>
            <textarea
              rows={6}
              value={pastedContext}
              onChange={(e) => setPastedContext(e.target.value)}
              placeholder="Paste anything helpful: brand notes, tone-of-voice rules, Tailwind @theme / globals.css, Figma Variables JSON, or HTML snippets..."
              className="flex-1 rounded-xl border border-[#E6E6EA] bg-white p-3 text-xs text-[#111113] placeholder:text-[#8E8E98] focus:border-[#111113] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EBEBEF] pt-4">
          <p className="text-[12px] text-[#5C5C66]">
            Combine any sources above—Designner merges all signals into your
            17-slot Design System Blueprint and opens the Studio directly.
          </p>
          <button
            type="submit"
            disabled={busy || aiLocked}
            className="inline-flex items-center gap-2 rounded-lg bg-[#111113] px-4 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {busy ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>
                  {phase === "analyzing"
                    ? "Ingesting & Synthesizing with Gemini..."
                    : "Opening Brand Studio..."}
                </span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                <span>Create Brand Studio</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
