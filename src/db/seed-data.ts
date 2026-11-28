import type {
  BrandComponentInput,
  BrandContext,
  OnboardingDraft,
  ReviewQueueItem,
} from "@/lib/types";

export const VESPERA_SEED: OnboardingDraft = {
  name: "Vespera",
  slug: "vespera",
  sourceUrl: "https://vespera.studio",
  tagline: "Spatial drafting instruments for architectural teams.",
  mode: "startup",
  tasteSummary: {
    philosophy:
      "Calm, tactile precision. Vespera feels like heavy cotton drafting paper, warm graphite ink, and a single deliberate vermilion drafting mark. Never loud, never neon, never corporate SaaS.",
    audience: "Independent architectural studios, spatial designers, and studio principals.",
    keywords: ["architectural", "tactile", "unhurried", "editorial", "honest"],
    antiKeywords: ["neon-glow", "hype-driven", "glassmorphism", "purple-gradients"],
    tensions: [
      {
        left: "Warm Editorial",
        right: "Swiss Technical",
        position: 36,
        note: "Lean warm and literary in headlines; crisp and technical in coordinates and specs.",
      },
      {
        left: "Restrained",
        right: "Expressive",
        position: 24,
        note: "Quiet whitespace does 70% of the work. One terracotta mark carries all urgency.",
      },
      {
        left: "Dry & Concrete",
        right: "Playful",
        position: 28,
        note: "Speak like a senior craftsperson describing real materials, never a hype deck.",
      },
    ],
    colorProportions: [
      { role: "Alabaster Paper", hex: "#F6F3EC", name: "Paper", percentage: 70 },
      { role: "Graphite Ink", hex: "#161513", name: "Obsidian Ink", percentage: 20 },
      { role: "Warm Hairline", hex: "#DDD6C9", name: "Drafting Rule", percentage: 6 },
      { role: "Terracotta Signal", hex: "#C84B31", name: "Vermilion", percentage: 4 },
    ],
    voiceSliders: [
      { trait: "Register", lowLabel: "Conversational", highLabel: "Editorial", value: 74 },
      { trait: "Density", lowLabel: "Spacious", highLabel: "Technical", value: 60 },
      { trait: "Confidence", lowLabel: "Tentative", highLabel: "Quiet Authority", value: 82 },
    ],
    bannedWords: [
      "delve",
      "unlock",
      "elevate",
      "seamless",
      "game-changer",
      "revolutionize",
      "supercharge",
      "next-gen",
      "empower",
    ],
    voiceDo: [
      "Anchor statements in physical drafting metaphors: section, grain, scale, line weight.",
      "Prefer short declarative sentences paired with one precise serif observation.",
      "State real numbers and concrete workflows instead of superlatives.",
    ],
    voiceDont: [
      "Never stack exclamation points or hype adjectives.",
      "Avoid generic AI launch phrases ('unlock the future', 'elevate your workflow').",
      "Do not use emoji bullets in marketing pages or changelogs.",
    ],
    sourceSummary: {
      crawledPages: ["https://vespera.studio", "https://vespera.studio/manifesto"],
      observedSignals: 14,
      inferredSignals: 6,
      filteredNoiseCount: 3,
      siteComplexity: "minimal",
    },
  },
  rules: [
    {
      category: "color",
      key: "color-paper",
      name: "Alabaster Paper Surface",
      value: {
        hex: "#F6F3EC",
        role: "background",
        proportionPct: 70,
        contrastWith: "#161513",
      },
      guidance:
        "Default canvas for every web page, email, and social card. Let warm paper breathe with generous margins.",
      antiPattern: "Never substitute pure clinical #FFFFFF or dark purple SaaS gradients.",
      strictness: "locked",
      origin: "observed",
      confidence: 0.98,
      sourceNote: "Primary body background observed across manifesto and landing hero.",
      sortOrder: 1,
    },
    {
      category: "color",
      key: "color-ink",
      name: "Obsidian Graphite Ink",
      value: {
        hex: "#161513",
        role: "ink",
        proportionPct: 20,
        contrastWith: "#F6F3EC",
      },
      guidance:
        "Use for all primary typography, 1px hairline borders, and primary editorial buttons.",
      antiPattern: "Avoid pure #000000; it feels digital rather than printed.",
      strictness: "locked",
      origin: "observed",
      confidence: 0.97,
      sourceNote: "Consistent headline and rule stroke color.",
      sortOrder: 2,
    },
    {
      category: "color",
      key: "color-accent",
      name: "Drafting Vermilion",
      value: {
        hex: "#C84B31",
        role: "accent",
        proportionPct: 4,
        contrastWith: "#F6F3EC",
      },
      guidance:
        "Reserve strictly for primary CTAs, active coordinate markers, and single focal highlights (under 8% of viewport).",
      antiPattern: "Never flood full backgrounds with accent or mix with default Tailwind blue #3B82F6.",
      strictness: "locked",
      origin: "observed",
      confidence: 0.95,
      sourceNote: "Extracted from primary CTA and drafting cursor glyph.",
      sortOrder: 3,
    },
    {
      category: "color",
      key: "color-surface",
      name: "Vellum Card Surface",
      value: {
        hex: "#EFEAE0",
        role: "surface",
        proportionPct: 6,
        contrastWith: "#161513",
      },
      guidance: "Subtle secondary surface for inset spec sheets, cards, and code drawers.",
      antiPattern: "Do not use heavy drop shadows; separate surfaces with 1px #DDD6C9 borders.",
      strictness: "guided",
      origin: "inferred",
      confidence: 0.89,
      sourceNote: "Consolidated from 3 near-duplicate warm beige card hexes.",
      sortOrder: 4,
    },
    {
      category: "typography",
      key: "type-display",
      name: "Editorial Serif Display",
      value: {
        role: "display",
        fontFamily: "Newsreader",
        fallbackStack: "'Newsreader', Georgia, serif",
        weights: [400, 500],
        scaleRem: "3.25rem",
        lineHeight: "1.06",
        letterSpacing: "-0.025em",
        sampleText: "Draft space with the weight of real ink.",
      },
      guidance:
        "Use Newsreader (normal or italic emphasis on 1-2 key words) for hero headlines and pull quotes.",
      antiPattern: "Never bold serif headings above 500 or use Inter/Space Grotesk for hero display.",
      strictness: "locked",
      origin: "observed",
      confidence: 0.96,
      sourceNote: "Google Font link and H1 computed stack.",
      sortOrder: 10,
    },
    {
      category: "typography",
      key: "type-body",
      name: "Humanist UI Sans",
      value: {
        role: "body",
        fontFamily: "Plus Jakarta Sans",
        fallbackStack: "'Plus Jakarta Sans', system-ui, sans-serif",
        weights: [400, 500, 600],
        scaleRem: "1rem",
        lineHeight: "1.6",
        letterSpacing: "0em",
        sampleText: "Every line carries scale, material, and room for judgment.",
      },
      guidance: "Clean, readable body prose, navigation, and form controls capped at 62ch measure.",
      antiPattern: "Avoid centered walls of body text wider than 65ch.",
      strictness: "guided",
      origin: "observed",
      confidence: 0.92,
      sourceNote: "Extracted from paragraph & nav styles.",
      sortOrder: 11,
    },
    {
      category: "typography",
      key: "type-mono",
      name: "Coordinate Monospace",
      value: {
        role: "mono",
        fontFamily: "JetBrains Mono",
        fallbackStack: "'JetBrains Mono', monospace",
        weights: [400, 500],
        scaleRem: "0.75rem",
        lineHeight: "1.4",
        letterSpacing: "0.08em",
        sampleText: "SEC-04 // SCALE 1:50 // 2026.11",
      },
      guidance: "Uppercase eyebrow labels, spec readouts, dates, and token codes.",
      antiPattern: "Never use monospace for long marketing paragraphs.",
      strictness: "guided",
      origin: "inferred",
      confidence: 0.88,
      sourceNote: "Inferred from technical figure captions.",
      sortOrder: 12,
    },
    {
      category: "motion",
      key: "motion-primary",
      name: "Architectural Deceleration",
      value: {
        role: "primary_ease",
        cubicBezier: "cubic-bezier(0.22, 1, 0.36, 1)",
        durationMs: 320,
        physicsNote: "Crisp arrival that settles firmly without bounce or spring overshoot.",
      },
      guidance: "Apply to drawer opens, card reveals, and hairline hover transitions.",
      antiPattern: "No bouncy spring easings, no slow >600ms theatrical fades.",
      strictness: "guided",
      origin: "inferred",
      confidence: 0.84,
      sourceNote: "Synthesized from crisp CSS transition timings.",
      sortOrder: 20,
    },
    {
      category: "spacing_layout",
      key: "layout-radius",
      name: "Drafted Edge Geometry",
      value: {
        role: "radius_card",
        cssValue: "4px",
      },
      guidance:
        "Use crisp 2px-4px architectural corners with 1px #DDD6C9 structural hairlines instead of soft pill cards.",
      antiPattern: "Avoid 24px+ bubbly border-radius or blurry multi-layered drop shadows.",
      strictness: "guided",
      origin: "observed",
      confidence: 0.91,
      sourceNote: "Observed 4px card radius and 1px hairline borders.",
      sortOrder: 30,
    },
    {
      category: "imagery",
      key: "imagery-direction",
      name: "Studio Daylight & Materiality",
      value: {
        subjectStyle: "Architectural scale models, drafting tables, natural stone & linen textures",
        lighting: "Soft north-facing natural daylight with long quiet shadows",
        paletteTreatment: "Warm desaturated tones harmonized with #F6F3EC paper",
        composition: "Orthographic or calm three-quarter framing with generous negative space",
      },
      guidance:
        "Favor real craft photography and crisp orthographic SVG diagrams over abstract 3D blobs.",
      antiPattern: "Never use glowing purple/blue 3D renders or smiling corporate stock photos.",
      strictness: "guided",
      origin: "inferred",
      confidence: 0.87,
      sourceNote: "Derived from hero blueprint SVG and editorial mood.",
      sortOrder: 40,
    },
    {
      category: "voice",
      key: "voice-headline",
      name: "Quiet Precision Headlines",
      value: {
        patternType: "headline_formula",
        exampleGood: "Spatial drafting without the software noise.",
        exampleBad: "Unlock next-gen AI architecture workflows today!",
      },
      guidance:
        "Lead with a concrete truth or craft distinction. Calm cadence; italicize at most one pivotal word.",
      antiPattern: "Never write exclamation marks or 'Revolutionize / Elevate / Seamless'.",
      strictness: "locked",
      origin: "observed",
      confidence: 0.95,
      sourceNote: "Extracted from H1/H2 copy across home and manifesto.",
      sortOrder: 50,
    },
  ],
  assets: [
    {
      kind: "logo_primary",
      title: "Vespera Drafting Square Mark + Wordmark",
      mimeType: "image/svg+xml",
      content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 44" fill="none">
  <rect x="2" y="6" width="32" height="32" rx="2" stroke="#161513" stroke-width="2"/>
  <path d="M10 14L18 30L26 14" stroke="#161513" stroke-width="2.2" stroke-linecap="square"/>
  <circle cx="28" cy="12" r="3" fill="#C84B31"/>
  <text x="48" y="29" fill="#161513" font-family="Georgia, serif" font-size="22" letter-spacing="-0.5">Vespera</text>
</svg>`,
      usageGuidance:
        "Primary lockup for headers, title slides, and launch pages on light Alabaster (#F6F3EC) backgrounds. Maintain 16px clear space on all sides.",
      doNotRules:
        "Never recolor the vermilion registration dot to blue or add drop shadows beneath the mark.",
    },
    {
      kind: "logo_mark",
      title: "Vespera Square Emblem (Icon Only)",
      mimeType: "image/svg+xml",
      content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" fill="none">
  <rect x="2" y="2" width="36" height="36" rx="3" fill="#161513"/>
  <path d="M11 12L20 29L29 12" stroke="#F6F3EC" stroke-width="2.4" stroke-linecap="square"/>
  <circle cx="29" cy="11" r="3" fill="#C84B31"/>
</svg>`,
      usageGuidance: "Use for favicons, social avatars, and compact badges under 48px.",
      doNotRules: "Do not round into a full circle; keep the 3px drafted square silhouette.",
    },
  ],
  exemplars: [
    {
      title: "Vespera 1.4 Release Hero (Golden Reference)",
      artifactType: "landing_page",
      verdict: "exemplary",
      content: `<section style="background:#F6F3EC;color:#161513;padding:64px 40px;font-family:'Plus Jakarta Sans',sans-serif;border:1px solid #DDD6C9;">
  <p style="font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#6D685F;">RELEASE 04 // SECTION ENGINE</p>
  <h1 style="font-family:'Newsreader',Georgia,serif;font-size:48px;line-height:1.06;letter-spacing:-0.025em;font-weight:400;max-width:16ch;margin:16px 0;">Drawings that hold their <em>measure</em>.</h1>
  <p style="font-size:17px;line-height:1.6;max-width:48ch;color:#3D3A35;">Live section cuts update in 12ms as walls shift, keeping annotations legible from schematic review to permit set.</p>
  <a href="#try" style="display:inline-block;margin-top:28px;background:#C84B31;color:#F6F3EC;padding:12px 22px;border-radius:4px;text-decoration:none;font-weight:500;transition:transform 320ms cubic-bezier(0.22,1,0.36,1);">Open Drafting Table</a>
</section>`,
      previewDataUrl: null,
      annotations: [
        {
          label: "70/20/10 Ink-on-Paper Ratio",
          rationale: "Warm #F6F3EC canvas dominates; #C84B31 is isolated purely to the CTA.",
          ruleKeys: ["color-paper", "color-accent"],
        },
        {
          label: "Editorial Italic Emphasis",
          rationale: "Newsreader serif uses a single understated italic word instead of bold hype.",
          ruleKeys: ["type-display", "voice-headline"],
        },
        {
          label: "Concrete Specificity",
          rationale: "Cites '12ms' and 'permit set' instead of 'seamless next-gen workflow'.",
          ruleKeys: ["voice-headline"],
        },
      ],
    },
    {
      title: "Generic SaaS Slop Anti-Pattern",
      artifactType: "landing_page",
      verdict: "anti_pattern",
      content: `Elevate your architecture team with our seamless AI-powered next-gen platform! Unlock unprecedented productivity with glowing gradient cards.`,
      previewDataUrl: null,
      annotations: [
        {
          label: "Banned AI Cliché Density",
          rationale: "Stacks 'elevate', 'seamless', 'next-gen', and 'unlock' in two sentences.",
          ruleKeys: ["voice-headline"],
        },
      ],
    },
  ],
  candidates: [
    {
      bucket: "observed",
      category: "color",
      title: "Primary Canvas #F6F3EC",
      rawValue: "#F6F3EC (84% surface area)",
      reason: "Consistent background token across root CSS variables and body.",
      status: "accepted",
    },
    {
      bucket: "inferred",
      category: "motion",
      title: "Architectural Deceleration Curve",
      rawValue: "cubic-bezier(0.22, 1, 0.36, 1) / 320ms",
      reason: "Minimal site only defined 'transition: all 0.3s ease-out'; upgraded to an intentional drafting deceleration curve.",
      status: "accepted",
    },
    {
      bucket: "filtered_noise",
      category: "color",
      title: "Stray Tailwind Default Blue (#3B82F6)",
      rawValue: "#3B82F6 on legacy cookie banner link",
      reason: "Detected as accidental unstyled browser/framework default; excluded from brand palette.",
      status: "rejected",
    },
    {
      bucket: "filtered_noise",
      category: "typography",
      title: "Fallback Arial on Pricing Footnote",
      rawValue: "font-family: Arial, sans-serif",
      reason: "Shortcut inline style on one legacy footnote; filtered in favor of Plus Jakarta Sans.",
      status: "rejected",
    },
  ],
  crawlReport: {
    status: "ok",
    message: "Seeded studio workspace",
    pagesCrawled: ["https://vespera.studio"],
    extractedFonts: ["Newsreader", "Plus Jakarta Sans", "JetBrains Mono"],
    extractedColors: ["#F6F3EC", "#161513", "#C84B31", "#EFEAE0"],
    extractedSvgsCount: 2,
    extractedImagesCount: 0,
    usedGemini: false,
  },
};

