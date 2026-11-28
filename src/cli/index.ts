#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {
  checkFilesAgainstBrand,
  syncBrandToDirectory,
  writeCliConfig,
  type DesignnerCliConfig,
} from "./core";

function parseArgs(argv: string[]) {
  const command = argv[0];
  const flags: Record<string, string | boolean> = {};
  const positional: string[] = [];

  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i += 1;
      }
    } else {
      positional.push(arg);
    }
  }
  return { command, flags, positional };
}

function loadConfig(cwd: string): Partial<DesignnerCliConfig> {
  const cfgPath = path.join(cwd, "designner.config.json");
  if (!fs.existsSync(cfgPath)) return {};
  try {
    return JSON.parse(fs.readFileSync(cfgPath, "utf8")) as DesignnerCliConfig;
  } catch {
    return {};
  }
}

function main() {
  const { command, flags, positional } = parseArgs(process.argv.slice(2));
  const cwd = process.cwd();
  const cfg = loadConfig(cwd);
  const brandSlug = String(flags.brand || cfg.brandSlug || "vespera");
  const contextSlug = flags.context
    ? String(flags.context)
    : cfg.contextSlug ?? null;
  const outDir = path.resolve(
    cwd,
    String(flags.out || cfg.outDir || ".designner")
  );

  if (command === "init") {
    const file = writeCliConfig(cwd, {
      brandSlug,
      contextSlug,
      outDir: path.relative(cwd, outDir) || ".designner",
    });
    console.log(`Initialized ${file} for brand '${brandSlug}'.`);
    return;
  }

  if (command === "sync") {
    const res = syncBrandToDirectory({ brandSlug, contextSlug, outDir });
    console.log(
      `Synced ${res.brandSlug} v${res.version} (${res.filesWritten.length} files written to ${outDir}):`
    );
    for (const f of res.filesWritten) {
      console.log(`  - ${path.relative(cwd, f)}`);
    }
    return;
  }

  if (command === "check") {
    if (positional.length === 0) {
      console.error("Usage: designner check <file1> [file2 ...] --brand <slug>");
      process.exit(1);
    }
    const files = positional.map((p) => path.resolve(cwd, p));
    const summary = checkFilesAgainstBrand({ brandSlug, contextSlug, files });

    if (flags.json) {
      console.log(JSON.stringify(summary, null, 2));
    } else {
      console.log(
        `Designner Brand Gate (${summary.brandSlug} v${summary.version}) — checked ${summary.filesChecked} file(s)`
      );
      for (const r of summary.results) {
        const rel = path.relative(cwd, r.file);
        console.log(`  ${r.passed ? "PASS" : "FAIL"}  ${rel}`);
        for (const f of r.failures) {
          console.log(`    [FAIL/${f.strictness}] ${f.label}: ${f.detail}`);
        }
        for (const d of r.deprecatedImports) {
          console.log(
            `    [DEPRECATED] ${d.componentName} (${d.importPath})${d.replacementSlug ? ` -> migrate to ${d.replacementSlug}` : ""}`
          );
        }
      }
    }
    if (!summary.passed) process.exit(1);
    return;
  }

  console.log(`Designner Brand OS CLI
Usage:
  pnpm designner init  --brand <slug> [--out .designner]
  pnpm designner sync  [--brand <slug>] [--context <ctx>] [--out .designner]
  pnpm designner check <files...> [--brand <slug>] [--json]`);
}

main();
