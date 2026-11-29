"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { clearBrandSavedComparisons } from "./studio/PlaygroundVerifyTab";

interface DeleteBrandButtonProps {
  slug: string;
  brandId?: string;
  brandName: string;
  redirectHome?: boolean;
  compact?: boolean;
}

export function DeleteBrandButton({
  slug,
  brandId,
  brandName,
  redirectHome = false,
  compact = false,
}: DeleteBrandButtonProps) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/brands/${encodeURIComponent(slug)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(data.error || "Failed to delete brand.");
        setDeleting(false);
        return;
      }
      clearBrandSavedComparisons(slug, brandId);
      if (redirectHome) {
        window.location.assign("/");
        return;
      }
      router.refresh();
    } catch {
      setError("Network error while deleting brand.");
      setDeleting(false);
    }
  };

  if (confirming) {
    return (
      <div
        className="inline-flex flex-wrap items-center gap-1.5"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <span className="text-[11px] font-medium text-[#DC2626]">
          Delete {compact ? "brand" : brandName}?
        </span>
        <button
          type="button"
          disabled={deleting}
          onClick={(e) => void handleDelete(e)}
          className="inline-flex items-center gap-1 rounded-md bg-[#DC2626] px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-60"
        >
          {deleting ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Trash2 className="h-3 w-3" />
          )}
          <span>{deleting ? "Deleting" : "Confirm"}</span>
        </button>
        <button
          type="button"
          disabled={deleting}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setConfirming(false);
            setError(null);
          }}
          className="rounded-md border border-[#E6E6EA] bg-white px-2 py-1 text-[11px] font-medium text-[#5C5C66] transition-colors hover:bg-[#F4F4F6] hover:text-[#111113] disabled:opacity-60"
        >
          Cancel
        </button>
        {error && (
          <span className="text-[11px] text-[#DC2626]">{error}</span>
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      title={`Delete ${brandName}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setConfirming(true);
      }}
      className={
        compact
          ? "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#8E8E98] transition-colors hover:bg-[#FEF2F2] hover:text-[#DC2626]"
          : "inline-flex items-center gap-1.5 rounded-lg border border-[#E6E6EA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5C5C66] transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
      }
    >
      <Trash2 className="h-3.5 w-3.5" />
      <span>{compact ? "Delete" : "Delete Brand"}</span>
    </button>
  );
}
