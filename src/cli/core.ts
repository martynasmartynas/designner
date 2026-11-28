import fs from "node:fs";
import path from "node:path";
import { ensureSeeded } from "@/db/seed";
import { getBrandWorkspace } from "@/db/repository";
import {
  compileAgentSkill,
  compileClaudeMd,
  compileCssTokens,
  compileCursorRules,
  compileFigmaVariablesJson,
  compileTailwindV4Theme,
  compileW3cTokens,
} from "@/lib/context-compiler";
import { runDeterministicChecks } from "@/lib/verifier";
import type { ArtifactType, DeterministicCheckResult } from "@/lib/types";

export interface DesignnerCliConfig {
  brandSlug: string;
  contextSlug?: string | null;
  outDir: string;
}

export interface SyncResult {
  brandSlug: string;
  version: string;
  filesWritten: string[];
}

export interface FileCheckViolation {
  file: string;
  passed: boolean;
  failures: DeterministicCheckResult[];
  warnings: DeterministicCheckResult[];
  deprecatedImports: Array<{
    componentName: string;
    importPath: string;
    replacementSlug: string | null;
  }>;
}

export interface CliCheckSummary {
  brandSlug: string;
  version: string;
  passed: boolean;
  filesChecked: number;
  results: FileCheckViolation[];
}

export function writeCliConfig(
  targetDir: string,
  config: DesignnerCliConfig
): string {
  const filePath = path.join(targetDir, "designner.config.json");
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(config, null, 2) + "\n", "utf8");
  return filePath;
}

export function syncBrandToDirectory(opts: {
  brandSlug: string;
  contextSlug?: string | null;
  outDir: string;
}): SyncResult {
  ensureSeeded();
  const ws = getBrandWorkspace(opts.brandSlug);
  if (!ws) {
    throw new Error(`Brand '${opts.brandSlug}' not found in Designner.`);
  }

  fs.mkdirSync(opts.outDir, { recursive: true });
  const cursorDir = path.join(opts.outDir, ".cursor", "rules");
  fs.mkdirSync(cursorDir, { recursive: true });

  const outputs: Array<{ relPath: string; content: string }> = [
    {
      relPath: "tokens.css",
      content: compileCssTokens(ws, opts.contextSlug),
    },
    {
      relPath: "tailwind.theme.css",
      content: compileTailwindV4Theme(ws, opts.contextSlug),
    },
    {
      relPath: "tokens.json",
      content: JSON.stringify(compileW3cTokens(ws, opts.contextSlug), null, 2),
    },
    {
      relPath: "figma-variables.json",
      content: JSON.stringify(
        compileFigmaVariablesJson(ws, opts.contextSlug),
        null,
        2
      ),
    },
    {
      relPath: "SKILL.md",
      content: compileAgentSkill(ws, opts.contextSlug),
    },
    {
      relPath: "CLAUDE.md",
      content: compileClaudeMd(ws, opts.contextSlug),
    },
    {
      relPath: path.join(".cursor", "rules", `${ws.brand.slug}-brand.mdc`),
      content: compileCursorRules(ws, opts.contextSlug),
    },
  ];

  const filesWritten: string[] = [];
  for (const out of outputs) {
    const abs = path.join(opts.outDir, out.relPath);
    fs.writeFileSync(abs, out.content, "utf8");
    filesWritten.push(abs);
  }

  return {
    brandSlug: ws.brand.slug,
    version: ws.currentVersion,
    filesWritten,
  };
}

function inferArtifactType(filePath: string): ArtifactType {
  if (/\.(md|txt)$/i.test(filePath)) return "copy";
  if (/\.(tsx|jsx)$/i.test(filePath)) return "product_ui";
  return "landing_page";
}

export function checkFilesAgainstBrand(opts: {
  brandSlug: string;
  contextSlug?: string | null;
  files: string[];
}): CliCheckSummary {
  ensureSeeded();
  const ws = getBrandWorkspace(opts.brandSlug);
  if (!ws) {
    throw new Error(`Brand '${opts.brandSlug}' not found in Designner.`);
  }

  const deprecatedComps = (ws.components ?? []).filter(
    (c) => c.status === "deprecated"
  );

  const results: FileCheckViolation[] = [];
  let allPassed = true;

  for (const file of opts.files) {
    const content = fs.readFileSync(file, "utf8");
    const checks = runDeterministicChecks(ws, {
      content,
      artifactType: inferArtifactType(file),
      contextSlug: opts.contextSlug,
    });

    const failures = checks.filter((c) => c.status === "fail");
    const warnings = checks.filter((c) => c.status === "warn");

    const deprecatedImports: FileCheckViolation["deprecatedImports"] = [];
    for (const comp of deprecatedComps) {
      const hitsImport =
        comp.importPath && content.includes(comp.importPath);
      const hitsName = new RegExp(`\\b${comp.name}\\b`).test(content);
      if (hitsImport || hitsName) {
        deprecatedImports.push({
          componentName: comp.name,
          importPath: comp.importPath || comp.slug,
          replacementSlug: comp.replacementSlug,
        });
      }
    }

    const filePassed = failures.length === 0 && deprecatedImports.length === 0;
    if (!filePassed) allPassed = false;

    results.push({
      file,
      passed: filePassed,
      failures,
      warnings,
      deprecatedImports,
    });
  }

  return {
    brandSlug: ws.brand.slug,
    version: ws.currentVersion,
    passed: allPassed,
    filesChecked: opts.files.length,
    results,
  };
}
