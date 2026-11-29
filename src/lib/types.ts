import { z } from "zod";

export const BrandModeSchema = z.enum(["startup", "enterprise"]);
export type BrandMode = z.infer<typeof BrandModeSchema>;

export const RuleCategorySchema = z.enum([
  "color",
  "typography",
  "spacing_layout",
  "motion",
  "imagery",
  "voice",
  "logo",
]);
export type RuleCategory = z.infer<typeof RuleCategorySchema>;

export const RuleStrictnessSchema = z.enum(["locked", "guided", "flexible"]);
export type RuleStrictness = z.infer<typeof RuleStrictnessSchema>;

export const RuleOriginSchema = z.enum([
  "observed",
  "inferred",
  "manual",
  "agent_proposed",
]);
export type RuleOrigin = z.infer<typeof RuleOriginSchema>;

export const TensionSliderSchema = z.object({
  left: z.string(),
  right: z.string(),
  position: z.number().min(0).max(100),
  note: z.string(),
});
export type TensionSlider = z.infer<typeof TensionSliderSchema>;

export const ColorProportionSchema = z.object({
  role: z.string(),
  hex: z.string(),
  name: z.string(),
  percentage: z.number().min(0).max(100),
});
export type ColorProportion = z.infer<typeof ColorProportionSchema>;

export const VoiceSliderSchema = z.object({
  trait: z.string(),
  lowLabel: z.string(),
  highLabel: z.string(),
  value: z.number().min(0).max(100),
});
export type VoiceSlider = z.infer<typeof VoiceSliderSchema>;

export const MeasuredElementRecipeSchema = z.object({
  tag: z.string(),
  backgroundColor: z.string(),
  backgroundImage: z.string().optional(),
  color: z.string(),
  fontFamily: z.string(),
  fontSize: z.string(),
  fontWeight: z.string(),
  lineHeight: z.string(),
  letterSpacing: z.string(),
  textTransform: z.string().optional(),
  padding: z.string().optional(),
  gap: z.string().optional(),
  height: z.string().optional(),
  border: z.string().optional(),
  borderRadius: z.string(),
  boxShadow: z.string(),
  backdropFilter: z.string().optional(),
  maxWidth: z.string().optional(),
  hoverBackgroundColor: z.string().optional(),
  hoverColor: z.string().optional(),
  hoverBorderColor: z.string().optional(),
  hoverBoxShadow: z.string().optional(),
  hoverTransform: z.string().optional(),
  transition: z.string().optional(),
});
export type MeasuredElementRecipe = z.infer<typeof MeasuredElementRecipeSchema>;

export const ComponentBlueprintSchema = z.object({
  role: z.string(),
  label: z.string(),
  htmlSnippet: z.string(),
  cssSummary: z.string(),
  hoverSummary: z.string().optional(),
});
export type ComponentBlueprint = z.infer<typeof ComponentBlueprintSchema>;

export const SurfaceBandSchema = z.object({
  index: z.number(),
  backgroundColor: z.string(),
  backgroundImage: z.string().optional(),
  textColor: z.string(),
  padding: z.string(),
  layout: z.string(),
});
export type SurfaceBand = z.infer<typeof SurfaceBandSchema>;

export const VisualDnaSchema = z.object({
  fontFaceCss: z.string().optional(),
  loadedFonts: z.array(z.string()).optional(),
  sectionScreenshotDataUrl: z.string().nullable().optional(),
  contrastBandScreenshotDataUrl: z.string().nullable().optional(),
  measuredRecipes: z.array(MeasuredElementRecipeSchema).optional(),
  gradients: z.array(z.string()).optional(),
  surfaceBands: z.array(SurfaceBandSchema).optional(),
  radiusScale: z
    .array(z.object({ value: z.string(), usage: z.string() }))
    .optional(),
  spacingRhythm: z
    .object({
      baseUnitPx: z.number(),
      containerMaxWidth: z.string().optional(),
      headerHeight: z.string().optional(),
      sectionPaddingY: z.string().optional(),
      cardPadding: z.string().optional(),
      gridGap: z.string().optional(),
    })
    .optional(),
  componentBlueprints: z.array(ComponentBlueprintSchema).optional(),
  areaWeightedPalette: z
    .array(
      z.object({
        hex: z.string(),
        role: z.string(),
        areaPct: z.number(),
      })
    )
    .optional(),
});
export type VisualDna = z.infer<typeof VisualDnaSchema>;

export const TasteSummarySchema = z.object({
  philosophy: z.string(),
  audience: z.string(),
  keywords: z.array(z.string()),
  antiKeywords: z.array(z.string()),
  tensions: z.array(TensionSliderSchema),
  colorProportions: z.array(ColorProportionSchema),
  voiceSliders: z.array(VoiceSliderSchema),
  bannedWords: z.array(z.string()),
  voiceDo: z.array(z.string()),
  voiceDont: z.array(z.string()),
  sourceSummary: z
    .object({
      crawledPages: z.array(z.string()),
      observedSignals: z.number(),
      inferredSignals: z.number(),
      filteredNoiseCount: z.number(),
      siteComplexity: z.enum(["minimal", "moderate", "rich"]),
    })
    .optional(),
  visualDna: VisualDnaSchema.optional(),
});
export type TasteSummary = z.infer<typeof TasteSummarySchema>;

