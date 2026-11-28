import React from "react";
import { notFound } from "next/navigation";
import { ensureSeeded } from "@/db/seed";
import { getBrandWorkspace, listBrands } from "@/db/repository";
import { StudioWorkspace } from "@/components/studio/StudioWorkspace";

export const dynamic = "force-dynamic";

export default async function StudioPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  ensureSeeded();
  const { slug } = await params;
  const workspace = getBrandWorkspace(slug);
  if (!workspace) {
    notFound();
  }
  const brands = listBrands();

  return (
    <div className="min-h-screen bg-white text-[#111113]">
      <StudioWorkspace initialWorkspace={workspace} allBrands={brands} />
    </div>
  );
}
