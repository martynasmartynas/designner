import { getDb } from "./client";
import { createBrandFromDraft, publishBrandVersion } from "./repository";
import {
  KINETIX_COMPONENTS,
  KINETIX_CONTEXTS,
  KINETIX_QUEUE,
  KINETIX_SEED,
  VESPERA_COMPONENTS,
  VESPERA_SEED,
} from "./seed-data";

export function ensureSeeded(forceReset = false): void {
  const db = getDb();
  if (forceReset) {
    db.exec("DELETE FROM brands;");
    db.exec("DELETE FROM meta WHERE key = 'seeded_v1';");
  }

  const marker = db
    .prepare("SELECT value FROM meta WHERE key = 'seeded_v1'")
    .get() as { value: string } | undefined;

  if (marker?.value === "true" && !forceReset) {
    return;
  }

  const existingCount = db
    .prepare("SELECT COUNT(*) as cnt FROM brands")
    .get() as { cnt: number };

  if (Number(existingCount?.cnt ?? 0) === 0 || forceReset) {
    createBrandFromDraft(VESPERA_SEED, {
      fixedId: "brand-vespera",
      fixedSlug: "vespera",
      components: VESPERA_COMPONENTS,
    });
    publishBrandVersion("vespera", {
      explicitVersion: "1.0.0",
      summary:
        "Initial Vespera Living Brand OS baseline with paper/ink/vermilion tokens and DraftingButton + SpecSheetCard Code Connect mappings.",
      publishedBy: "seed",
    });
    createBrandFromDraft(KINETIX_SEED, {
      fixedId: "brand-kinetix",
      fixedSlug: "kinetix-cloud",
      contexts: KINETIX_CONTEXTS,
      queueItems: KINETIX_QUEUE,
      components: KINETIX_COMPONENTS,
    });
    publishBrandVersion("kinetix-cloud", {
      explicitVersion: "2.0.0",
      summary:
        "Kinetix Cloud v2 multi-context system (Core, Labs, Docs) with TelemetryButton, MetricPanel, and LegacyBanner deprecation.",
      publishedBy: "seed",
    });
  }

  db.prepare(
    "INSERT OR REPLACE INTO meta (key, value) VALUES ('seeded_v1', 'true')"
  ).run();
}

// Allow running directly via `pnpm seed`
const isDirectCli =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv.some((arg) => arg.endsWith("seed.ts"));

if (isDirectCli) {
  const reset = process.argv.includes("--reset");
  ensureSeeded(reset);
  console.log(
    reset
      ? "Designner database reset & seeded (Vespera + Kinetix Cloud)."
      : "Designner database ensured & seeded."
  );
}
