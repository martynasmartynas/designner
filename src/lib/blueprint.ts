import type { FullBrandWorkspace } from "./types";

export type BlueprintPillar =
  | "identity"
  | "foundations"
  | "voice"
  | "components"
  | "governance";

export type BlueprintSlotState = "observed" | "inferred" | "missing";

export interface BlueprintSlotDefinition {
  id: string;
  pillar: BlueprintPillar;
  pillarLabel: string;
  name: string;
  description: string;
  tier: "essential" | "extended";
}

export interface BlueprintSlotStatus extends BlueprintSlotDefinition {
  state: BlueprintSlotState;
  evidence: string;
}

export interface BlueprintCompletenessReport {
  totalSlots: number;
  filledSlots: number;
  observedCount: number;
  inferredCount: number;
  missingCount: number;
  essentialTotal: number;
  essentialFilled: number;
  essentialPct: number;
  overallPct: number;
  slots: BlueprintSlotStatus[];
}

export const DESIGN_SYSTEM_BLUEPRINT: BlueprintSlotDefinition[] = [
  // Pillar 1: Brand Identity & Taste
  {
    id: "brand-essence",
    pillar: "identity",
    pillarLabel: "1. Brand Identity & Taste",
    name: "Brand Essence & POV",
    description: "Core philosophy, audience, and unmistakable positioning.",
    tier: "essential",
  },
  {
    id: "aesthetic-tensions",
    pillar: "identity",
    pillarLabel: "1. Brand Identity & Taste",
    name: "Aesthetic Tensions & Guardrails",
    description: "Creative tension sliders plus Always Feel vs. Never Feel keywords.",
    tier: "essential",
  },
  {
    id: "logos-marks",
    pillar: "identity",
    pillarLabel: "1. Brand Identity & Taste",
    name: "Logos & Brand Marks",
    description: "Primary lockup, icon mark, clearspace, and Do-Not rules.",
    tier: "essential",
  },
  {
    id: "imagery-iconography",
    pillar: "identity",
    pillarLabel: "1. Brand Identity & Taste",
    name: "Imagery & Iconography Direction",
    description: "Photography/illustration art direction and icon visual treatment.",
    tier: "essential",
  },

  // Pillar 2: Visual Foundations
  {
    id: "core-colors",
    pillar: "foundations",
    pillarLabel: "2. Visual Foundations",
    name: "Core Color System & Proportions",
    description: "Canvas, surface, border, ink, accent, and surface-area ratios.",
    tier: "essential",
  },
  {
    id: "surfaces-gradients",
    pillar: "foundations",
    pillarLabel: "2. Visual Foundations",
    name: "Surfaces, Gradients & Band Rhythm",
    description: "Light/dark/tinted section alternation, gradient stops, and card surface layering.",
    tier: "essential",
  },
  {
    id: "status-colors",
    pillar: "foundations",
    pillarLabel: "2. Visual Foundations",
    name: "Semantic Status Colors",
    description: "Success, warning, error, and info tokens with contrast pairs.",
    tier: "extended",
  },
  {
    id: "theme-modes",
    pillar: "foundations",
    pillarLabel: "2. Visual Foundations",
    name: "Theme Modes & Context Overrides",
    description: "Light/Dark themes or sub-brand / channel overrides.",
    tier: "extended",
  },
  {
    id: "typography-scale",
    pillar: "foundations",
    pillarLabel: "2. Visual Foundations",
    name: "Typography System & Scale",
    description: "Display, body, and mono families with size, weight, and leading.",
    tier: "essential",
  },
  {
    id: "loaded-webfonts",
    pillar: "foundations",
    pillarLabel: "2. Visual Foundations",
    name: "Executable Webfonts & Measured Type",
    description: "Real @font-face declarations or verified loaded webfont files plus measured heading/body scale.",
    tier: "essential",
  },
  {
    id: "spacing-grid",
    pillar: "foundations",
    pillarLabel: "2. Visual Foundations",
    name: "Spacing, Grid & Layout",
    description: "Base spacing unit, container max-width, and section rhythm.",
    tier: "essential",
  },
  {
    id: "shape-elevation",
    pillar: "foundations",
    pillarLabel: "2. Visual Foundations",
    name: "Shape, Borders & Elevation",
    description: "Per-role border-radius scale (button/card/pill), hairlines, and shadow/flat-surface rules.",
    tier: "essential",
  },
  {
    id: "motion-physics",
    pillar: "foundations",
    pillarLabel: "2. Visual Foundations",
    name: "Motion & Interaction Physics",
    description: "Cubic-bezier curves, micro/macro durations, and transitions.",
    tier: "essential",
  },

  // Pillar 3: Voice & Content Design
  {
    id: "voice-tone",
    pillar: "voice",
    pillarLabel: "3. Voice & Content Design",
    name: "Voice & Tone Guidelines",
    description: "Register sliders, Do/Don't rules, and UI microcopy conventions.",
    tier: "essential",
  },
  {
    id: "banned-lexicon",
    pillar: "voice",
    pillarLabel: "3. Voice & Content Design",
    name: "Banned Lexicon & Clichés",
    description: "Explicit list of words/phrases agents and writers must never emit.",
    tier: "essential",
  },

  // Pillar 4: Components & Patterns
  {
    id: "core-components",
    pillar: "components",
    pillarLabel: "4. Components & Patterns",
    name: "Core UI Components & Code Connect",
    description: "Button, Card, Input, Nav specs with props, a11y, and import paths.",
    tier: "essential",
  },
  {
    id: "component-anatomy",
    pillar: "components",
    pillarLabel: "4. Components & Patterns",
    name: "Live Component Recipes & Anatomy",
    description: "Measured CSS recipes and concrete HTML/JSX component code grounded in the live site.",
    tier: "essential",
  },
  {
    id: "interaction-states",
    pillar: "components",
    pillarLabel: "4. Components & Patterns",
    name: "Interactive States (:hover / :focus)",
    description: "Observed hover fill, shadow, border, and transform states on buttons and cards.",
    tier: "extended",
  },
  {
    id: "exemplars",
    pillar: "components",
    pillarLabel: "4. Components & Patterns",
    name: "Golden Exemplars & Anti-Patterns",
    description: "Annotated 'This IS us' vs. 'This is NOT us' reference artifacts.",
    tier: "essential",
  },

  // Pillar 5: Accessibility & Governance
  {
    id: "accessibility-baseline",
    pillar: "governance",
    pillarLabel: "5. Accessibility & Governance",
    name: "Accessibility Baseline",
    description: "WCAG contrast floor, focus-visible ring, and keyboard/ARIA rules.",
    tier: "extended",
  },
  {
    id: "flexibility-boundaries",
    pillar: "governance",
    pillarLabel: "5. Accessibility & Governance",
    name: "Flexibility Boundaries",
    description: "Locked vs. guided vs. flexible strictness across rules.",
    tier: "extended",
  },
];

