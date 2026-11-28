import { z } from "zod";
import { generateStructuredJson, hasGeminiKey } from "./gemini";
import {
  getBrandWorkspace,
  slugify,
  updateBrand,
  upsertContext,
  upsertRule,
} from "@/db/repository";
import type {
  BrandMode,
  FullBrandWorkspace,
  RuleCategory,
  RuleStrictness,
} from "./types";

const CoachPatchSchema = z.object({
  summaryOfChanges: z.string(),
  brandPatch: z
    .object({
      tagline: z.string().optional(),
      mode: z.enum(["startup", "enterprise"]).optional(),
      philosophy: z.string().optional(),
      addBannedWords: z.array(z.string()).optional(),
      addKeywords: z.array(z.string()).optional(),
      addVoiceDo: z.array(z.string()).optional(),
    })
    .optional(),
  ruleUpdates: z
    .array(
      z.object({
        id: z.string().optional(),
        key: z.string(),
        category: z.enum([
          "color",
          "typography",
          "spacing_layout",
          "motion",
          "imagery",
          "voice",
          "logo",
        ]),
        name: z.string(),
        value: z.record(z.string(), z.unknown()),
        guidance: z.string(),
        antiPattern: z.string(),
        strictness: z.enum(["locked", "guided", "flexible"]),
      })
    )
    .optional(),
  addContext: z
    .object({
      name: z.string(),
      kind: z.enum(["subbrand", "channel", "product"]),
      description: z.string(),
      philosophy: z.string().optional(),
    })
    .optional(),
});

export interface StudioCoachResult {
  summary: string;
  usedGemini: boolean;
  workspace: FullBrandWorkspace;
}

