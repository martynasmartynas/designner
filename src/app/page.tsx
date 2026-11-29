import React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  GitPullRequest,
} from "lucide-react";
import { ensureSeeded } from "@/db/seed";
import { getBrandWorkspace, listBrands } from "@/db/repository";
import { ShellHeader } from "@/components/ShellHeader";
import { OnboardingIntake } from "@/components/OnboardingIntake";
import { DeleteBrandButton } from "@/components/DeleteBrandButton";

export const dynamic = "force-dynamic";

export default function HomePage() {
  ensureSeeded();
  const brands = listBrands();
  const enrichedBrands = brands.map((b) => {
    const ws = getBrandWorkspace(b.slug);
    const pendingQueue =
      ws?.reviewQueue.filter((q) => q.status === "pending").length ?? 0;
    return {
      brand: b,
      rulesCount: ws?.rules.length ?? 0,
      contextsCount: ws?.contexts.length ?? 0,
      exemplarsCount: ws?.exemplars.length ?? 0,
      pendingQueue,
    };
  });

  return (
    <div className="min-h-screen bg-white text-[#111113]">
      <ShellHeader />

      <main className="mx-auto max-w-[1200px] px-6 pb-24 pt-10">
        {/* Clean Minimal Hero */}
        <section className="mb-10 border-b border-[#EBEBEF] pb-8">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#E6E6EA] bg-[#FAFAFA] px-3 py-1 text-[12px] font-medium text-[#5C5C66]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#5B52D6]" />
            <span>Living Brand &amp; Design System OS for Humans + Agents</span>
          </div>
          <h1 className="max-w-[26ch] text-3xl font-semibold tracking-[-0.03em] text-[#111113] sm:text-4xl">
            Turn websites and scattered assets into structured brand context
            every agent obeys.
          </h1>
          <p className="mt-3 max-w-[64ch] text-[14px] leading-relaxed text-[#5C5C66]">
            Point Designner at any URL, drop raw assets, or calibrate a 0→1
            identity. Manage your living brand workspace, serve task-scoped
            context over{" "}
            <code className="rounded bg-[#F4F4F6] px-1.5 py-0.5 font-spec text-[12px] text-[#111113]">
              MCP
            </code>{" "}
            &amp;{" "}
            <code className="rounded bg-[#F4F4F6] px-1.5 py-0.5 font-spec text-[12px] text-[#111113]">
              SKILL.md
            </code>
            , and verify generated outputs before shipping.
          </p>
        </section>

        {/* Active Brand Studios */}
        <section className="mb-12">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight text-[#111113]">
                Brand Workspaces ({enrichedBrands.length})
              </h2>
              <p className="mt-0.5 text-[13px] text-[#5C5C66]">
                Open a workspace to browse context files, review agent proposals,
                or verify generated UI and copy.
              </p>
            </div>
          </div>

          {enrichedBrands.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E6E6EA] bg-[#FAFAFA] p-10 text-center">
              <p className="text-[15px] font-semibold text-[#111113]">
                No brand workspaces yet
              </p>
              <p className="mt-1 text-[13px] text-[#5C5C66]">
                Onboard a website, drop assets, or run a 0→1 calibration below
                to create your first workspace.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {enrichedBrands.map(
                ({
                  brand,
                  rulesCount,
                  contextsCount,
                  exemplarsCount,
                  pendingQueue,
                }) => {
                  const accent =
                    brand.tasteSummary.colorProportions[2]?.hex || "#5B52D6";
                  const initial =
                    brand.name.trim().charAt(0).toUpperCase() || "B";

                  return (
                    <div
                      key={brand.id}
                      className="group flex flex-col justify-between overflow-hidden rounded-xl border border-[#E6E6EA] bg-white transition-all hover:border-[#C8C8D0] hover:shadow-[0_6px_20px_rgba(0,0,0,0.05)]"
                    >
                      <Link
                        href={`/studio/${brand.slug}`}
                        className="block flex-1 p-5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-black/10 text-[13px] font-semibold text-white"
                              style={{ backgroundColor: accent }}
                            >
                              {initial}
                            </span>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-[15px] font-semibold text-[#111113]">
                                  {brand.name}
                                </span>
                                <span className="rounded-full bg-[#F4F4F6] px-2 py-0.5 text-[11px] font-medium text-[#5C5C66]">
                                  {brand.mode === "enterprise" ? (
                                    <span className="inline-flex items-center gap-1">
                                      <Building2 className="h-2.5 w-2.5" />{" "}
                                      Enterprise
                                    </span>
                                  ) : (
                                    "Startup"
                                  )}
                                </span>
                              </div>
                              {brand.sourceUrl && (
                                <div className="mt-0.5 font-spec text-[11px] text-[#8E8E98]">
                                  {brand.sourceUrl}
                                </div>
                              )}
                            </div>
                          </div>

                          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#EBEBEF] text-[#8E8E98] transition-colors group-hover:border-[#111113] group-hover:text-[#111113]">
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </span>
                        </div>

                        <p className="mt-3 text-[13px] font-medium text-[#111113]">
                          {brand.tagline}
                        </p>
                        <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-[#5C5C66]">
                          {brand.tasteSummary.philosophy}
                        </p>

                        {/* Proportion Swatch Bar */}
                        <div className="mt-4 flex h-1.5 w-full overflow-hidden rounded-full bg-[#F4F4F6]">
                          {brand.tasteSummary.colorProportions.map(
                            (cp, idx) => (
                              <div
                                key={`${brand.id}-${cp.hex}-${idx}`}
                                style={{
                                  width: `${Math.max(cp.percentage, 5)}%`,
                                  backgroundColor: cp.hex,
                                }}
                              />
                            )
                          )}
                        </div>
                      </Link>

                      {/* Footer Telemetry */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F0F0F3] bg-[#FAFAFA] px-5 py-2.5 text-[12px] text-[#5C5C66]">
                        <div className="flex items-center gap-3">
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" />
                            {rulesCount} rules
                          </span>
                          <span className="text-[#8E8E98]">
                            · {exemplarsCount} exemplars
                          </span>
                          {contextsCount > 0 && (
                            <span className="text-[#8E8E98]">
                              · {contextsCount} contexts
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <DeleteBrandButton
                            slug={brand.slug}
                            brandId={brand.id}
                            brandName={brand.name}
                            compact
                          />
                          {pendingQueue > 0 ? (
                            <Link
                              href={`/studio/${brand.slug}`}
                              className="inline-flex items-center gap-1 rounded-full bg-[#ECEAFE] px-2.5 py-0.5 text-[11px] font-semibold text-[#5B52D6]"
                            >
                              <GitPullRequest className="h-3 w-3" />
                              {pendingQueue} changes
                            </Link>
                          ) : (
                            <Link
                              href={`/studio/${brand.slug}`}
                              className="text-[12px] font-medium text-[#111113] hover:text-[#5B52D6]"
                            >
                              Open →
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          )}
        </section>

        {/* Onboarding Intake */}
        <section>
          <div className="mb-4">
            <h2 className="text-[15px] font-semibold tracking-tight text-[#111113]">
              Onboard a New Brand
            </h2>
            <p className="mt-0.5 text-[13px] text-[#5C5C66]">
              Works with sparse 1-page sites, rich design systems, or zero
              existing assets.
            </p>
          </div>
          <OnboardingIntake />
        </section>
      </main>
    </div>
  );
}