function stateFromOrigins(origins: string[]): BlueprintSlotState {
  if (origins.length === 0) return "missing";
  if (origins.some((o) => o === "observed" || o === "manual")) return "observed";
  return "inferred";
}

export function evaluateBlueprintCompleteness(
  workspace: FullBrandWorkspace
): BlueprintCompletenessReport {
  const { brand, rules, components = [], assets, exemplars, contexts } = workspace;
  const taste = brand.tasteSummary;

  const evaluateSlot = (
    slot: BlueprintSlotDefinition
  ): { state: BlueprintSlotState; evidence: string } => {
    switch (slot.id) {
      case "brand-essence":
        return taste.philosophy.trim().length >= 20 && taste.audience.trim().length > 0
          ? { state: "observed", evidence: "Philosophy & target audience defined" }
          : { state: "missing", evidence: "Missing philosophy or audience" };

      case "aesthetic-tensions":
        return taste.tensions.length >= 2 && taste.keywords.length >= 2
          ? {
              state: "observed",
              evidence: `${taste.tensions.length} tensions, ${taste.keywords.length} keywords`,
            }
          : { state: "missing", evidence: "Add creative tension sliders & keywords" };

      case "logos-marks": {
        const logos = assets.filter((a) => a.kind.startsWith("logo"));
        if (logos.length === 0) {
          return { state: "missing", evidence: "No SVG logo or mark uploaded" };
        }
        const isMonogram = logos.every((l) => /Monogram/i.test(l.title));
        return {
          state: isMonogram ? "inferred" : "observed",
          evidence: `${logos.length} brand mark(s) registered`,
        };
      }

      case "imagery-iconography": {
        const imgRules = rules.filter((r) => r.category === "imagery");
        if (imgRules.length === 0) {
          return { state: "missing", evidence: "No imagery or icon art direction yet" };
        }
        return {
          state: stateFromOrigins(imgRules.map((r) => r.origin)),
          evidence: `${imgRules.length} imagery rule(s)`,
        };
      }

      case "core-colors": {
        const colorRules = rules.filter(
          (r) =>
            r.category === "color" &&
            !/(success|warn|error|danger|info)/i.test(
              `${r.key} ${String(r.value.role || "")}`
            )
        );
        if (colorRules.length < 3) {
          return { state: "missing", evidence: `Only ${colorRules.length} core color(s)` };
        }
        return {
          state: stateFromOrigins(colorRules.map((r) => r.origin)),
          evidence: `${colorRules.length} core color tokens + ${taste.colorProportions.length} proportions`,
        };
      }

      case "surfaces-gradients": {
        const gradients = taste.visualDna?.gradients ?? [];
        const bands = taste.visualDna?.surfaceBands ?? [];
        const surfaceRules = rules.filter(
          (r) =>
            (r.category === "color" &&
              /(surface|card|gradient|band|bg|canvas)/i.test(
                `${r.key} ${r.name} ${String(r.value.role || "")}`
              )) ||
            /gradient/i.test(JSON.stringify(r.value))
        );
        if (gradients.length > 0 || bands.length >= 2) {
          return {
            state: "observed",
            evidence: `${bands.length} section band(s) · ${gradients.length} gradient(s) captured`,
          };
        }
        if (surfaceRules.length >= 2) {
          return {
            state: "inferred",
            evidence: `${surfaceRules.length} surface token(s) (no live band/gradient capture yet)`,
          };
        }
        return {
          state: "missing",
          evidence: "Capture live site or add surface layering & gradient tokens",
        };
      }

      case "status-colors": {
        const statusRules = rules.filter(
          (r) =>
            r.category === "color" &&
            /(success|warn|error|danger|info|status)/i.test(
              `${r.key} ${r.name} ${String(r.value.role || "")}`
            )
        );
        if (statusRules.length === 0) {
          return { state: "missing", evidence: "No semantic status colors (success/warn/error)" };
        }
        return {
          state: stateFromOrigins(statusRules.map((r) => r.origin)),
          evidence: `${statusRules.length} semantic status token(s)`,
        };
      }

      case "theme-modes":
        return contexts.length > 0
          ? {
              state: "observed",
              evidence: `${contexts.length} context/theme override(s): ${contexts.map((c) => c.name).join(", ")}`,
            }
          : { state: "missing", evidence: "No dark mode or sub-brand context configured" };

      case "typography-scale": {
        const typeRules = rules.filter((r) => r.category === "typography");
        if (typeRules.length < 2) {
          return { state: "missing", evidence: "Need at least display + body typography rules" };
        }
        return {
          state: stateFromOrigins(typeRules.map((r) => r.origin)),
          evidence: `${typeRules.length} typography level(s) defined`,
        };
      }

      case "loaded-webfonts": {
        const hasFontFace = Boolean(taste.visualDna?.fontFaceCss?.includes("@font-face"));
        const loadedFonts = taste.visualDna?.loadedFonts ?? [];
        const measuredHeadings = (taste.visualDna?.measuredRecipes ?? []).filter((r) =>
          /^(h1|h2|h3|body_copy)$/i.test(r.tag)
        );
        if (hasFontFace || loadedFonts.length > 0) {
          return {
            state: "observed",
            evidence: `${hasFontFace ? "@font-face captured" : `${loadedFonts.length} loaded font(s)`}${measuredHeadings.length ? ` · ${measuredHeadings.length} measured text roles` : ""}`,
          };
        }
        const typeRules = rules.filter((r) => r.category === "typography");
        if (typeRules.some((r) => r.value.fontFamily)) {
          return {
            state: "inferred",
            evidence: "Font family names known (missing captured @font-face files)",
          };
        }
        return {
          state: "missing",
          evidence: "No @font-face declarations or verified loaded webfont files",
        };
      }

      case "spacing-grid": {
        const spacingRules = rules.filter(
          (r) =>
            r.category === "spacing_layout" &&
            /(space|spacing|grid|container|width|gap|density|rhythm)/i.test(
              `${r.key} ${r.name} ${r.guidance}`
            )
        );
        if (spacingRules.length === 0) {
          return { state: "missing", evidence: "No spacing unit or container grid rule" };
        }
        return {
          state: stateFromOrigins(spacingRules.map((r) => r.origin)),
          evidence: `${spacingRules.length} spacing/grid rule(s)`,
        };
      }

      case "shape-elevation": {
        const shapeRules = rules.filter(
          (r) =>
            r.category === "spacing_layout" &&
            /(radius|border|hairline|shadow|elevation|corner|edge)/i.test(
              `${r.key} ${r.name} ${r.guidance}`
            )
        );
        if (shapeRules.length === 0) {
          return { state: "missing", evidence: "No radius, border, or elevation rule" };
        }
        return {
          state: stateFromOrigins(shapeRules.map((r) => r.origin)),
          evidence: `${shapeRules.length} shape/elevation rule(s)`,
        };
      }

      case "motion-physics": {
        const motionRules = rules.filter((r) => r.category === "motion");
        if (motionRules.length === 0) {
          return { state: "missing", evidence: "No easing or duration tokens" };
        }
        return {
          state: stateFromOrigins(motionRules.map((r) => r.origin)),
          evidence: `${motionRules.length} motion rule(s)`,
        };
      }

      case "voice-tone": {
        const hasVoice =
          taste.voiceDo.length > 0 &&
          taste.voiceDont.length > 0 &&
          taste.voiceSliders.length > 0;
        const voiceRules = rules.filter((r) => r.category === "voice");
        if (!hasVoice && voiceRules.length === 0) {
          return { state: "missing", evidence: "No voice sliders or Do/Don't rules" };
        }
        return {
          state:
            voiceRules.length > 0
              ? stateFromOrigins(voiceRules.map((r) => r.origin))
              : "inferred",
          evidence: `${taste.voiceDo.length} Do / ${taste.voiceDont.length} Don't rules`,
        };
      }

      case "banned-lexicon":
        return taste.bannedWords.length >= 3
          ? {
              state: "observed",
              evidence: `${taste.bannedWords.length} banned phrase(s) enforced`,
            }
          : { state: "missing", evidence: "Add banned clichés to enforce voice" };

      case "core-components": {
        const active = components.filter((c) => c.status !== "deprecated");
        if (active.length === 0) {
          return {
            state: "missing",
            evidence: "No UI components registered in Code Connect",
          };
        }
        const hasImports = active.some((c) => c.importPath.trim().length > 0);
        return {
          state: hasImports ? "observed" : "inferred",
          evidence: `${active.length} active component(s)${hasImports ? " with Code Connect paths" : ""}`,
        };
      }

      case "component-anatomy": {
        const blueprints = taste.visualDna?.componentBlueprints ?? [];
        const recipes = taste.visualDna?.measuredRecipes ?? [];
        const codedComponents = components.filter(
          (c) => c.status !== "deprecated" && c.exampleCode.trim().length >= 30
        );
        if (blueprints.length >= 2 || (recipes.length >= 5 && codedComponents.length >= 2)) {
          return {
            state: "observed",
            evidence: `${blueprints.length} DOM blueprint(s) · ${recipes.length} measured recipes · ${codedComponents.length} coded component(s)`,
          };
        }
        if (recipes.length >= 2 || codedComponents.length >= 1) {
          return {
            state: "inferred",
            evidence: `${recipes.length} recipe(s) · ${codedComponents.length} coded component(s)`,
          };
        }
        return {
          state: "missing",
          evidence: "No measured component CSS recipes or concrete HTML/JSX anatomy",
        };
      }

      case "interaction-states": {
        const recipesWithHover = (taste.visualDna?.measuredRecipes ?? []).filter(
          (r) =>
            Boolean(
              r.hoverBackgroundColor ||
                r.hoverBorderColor ||
                r.hoverBoxShadow ||
                r.hoverTransform ||
                r.hoverColor
            )
        );
        const blueprintsWithHover = (taste.visualDna?.componentBlueprints ?? []).filter(
          (b) => Boolean(b.hoverSummary)
        );
        if (recipesWithHover.length > 0 || blueprintsWithHover.length > 0) {
          return {
            state: "observed",
            evidence: `${Math.max(recipesWithHover.length, blueprintsWithHover.length)} component hover/focus state(s) captured`,
          };
        }
        return {
          state: "missing",
          evidence: "No observed :hover / :focus-visible interaction deltas yet",
        };
      }

      case "exemplars":
        return exemplars.length > 0
          ? {
              state: "observed",
              evidence: `${exemplars.length} annotated reference artifact(s)`,
            }
          : { state: "missing", evidence: "Add at least one golden exemplar" };

      case "accessibility-baseline": {
        const hasA11yComponent = components.some(
          (c) => c.a11yRequirements.trim().length > 5
        );
        const hasA11yRule = rules.some((r) =>
          /(wcag|contrast|a11y|focus|aria|accessible)/i.test(
            `${r.name} ${r.guidance} ${JSON.stringify(r.value)}`
          )
        );
        if (!hasA11yComponent && !hasA11yRule) {
          return {
            state: "missing",
            evidence: "No explicit WCAG contrast or focus-ring baseline",
          };
        }
        return {
          state: hasA11yComponent ? "observed" : "inferred",
          evidence: "WCAG contrast & focus accessibility documented",
        };
      }

      case "flexibility-boundaries": {
        const hasLocked = rules.some((r) => r.strictness === "locked");
        const hasNonLocked = rules.some(
          (r) => r.strictness === "guided" || r.strictness === "flexible"
        );
        return hasLocked && hasNonLocked
          ? {
              state: "observed",
              evidence: `${rules.filter((r) => r.strictness === "locked").length} locked · ${rules.filter((r) => r.strictness !== "locked").length} guided/flexible`,
            }
          : {
              state: "missing",
              evidence: "Differentiate locked guardrails from guided/flexible rules",
            };
      }

      default:
        return { state: "missing", evidence: "Not evaluated" };
    }
  };

  const slots: BlueprintSlotStatus[] = DESIGN_SYSTEM_BLUEPRINT.map((def) => ({
    ...def,
    ...evaluateSlot(def),
  }));

  const observedCount = slots.filter((s) => s.state === "observed").length;
  const inferredCount = slots.filter((s) => s.state === "inferred").length;
  const missingCount = slots.filter((s) => s.state === "missing").length;
  const filledSlots = observedCount + inferredCount;

  const essentialSlots = slots.filter((s) => s.tier === "essential");
  const essentialFilled = essentialSlots.filter((s) => s.state !== "missing").length;

  return {
    totalSlots: slots.length,
    filledSlots,
    observedCount,
    inferredCount,
    missingCount,
    essentialTotal: essentialSlots.length,
    essentialFilled,
    essentialPct: Math.round((essentialFilled / essentialSlots.length) * 100),
    overallPct: Math.round((filledSlots / slots.length) * 100),
    slots,
  };
}
