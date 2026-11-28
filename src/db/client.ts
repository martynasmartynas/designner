import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { applySchema } from "./schema";

type SqliteModule = typeof import("node:sqlite");

function loadSqlite(): SqliteModule {
  const builtin = process.getBuiltinModule?.("node:sqlite") as
    | SqliteModule
    | undefined;
  if (builtin) return builtin;
  throw new Error(
    "Built-in node:sqlite module is unavailable. Please run on Node.js 22.5+ or 24+."
  );
}

const globalForDb = globalThis as unknown as {
  __designnerDb?: DatabaseSync;
  __designnerDbPath?: string;
};

export function getDbPath(): string {
  const configured = process.env.DESIGNNER_DB_PATH || "./data/designner.db";
  if (configured === ":memory:") return ":memory:";
  return resolve(process.cwd(), configured);
}

export function getDb(): DatabaseSync {
  const targetPath = getDbPath();
  if (globalForDb.__designnerDb && globalForDb.__designnerDbPath === targetPath) {
    return globalForDb.__designnerDb;
  }
  if (targetPath !== ":memory:") {
    mkdirSync(dirname(targetPath), { recursive: true });
  }
  const { DatabaseSync } = loadSqlite();
  const db = new DatabaseSync(targetPath);
  applySchema(db);
  globalForDb.__designnerDb = db;
  globalForDb.__designnerDbPath = targetPath;
  return db;
}

export function resetDbForTesting(dbPath = ":memory:"): DatabaseSync {
  if (globalForDb.__designnerDb) {
    try {
      globalForDb.__designnerDb.close();
    } catch {
      // ignore close errors during reset
    }
  }
  process.env.DESIGNNER_DB_PATH = dbPath;
  const { DatabaseSync } = loadSqlite();
  const db = new DatabaseSync(dbPath);
  applySchema(db);
  globalForDb.__designnerDb = db;
  globalForDb.__designnerDbPath = dbPath;
  return db;
}
