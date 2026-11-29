import { randomUUID } from "node:crypto";
import { getDb } from "./client";
import type {
  Brand,
  BrandAsset,
  BrandComponent,
  BrandComponentInput,
  BrandContext,
  BrandContextOverrides,
  BrandMode,
  BrandRule,
  BrandVersion,
  BrandVersionDiff,
  BrandVersionSnapshot,
  ComponentCategory,
  ComponentFramework,
  ComponentProp,
  ComponentStatus,
  Exemplar,
  ExemplarAnnotation,
  FullBrandWorkspace,
  IngestionCandidate,
  OnboardingDraft,
  PublishVersionInput,
  ReviewQueueItem,
  RuleCategory,
  RuleOrigin,
  RuleStrictness,
  TasteSummary,
  VerificationReport,
  VerificationRun,
  ArtifactType,
} from "@/lib/types";
import {
  buildVersionSnapshot,
  bumpSemver,
  computeVersionDiff,
  renderChangelogMarkdown,
} from "@/lib/versioning";

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function slugify(input: string): string {
  const cleaned = input
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned || `brand-${Date.now().toString(36)}`;
}

export function ensureUniqueSlug(desired: string): string {
  const db = getDb();
  const base = slugify(desired);
  let candidate = base;
  let counter = 2;
  while (
    db.prepare("SELECT 1 FROM brands WHERE slug = ?").get(candidate) !==
    undefined
  ) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

function mapBrandRow(row: Record<string, unknown>): Brand {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    sourceUrl: row.source_url ? String(row.source_url) : null,
    tagline: String(row.tagline ?? ""),
    mode: (row.mode as BrandMode) || "startup",
    tasteSummary: parseJson<TasteSummary>(
      String(row.taste_summary_json ?? "{}"),
      {
        philosophy: "",
        audience: "",
        keywords: [],
        antiKeywords: [],
        tensions: [],
        colorProportions: [],
        voiceSliders: [],
        bannedWords: [],
        voiceDo: [],
        voiceDont: [],
      }
    ),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function listBrands(): Brand[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM brands ORDER BY updated_at DESC")
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapBrandRow);
}

export function getBrandBySlug(slug: string): Brand | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM brands WHERE slug = ?")
    .get(slug) as Record<string, unknown> | undefined;
  return row ? mapBrandRow(row) : null;
}