export const KINETIX_SEED: OnboardingDraft = {
  name: "Kinetix Cloud",
  slug: "kinetix-cloud",
  sourceUrl: "https://kinetix.dev",
  tagline: "Deterministic edge compute & observability for engineering organizations.",
  mode: "enterprise",
  tasteSummary: {
    philosophy:
      "Swiss engineering precision at global scale. High-contrast ink, crisp telemetry grids, calibrated cobalt signals, and zero marketing fluff. Sub-brands may flex accent energy while Core remains WCAG AAA locked.",
    audience: "Staff infrastructure engineers, CTOs, and enterprise platform teams.",
    keywords: ["precise", "high-contrast", "modular", "telemetry-grade", "authoritative"],
    antiKeywords: ["whimsical", "pastel-saas", "vague-abstractions"],
    tensions: [
      {
        left: "Warm Editorial",
        right: "Swiss Technical",
        position: 86,
        note: "Strict grid mathematics, tabular numerals, unambiguous hierarchy.",
      },
      {
        left: "Restrained",
        right: "Expressive",
        position: 38,
        note: "Core infrastructure stays stark; Labs experiments may introduce vibrant telemetry accents.",
      },
      {
        left: "Dry & Concrete",
        right: "Playful",
        position: 15,
        note: "Engineers trust benchmark evidence, latency percentiles, and plain language.",
      },
    ],
    colorProportions: [
      { role: "Graphite Slate", hex: "#0B0E14", name: "Chassis Dark", percentage: 64 },
      { role: "Pure Signal White", hex: "#F8FAFC", name: "Telemetry White", percentage: 24 },
      { role: "Cobalt Signal", hex: "#1D4ED8", name: "Kinetix Cobalt", percentage: 8 },
      { role: "Emerald Status", hex: "#059669", name: "Nominal Green", percentage: 4 },
    ],
    voiceSliders: [
      { trait: "Register", lowLabel: "Conversational", highLabel: "Technical Authority", value: 88 },
      { trait: "Density", lowLabel: "Spacious", highLabel: "Information-Dense", value: 78 },
      { trait: "Confidence", lowLabel: "Tentative", highLabel: "Empirical", value: 92 },
    ],
    bannedWords: [
      "magic",
      "effortless",
      "delve",
      "synergy",
      "revolutionary",
      "world-class",
      "blazingly fast",
    ],
    voiceDo: [
      "Cite P99 latencies, region counts, or failure modes explicitly.",
      "Use active technical verbs: route, isolate, verify, replay.",
      "Keep headings under 8 words with clear subject-verb structure.",
    ],
    voiceDont: [
      "Never call distributed systems 'magic' or 'blazingly fast'.",
      "Avoid vague metaphors where an architecture diagram or number fits.",
    ],
    sourceSummary: {
      crawledPages: [
        "https://kinetix.dev",
        "https://kinetix.dev/design-system",
        "https://kinetix.dev/docs",
      ],
      observedSignals: 26,
      inferredSignals: 4,
      filteredNoiseCount: 5,
      siteComplexity: "rich",
    },
  },
  rules: [
    {
      category: "color",
      key: "color-chassis",
      name: "Chassis Slate Dark",
      value: { hex: "#0B0E14", role: "background", proportionPct: 64, contrastWith: "#F8FAFC" },
      guidance: "Primary dark canvas for product hero, CLI showcases, and telemetry dashboards.",
      antiPattern: "Never mix warm cream tones into Kinetix Core surfaces.",
      strictness: "locked",
      origin: "observed",
      confidence: 0.99,
      sourceNote: "Extracted from --kx-bg-chassis in kinetix.dev stylesheet.",
      sortOrder: 1,
    },
    {
      category: "color",
      key: "color-ink-light",
      name: "Telemetry Crisp White",
      value: { hex: "#F8FAFC", role: "ink", proportionPct: 24, contrastWith: "#0B0E14" },
      guidance: "Primary foreground ink on dark surfaces; maintains >15:1 WCAG AAA contrast.",
      antiPattern: "Never drop primary body text contrast below WCAG AA (4.5:1).",
      strictness: "locked",
      origin: "observed",
      confidence: 0.99,
      sourceNote: "Extracted from --kx-fg-primary.",
      sortOrder: 2,
    },
    {
      category: "color",
      key: "color-cobalt",
      name: "Kinetix Cobalt",
      value: { hex: "#1D4ED8", role: "accent", proportionPct: 8, contrastWith: "#F8FAFC" },
      guidance: "Core action color across Kinetix Core and enterprise billing portals.",
      antiPattern: "Kinetix Labs may override to Cyan (#0891B2), but Core surfaces must stay Cobalt.",
      strictness: "guided",
      origin: "observed",
      confidence: 0.96,
      sourceNote: "Extracted from --kx-accent-core.",
      sortOrder: 3,
    },
    {
      category: "typography",
      key: "type-display-kx",
      name: "IBM Plex Sans Display",
      value: {
        role: "display",
        fontFamily: "IBM Plex Sans",
        fallbackStack: "'IBM Plex Sans', system-ui, sans-serif",
        weights: [500, 600],
        scaleRem: "3rem",
        lineHeight: "1.08",
        letterSpacing: "-0.02em",
        sampleText: "Edge compute with deterministic replay.",
      },
      guidance: "Neutral, razor-sharp technical authority with tabular numbers enabled.",
      antiPattern: "Do not use decorative serifs on Kinetix Core pages.",
      strictness: "locked",
      origin: "observed",
      confidence: 0.97,
      sourceNote: "Observed across marketing & docs headers.",
      sortOrder: 10,
    },
    {
      category: "typography",
      key: "type-mono-kx",
      name: "IBM Plex Mono Specs",
      value: {
        role: "mono",
        fontFamily: "IBM Plex Mono",
        fallbackStack: "'IBM Plex Mono', monospace",
        weights: [400, 500],
        scaleRem: "0.8125rem",
        lineHeight: "1.45",
        letterSpacing: "0.02em",
        sampleText: "P99: 4.2ms | REGIONS: 38 | SLA: 99.995%",
      },
      guidance: "Use for metrics, API routes, CLI snippets, and eyebrow tags.",
      antiPattern: "Avoid non-tabular numeric fonts in telemetry tables.",
      strictness: "locked",
      origin: "observed",
      confidence: 0.98,
      sourceNote: "Extracted from --kx-font-mono.",
      sortOrder: 11,
    },
    {
      category: "motion",
      key: "motion-kx",
      name: "Instant Telemetry Snap",
      value: {
        role: "primary_ease",
        cubicBezier: "cubic-bezier(0.16, 1, 0.3, 1)",
        durationMs: 180,
        physicsNote: "Fast 180ms exponential snap built for high-frequency engineering tools.",
      },
      guidance: "Transitions should never slow down keyboard-first engineers.",
      antiPattern: "Never exceed 300ms on UI controls or add bouncy animations.",
      strictness: "guided",
      origin: "observed",
      confidence: 0.93,
      sourceNote: "Observed in interactive console CSS.",
      sortOrder: 20,
    },
    {
      category: "voice",
      key: "voice-kx",
      name: "Empirical Engineering Voice",
      value: {
        patternType: "cadence",
        exampleGood: "Cold starts stay under 8ms across 38 edge POPs.",
        exampleBad: "Blazingly fast magical serverless infrastructure!",
      },
      guidance: "Every headline makes a falsifiable architectural claim.",
      antiPattern: "Ban 'blazingly fast', 'magic', 'effortless', and superlative fluff.",
      strictness: "locked",
      origin: "observed",
      confidence: 0.96,
      sourceNote: "Extracted from /design-system voice rubric.",
      sortOrder: 30,
    },
  ],
  assets: [
    {
      kind: "logo_primary",
      title: "Kinetix Cloud Precision Chevron",
      mimeType: "image/svg+xml",
      content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 230 44" fill="none">
  <rect x="2" y="6" width="32" height="32" rx="4" fill="#1D4ED8"/>
  <path d="M12 14L22 22L12 30" stroke="#F8FAFC" stroke-width="2.6" stroke-linecap="square"/>
  <line x1="23" y1="29" x2="29" y2="29" stroke="#F8FAFC" stroke-width="2.6"/>
  <text x="46" y="29" fill="#F8FAFC" font-family="IBM Plex Sans, sans-serif" font-weight="600" font-size="21" letter-spacing="-0.4">Kinetix Cloud</text>
</svg>`,
      usageGuidance: "Use on dark #0B0E14 backgrounds with at least 20px horizontal margin.",
      doNotRules: "Do not skew the chevron or render white wordmark on light surfaces.",
    },
  ],
  exemplars: [
    {
      title: "Kinetix Edge Replay Release Banner",
      artifactType: "social_card",
      verdict: "exemplary",
      content: `<div style="background:#0B0E14;color:#F8FAFC;padding:40px;font-family:'IBM Plex Sans',sans-serif;border:1px solid #1E293B;">
  <span style="font-family:'IBM Plex Mono',monospace;font-size:12px;color:#60A5FA;letter-spacing:0.06em;">CHANGELOG // v4.8</span>
  <h2 style="font-size:32px;font-weight:600;letter-spacing:-0.02em;margin:12px 0;">Deterministic Packet Replay at 4.2ms P99</h2>
  <p style="color:#CBD5E1;font-size:15px;line-height:1.5;max-width:52ch;">Inspect production edge isolates locally with bit-exact state snapshots across 38 regions.</p>
</div>`,
      previewDataUrl: null,
      annotations: [
        {
          label: "Telemetry Clarity",
          rationale: "Pairs hard metrics (4.2ms P99, 38 regions) with high-contrast slate framing.",
          ruleKeys: ["color-chassis", "voice-kx"],
        },
      ],
    },
  ],
  candidates: [
    {
      bucket: "observed",
      category: "color",
      title: "Chassis Dark #0B0E14",
      rawValue: "#0B0E14 (--kx-bg-chassis)",
      reason: "Root design token across docs & product pages.",
      status: "accepted",
    },
    {
      bucket: "filtered_noise",
      category: "color",
      title: "Legacy Marketing Gradient (#7C3AED -> #EC4899)",
      rawValue: "linear-gradient(135deg, #7c3aed, #ec4899) on archived 2024 webinar banner",
      reason: "Identified as outdated campaign shortcut; conflicts with Swiss engineering tone.",
      status: "rejected",
    },
  ],
  crawlReport: {
    status: "ok",
    message: "Seeded enterprise workspace",
    pagesCrawled: ["https://kinetix.dev", "https://kinetix.dev/design-system"],
    extractedFonts: ["IBM Plex Sans", "IBM Plex Mono"],
    extractedColors: ["#0B0E14", "#F8FAFC", "#1D4ED8", "#059669"],
    extractedSvgsCount: 1,
    extractedImagesCount: 0,
    usedGemini: false,
  },
};

export const KINETIX_CONTEXTS: Array<Omit<BrandContext, "id" | "brandId">> = [
  {
    slug: "kinetix-core",
    name: "Kinetix Core",
    kind: "subbrand",
    description: "Flagship enterprise runtime — strict WCAG AAA and Cobalt lock.",
    overrides: {
      philosophy: "Zero visual surprises; maximum legibility and enterprise trust.",
    },
  },
  {
    slug: "kinetix-labs",
    name: "Kinetix Labs",
    kind: "subbrand",
    description: "Experimental AI & GPU edge research arm with warmer electric cyan accent.",
    overrides: {
      philosophy: "Exploratory engineering prototypes that remain disciplined on grid & tone.",
      ruleOverrides: {
        "color-cobalt": {
          value: { hex: "#06B6D4", role: "accent", proportionPct: 12, contrastWith: "#0B0E14" },
          guidance: "Kinetix Labs swaps Cobalt for Signal Cyan (#06B6D4) on dark chassis.",
          strictness: "flexible",
        },
      },
    },
  },
  {
    slug: "docs-channel",
    name: "Developer Docs",
    kind: "channel",
    description: "Documentation & API reference tone — ultra-terse, high contrast.",
    overrides: {
      voiceDo: ["Open every guide with a runnable curl or TypeScript snippet."],
      bannedWords: ["seamless", "magic", "delve", "unlock", "effortless"],
    },
  },
];

export const KINETIX_QUEUE: Array<
  Omit<ReviewQueueItem, "id" | "brandId" | "createdAt" | "resolvedAt">
> = [
  {
    kind: "agent_proposal",
    title: "Add 4px Telemetry Grid Hairline Token (#1E293B)",
    category: "spacing_layout",
    summary:
      "Observed repeated 1px #1E293B borders across 4 generated changelog cards; proposing formal --kx-border-hairline token.",
    payload: {
      proposedRule: {
        category: "spacing_layout",
        key: "layout-hairline-kx",
        name: "Telemetry Grid Hairline",
        value: { role: "hairline", cssValue: "1px solid #1E293B" },
        guidance: "Use subtle #1E293B hairlines to separate dense metric blocks without heavy box shadows.",
        antiPattern: "Never use bright #FFFFFF borders on dark chassis.",
        strictness: "guided",
      },
    },
    confidence: 0.91,
    submittedBy: "claude-code-mcp",
    status: "pending",
    resolutionNote: null,
  },
  {
    kind: "escalation",
    title: "Human review needed: Labs Hero uses playful analogy",
    category: "verification_escalation",
    summary:
      "Confidence 0.64: Headline 'Watch packets sprint across 38 continents' fits Kinetix Labs curiosity but borders on informal hype.",
    payload: {
      prompt: "Launch post for Kinetix Labs Global Tracer",
      overallScore: 76,
      tasteScores: {
        visualCoherence: 92,
        voiceAuthenticity: 64,
        craftAndRestraint: 78,
        unmistakablyBrand: 71,
      },
    },
    confidence: 0.64,
    submittedBy: "hybrid_critic",
    status: "pending",
    resolutionNote: null,
  },
];

export const VESPERA_COMPONENTS: BrandComponentInput[] = [
  {
    slug: "drafting-button",
    name: "DraftingButton",
    category: "component",
    description:
      "Primary editorial CTA and secondary hairline action button built on Vespera paper and vermilion tokens.",
    status: "stable",
    figmaNodeUrl: "https://www.figma.com/design/vespera-kit?node-id=101-24",
    storybookUrl: "https://storybook.vespera.studio/?path=/story/actions-draftingbutton--primary",
    importPath: "@/components/ui/DraftingButton",
    framework: "react",
    propsSchema: [
      {
        name: "variant",
        type: "'primary' | 'secondary' | 'ghost'",
        required: false,
        defaultValue: "'primary'",
        description: "Primary uses Drafting Vermilion (#C84B31); secondary uses 1px hairline border.",
      },
      {
        name: "size",
        type: "'sm' | 'md' | 'lg'",
        required: false,
        defaultValue: "'md'",
        description: "Controls vertical padding and type scale.",
      },
      {
        name: "disabled",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description: "Reduces ink opacity and disables pointer events.",
      },
    ],
    usageDo:
      "Use 'primary' at most once per viewport for the main drafting action. Keep labels to 2-3 concrete words.",
    usageDont:
      "Never stack two vermilion primary buttons side-by-side or add pill border-radius (>4px).",
    a11yRequirements:
      "Minimum 4.5:1 contrast (#F6F3EC on #C84B31), visible 2px focus ring in #161513, native <button> semantics.",
    tokenKeys: ["color-accent", "color-paper", "color-ink", "layout-radius", "motion-primary"],
    exampleCode: `import { DraftingButton } from "@/components/ui/DraftingButton";

export function SectionToolbar() {
  return (
    <DraftingButton variant="primary" size="md">
      Open Drafting Table
    </DraftingButton>
  );
}`,
  },
  {
    slug: "spec-sheet-card",
    name: "SpecSheetCard",
    category: "pattern",
    description:
      "Inset vellum container with 1px drafting rule borders and coordinate monospace eyebrow header.",
    status: "stable",
    figmaNodeUrl: "https://www.figma.com/design/vespera-kit?node-id=204-88",
    storybookUrl: "https://storybook.vespera.studio/?path=/story/surfaces-specsheetcard--default",
    importPath: "@/components/ui/SpecSheetCard",
    framework: "react",
    propsSchema: [
      {
        name: "eyebrow",
        type: "string",
        required: true,
        description: "Coordinate or section index rendered in JetBrains Mono uppercase.",
      },
      {
        name: "title",
        type: "string",
        required: true,
        description: "Editorial heading rendered in Newsreader 400/500.",
      },
    ],
    usageDo:
      "Use for release notes, specification callouts, and structured architectural summaries.",
    usageDont:
      "Do not apply drop shadows or glassmorphism blur; rely strictly on 1px #DDD6C9 hairlines.",
    a11yRequirements:
      "Use semantic <article> or <section> with aria-labelledby pointing to the title heading.",
    tokenKeys: ["color-surface", "color-ink", "type-display", "type-mono", "layout-radius"],
    exampleCode: `import { SpecSheetCard } from "@/components/ui/SpecSheetCard";

<SpecSheetCard eyebrow="SEC-04 // SCALE 1:50" title="Live Section Cuts">
  Updates in 12ms as walls shift across schematic and permit sets.
</SpecSheetCard>`,
  },
];

export const KINETIX_COMPONENTS: BrandComponentInput[] = [
  {
    slug: "telemetry-button",
    name: "TelemetryButton",
    category: "component",
    description:
      "High-contrast operational button supporting Kinetix Core Cobalt and Kinetix Labs Cyan context overrides.",
    status: "stable",
    figmaNodeUrl: "https://www.figma.com/design/kinetix-ds?node-id=12-400",
    storybookUrl: "https://storybook.kinetix.cloud/?path=/story/primitives-telemetrybutton--cobalt",
    importPath: "@kinetix/ui/TelemetryButton",
    framework: "react",
    propsSchema: [
      {
        name: "intent",
        type: "'primary' | 'neutral' | 'danger'",
        required: false,
        defaultValue: "'primary'",
        description: "Binds to --brand-accent (Cobalt in Core, Cyan in Labs).",
      },
      {
        name: "loading",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description: "Locks width and displays inline telemetry spinner.",
      },
    ],
    usageDo:
      "Bind intent='primary' to CSS --brand-accent so Labs and Docs sub-contexts theme automatically.",
    usageDont:
      "Never hardcode #1D4ED8 in feature code; always consume TelemetryButton or semantic tokens.",
    a11yRequirements:
      "WCAG AA contrast across dark chassis (#0B0F17), aria-busy='true' when loading, full keyboard focus ring.",
    tokenKeys: ["color-cobalt", "color-obsidian"],
    exampleCode: `import { TelemetryButton } from "@kinetix/ui/TelemetryButton";

<TelemetryButton intent="primary" loading={isDeploying}>
  Deploy Edge Cluster
</TelemetryButton>`,
  },
  {
    slug: "metric-panel",
    name: "MetricPanel",
    category: "pattern",
    description:
      "Dense telemetry readout panel with tabular numerals, latency sparkline slot, and hairline grid dividers.",
    status: "stable",
    figmaNodeUrl: "https://www.figma.com/design/kinetix-ds?node-id=88-112",
    storybookUrl: "https://storybook.kinetix.cloud/?path=/story/patterns-metricpanel--p99-latency",
    importPath: "@kinetix/ui/MetricPanel",
    framework: "react",
    propsSchema: [
      {
        name: "label",
        type: "string",
        required: true,
        description: "Metric name (e.g. 'P99 Edge Latency').",
      },
      {
        name: "value",
        type: "string | number",
        required: true,
        description: "Numeric readout rendered with font-variant-numeric: tabular-nums.",
      },
      {
        name: "delta",
        type: "string",
        required: false,
        description: "Signed comparison delta (e.g. '-1.4ms').",
      },
    ],
    usageDo:
      "Always pair numeric values with explicit units (ms, req/s, %) and tabular numerals.",
    usageDont:
      "Do not wrap MetricPanel in glowing drop shadows or marketing gradients.",
    a11yRequirements:
      "Provide screen-reader summary via aria-label combining label, value, and delta.",
    tokenKeys: ["color-obsidian", "color-cobalt"],
    exampleCode: `import { MetricPanel } from "@kinetix/ui/MetricPanel";

<MetricPanel label="P99 Edge Latency" value="11.4ms" delta="-1.2ms" />`,
  },
  {
    slug: "legacy-banner",
    name: "LegacyBanner",
    category: "component",
    description:
      "Old v1 full-width alert bar with hardcoded hex colors and non-accessible contrast.",
    status: "deprecated",
    deprecatedReason:
      "Replaced by MetricPanel and semantic toast alerts in v2; lacks dark-chassis contrast compliance.",
    replacementSlug: "metric-panel",
    figmaNodeUrl: "https://www.figma.com/design/kinetix-ds?node-id=4-19",
    storybookUrl: null,
    importPath: "@kinetix/ui-legacy/LegacyBanner",
    framework: "react",
    propsSchema: [
      {
        name: "message",
        type: "string",
        required: true,
        description: "Plain text banner copy.",
      },
    ],
    usageDo: "Do not use in new code. Migrate existing usages to MetricPanel or inline status badges.",
    usageDont: "Never import from @kinetix/ui-legacy in new PRs or AI-generated views.",
    a11yRequirements: "Deprecated — fails WCAG AA contrast on dark surfaces.",
    tokenKeys: [],
    exampleCode: `// DEPRECATED — migrate to @kinetix/ui/MetricPanel`,
  },
];
