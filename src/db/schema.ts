import type { DatabaseSync } from "node:sqlite";

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS brands (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  source_url TEXT,
  tagline TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'startup',
  taste_summary_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS brand_contexts (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'channel',
  description TEXT NOT NULL DEFAULT '',
  overrides_json TEXT NOT NULL DEFAULT '{}',
  UNIQUE(brand_id, slug)
);

CREATE TABLE IF NOT EXISTS brand_rules (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  context_id TEXT REFERENCES brand_contexts(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  key TEXT NOT NULL,
  name TEXT NOT NULL,
  value_json TEXT NOT NULL,
  guidance TEXT NOT NULL DEFAULT '',
  anti_pattern TEXT NOT NULL DEFAULT '',
  strictness TEXT NOT NULL DEFAULT 'guided',
  origin TEXT NOT NULL DEFAULT 'manual',
  confidence REAL NOT NULL DEFAULT 1.0,
  source_note TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS brand_assets (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  context_id TEXT REFERENCES brand_contexts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  content TEXT NOT NULL,
  usage_guidance TEXT NOT NULL DEFAULT '',
  do_not_rules TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS exemplars (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  context_id TEXT REFERENCES brand_contexts(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  artifact_type TEXT NOT NULL,
  verdict TEXT NOT NULL DEFAULT 'exemplary',
  content TEXT NOT NULL,
  preview_data_url TEXT,
  annotations_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS ingestion_candidates (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  bucket TEXT NOT NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  raw_value TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending'
);

CREATE TABLE IF NOT EXISTS review_queue (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  summary TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  confidence REAL NOT NULL DEFAULT 0.5,
  submitted_by TEXT NOT NULL DEFAULT 'agent',
  status TEXT NOT NULL DEFAULT 'pending',
  resolution_note TEXT,
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS verification_runs (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  context_id TEXT REFERENCES brand_contexts(id) ON DELETE SET NULL,
  artifact_type TEXT NOT NULL,
  prompt TEXT NOT NULL DEFAULT '',
  input_summary TEXT NOT NULL DEFAULT '',
  report_json TEXT NOT NULL,
  auto_fixed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS brand_components (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  context_id TEXT REFERENCES brand_contexts(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'component',
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'stable',
  deprecated_reason TEXT,
  replacement_slug TEXT,
  figma_node_url TEXT,
  storybook_url TEXT,
  import_path TEXT NOT NULL DEFAULT '',
  framework TEXT NOT NULL DEFAULT 'react',
  props_schema_json TEXT NOT NULL DEFAULT '[]',
  usage_do TEXT NOT NULL DEFAULT '',
  usage_dont TEXT NOT NULL DEFAULT '',
  a11y_requirements TEXT NOT NULL DEFAULT '',
  token_keys_json TEXT NOT NULL DEFAULT '[]',
  example_code TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  UNIQUE(brand_id, slug)
);

CREATE TABLE IF NOT EXISTS brand_versions (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  changelog_md TEXT NOT NULL DEFAULT '',
  snapshot_json TEXT NOT NULL,
  published_by TEXT NOT NULL DEFAULT 'studio',
  created_at TEXT NOT NULL,
  UNIQUE(brand_id, version)
);

CREATE INDEX IF NOT EXISTS idx_rules_brand ON brand_rules(brand_id, category, sort_order);
CREATE INDEX IF NOT EXISTS idx_assets_brand ON brand_assets(brand_id, kind);
CREATE INDEX IF NOT EXISTS idx_exemplars_brand ON exemplars(brand_id);
CREATE INDEX IF NOT EXISTS idx_candidates_brand ON ingestion_candidates(brand_id);
CREATE INDEX IF NOT EXISTS idx_queue_brand ON review_queue(brand_id, status);
CREATE INDEX IF NOT EXISTS idx_runs_brand ON verification_runs(brand_id, created_at);
CREATE INDEX IF NOT EXISTS idx_components_brand ON brand_components(brand_id, status, name);
CREATE INDEX IF NOT EXISTS idx_versions_brand ON brand_versions(brand_id, created_at);
`;

export function applySchema(db: DatabaseSync): void {
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA_SQL);
}
