# Designner — Living Brand & Design System OS

**Designner** ingests any live website, brand PDF, Figma tokens, or CSS codebase into a **living, agent-executable design system**—capturing real `@font-face` rules, multi-viewport screenshots, computed CSS component recipes, hover states, and voice guardrails so newly generated UI looks genuinely native to the brand.

---

## What It Does

- **Deep Website & Brand Ingestion:** Extracts rendered visual DNA (hero/section/contrast screenshots, pixel-area weighted palettes, gradients, loaded `@font-face` files, per-role radii, `:hover` states, and pruned DOM component blueprints) into a **21-slot Design System Blueprint**.
- **Living Brand Studio (`/studio/[slug]`):** Inspect and evolve tokens, typography, motion physics, logos, on-brand SVGs, voice guardrails, and SemVer releases—plus a **Live Brand Coach** and **Human Review Queue**.
- **Before / After Visual Verification:** Generates mobile-friendly components side-by-side (unguided AI vs. Designner context), saves comparison history to track visual evolution, and audits outputs with deterministic checks + a **side-by-side rendered screenshot Visual Critic** and one-click **Auto-Fix**.
- **Agent Delivery Anywhere:** Serves live brand context to external coding agents via **MCP** (`Stdio` & Streamable HTTP `/api/mcp`), `SKILL.md`, `CLAUDE.md`, `.cursorrules`, Tailwind v4 `@theme`, W3C/Figma tokens, and a shareable read-only **Brand Portal** (`/portal/[slug]`).

---

## Partner Technologies

| Partner | Role in Designner |
| :--- | :--- |
| **Google DeepMind** | Powers coding & development (Antigravity) plus multimodal brand synthesis, visual-grounded component generation, and side-by-side rendered visual critique via Gemini. |
| **Qontext** | Challenge partner & problem framing—inspiring a living, structured, agent-consumable Brand OS that turns scattered context into reliable AI execution. |
| **F13 (Espresso API)** | Powers the **On-Brand SVG Generator** inside the Brand Book, producing crisp custom vector marks, icons, and illustrations grounded in each brand's exact palette and visual direction. |
| **Tavily** | Powers website onboarding intake via `/extract` (clean rendered page markdown, images, and favicons—even on anti-bot/JS-heavy sites) and domain-scoped `/search` (automatically discovering brand guidelines, product, and pricing pages). |

---

## Required API Accounts (`.env.local`)

To enable all features, create accounts and add keys to `.env.local`:

- **`GEMINI_API_KEY`** *(Google AI Studio)* — required for brand synthesis, preview generation, and visual verification.
- **`TAVILY_API_KEY`** *(Tavily account)* — required for website extraction and domain brand-page discovery during onboarding.
- **`ESPRESSO_API_KEY`** *(F13 account)* — required for generating on-brand SVGs in the Brand Book.