export async function applyStudioCoachInstruction(opts: {
  slug: string;
  instruction: string;
  apiKeyOverride?: string | null;
}): Promise<StudioCoachResult> {
  const workspace = getBrandWorkspace(opts.slug);
  if (!workspace) {
    throw new Error(`Brand '${opts.slug}' not found.`);
  }

  const trimmed = opts.instruction.trim();
  if (!trimmed) {
    throw new Error("Please enter an instruction for the Studio Brand Coach.");
  }

  if (hasGeminiKey(opts.apiKeyOverride)) {
    const prompt = `You are the live Brand Studio Coach inside Designner.
The user wants to modify the brand guidelines for "${workspace.brand.name}".
User instruction: "${trimmed}"

Current brand state:
${JSON.stringify(
  {
    brand: {
      name: workspace.brand.name,
      tagline: workspace.brand.tagline,
      mode: workspace.brand.mode,
      tasteSummary: workspace.brand.tasteSummary,
    },
    rules: workspace.rules.map((r) => ({
      id: r.id,
      key: r.key,
      category: r.category,
      name: r.name,
      value: r.value,
      guidance: r.guidance,
      antiPattern: r.antiPattern,
      strictness: r.strictness,
    })),
    contexts: workspace.contexts,
  },
  null,
  2
)}

Return ONLY valid JSON describing the minimal, accurate updates to execute this request:
{
  "summaryOfChanges": "Clear 1-sentence confirmation of what was updated",
  "brandPatch": {
    "tagline": "optional",
    "mode": "startup" | "enterprise" (optional),
    "philosophy": "optional",
    "addBannedWords": ["optional words to ban"],
    "addKeywords": ["optional keywords"],
    "addVoiceDo": ["optional do rules"]
  },
  "ruleUpdates": [{
    "id": "existing rule id if modifying an existing rule, or omit for new rule",
    "key": "rule-key",
    "category": "color" | "typography" | "spacing_layout" | "motion" | "imagery" | "voice" | "logo",
    "name": "Rule name",
    "value": { ...updated rule value object },
    "guidance": "updated agent guidance",
    "antiPattern": "updated anti-pattern",
    "strictness": "locked" | "guided" | "flexible"
  }],
  "addContext": {
    "name": "optional new subbrand/channel",
    "kind": "subbrand" | "channel" | "product",
    "description": "description"
  }
}`;

    const patch = await generateStructuredJson({
      prompt,
      schema: CoachPatchSchema,
      apiKeyOverride: opts.apiKeyOverride,
    });

    if (patch.brandPatch) {
      const ts = { ...workspace.brand.tasteSummary };
      if (patch.brandPatch.philosophy) ts.philosophy = patch.brandPatch.philosophy;
      if (patch.brandPatch.addBannedWords?.length) {
        ts.bannedWords = [
          ...new Set([
            ...ts.bannedWords,
            ...patch.brandPatch.addBannedWords.map((w) => w.toLowerCase()),
          ]),
        ];
      }
      if (patch.brandPatch.addKeywords?.length) {
        ts.keywords = [...new Set([...ts.keywords, ...patch.brandPatch.addKeywords])];
      }
      if (patch.brandPatch.addVoiceDo?.length) {
        ts.voiceDo = [...new Set([...ts.voiceDo, ...patch.brandPatch.addVoiceDo])];
      }

      // Sync color proportions if any color rule was updated
      if (patch.ruleUpdates?.length) {
        for (const ru of patch.ruleUpdates) {
          if (ru.category === "color" && ru.value.hex) {
            const existing = workspace.rules.find((x) => x.id === ru.id || x.key === ru.key);
            const oldHex = existing ? String(existing.value.hex || "") : "";
            const newHex = String(ru.value.hex);
            if (oldHex) {
              ts.colorProportions = ts.colorProportions.map((cp) =>
                cp.hex.toUpperCase() === oldHex.toUpperCase()
                  ? { ...cp, hex: newHex.toUpperCase(), name: ru.name }
                  : cp
              );
            }
          }
        }
      }

      updateBrand(workspace.brand.slug, {
        tagline: patch.brandPatch.tagline,
        mode: patch.brandPatch.mode as BrandMode | undefined,
        tasteSummary: ts,
      });
    }

    if (patch.ruleUpdates?.length) {
      for (const ru of patch.ruleUpdates) {
        const existing = workspace.rules.find(
          (r) => (ru.id && r.id === ru.id) || r.key === ru.key
        );
        upsertRule(workspace.brand.id, {
          id: existing?.id,
          contextId: null,
          category: ru.category as RuleCategory,
          key: ru.key,
          name: ru.name,
          value: ru.value,
          guidance: ru.guidance,
          antiPattern: ru.antiPattern,
          strictness: ru.strictness as RuleStrictness,
          origin: "manual",
          confidence: 1.0,
          sourceNote: `Updated via Studio Brand Coach: "${trimmed.slice(0, 80)}"`,
          sortOrder: existing?.sortOrder ?? 50,
        });
      }
    }

    if (patch.addContext) {
      upsertContext(workspace.brand.id, {
        slug: slugify(patch.addContext.name),
        name: patch.addContext.name,
        kind: patch.addContext.kind,
        description: patch.addContext.description,
        overrides: patch.addContext.philosophy
          ? { philosophy: patch.addContext.philosophy }
          : {},
      });
      if (workspace.brand.mode === "startup") {
        updateBrand(workspace.brand.slug, { mode: "enterprise" });
      }
    }

    return {
      summary: patch.summaryOfChanges,
      usedGemini: true,
      workspace: getBrandWorkspace(opts.slug)!,
    };
  }

  // Deterministic offline fallback for quick local commands (hex updates, banned words, mode switches)
  const changes: string[] = [];
  const hexMatch = trimmed.match(/#[0-9a-fA-F]{6}\b/);
  if (hexMatch) {
    const newHex = hexMatch[0].toUpperCase();
    const accentRule =
      workspace.rules.find(
        (r) => r.category === "color" && r.value.role === "accent"
      ) || workspace.rules.find((r) => r.category === "color");
    if (accentRule) {
      const oldHex = String(accentRule.value.hex || "");
      upsertRule(workspace.brand.id, {
        ...accentRule,
        value: { ...accentRule.value, hex: newHex },
        origin: "manual",
        sourceNote: `Updated via Studio Command (${newHex})`,
      });
      const ts = { ...workspace.brand.tasteSummary };
      ts.colorProportions = ts.colorProportions.map((p) =>
        p.hex.toUpperCase() === oldHex.toUpperCase() ? { ...p, hex: newHex } : p
      );
      updateBrand(workspace.brand.slug, { tasteSummary: ts });
      changes.push(`Updated ${accentRule.name} to ${newHex}`);
    }
  }

  const banMatch = trimmed.match(/ban\s+['"]?([a-zA-Z0-9\s-]+?)['"]?(?:\s|$|\.)/i);
  if (banMatch?.[1]) {
    const word = banMatch[1].trim().toLowerCase();
    const ts = { ...workspace.brand.tasteSummary };
    ts.bannedWords = [...new Set([...ts.bannedWords, word])];
    updateBrand(workspace.brand.slug, { tasteSummary: ts });
    changes.push(`Added '${word}' to banned lexicon`);
  }

  if (/enterprise/i.test(trimmed)) {
    updateBrand(workspace.brand.slug, { mode: "enterprise" });
    changes.push("Switched workspace to Enterprise governance mode");
  } else if (/startup/i.test(trimmed)) {
    updateBrand(workspace.brand.slug, { mode: "startup" });
    changes.push("Switched workspace to Startup essential mode");
  }

  if (changes.length === 0) {
    const ts = { ...workspace.brand.tasteSummary };
    ts.voiceDo = [...ts.voiceDo, trimmed];
    updateBrand(workspace.brand.slug, { tasteSummary: ts });
    changes.push("Added guidance rule to brand tone guidelines");
  }

  return {
    summary: changes.join(". ") + ".",
    usedGemini: false,
    workspace: getBrandWorkspace(opts.slug)!,
  };
}
