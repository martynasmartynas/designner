# Implementation Plan: Bridging Brand, Design System, Code & AI Agents in Designner

> **Goal:** Evolve the current Designner codebase (`v0.1.0`) into a complete, closed-loop Brand & Design System OS that bridges the real-world gaps mapped in [brand-design-system-documentation-map.md](../research/brand-design-system-documentation-map.md)—specifically connecting **Brand Taste ↔ Figma ↔ Production Components ↔ Git/CI ↔ AI Agents**.

---

## 0. Current Baseline vs. Gaps

| Layer | Already Built in `src/` | Missing to Close the Real-World Gap |
| :--- | :--- | :--- |
| **Ingestion** | URL crawler (`src/lib/url-ingestor.ts`), raw text/asset intake, 0→1 calibration, signal/noise buckets | Figma Variables JSON / Figma REST API import, repo `globals.css`/`tailwind.config` import, Brand PDF/deck extraction |
| **Canonical Schema** | `brands`, `brand_contexts`, `brand_rules` (foundations + voice/logo), `brand_assets`, `exemplars` | First-class **Components & Patterns** registry (with Code Connect import paths, props, Storybook URLs, a11y contracts) + **SemVer versioning & deprecations** |
| **Distribution** | Studio copy/export (`SKILL.md`, `CLAUDE.md`, `.mdc`, CSS, W3C JSON) + Stdio/HTTP MCP server | **CLI (`designner sync`)**, Tailwind v4 `@theme` output, Figma Variables export, automated GitHub PR sync, read-only shareable Brand Portal |
| **Verification & Governance** | Playground hybrid verifier + auto-fix + Review Queue + Brand Coach | **CI/PR Verification Gate (`designner check`)**, standalone Copy/Voice Linter for marketing, deprecation warnings in MCP & CI |

---

## Phase 1: First-Class Component Registry & Code Connect Layer
*Closes the #1 gap in industry data: 47% of teams rely on Figma + Storybook, and without component-to-code mappings, AI agents hallucinate custom HTML instead of importing real components.*

### 1.1 Database Schema (`src/db/schema.ts`)
Add two new tables (with migration-safe `CREATE TABLE IF NOT EXISTS`):

```sql
CREATE TABLE IF NOT EXISTS brand_components (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  context_id TEXT REFERENCES brand_contexts(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'component', -- 'component' | 'pattern'
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'stable',      -- 'draft' | 'stable' | 'deprecated'
  deprecated_reason TEXT,
  replacement_slug TEXT,
  figma_node_url TEXT,
  storybook_url TEXT,
  import_path TEXT NOT NULL DEFAULT '',       -- e.g. "@/components/ui/Button"
  framework TEXT NOT NULL DEFAULT 'react',    -- 'react' | 'vue' | 'swiftui' | 'html'
  props_schema_json TEXT NOT NULL DEFAULT '[]',
  usage_do TEXT NOT NULL DEFAULT '',
  usage_dont TEXT NOT NULL DEFAULT '',
  a11y_requirements TEXT NOT NULL DEFAULT '',
  token_keys_json TEXT NOT NULL DEFAULT '[]', -- linked brand_rules keys
  example_code TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  UNIQUE(brand_id, slug)
);
```

### 1.2 Types & Repository (`src/lib/types.ts`, `src/db/repository.ts`)
- Add `BrandComponentSchema`, `ComponentPropSchema`, and `ComponentStatusSchema` in `src/lib/types.ts`.
- Extend `FullBrandWorkspace` with `components: BrandComponent[]`.
- Add CRUD helpers in `src/db/repository.ts`: `listComponents`, `upsertComponent`, `deleteComponent`, `deprecateComponent`.
- Seed realistic components for **Vespera** and **Kinetix Cloud** in `src/db/seed-data.ts` (e.g., `Button`, `Card`, `AlertBanner`, `DataTable`).

### 1.3 API, Compiler & MCP Integration
- **API Route:** Create `src/app/api/brands/[slug]/components/route.ts` (`GET`, `POST`, `PATCH`, `DELETE`).
- **Context Compiler (`src/lib/context-compiler.ts`):**
  - Include active components (and deprecation warnings!) in `compileTaskContext`, `compileAgentSkill`, `compileClaudeMd`, and `compileCursorMdc`.
- **MCP Server (`src/mcp/create-mcp-server.ts`):**
  - Add resource `brand://{slug}/components` (JSON registry).
  - Add tool `get_component` (`slug`, `componentSlug` or search query) returning exact `import_path`, `props_schema`, `usage_do`/`usage_dont`, `a11y_requirements`, `example_code`, and deprecation status.
