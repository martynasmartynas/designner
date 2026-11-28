# Designner — Living Brand & Design System OS for Humans + Agents

**Designner** turns scattered websites, raw brand assets, or 0→1 founder intuition into a **living, agent-executable brand & design system**—complete with visual taste calibration, task-scoped context delivery (`MCP`, `SKILL.md`, CSS & W3C tokens), hybrid deterministic + multimodal verification, one-click auto-fix, and a human-in-the-loop review queue.

---

## Core Capabilities

1. **Blueprint-Driven Onboarding & Multi-Input Enrichment (`/`)**
   - **Canonical 17-Slot Design System Blueprint** (see below): Every input—website URL, Figma Variables JSON, Tailwind `@theme` / CSS, Brand PDF, screenshots, or 0→1 calibration—fills the same target blueprint and explicitly tracks each slot as `observed`, `inferred`, or `missing`.
   - **Progressive Enrichment**: Layer additional inputs onto an existing brand studio (`POST /api/brands/[slug]/enrich`) to fill missing slots without overwriting `locked` rules.
   - **Website URL Crawler**: Extracts CSS custom properties, `@font-face` stacks, type scale (`font-size`/`line-height`/`font-weight`), `box-shadow` elevations, spacing/container widths, dark-mode blocks, border radii, inline SVG marks, UI element signatures (`button`, `input`, `card`, `nav`), and copy cadence.
   - **AI-Only Brand Synthesis**: Powered by Google Gemini (`gemini-3.8-flash` default; requires `GEMINI_API_KEY` in `.env.local` or via the Studio modal to onboard or enrich brands).

### Canonical 17-Slot Design System Blueprint

| Pillar | Slots (`Essential` for small sites / `Extended` for scale) |
| :--- | :--- |
| **1. Brand Identity & Taste** | 1. Brand Essence & POV · 2. Aesthetic Tensions & Guardrails · 3. Logos & Brand Marks · 4. Imagery & Iconography Direction |
| **2. Visual Foundations** | 5. Core Color System & Proportions · 6. Semantic Status Colors *(Extended)* · 7. Theme Modes & Context Overrides *(Extended)* · 8. Typography System & Scale · 9. Spacing, Grid & Layout · 10. Shape, Borders & Elevation · 11. Motion & Interaction Physics |
| **3. Voice & Content Design** | 12. Voice & Tone Guidelines · 13. Banned Lexicon & Clichés |
| **4. Components & Patterns** | 14. Core UI Components & Code Connect · 15. Golden Exemplars & Anti-Patterns |
| **5. Accessibility & Governance** | 16. Accessibility Baseline *(Extended)* · 17. Flexibility Boundaries *(Extended)* |

2. **Living Brand Studio (`/studio/[slug]`)**
   - **Codified Taste Beyond Flat Tokens**: Point of view, creative tension sliders, surface-area color proportions (e.g., 70/20/6/4), live typography specimens, interactive motion physics simulator, imagery art direction, voice sliders, banned AI cliché filters, SVG logo guardrails, and annotated golden exemplars vs. anti-patterns.
   - **Live Conversational Brand Coach**: Natural-language bar (`POST /api/brands/[slug]/coach`) to evolve colors, ban buzzwords, refine guidance, or add sub-contexts in real time.
   - **Guardrails vs. Creative Freedom (`locked` / `guided` / `flexible`)**: Scales smoothly from compact **Startup Essential** mode (*Vespera*) to **Enterprise Multi-Context** governance (*Kinetix Cloud* with *Core*, *Labs*, and *Developer Docs* overrides).

3. **Context Delivery Anywhere (`/api/brands/[slug]/context` & MCP)**
   - **Stdio & Streamable HTTP MCP Server**:
     - Resources: `brand://{slug}/manifest`, `brand://{slug}/tokens.css`, `brand://{slug}/tokens.json`, `brand://{slug}/skill`
     - Tools: `list_brands`, `get_brand_context`, `search_brand_assets`, `verify_brand_output`, `propose_brand_extension`
   - **Portable Bundles**: Instant export for `SKILL.md`, `CLAUDE.md`, Cursor `.mdc` rules, W3C Design Tokens JSON, and CSS custom properties.

