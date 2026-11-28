import type {
  BrandVersionDiff,
  BrandVersionDiffItem,
  BrandVersionSnapshot,
  FullBrandWorkspace,
  SemverBump,
} from "./types";

export function bumpSemver(
  latest: string | null | undefined,
  bump: SemverBump
): string {
  if (!latest) {
    return bump === "major" ? "1.0.0" : "0.1.0";
  }
  const match = latest.trim().match(/^v?(\d+)\.(\d+)\.(\d+)/);
  if (!match) return "0.1.0";
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);

  if (bump === "major") return `${major + 1}.0.0`;
  if (bump === "minor") return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

export function buildVersionSnapshot(
  workspace: FullBrandWorkspace
): BrandVersionSnapshot {
  return {
    brand: {
      slug: workspace.brand.slug,
      name: workspace.brand.name,
      tagline: workspace.brand.tagline,
      mode: workspace.brand.mode,
      tasteSummary: workspace.brand.tasteSummary,
    },
    contexts: workspace.contexts.map((c) => ({
      slug: c.slug,
      name: c.name,
      kind: c.kind,
      overrides: c.overrides,
    })),
    rules: workspace.rules.map((r) => ({
      key: r.key,
      category: r.category,
      name: r.name,
      strictness: r.strictness,
      value: r.value,
      guidance: r.guidance,
      antiPattern: r.antiPattern,
    })),
    components: (workspace.components ?? []).map((c) => ({
      slug: c.slug,
      name: c.name,
      category: c.category,
      status: c.status,
      deprecatedReason: c.deprecatedReason,
      replacementSlug: c.replacementSlug,
      importPath: c.importPath,
      framework: c.framework,
    })),
  };
}