- **Studio UI:** Add a **Components & Code Connect** section inside `src/components/studio/RulesGovernanceTab.tsx` (or a dedicated `ComponentsTab.tsx`) with live prop tables, Figma/Storybook links, copyable import snippets, and deprecation badges.

### 1.4 Verification
- Add unit tests in `src/lib/__tests__/designner.test.ts` covering component CRUD, deprecation warnings in compiled `SKILL.md`, and `get_component` MCP responses.

---

## Phase 2: Versioning, Changelogs & Deprecation Lifecycle
*Prevents silent taxonomy drift between Figma, docs, and AI agents.*

### 2.1 Database Schema (`src/db/schema.ts`)
```sql
CREATE TABLE IF NOT EXISTS brand_versions (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  version TEXT NOT NULL,          -- SemVer e.g. "1.2.0"
  summary TEXT NOT NULL DEFAULT '',
  changelog_md TEXT NOT NULL DEFAULT '',
  snapshot_json TEXT NOT NULL,    -- Frozen FullBrandWorkspace snapshot
  published_by TEXT NOT NULL DEFAULT 'studio',
  created_at TEXT NOT NULL,
  UNIQUE(brand_id, version)
);
```

### 2.2 Diffing & Snapshot Engine (`src/lib/versioning.ts`)
- `createVersionSnapshot(brandId, bump: 'patch' | 'minor' | 'major', summary)`:
  - Compares current workspace against latest `brand_versions.snapshot_json`.
  - Auto-generates structured diff (added/modified/removed rules, contexts, components, and newly deprecated items) and Markdown changelog.
- Expose `currentVersion` in `brand://{slug}/manifest`, `SKILL.md` header, and `tokens.json` `$extensions.designner.version`.

### 2.3 API & UI
- **API Route:** `src/app/api/brands/[slug]/versions/route.ts` (`GET` list + diff, `POST` publish new SemVer release).
- **UI:** Add a **Release / Changelog** drawer in `src/components/studio/StudioWorkspace.tsx` showing unreleased changes since the last tag + 1-click "Publish vX.Y.Z".

---

## Phase 3: Real-World Ingestion (Figma, Codebase Tokens & Brand PDFs)
*Eliminates onboarding friction so teams can bootstrap from their actual existing artifacts.*

### 3.1 New Ingestors (`src/lib/ingestors/`)
Modularize ingestion into clean adapters that all emit the same `IngestionCandidate[]` (`observed` / `inferred` / `filtered_noise`) pipeline:

1. **Figma Variables & Styles Importer (`src/lib/ingestors/figma-ingestor.ts`):**
   - **Offline/Zero-Auth path:** Parse uploaded Figma Variables JSON / Tokens Studio JSON export.
   - **Live API path (optional PAT):** Fetch `GET /v1/files/:key/variables/local` and `/styles` via Figma REST API, mapping modes (Light/Dark, Brand A/Brand B) directly into `brand_contexts`.
2. **Codebase CSS / Tailwind Importer (`src/lib/ingestors/code-ingestor.ts`):**
   - Parse uploaded `globals.css` (`:root` CSS custom properties, `@theme` blocks) or `tailwind.config.*` JSON/JS exports into `color`, `typography`, `spacing_layout`, and `motion` candidates.
3. **Brand PDF / Deck Importer (`src/lib/ingestors/pdf-ingestor.ts`):**
   - Extract text + embedded hex codes + font names from uploaded PDF brand books; when Gemini API key is configured, run multimodal extraction on key pages for voice/tone, logo clearspace, and Do/Don't rules.

### 3.2 Onboarding UI & API Updates
- Extend `src/app/api/ingest/analyze/route.ts` to accept `sourceType: "url" | "figma_json" | "figma_api" | "css_tailwind" | "pdf" | "assets" | "scratch"`.
- Add tabs/dropzones in `src/components/OnboardingIntake.tsx` for **Figma JSON / Token File** and **CSS / Tailwind Config** alongside the existing URL crawler and 0→1 calibration.

---

## Phase 4: Compilation Targets, CLI & CI/PR Brand Gate
*Moves enforcement out of the browser studio and into Git, IDEs, and CI pipelines.*