4. **Hybrid Multimodal Verification, Auto-Fix & Human Review Queue**
   - **Before / After Contrast Lab**: Generates generic unscoped AI output side-by-side with Designner-governed output and audits both automatically.
   - **Deterministic + Gemini Vision Critic**: Combines exact OKLCH Delta-E palette checks, WCAG contrast math, font-family validation, motion easing checks, and banned-lexicon scanning with subjective multimodal taste scoring (`visualCoherence`, `voiceAuthenticity`, `craftAndRestraint`, `unmistakablyBrand`).
   - **Human Escalation & Agent Extension Proposals**: Low-confidence subjective trade-offs (`confidence < 0.72`) and `propose_brand_extension` submissions route into the **Human Review Queue**, where approved proposals materialize directly into canonical brand rules.

---

## Run Locally (Step by Step)

### Prerequisites
- **Node.js 22.5+ or 24+** (uses built-in `node:sqlite` — zero native C++ addon compilation required)
- **pnpm**
- **Google Gemini API Key** from [aistudio.google.com/apikey](https://aistudio.google.com/apikey) *(required to onboard, enrich, and add new brands)*

### Step 1: Clone & Install Dependencies
```bash
git clone git@github.com:martynasmartynas/designner.git
cd designner
pnpm install
```

### Step 2: Install Headless Chromium *(Recommended for Website Imports)*
Enables real **1440×900 website screenshots** and live browser `getComputedStyle()` extraction when importing from a URL:
```bash
pnpm exec playwright install chromium
```
*(One-time download cached locally in `~/Library/Caches/ms-playwright`.)*

### Step 3: Add Your Gemini API Key
Choose **either** option:
- **Option A — `.env.local` (persists across restarts, gitignored):**
  ```bash
  cp .env.example .env.local
  ```
  Open `.env.local` and set your key (and optional model override; defaults to `gemini-3.8-flash`):
  ```env
  GEMINI_API_KEY=your_gemini_api_key_here
  # GEMINI_MODEL=gemini-3.8-flash
  ```
- **Option B — Browser Session Only:** Skip `.env.local` and paste your key into the **Add Gemini Key** button in the top-right header once the app starts (stored only in your browser's `sessionStorage`).

### Step 4: Seed Demo Workspaces *(Optional)*
```bash
pnpm seed
```
*(Creates `./data/designner.db` with **Vespera** `v1.0.0` and **Kinetix Cloud** `v2.0.0`. The database also auto-initializes on first request.)*

### Step 5: Start the Local Server
```bash
pnpm dev
```
Open [http://localhost:3000](http://localhost:3000):
- **Onboard a brand:** Enter a website URL, drop files (screenshots, SVG logos, Brand PDFs, Figma JSON, CSS), or paste brand notes/tokens → opens `/studio/<slug>` directly.
- **Share read-only Brand Portal:** Open `/portal/<slug>` (or click **Share Portal** in the Studio header).

### Step 6: Sync Tokens & Run CI Checks Locally *(Optional CLI)*
```bash
pnpm designner sync --brand vespera --out .designner
pnpm designner check src/app/page.tsx --brand vespera
```

---

## Connecting External Agents via MCP

### Option A: Local Stdio MCP (Claude Code, Cursor, Antigravity)
```json
{
  "mcpServers": {
    "designner": {
      "command": "pnpm",
      "args": ["--dir", "/Users/mb/dev/designner", "mcp"]
    }
  }
}
```

### Option B: Streamable HTTP MCP
Point any Streamable HTTP MCP client at:
```text
http://localhost:3000/api/mcp
```

---

## Verification & Scripts

```bash
pnpm typecheck   # TypeScript strict check
pnpm test        # End-to-end SQLite, crawler, compiler, verifier & MCP tests
pnpm build       # Production Next.js build
pnpm seed        # Ensure (or --reset) seeded studios
```