export function computeVersionDiff(
  previous: BrandVersionSnapshot | null,
  current: BrandVersionSnapshot
): BrandVersionDiff {
  const items: BrandVersionDiffItem[] = [];

  if (!previous) {
    items.push({
      kind: "brand",
      action: "added",
      key: current.brand.slug,
      label: `${current.brand.name} initial baseline`,
      detail: `${current.rules.length} rules, ${current.components.length} components, ${current.contexts.length} contexts`,
    });
    return {
      hasChanges: true,
      suggestedBump: "major",
      counts: { added: 1, modified: 0, removed: 0, deprecated: 0 },
      items,
    };
  }

  // 1. Rules diff
  const prevRules = new Map(previous.rules.map((r) => [r.key, r]));
  const currRules = new Map(current.rules.map((r) => [r.key, r]));

  for (const [key, rule] of currRules) {
    const old = prevRules.get(key);
    if (!old) {
      items.push({
        kind: "rule",
        action: "added",
        key,
        label: rule.name,
        detail: `Added ${rule.category} rule (${rule.strictness})`,
      });
    } else if (
      JSON.stringify(old.value) !== JSON.stringify(rule.value) ||
      old.strictness !== rule.strictness ||
      old.guidance !== rule.guidance
    ) {
      items.push({
        kind: "rule",
        action: "modified",
        key,
        label: rule.name,
        detail: `Updated ${rule.category} rule (${old.strictness} → ${rule.strictness})`,
      });
    }
  }
  for (const [key, old] of prevRules) {
    if (!currRules.has(key)) {
      items.push({
        kind: "rule",
        action: "removed",
        key,
        label: old.name,
        detail: `Removed ${old.category} rule`,
      });
    }
  }

  // 2. Components diff
  const prevComps = new Map(previous.components.map((c) => [c.slug, c]));
  const currComps = new Map(current.components.map((c) => [c.slug, c]));

  for (const [slug, comp] of currComps) {
    const old = prevComps.get(slug);
    if (!old) {
      items.push({
        kind: "component",
        action: comp.status === "deprecated" ? "deprecated" : "added",
        key: slug,
        label: comp.name,
        detail:
          comp.status === "deprecated"
            ? comp.deprecatedReason || "Registered as deprecated"
            : `Registered ${comp.framework} ${comp.category} (${comp.importPath || slug})`,
      });
    } else if (old.status !== "deprecated" && comp.status === "deprecated") {
      items.push({
        kind: "component",
        action: "deprecated",
        key: slug,
        label: comp.name,
        detail: `${comp.deprecatedReason || "Marked deprecated"}${comp.replacementSlug ? ` → migrate to ${comp.replacementSlug}` : ""}`,
      });
    } else if (
      old.importPath !== comp.importPath ||
      old.status !== comp.status ||
      old.framework !== comp.framework
    ) {
      items.push({
        kind: "component",
        action: "modified",
        key: slug,
        label: comp.name,
        detail: `Updated component contract (${comp.status}, ${comp.importPath || slug})`,
      });
    }
  }
  for (const [slug, old] of prevComps) {
    if (!currComps.has(slug)) {
      items.push({
        kind: "component",
        action: "removed",
        key: slug,
        label: old.name,
        detail: `Removed component (${old.importPath || slug})`,
      });
    }
  }

  // 3. Contexts diff
  const prevCtx = new Map(previous.contexts.map((c) => [c.slug, c]));
  const currCtx = new Map(current.contexts.map((c) => [c.slug, c]));
  for (const [slug, ctx] of currCtx) {
    if (!prevCtx.has(slug)) {
      items.push({
        kind: "context",
        action: "added",
        key: slug,
        label: ctx.name,
        detail: `Added ${ctx.kind} context override`,
      });
    }
  }
  for (const [slug, old] of prevCtx) {
    if (!currCtx.has(slug)) {
      items.push({
        kind: "context",
        action: "removed",
        key: slug,
        label: old.name,
        detail: `Removed ${old.kind} context`,
      });
    }
  }

  // 4. Voice / Banned words & philosophy diff
  const prevBanned = new Set(previous.brand.tasteSummary.bannedWords ?? []);
  const currBanned = new Set(current.brand.tasteSummary.bannedWords ?? []);
  const newlyBanned = [...currBanned].filter((w) => !prevBanned.has(w));
  if (newlyBanned.length > 0) {
    items.push({
      kind: "voice",
      action: "added",
      key: "banned-words",
      label: "Banned Lexicon",
      detail: `Added banned phrase(s): ${newlyBanned.join(", ")}`,
    });
  }
  if (
    previous.brand.tasteSummary.philosophy !==
    current.brand.tasteSummary.philosophy
  ) {
    items.push({
      kind: "brand",
      action: "modified",
      key: "philosophy",
      label: "Brand Philosophy",
      detail: "Updated canonical point of view",
    });
  }

  const counts = {
    added: items.filter((i) => i.action === "added").length,
    modified: items.filter((i) => i.action === "modified").length,
    removed: items.filter((i) => i.action === "removed").length,
    deprecated: items.filter((i) => i.action === "deprecated").length,
  };

  let suggestedBump: SemverBump = "patch";
  if (counts.removed > 0) {
    suggestedBump = "major";
  } else if (counts.added > 0 || counts.deprecated > 0) {
    suggestedBump = "minor";
  }

  return {
    hasChanges: items.length > 0,
    suggestedBump,
    counts,
    items,
  };
}

export function renderChangelogMarkdown(
  version: string,
  summary: string,
  diff: BrandVersionDiff
): string {
  const lines: string[] = [`## v${version}`];
  if (summary.trim()) {
    lines.push("", summary.trim());
  }

  const groups: Array<{
    title: string;
    action: BrandVersionDiffItem["action"];
  }> = [
    { title: "Added", action: "added" },
    { title: "Changed", action: "modified" },
    { title: "Deprecated", action: "deprecated" },
    { title: "Removed", action: "removed" },
  ];

  for (const g of groups) {
    const groupItems = diff.items.filter((i) => i.action === g.action);
    if (groupItems.length === 0) continue;
    lines.push("", `### ${g.title}`);
    for (const item of groupItems) {
      lines.push(`- **${item.label}** (\`${item.kind}:${item.key}\`): ${item.detail}`);
    }
  }

  if (diff.items.length === 0) {
    lines.push("", "- Maintenance snapshot with no structural token or component changes.");
  }

  return lines.join("\n");
}
