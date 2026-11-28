import React from "react";
import { notFound } from "next/navigation";
import { ensureSeeded } from "@/db/seed";
import { getBrandWorkspace } from "@/db/repository";
import { BrandPortalView } from "@/components/portal/BrandPortalView";

export const dynamic = "force-dynamic";

export default async function BrandPortalPage({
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

  return <BrandPortalView workspace={workspace} />;
}