export interface Brand {
  id: string;
  slug: string;
  name: string;
  sourceUrl: string | null;
  tagline: string;
  mode: BrandMode;
  tasteSummary: TasteSummary;
  createdAt: string;
  updatedAt: string;
}

export interface BrandRule {
  id: string;
  brandId: string;
  contextId: string | null;
  category: RuleCategory;
  key: string;
  name: string;
  value: Record<string, unknown>;
  guidance: string;
  antiPattern: string;
  strictness: RuleStrictness;
  origin: RuleOrigin;
  confidence: number;
  sourceNote: string;
  sortOrder: number;
}

export type AssetKind =
  | "logo_primary"
  | "logo_mark"
  | "logo_mono"
  | "imagery_reference"
  | "imagery_avoid";

export interface BrandAsset {
  id: string;
  brandId: string;
  contextId: string | null;
  kind: AssetKind;
  title: string;
  mimeType: string;
  content: string;
  usageGuidance: string;
  doNotRules: string;
}

export type ContextKind = "subbrand" | "channel" | "product";

export interface BrandContextOverrides {
  philosophy?: string;
  audience?: string;
  voiceDo?: string[];
  voiceDont?: string[];
  bannedWords?: string[];
  ruleOverrides?: Record<
    string,
    {
      value?: Record<string, unknown>;
      guidance?: string;
      antiPattern?: string;
      strictness?: RuleStrictness;
    }
  >;
}

export interface BrandContext {
  id: string;
  brandId: string;
  slug: string;
  name: string;
  kind: ContextKind;
  description: string;
  overrides: BrandContextOverrides;
}

export type ArtifactType =
  | "landing_page"
  | "social_card"
  | "email"
  | "copy"
  | "product_ui";

export interface ExemplarAnnotation {
  label: string;
  rationale: string;
  ruleKeys?: string[];
}

export interface Exemplar {
  id: string;
  brandId: string;
  contextId: string | null;
  title: string;
  artifactType: ArtifactType;
  verdict: "exemplary" | "anti_pattern";
  content: string;
  previewDataUrl: string | null;
  annotations: ExemplarAnnotation[];
}

export interface IngestionCandidate {
  id: string;
  brandId: string;
  bucket: "observed" | "inferred" | "filtered_noise";
  category: RuleCategory | "general";
  title: string;
  rawValue: string;
  reason: string;
  status: "accepted" | "rejected" | "pending";
}