export function getBrandWorkspace(slug: string): FullBrandWorkspace | null {
  const brand = getBrandBySlug(slug);
  if (!brand) return null;
  const db = getDb();

  const contextRows = db
    .prepare("SELECT * FROM brand_contexts WHERE brand_id = ? ORDER BY name ASC")
    .all(brand.id) as Array<Record<string, unknown>>;
  const contexts: BrandContext[] = contextRows.map((r) => ({
    id: String(r.id),
    brandId: String(r.brand_id),
    slug: String(r.slug),
    name: String(r.name),
    kind: r.kind as BrandContext["kind"],
    description: String(r.description ?? ""),
    overrides: parseJson<BrandContextOverrides>(
      String(r.overrides_json ?? "{}"),
      {}
    ),
  }));

  const ruleRows = db
    .prepare(
      "SELECT * FROM brand_rules WHERE brand_id = ? ORDER BY category ASC, sort_order ASC, name ASC"
    )
    .all(brand.id) as Array<Record<string, unknown>>;
  const rules: BrandRule[] = ruleRows.map((r) => ({
    id: String(r.id),
    brandId: String(r.brand_id),
    contextId: r.context_id ? String(r.context_id) : null,
    category: r.category as RuleCategory,
    key: String(r.key),
    name: String(r.name),
    value: parseJson<Record<string, unknown>>(String(r.value_json ?? "{}"), {}),
    guidance: String(r.guidance ?? ""),
    antiPattern: String(r.anti_pattern ?? ""),
    strictness: (r.strictness as RuleStrictness) || "guided",
    origin: (r.origin as RuleOrigin) || "manual",
    confidence: Number(r.confidence ?? 1),
    sourceNote: String(r.source_note ?? ""),
    sortOrder: Number(r.sort_order ?? 0),
  }));

  const assetRows = db
    .prepare("SELECT * FROM brand_assets WHERE brand_id = ? ORDER BY kind ASC, title ASC")
    .all(brand.id) as Array<Record<string, unknown>>;
  const assets: BrandAsset[] = assetRows.map((r) => ({
    id: String(r.id),
    brandId: String(r.brand_id),
    contextId: r.context_id ? String(r.context_id) : null,
    kind: r.kind as BrandAsset["kind"],
    title: String(r.title),
    mimeType: String(r.mime_type),
    content: String(r.content),
    usageGuidance: String(r.usage_guidance ?? ""),
    doNotRules: String(r.do_not_rules ?? ""),
  }));

  const exemplarRows = db
    .prepare("SELECT * FROM exemplars WHERE brand_id = ?")
    .all(brand.id) as Array<Record<string, unknown>>;
  const exemplars: Exemplar[] = exemplarRows.map((r) => ({
    id: String(r.id),
    brandId: String(r.brand_id),
    contextId: r.context_id ? String(r.context_id) : null,
    title: String(r.title),
    artifactType: r.artifact_type as ArtifactType,
    verdict: (r.verdict as Exemplar["verdict"]) || "exemplary",
    content: String(r.content),
    previewDataUrl: r.preview_data_url ? String(r.preview_data_url) : null,
    annotations: parseJson<ExemplarAnnotation[]>(
      String(r.annotations_json ?? "[]"),
      []
    ),
  }));

  const candidateRows = db
    .prepare("SELECT * FROM ingestion_candidates WHERE brand_id = ?")
    .all(brand.id) as Array<Record<string, unknown>>;
  const ingestionCandidates: IngestionCandidate[] = candidateRows.map((r) => ({
    id: String(r.id),
    brandId: String(r.brand_id),
    bucket: r.bucket as IngestionCandidate["bucket"],
    category: r.category as IngestionCandidate["category"],
    title: String(r.title),
    rawValue: String(r.raw_value),
    reason: String(r.reason ?? ""),
    status: (r.status as IngestionCandidate["status"]) || "pending",
  }));

  const queueRows = db
    .prepare(
      "SELECT * FROM review_queue WHERE brand_id = ? ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC"
    )
    .all(brand.id) as Array<Record<string, unknown>>;
  const reviewQueue: ReviewQueueItem[] = queueRows.map((r) => ({
    id: String(r.id),
    brandId: String(r.brand_id),
    kind: r.kind as ReviewQueueItem["kind"],
    title: String(r.title),
    category: String(r.category),
    summary: String(r.summary),
    payload: parseJson<Record<string, unknown>>(
      String(r.payload_json ?? "{}"),
      {}
    ),
    confidence: Number(r.confidence ?? 0.5),
    submittedBy: String(r.submitted_by ?? "agent"),
    status: (r.status as ReviewQueueItem["status"]) || "pending",
    resolutionNote: r.resolution_note ? String(r.resolution_note) : null,
    createdAt: String(r.created_at),
    resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
  }));

  const runRows = db
    .prepare(
      "SELECT * FROM verification_runs WHERE brand_id = ? ORDER BY created_at DESC LIMIT 25"
    )
    .all(brand.id) as Array<Record<string, unknown>>;
  const verificationRuns: VerificationRun[] = runRows.map((r) => ({
    id: String(r.id),
    brandId: String(r.brand_id),
    contextId: r.context_id ? String(r.context_id) : null,
    artifactType: r.artifact_type as ArtifactType,
    prompt: String(r.prompt ?? ""),
    inputSummary: String(r.input_summary ?? ""),
    report: parseJson<VerificationReport>(String(r.report_json), {
      overallScore: 0,
      passed: false,
      needsHumanReview: false,
      escalationReason: null,
      judgeConfidence: 0,
      judgeMode: "heuristic_fallback",
      deterministicChecks: [],
      tasteScores: {
        visualCoherence: 0,
        voiceAuthenticity: 0,
        craftAndRestraint: 0,
        unmistakablyBrand: 0,
      },
      strengths: [],
      issues: [],
      summary: "",
    }),
    autoFixed: Boolean(r.auto_fixed),
    createdAt: String(r.created_at),
  }));

  const componentRows = db
    .prepare(
      "SELECT * FROM brand_components WHERE brand_id = ? ORDER BY CASE status WHEN 'stable' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END, category ASC, name ASC"
    )
    .all(brand.id) as Array<Record<string, unknown>>;
  const components: BrandComponent[] = componentRows.map(mapComponentRow);

  const versionRows = db
    .prepare(
      "SELECT * FROM brand_versions WHERE brand_id = ? ORDER BY created_at DESC, rowid DESC"
    )
    .all(brand.id) as Array<Record<string, unknown>>;
  const versions: BrandVersion[] = versionRows.map(mapVersionRow);
  const currentVersion = versions[0]?.version ?? "0.1.0";

  return {
    brand,
    currentVersion,
    contexts,
    rules,
    components,
    versions,
    assets,
    exemplars,
    ingestionCandidates,
    reviewQueue,
    verificationRuns,
  };
}

function mapVersionRow(r: Record<string, unknown>): BrandVersion {
  return {
    id: String(r.id),
    brandId: String(r.brand_id),
    version: String(r.version),
    summary: String(r.summary ?? ""),
    changelogMd: String(r.changelog_md ?? ""),
    snapshot: parseJson<BrandVersionSnapshot>(
      String(r.snapshot_json ?? "{}"),
      {
        brand: {
          slug: "",
          name: "",
          tagline: "",
          mode: "startup",
          tasteSummary: {
            philosophy: "",
            audience: "",
            keywords: [],
            antiKeywords: [],
            tensions: [],
            colorProportions: [],
            voiceSliders: [],
            bannedWords: [],
            voiceDo: [],
            voiceDont: [],
          },
        },
        contexts: [],
        rules: [],
        components: [],
      }
    ),
    publishedBy: String(r.published_by ?? "studio"),
    createdAt: String(r.created_at),
  };
}

function mapComponentRow(r: Record<string, unknown>): BrandComponent {
  return {
    id: String(r.id),
    brandId: String(r.brand_id),
    contextId: r.context_id ? String(r.context_id) : null,
    slug: String(r.slug),
    name: String(r.name),
    category: ((r.category as ComponentCategory) || "component"),
    description: String(r.description ?? ""),
    status: ((r.status as ComponentStatus) || "stable"),
    deprecatedReason: r.deprecated_reason ? String(r.deprecated_reason) : null,
    replacementSlug: r.replacement_slug ? String(r.replacement_slug) : null,
    figmaNodeUrl: r.figma_node_url ? String(r.figma_node_url) : null,
    storybookUrl: r.storybook_url ? String(r.storybook_url) : null,
    importPath: String(r.import_path ?? ""),
    framework: ((r.framework as ComponentFramework) || "react"),
    propsSchema: parseJson<ComponentProp[]>(
      String(r.props_schema_json ?? "[]"),
      []
    ),
    usageDo: String(r.usage_do ?? ""),
    usageDont: String(r.usage_dont ?? ""),
    a11yRequirements: String(r.a11y_requirements ?? ""),
    tokenKeys: parseJson<string[]>(String(r.token_keys_json ?? "[]"), []),
    exampleCode: String(r.example_code ?? ""),
    updatedAt: String(r.updated_at),
  };
}