### 4.1 Additional Compilers (`src/lib/context-compiler.ts`)
Add two high-demand output targets:
- `compileTailwindV4Theme(ws, contextSlug?)` → emits `@theme { --color-...; --font-...; --ease-...; }` drop-in CSS for Tailwind v4 projects.
- `compileFigmaVariablesJson(ws, contextSlug?)` → emits Figma Variables-compatible JSON so updates in Designner can round-trip back into Figma.

### 4.2 Designner CLI (`src/cli/index.ts` + `package.json` `bin`)
Create a lightweight CLI runnable via `pnpm designner <command>` (or `npx designner`):

| Command | Behavior |
| :--- | :--- |
| `designner init --brand <slug> --server <url>` | Writes `designner.config.json` in target repo (brand slug, context, output paths). |
| `designner sync` | Pulls latest versioned outputs from `/api/brands/[slug]/context` and writes `tokens.css`, `tokens.json`, `tailwind.theme.css`, `SKILL.md`, `CLAUDE.md`, and `.cursor/rules/brand.mdc`. Prints version diff. |
| `designner check <files...>` | Runs deterministic checks (`src/lib/verifier.ts` core) on changed HTML/JSX/CSS/Markdown files: off-palette hexes (OKLCH Delta-E), WCAG contrast, banned lexicon, deprecated tokens/components. Exits non-zero on `locked` failures. |
| `designner check --fix` | Applies safe deterministic auto-fixes (e.g., mapping stray hexes to nearest canonical CSS var). |

### 4.3 GitHub Action Template (`templates/github-action-brand-check.yml`)
- Provide a copyable GitHub Actions workflow in `AgentDeliveryTab.tsx` that runs `designner check` on PR diffs and posts a structured summary comment (pass/fail, violations, and fix hints).

---

## Phase 5: Closing the Brand/Marketing Loop (Shareable Portal & Copy Linter)
*Makes non-technical stakeholders (marketers, brand designers, agencies, copywriters) first-class users without exposing engineering complexity.*

### 5.1 Read-Only Shareable Brand Portal (`src/app/portal/[slug]/page.tsx`)
- Clean, public/shareable view of the Living Brand Book:
  - Downloadable logo pack (SVG/PNG with clearspace previews).
  - Interactive color swatches (click-to-copy HEX/OKLCH/CSS var) + surface-area proportion bar.
  - Live typography specimens, motion simulator, imagery Do/Don't gallery, and voice guidelines.
  - Current SemVer badge + link to changelog.

### 5.2 Standalone Copy & Voice Linter (`src/components/studio/CopyCheckerDrawer.tsx` + `/api/brands/[slug]/verify`)
- Lightweight paste-box for marketers and PMs (email, landing headline, social post, error copy):
  - Instant deterministic scan for `bannedWords`, voice anti-patterns, and tone alignment.
  - Optional 1-click Gemini rewrite constrained strictly by `voiceSliders`, `voiceDo`, and `voiceDont` for the selected `brand_context` (e.g., *Core* vs. *Developer Docs*).

---

## Execution Order & Verification Checklist

| Phase | Priority | Core Deliverable | Done Criteria |
| :--- | :--- | :--- | :--- |
| **Phase 1** | P0 | Component Registry + Code Connect + MCP `get_component` | `pnpm typecheck && pnpm test && pnpm build` pass; MCP returns real component imports & deprecation warnings |
| **Phase 2** | P0 | SemVer Snapshots + Diff + Changelog | Publishing `v1.0.0` → `v1.1.0` generates accurate rule/component diff and tags all compiled exports |
| **Phase 3** | P1 | Figma JSON, CSS/Tailwind & PDF Ingestors | Sample Figma Variables JSON & `globals.css` ingest cleanly into `observed`/`filtered_noise` buckets |
| **Phase 4** | P1 | `designner sync` + `designner check` CLI + Tailwind v4 compiler | Running CLI against a sample repo syncs tokens/`SKILL.md` and fails CI on a deliberate off-brand hex or banned word |
| **Phase 5** | P2 | Read-only `/portal/[slug]` + Copy/Voice Linter | Shareable portal renders cleanly with downloadable SVGs and instant copy linting |

---

## Key Architectural Principles to Preserve
1. **Offline-first deterministic core:** Every new feature (component registry, versioning, Figma/CSS ingestion, CLI `check`, copy linting) must work deterministically without `GEMINI_API_KEY`, upgrading gracefully when Gemini is configured.
2. **Single SQLite source of truth:** Keep all new tables in `src/db/schema.ts` with `node:sqlite` and zero native build friction.
3. **Strict schema validation:** Validate every new API boundary, CLI config, and MCP tool payload with Zod schemas in `src/lib/types.ts`.