export interface ReviewQueueItem {
  id: string;
  brandId: string;
  kind: "escalation" | "agent_proposal";
  title: string;
  category: string;
  summary: string;
  payload: Record<string, unknown>;
  confidence: number;
  submittedBy: string;
  status: "pending" | "approved" | "rejected";
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface DeterministicCheckResult {
  id: string;
  category: RuleCategory | "accessibility";
  label: string;
  status: "pass" | "warn" | "fail";
  strictness: RuleStrictness;
  detail: string;
  found?: string;
  expected?: string;
}

export interface TasteScoreBreakdown {
  visualCoherence: number;
  voiceAuthenticity: number;
  craftAndRestraint: number;
  unmistakablyBrand: number;
}

export interface VerificationReport {
  overallScore: number;
  passed: boolean;
  needsHumanReview: boolean;
  escalationReason: string | null;
  judgeConfidence: number;
  judgeMode: "gemini" | "heuristic_fallback";
  deterministicChecks: DeterministicCheckResult[];
  tasteScores: TasteScoreBreakdown;
  strengths: string[];
  issues: Array<{
    severity: "critical" | "warning" | "suggestion";
    area: string;
    message: string;
    fixHint: string;
  }>;
  summary: string;
}

export interface VerificationRun {
  id: string;
  brandId: string;
  contextId: string | null;
  artifactType: ArtifactType;
  prompt: string;
  inputSummary: string;
  report: VerificationReport;
  autoFixed: boolean;
  createdAt: string;
}

export const ComponentCategorySchema = z.enum(["component", "pattern"]);
export type ComponentCategory = z.infer<typeof ComponentCategorySchema>;

export const ComponentStatusSchema = z.enum(["draft", "stable", "deprecated"]);
export type ComponentStatus = z.infer<typeof ComponentStatusSchema>;

export const ComponentFrameworkSchema = z.enum([
  "react",
  "vue",
  "swiftui",
  "html",
  "web_components",
]);
export type ComponentFramework = z.infer<typeof ComponentFrameworkSchema>;

export const ComponentPropSchema = z.object({
  name: z.string(),
  type: z.string(),
  required: z.boolean().default(false),
  defaultValue: z.string().optional(),
  description: z.string().default(""),
});
export type ComponentProp = z.infer<typeof ComponentPropSchema>;

export const BrandComponentInputSchema = z.object({
  id: z.string().optional(),
  contextId: z.string().nullable().optional(),
  slug: z.string().min(1).optional(),
  name: z.string().min(1),
  category: ComponentCategorySchema.default("component"),
  description: z.string().default(""),
  status: ComponentStatusSchema.default("stable"),
  deprecatedReason: z.string().nullable().optional(),
  replacementSlug: z.string().nullable().optional(),
  figmaNodeUrl: z.string().nullable().optional(),
  storybookUrl: z.string().nullable().optional(),
  importPath: z.string().default(""),
  framework: ComponentFrameworkSchema.default("react"),
  propsSchema: z.array(ComponentPropSchema).default([]),
  usageDo: z.string().default(""),
  usageDont: z.string().default(""),
  a11yRequirements: z.string().default(""),
  tokenKeys: z.array(z.string()).default([]),
  exampleCode: z.string().default(""),
});
export type BrandComponentInput = z.infer<typeof BrandComponentInputSchema>;

export interface BrandComponent {
  id: string;
  brandId: string;
  contextId: string | null;
  slug: string;
  name: string;
  category: ComponentCategory;
  description: string;
  status: ComponentStatus;
  deprecatedReason: string | null;
  replacementSlug: string | null;
  figmaNodeUrl: string | null;
  storybookUrl: string | null;
  importPath: string;
  framework: ComponentFramework;
  propsSchema: ComponentProp[];
  usageDo: string;
  usageDont: string;
  a11yRequirements: string;
  tokenKeys: string[];
  exampleCode: string;
  updatedAt: string;
}

export const SemverBumpSchema = z.enum(["patch", "minor", "major"]);
export type SemverBump = z.infer<typeof SemverBumpSchema>;

export const PublishVersionInputSchema = z.object({
  bump: SemverBumpSchema.default("minor"),
  summary: z.string().default(""),
  publishedBy: z.string().default("studio"),
  explicitVersion: z.string().optional(),
});
export type PublishVersionInput = z.infer<typeof PublishVersionInputSchema>;

export interface BrandVersionDiffItem {
  kind: "rule" | "component" | "context" | "voice" | "brand";
  action: "added" | "modified" | "removed" | "deprecated";
  key: string;
  label: string;
  detail: string;
}

export interface BrandVersionDiff {
  hasChanges: boolean;
  suggestedBump: SemverBump;
  counts: {
    added: number;
    modified: number;
    removed: number;
    deprecated: number;
  };
  items: BrandVersionDiffItem[];
}

export interface BrandVersionSnapshot {
  brand: {
    slug: string;
    name: string;
    tagline: string;
    mode: BrandMode;
    tasteSummary: TasteSummary;
  };
  contexts: Array<{
    slug: string;
    name: string;
    kind: ContextKind;
    overrides: BrandContextOverrides;
  }>;
  rules: Array<{
    key: string;
    category: RuleCategory;
    name: string;
    strictness: RuleStrictness;
    value: Record<string, unknown>;
    guidance: string;
    antiPattern: string;
  }>;
  components: Array<{
    slug: string;
    name: string;
    category: ComponentCategory;
    status: ComponentStatus;
    deprecatedReason: string | null;
    replacementSlug: string | null;
    importPath: string;
    framework: ComponentFramework;
  }>;
}

export interface BrandVersion {
  id: string;
  brandId: string;
  version: string;
  summary: string;
  changelogMd: string;
  snapshot: BrandVersionSnapshot;
  publishedBy: string;
  createdAt: string;
}

export interface FullBrandWorkspace {
  brand: Brand;
  currentVersion: string;
  contexts: BrandContext[];
  rules: BrandRule[];
  components: BrandComponent[];
  versions: BrandVersion[];
  assets: BrandAsset[];
  exemplars: Exemplar[];
  ingestionCandidates: IngestionCandidate[];
  reviewQueue: ReviewQueueItem[];
  verificationRuns: VerificationRun[];
}

export interface OnboardingDraft {
  name: string;
  slug: string;
  sourceUrl: string | null;
  tagline: string;
  mode: BrandMode;
  tasteSummary: TasteSummary;
  rules: Array<Omit<BrandRule, "id" | "brandId" | "contextId">>;
  components?: BrandComponentInput[];
  assets: Array<Omit<BrandAsset, "id" | "brandId" | "contextId">>;
  exemplars: Array<Omit<Exemplar, "id" | "brandId" | "contextId">>;
  candidates: Array<Omit<IngestionCandidate, "id" | "brandId">>;
  crawlReport: {
    status: "ok" | "partial" | "blocked_or_empty" | "manual";
    message: string;
    pagesCrawled: string[];
    extractedFonts: string[];
    extractedColors: string[];
    extractedSvgsCount: number;
    extractedImagesCount: number;
    usedGemini: boolean;
  };
}
