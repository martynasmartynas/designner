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

## Quick Start

### Prerequisites
- **Node.js 22.5+ or 24+** (uses built-in `node:sqlite` — zero native C++ addon compilation required)
- **pnpm**

### 1. Install & Seed
```bash
pnpm install
pnpm seed
```
*(Note: The SQLite database at `./data/designner.db` also auto-initializes and seeds **Vespera** and **Kinetix Cloud** automatically on first request.)*

### 2. Configure Gemini API Key (Optional — Full Offline Fallback Included)
Create `.env.local` (or paste a key anytime in the top-right **Gemini Live / Demo Fallback** modal in the UI):
```bash
cp .env.example .env.local
# Add GEMINI_API_KEY=your_key_here
```
Without `GEMINI_API_KEY`, every feature—real website crawling, signal/noise classification, context compilation, MCP tools, deterministic brand verification, and auto-fix—continues to work deterministically.

### 3. Run the Studio
```bash
pnpm dev
```
Open [http://localhost:3000](http://localhost:3000).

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