export function touchBrand(brandId: string): void {
  const db = getDb();
  db.prepare("UPDATE brands SET updated_at = ? WHERE id = ?").run(
    new Date().toISOString(),
    brandId
  );
}

export function createBrandFromDraft(
  draft: OnboardingDraft,
  options?: {
    fixedId?: string;
    fixedSlug?: string;
    contexts?: Array<Omit<BrandContext, "id" | "brandId">>;
    queueItems?: Array<
      Omit<ReviewQueueItem, "id" | "brandId" | "createdAt" | "resolvedAt">
    >;
    components?: BrandComponentInput[];
  }
): Brand {
  const db = getDb();
  const now = new Date().toISOString();
  const brandId = options?.fixedId ?? randomUUID();
  const slug = options?.fixedSlug ?? ensureUniqueSlug(draft.slug || draft.name);

  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO brands (id, slug, name, source_url, tagline, mode, taste_summary_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      brandId,
      slug,
      draft.name,
      draft.sourceUrl ?? null,
      draft.tagline,
      draft.mode,
      JSON.stringify(draft.tasteSummary),
      now,
      now
    );

    const insertRule = db.prepare(
      `INSERT INTO brand_rules
       (id, brand_id, context_id, category, key, name, value_json, guidance, anti_pattern, strictness, origin, confidence, source_note, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const rule of draft.rules) {
      insertRule.run(
        randomUUID(),
        brandId,
        null,
        rule.category,
        rule.key,
        rule.name,
        JSON.stringify(rule.value),
        rule.guidance,
        rule.antiPattern,
        rule.strictness,
        rule.origin,
        rule.confidence,
        rule.sourceNote,
        rule.sortOrder
      );
    }

    const insertAsset = db.prepare(
      `INSERT INTO brand_assets
       (id, brand_id, context_id, kind, title, mime_type, content, usage_guidance, do_not_rules)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const asset of draft.assets) {
      insertAsset.run(
        randomUUID(),
        brandId,
        null,
        asset.kind,
        asset.title,
        asset.mimeType,
        asset.content,
        asset.usageGuidance,
        asset.doNotRules
      );
    }

    const insertExemplar = db.prepare(
      `INSERT INTO exemplars
       (id, brand_id, context_id, title, artifact_type, verdict, content, preview_data_url, annotations_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const ex of draft.exemplars) {
      insertExemplar.run(
        randomUUID(),
        brandId,
        null,
        ex.title,
        ex.artifactType,
        ex.verdict,
        ex.content,
        ex.previewDataUrl ?? null,
        JSON.stringify(ex.annotations)
      );
    }

    const insertCandidate = db.prepare(
      `INSERT INTO ingestion_candidates
       (id, brand_id, bucket, category, title, raw_value, reason, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const cand of draft.candidates) {
      insertCandidate.run(
        randomUUID(),
        brandId,
        cand.bucket,
        cand.category,
        cand.title,
        cand.rawValue,
        cand.reason,
        cand.status
      );
    }

    if (options?.contexts?.length) {
      const insertCtx = db.prepare(
        `INSERT INTO brand_contexts (id, brand_id, slug, name, kind, description, overrides_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const ctx of options.contexts) {
        insertCtx.run(
          randomUUID(),
          brandId,
          ctx.slug,
          ctx.name,
          ctx.kind,
          ctx.description,
          JSON.stringify(ctx.overrides)
        );
      }
    }

    if (options?.queueItems?.length) {
      const insertQueue = db.prepare(
        `INSERT INTO review_queue
         (id, brand_id, kind, title, category, summary, payload_json, confidence, submitted_by, status, resolution_note, created_at, resolved_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const item of options.queueItems) {
        insertQueue.run(
          randomUUID(),
          brandId,
          item.kind,
          item.title,
          item.category,
          item.summary,
          JSON.stringify(item.payload),
          item.confidence,
          item.submittedBy,
          item.status,
          item.resolutionNote ?? null,
          now,
          null
        );
      }
    }

    if (options?.components?.length) {
      const insertComponent = db.prepare(
        `INSERT INTO brand_components
         (id, brand_id, context_id, slug, name, category, description, status, deprecated_reason, replacement_slug, figma_node_url, storybook_url, import_path, framework, props_schema_json, usage_do, usage_dont, a11y_requirements, token_keys_json, example_code, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const comp of options.components) {
        insertComponent.run(
          comp.id ?? randomUUID(),
          brandId,
          comp.contextId ?? null,
          comp.slug || slugify(comp.name),
          comp.name,
          comp.category ?? "component",
          comp.description ?? "",
          comp.status ?? "stable",
          comp.deprecatedReason ?? null,
          comp.replacementSlug ?? null,
          comp.figmaNodeUrl ?? null,
          comp.storybookUrl ?? null,
          comp.importPath ?? "",
          comp.framework ?? "react",
          JSON.stringify(comp.propsSchema ?? []),
          comp.usageDo ?? "",
          comp.usageDont ?? "",
          comp.a11yRequirements ?? "",
          JSON.stringify(comp.tokenKeys ?? []),
          comp.exampleCode ?? "",
          now
        );
      }
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return getBrandBySlug(slug)!;
}

export function updateBrand(
  slug: string,
  patch: {
    name?: string;
    tagline?: string;
    mode?: BrandMode;
    sourceUrl?: string | null;
    tasteSummary?: TasteSummary;
  }
): Brand | null {
  const existing = getBrandBySlug(slug);
  if (!existing) return null;
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE brands
     SET name = ?, tagline = ?, mode = ?, source_url = ?, taste_summary_json = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    patch.name ?? existing.name,
    patch.tagline ?? existing.tagline,
    patch.mode ?? existing.mode,
    patch.sourceUrl !== undefined ? patch.sourceUrl : existing.sourceUrl,
    JSON.stringify(patch.tasteSummary ?? existing.tasteSummary),
    now,
    existing.id
  );
  return getBrandBySlug(slug);
}

export function deleteBrand(slug: string): boolean {
  const db = getDb();
  const row = db
    .prepare("SELECT id FROM brands WHERE slug = ?")
    .get(slug) as { id?: string } | undefined;
  if (!row?.id) return false;

  const brandId = String(row.id);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("BEGIN;");
  try {
    const childTables = [
      "brand_contexts",
      "brand_rules",
      "brand_assets",
      "exemplars",
      "ingestion_candidates",
      "review_queue",
      "verification_runs",
      "brand_components",
      "brand_versions",
    ];
    for (const table of childTables) {
      db.prepare(`DELETE FROM ${table} WHERE brand_id = ?`).run(brandId);
    }
    const res = db.prepare("DELETE FROM brands WHERE id = ?").run(brandId);
    db.exec("COMMIT;");
    return Number(res.changes ?? 0) > 0;
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
}

export function upsertRule(
  brandId: string,
  rule: Omit<BrandRule, "id" | "brandId"> & { id?: string }
): BrandRule {
  const db = getDb();
  const id = rule.id || randomUUID();
  const existing = db
    .prepare("SELECT id FROM brand_rules WHERE id = ? AND brand_id = ?")
    .get(id, brandId);

  if (existing) {
    db.prepare(
      `UPDATE brand_rules
       SET context_id = ?, category = ?, key = ?, name = ?, value_json = ?, guidance = ?, anti_pattern = ?, strictness = ?, origin = ?, confidence = ?, source_note = ?, sort_order = ?
       WHERE id = ? AND brand_id = ?`
    ).run(
      rule.contextId ?? null,
      rule.category,
      rule.key,
      rule.name,
      JSON.stringify(rule.value),
      rule.guidance,
      rule.antiPattern,
      rule.strictness,
      rule.origin,
      rule.confidence,
      rule.sourceNote,
      rule.sortOrder,
      id,
      brandId
    );
  } else {
    db.prepare(
      `INSERT INTO brand_rules
       (id, brand_id, context_id, category, key, name, value_json, guidance, anti_pattern, strictness, origin, confidence, source_note, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      brandId,
      rule.contextId ?? null,
      rule.category,
      rule.key,
      rule.name,
      JSON.stringify(rule.value),
      rule.guidance,
      rule.antiPattern,
      rule.strictness,
      rule.origin,
      rule.confidence,
      rule.sourceNote,
      rule.sortOrder
    );
  }
  touchBrand(brandId);
  return {
    id,
    brandId,
    contextId: rule.contextId ?? null,
    category: rule.category,
    key: rule.key,
    name: rule.name,
    value: rule.value,
    guidance: rule.guidance,
    antiPattern: rule.antiPattern,
    strictness: rule.strictness,
    origin: rule.origin,
    confidence: rule.confidence,
    sourceNote: rule.sourceNote,
    sortOrder: rule.sortOrder,
  };
}

export function deleteRule(brandId: string, ruleId: string): boolean {
  const db = getDb();
  const res = db
    .prepare("DELETE FROM brand_rules WHERE id = ? AND brand_id = ?")
    .run(ruleId, brandId);
  if (Number(res.changes ?? 0) > 0) {
    touchBrand(brandId);
    return true;
  }
  return false;
}

export function upsertAsset(
  brandId: string,
  asset: Omit<BrandAsset, "id" | "brandId"> & { id?: string }
): BrandAsset {
  const db = getDb();
  const id = asset.id || randomUUID();
  const existing = db
    .prepare("SELECT id FROM brand_assets WHERE id = ? AND brand_id = ?")
    .get(id, brandId);
  if (existing) {
    db.prepare(
      `UPDATE brand_assets
       SET context_id = ?, kind = ?, title = ?, mime_type = ?, content = ?, usage_guidance = ?, do_not_rules = ?
       WHERE id = ? AND brand_id = ?`
    ).run(
      asset.contextId ?? null,
      asset.kind,
      asset.title,
      asset.mimeType,
      asset.content,
      asset.usageGuidance,
      asset.doNotRules,
      id,
      brandId
    );
  } else {
    db.prepare(
      `INSERT INTO brand_assets
       (id, brand_id, context_id, kind, title, mime_type, content, usage_guidance, do_not_rules)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      brandId,
      asset.contextId ?? null,
      asset.kind,
      asset.title,
      asset.mimeType,
      asset.content,
      asset.usageGuidance,
      asset.doNotRules
    );
  }
  touchBrand(brandId);
  return {
    id,
    brandId,
    contextId: asset.contextId ?? null,
    kind: asset.kind,
    title: asset.title,
    mimeType: asset.mimeType,
    content: asset.content,
    usageGuidance: asset.usageGuidance,
    doNotRules: asset.doNotRules,
  };
}

export function deleteAsset(brandId: string, assetId: string): boolean {
  const db = getDb();
  const res = db
    .prepare("DELETE FROM brand_assets WHERE id = ? AND brand_id = ?")
    .run(assetId, brandId);
  if (Number(res.changes ?? 0) > 0) {
    touchBrand(brandId);
    return true;
  }
  return false;
}

export function upsertExemplar(
  brandId: string,
  ex: Omit<Exemplar, "id" | "brandId"> & { id?: string }
): Exemplar {
  const db = getDb();
  const id = ex.id || randomUUID();
  const existing = db
    .prepare("SELECT id FROM exemplars WHERE id = ? AND brand_id = ?")
    .get(id, brandId);
  if (existing) {
    db.prepare(
      `UPDATE exemplars
       SET context_id = ?, title = ?, artifact_type = ?, verdict = ?, content = ?, preview_data_url = ?, annotations_json = ?
       WHERE id = ? AND brand_id = ?`
    ).run(
      ex.contextId ?? null,
      ex.title,
      ex.artifactType,
      ex.verdict,
      ex.content,
      ex.previewDataUrl ?? null,
      JSON.stringify(ex.annotations),
      id,
      brandId
    );
  } else {
    db.prepare(
      `INSERT INTO exemplars
       (id, brand_id, context_id, title, artifact_type, verdict, content, preview_data_url, annotations_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      brandId,
      ex.contextId ?? null,
      ex.title,
      ex.artifactType,
      ex.verdict,
      ex.content,
      ex.previewDataUrl ?? null,
      JSON.stringify(ex.annotations)
    );
  }
  touchBrand(brandId);
  return {
    id,
    brandId,
    contextId: ex.contextId ?? null,
    title: ex.title,
    artifactType: ex.artifactType,
    verdict: ex.verdict,
    content: ex.content,
    previewDataUrl: ex.previewDataUrl ?? null,
    annotations: ex.annotations,
  };
}

export function deleteExemplar(brandId: string, exemplarId: string): boolean {
  const db = getDb();
  const res = db
    .prepare("DELETE FROM exemplars WHERE id = ? AND brand_id = ?")
    .run(exemplarId, brandId);
  if (Number(res.changes ?? 0) > 0) {
    touchBrand(brandId);
    return true;
  }
  return false;
}

export function upsertContext(
  brandId: string,
  ctx: Omit<BrandContext, "id" | "brandId"> & { id?: string }
): BrandContext {
  const db = getDb();
  const id = ctx.id || randomUUID();
  const ctxSlug = slugify(ctx.slug || ctx.name);
  const existing = db
    .prepare("SELECT id FROM brand_contexts WHERE id = ? AND brand_id = ?")
    .get(id, brandId);
  if (existing) {
    db.prepare(
      `UPDATE brand_contexts
       SET slug = ?, name = ?, kind = ?, description = ?, overrides_json = ?
       WHERE id = ? AND brand_id = ?`
    ).run(
      ctxSlug,
      ctx.name,
      ctx.kind,
      ctx.description,
      JSON.stringify(ctx.overrides),
      id,
      brandId
    );
  } else {
    db.prepare(
      `INSERT INTO brand_contexts (id, brand_id, slug, name, kind, description, overrides_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      brandId,
      ctxSlug,
      ctx.name,
      ctx.kind,
      ctx.description,
      JSON.stringify(ctx.overrides)
    );
  }
  touchBrand(brandId);
  return {
    id,
    brandId,
    slug: ctxSlug,
    name: ctx.name,
    kind: ctx.kind,
    description: ctx.description,
    overrides: ctx.overrides,
  };
}

export function deleteContext(brandId: string, contextId: string): boolean {
  const db = getDb();
  const res = db
    .prepare("DELETE FROM brand_contexts WHERE id = ? AND brand_id = ?")
    .run(contextId, brandId);
  if (Number(res.changes ?? 0) > 0) {
    touchBrand(brandId);
    return true;
  }
  return false;
}

export function updateCandidateStatus(
  brandId: string,
  candidateId: string,
  status: IngestionCandidate["status"]
): boolean {
  const db = getDb();
  const res = db
    .prepare(
      "UPDATE ingestion_candidates SET status = ? WHERE id = ? AND brand_id = ?"
    )
    .run(status, candidateId, brandId);
  return Number(res.changes ?? 0) > 0;
}

export function createReviewQueueItem(
  brandId: string,
  item: Omit<ReviewQueueItem, "id" | "brandId" | "status" | "resolutionNote" | "createdAt" | "resolvedAt">
): ReviewQueueItem {
  const db = getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO review_queue
     (id, brand_id, kind, title, category, summary, payload_json, confidence, submitted_by, status, resolution_note, created_at, resolved_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL, ?, NULL)`
  ).run(
    id,
    brandId,
    item.kind,
    item.title,
    item.category,
    item.summary,
    JSON.stringify(item.payload),
    item.confidence,
    item.submittedBy,
    now
  );
  touchBrand(brandId);
  return {
    id,
    brandId,
    kind: item.kind,
    title: item.title,
    category: item.category,
    summary: item.summary,
    payload: item.payload,
    confidence: item.confidence,
    submittedBy: item.submittedBy,
    status: "pending",
    resolutionNote: null,
    createdAt: now,
    resolvedAt: null,
  };
}

export function resolveReviewQueueItem(
  brandId: string,
  itemId: string,
  decision: "approved" | "rejected",
  resolutionNote?: string
): ReviewQueueItem | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM review_queue WHERE id = ? AND brand_id = ?")
    .get(itemId, brandId) as Record<string, unknown> | undefined;
  if (!row) return null;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE review_queue SET status = ?, resolution_note = ?, resolved_at = ? WHERE id = ? AND brand_id = ?`
  ).run(decision, resolutionNote ?? null, now, itemId, brandId);

  const payload = parseJson<Record<string, unknown>>(
    String(row.payload_json ?? "{}"),
    {}
  );

  // If this was an approved agent proposal carrying a proposedRule, materialize it directly into the brand!
  if (
    decision === "approved" &&
    row.kind === "agent_proposal" &&
    payload.proposedRule &&
    typeof payload.proposedRule === "object"
  ) {
    const pr = payload.proposedRule as Record<string, unknown>;
    upsertRule(brandId, {
      contextId: null,
      category: (pr.category as RuleCategory) || "voice",
      key: String(pr.key || slugify(String(row.title))),
      name: String(pr.name || row.title),
      value:
        pr.value && typeof pr.value === "object"
          ? (pr.value as Record<string, unknown>)
          : { detail: String(pr.value ?? row.summary) },
      guidance: String(pr.guidance || row.summary),
      antiPattern: String(pr.antiPattern || ""),
      strictness: (pr.strictness as RuleStrictness) || "guided",
      origin: "agent_proposed",
      confidence: Number(row.confidence ?? 0.85),
      sourceNote: `Approved from ${String(row.submitted_by ?? "agent")} proposal`,
      sortOrder: 90,
    });
  }

  touchBrand(brandId);
  return {
    id: String(row.id),
    brandId: String(row.brand_id),
    kind: row.kind as ReviewQueueItem["kind"],
    title: String(row.title),
    category: String(row.category),
    summary: String(row.summary),
    payload,
    confidence: Number(row.confidence ?? 0.5),
    submittedBy: String(row.submitted_by ?? "agent"),
    status: decision,
    resolutionNote: resolutionNote ?? null,
    createdAt: String(row.created_at),
    resolvedAt: now,
  };
}

export function saveVerificationRun(
  brandId: string,
  run: {
    contextId?: string | null;
    artifactType: ArtifactType;
    prompt: string;
    inputSummary: string;
    report: VerificationReport;
    autoFixed?: boolean;
  }
): VerificationRun {
  const db = getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO verification_runs
     (id, brand_id, context_id, artifact_type, prompt, input_summary, report_json, auto_fixed, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    brandId,
    run.contextId ?? null,
    run.artifactType,
    run.prompt,
    run.inputSummary,
    JSON.stringify(run.report),
    run.autoFixed ? 1 : 0,
    now
  );

  // Automatically escalate borderline subjective judgment calls to Human Review Queue
  if (run.report.needsHumanReview) {
    createReviewQueueItem(brandId, {
      kind: "escalation",
      title: `Human review needed: ${run.artifactType.replace("_", " ")} (${run.report.overallScore}/100)`,
      category: "verification_escalation",
      summary:
        run.report.escalationReason ||
        "Output contains subjective taste trade-offs or low judge confidence.",
      payload: {
        verificationRunId: id,
        prompt: run.prompt,
        inputSummary: run.inputSummary,
        overallScore: run.report.overallScore,
        tasteScores: run.report.tasteScores,
        issues: run.report.issues,
      },
      confidence: run.report.judgeConfidence,
      submittedBy: "hybrid_critic",
    });
  }

  return {
    id,
    brandId,
    contextId: run.contextId ?? null,
    artifactType: run.artifactType,
    prompt: run.prompt,
    inputSummary: run.inputSummary,
    report: run.report,
    autoFixed: Boolean(run.autoFixed),
    createdAt: now,
  };
}

export function listComponents(brandId: string): BrandComponent[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT * FROM brand_components WHERE brand_id = ? ORDER BY CASE status WHEN 'stable' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END, category ASC, name ASC"
    )
    .all(brandId) as Array<Record<string, unknown>>;
  return rows.map(mapComponentRow);
}

export function getComponentBySlug(
  brandId: string,
  componentSlug: string
): BrandComponent | null {
  const db = getDb();
  const row = db
    .prepare(
      "SELECT * FROM brand_components WHERE brand_id = ? AND slug = ?"
    )
    .get(brandId, componentSlug) as Record<string, unknown> | undefined;
  return row ? mapComponentRow(row) : null;
}

export function upsertComponent(
  brandId: string,
  input: BrandComponentInput
): BrandComponent {
  const db = getDb();
  const now = new Date().toISOString();
  const compSlug = input.slug ? slugify(input.slug) : slugify(input.name);

  const existing = (input.id
    ? db
        .prepare("SELECT * FROM brand_components WHERE id = ? AND brand_id = ?")
        .get(input.id, brandId)
    : db
        .prepare(
          "SELECT * FROM brand_components WHERE brand_id = ? AND slug = ?"
        )
        .get(brandId, compSlug)) as Record<string, unknown> | undefined;

  if (existing) {
    const id = String(existing.id);
    db.prepare(
      `UPDATE brand_components
       SET context_id = ?, slug = ?, name = ?, category = ?, description = ?,
           status = ?, deprecated_reason = ?, replacement_slug = ?,
           figma_node_url = ?, storybook_url = ?, import_path = ?, framework = ?,
           props_schema_json = ?, usage_do = ?, usage_dont = ?, a11y_requirements = ?,
           token_keys_json = ?, example_code = ?, updated_at = ?
       WHERE id = ? AND brand_id = ?`
    ).run(
      input.contextId ?? null,
      compSlug,
      input.name,
      input.category ?? "component",
      input.description ?? "",
      input.status ?? "stable",
      input.deprecatedReason ?? null,
      input.replacementSlug ?? null,
      input.figmaNodeUrl ?? null,
      input.storybookUrl ?? null,
      input.importPath ?? "",
      input.framework ?? "react",
      JSON.stringify(input.propsSchema ?? []),
      input.usageDo ?? "",
      input.usageDont ?? "",
      input.a11yRequirements ?? "",
      JSON.stringify(input.tokenKeys ?? []),
      input.exampleCode ?? "",
      now,
      id,
      brandId
    );
    touchBrand(brandId);
    const updated = db
      .prepare("SELECT * FROM brand_components WHERE id = ?")
      .get(id) as Record<string, unknown>;
    return mapComponentRow(updated);
  }

  const id = input.id ?? randomUUID();
  db.prepare(
    `INSERT INTO brand_components
     (id, brand_id, context_id, slug, name, category, description, status, deprecated_reason, replacement_slug, figma_node_url, storybook_url, import_path, framework, props_schema_json, usage_do, usage_dont, a11y_requirements, token_keys_json, example_code, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    brandId,
    input.contextId ?? null,
    compSlug,
    input.name,
    input.category ?? "component",
    input.description ?? "",
    input.status ?? "stable",
    input.deprecatedReason ?? null,
    input.replacementSlug ?? null,
    input.figmaNodeUrl ?? null,
    input.storybookUrl ?? null,
    input.importPath ?? "",
    input.framework ?? "react",
    JSON.stringify(input.propsSchema ?? []),
    input.usageDo ?? "",
    input.usageDont ?? "",
    input.a11yRequirements ?? "",
    JSON.stringify(input.tokenKeys ?? []),
    input.exampleCode ?? "",
    now
  );
  touchBrand(brandId);
  const created = db
    .prepare("SELECT * FROM brand_components WHERE id = ?")
    .get(id) as Record<string, unknown>;
  return mapComponentRow(created);
}

export function deprecateComponent(
  brandId: string,
  componentIdOrSlug: string,
  reason: string,
  replacementSlug?: string | null
): BrandComponent | null {
  const db = getDb();
  const existing = db
    .prepare(
      "SELECT * FROM brand_components WHERE brand_id = ? AND (id = ? OR slug = ?)"
    )
    .get(brandId, componentIdOrSlug, componentIdOrSlug) as
    | Record<string, unknown>
    | undefined;
  if (!existing) return null;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE brand_components
     SET status = 'deprecated', deprecated_reason = ?, replacement_slug = ?, updated_at = ?
     WHERE id = ? AND brand_id = ?`
  ).run(reason, replacementSlug ?? null, now, String(existing.id), brandId);
  touchBrand(brandId);
  const updated = db
    .prepare("SELECT * FROM brand_components WHERE id = ?")
    .get(String(existing.id)) as Record<string, unknown>;
  return mapComponentRow(updated);
}

export function deleteComponent(
  brandId: string,
  componentIdOrSlug: string
): boolean {
  const db = getDb();
  const res = db
    .prepare(
      "DELETE FROM brand_components WHERE brand_id = ? AND (id = ? OR slug = ?)"
    )
    .run(brandId, componentIdOrSlug, componentIdOrSlug);
  if (Number(res.changes) > 0) {
    touchBrand(brandId);
    return true;
  }
  return false;
}

export function listVersions(brandId: string): BrandVersion[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT * FROM brand_versions WHERE brand_id = ? ORDER BY created_at DESC, rowid DESC"
    )
    .all(brandId) as Array<Record<string, unknown>>;
  return rows.map(mapVersionRow);
}

export function getUnreleasedDiff(slug: string): BrandVersionDiff | null {
  const ws = getBrandWorkspace(slug);
  if (!ws) return null;
  const latestSnapshot = ws.versions[0]?.snapshot ?? null;
  const currentSnapshot = buildVersionSnapshot(ws);
  return computeVersionDiff(latestSnapshot, currentSnapshot);
}

export function publishBrandVersion(
  slug: string,
  input: Partial<PublishVersionInput> = {}
): { version: BrandVersion; diff: BrandVersionDiff } | null {
  const ws = getBrandWorkspace(slug);
  if (!ws) return null;

  const db = getDb();
  const latest = ws.versions[0] ?? null;
  const currentSnapshot = buildVersionSnapshot(ws);
  const diff = computeVersionDiff(latest?.snapshot ?? null, currentSnapshot);

  const nextVersion = input.explicitVersion
    ? input.explicitVersion.replace(/^v/, "")
    : bumpSemver(latest?.version ?? null, input.bump ?? diff.suggestedBump);

  const summary =
    input.summary?.trim() ||
    (latest
      ? `Release v${nextVersion} (${diff.counts.added} added, ${diff.counts.modified} changed, ${diff.counts.deprecated} deprecated, ${diff.counts.removed} removed)`
      : `Initial baseline release for ${ws.brand.name}.`);

  const changelogMd = renderChangelogMarkdown(nextVersion, summary, diff);
  const id = randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO brand_versions
     (id, brand_id, version, summary, changelog_md, snapshot_json, published_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    ws.brand.id,
    nextVersion,
    summary,
    changelogMd,
    JSON.stringify(currentSnapshot),
    input.publishedBy || "studio",
    now
  );

  touchBrand(ws.brand.id);
  const row = db
    .prepare("SELECT * FROM brand_versions WHERE id = ?")
    .get(id) as Record<string, unknown>;
  return {
    version: mapVersionRow(row),
    diff,
  };
}

export interface EnrichmentMergeSummary {
  addedRules: number;
  upgradedRules: number;
  addedComponents: number;
  addedAssets: number;
}

export function mergeEnrichmentDraftIntoBrand(
  slug: string,
  draft: OnboardingDraft
): EnrichmentMergeSummary | null {
  const ws = getBrandWorkspace(slug);
  if (!ws) return null;

  const db = getDb();
  const existingRulesByKey = new Map(ws.rules.map((r) => [r.key, r]));
  const existingCompSlugs = new Set((ws.components ?? []).map((c) => c.slug));
  const existingAssetTitles = new Set(ws.assets.map((a) => a.title.toLowerCase()));

  let addedRules = 0;
  let upgradedRules = 0;
  let addedComponents = 0;
  let addedAssets = 0;

  const insertRule = db.prepare(
    `INSERT INTO brand_rules
     (id, brand_id, context_id, category, key, name, value_json, guidance, anti_pattern, strictness, origin, confidence, source_note, sort_order)
     VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const updateRule = db.prepare(
    `UPDATE brand_rules
     SET value_json = ?, guidance = ?, anti_pattern = ?, origin = ?, confidence = ?, source_note = ?
     WHERE id = ? AND brand_id = ?`
  );

  for (const incoming of draft.rules) {
    const existing = existingRulesByKey.get(incoming.key);
    if (!existing) {
      insertRule.run(
        randomUUID(),
        ws.brand.id,
        incoming.category,
        incoming.key,
        incoming.name,
        JSON.stringify(incoming.value),
        incoming.guidance,
        incoming.antiPattern,
        incoming.strictness,
        incoming.origin,
        incoming.confidence,
        `Enriched: ${incoming.sourceNote}`,
        incoming.sortOrder
      );
      addedRules += 1;
    } else if (
      existing.strictness !== "locked" &&
      existing.origin === "inferred" &&
      incoming.origin === "observed"
    ) {
      updateRule.run(
        JSON.stringify(incoming.value),
        incoming.guidance || existing.guidance,
        incoming.antiPattern || existing.antiPattern,
        "observed",
        Math.max(existing.confidence, incoming.confidence),
        `Upgraded from observed enrichment: ${incoming.sourceNote}`,
        existing.id,
        ws.brand.id
      );
      upgradedRules += 1;
    }
  }

  for (const comp of draft.components ?? []) {
    const compSlug = comp.slug ? slugify(comp.slug) : slugify(comp.name);
    if (!existingCompSlugs.has(compSlug)) {
      upsertComponent(ws.brand.id, { ...comp, slug: compSlug });
      existingCompSlugs.add(compSlug);
      addedComponents += 1;
    }
  }

  const insertAsset = db.prepare(
    `INSERT INTO brand_assets
     (id, brand_id, context_id, kind, title, mime_type, content, usage_guidance, do_not_rules)
     VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?)`
  );
  for (const asset of draft.assets) {
    if (
      !existingAssetTitles.has(asset.title.toLowerCase()) &&
      !/Monogram/i.test(asset.title)
    ) {
      insertAsset.run(
        randomUUID(),
        ws.brand.id,
        asset.kind,
        asset.title,
        asset.mimeType,
        asset.content,
        asset.usageGuidance,
        asset.doNotRules
      );
      addedAssets += 1;
    }
  }

  // Merge non-destructive taste arrays (bannedWords, voiceDo, voiceDont) + upgrade visualDna
  const prevDna = ws.brand.tasteSummary.visualDna;
  const nextDna = draft.tasteSummary.visualDna;
  const mergedVisualDna =
    prevDna || nextDna
      ? {
          ...prevDna,
          ...nextDna,
          fontFaceCss: nextDna?.fontFaceCss || prevDna?.fontFaceCss,
          loadedFonts: nextDna?.loadedFonts?.length
            ? nextDna.loadedFonts
            : prevDna?.loadedFonts,
          sectionScreenshotDataUrl:
            nextDna?.sectionScreenshotDataUrl ?? prevDna?.sectionScreenshotDataUrl,
          contrastBandScreenshotDataUrl:
            nextDna?.contrastBandScreenshotDataUrl ??
            prevDna?.contrastBandScreenshotDataUrl,
          measuredRecipes: nextDna?.measuredRecipes?.length
            ? nextDna.measuredRecipes
            : prevDna?.measuredRecipes,
          gradients: nextDna?.gradients?.length
            ? nextDna.gradients
            : prevDna?.gradients,
          surfaceBands: nextDna?.surfaceBands?.length
            ? nextDna.surfaceBands
            : prevDna?.surfaceBands,
          radiusScale: nextDna?.radiusScale?.length
            ? nextDna.radiusScale
            : prevDna?.radiusScale,
          spacingRhythm: nextDna?.spacingRhythm ?? prevDna?.spacingRhythm,
          componentBlueprints: nextDna?.componentBlueprints?.length
            ? nextDna.componentBlueprints
            : prevDna?.componentBlueprints,
          areaWeightedPalette: nextDna?.areaWeightedPalette?.length
            ? nextDna.areaWeightedPalette
            : prevDna?.areaWeightedPalette,
        }
      : undefined;

  const mergedTaste: TasteSummary = {
    ...ws.brand.tasteSummary,
    visualDna: mergedVisualDna,
    bannedWords: [
      ...new Set([
        ...ws.brand.tasteSummary.bannedWords,
        ...(draft.tasteSummary.bannedWords ?? []),
      ]),
    ].slice(0, 30),
    voiceDo: [
      ...new Set([
        ...ws.brand.tasteSummary.voiceDo,
        ...(draft.tasteSummary.voiceDo ?? []),
      ]),
    ].slice(0, 10),
    voiceDont: [
      ...new Set([
        ...ws.brand.tasteSummary.voiceDont,
        ...(draft.tasteSummary.voiceDont ?? []),
      ]),
    ].slice(0, 10),
  };
  updateBrand(slug, { tasteSummary: mergedTaste });

  return { addedRules, upgradedRules, addedComponents, addedAssets };
}
