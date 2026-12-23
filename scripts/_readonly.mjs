/**
 * Shared plumbing for the two read-only report runners.
 *
 * The database is opened with `readOnly: true` and `PRAGMA query_only = ON`;
 * `MemoryStore.open()` is deliberately not used because opening a store runs
 * migrations and can write. Every runner hashes the file before and after and
 * fails loudly if the bytes changed.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { casefold } from "../src/util.js";
import { visibleSql } from "../src/store.js";

export function parseArgs(argv) {
  const out = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("--")) continue;
    const key = arg.slice(2);
    if (key === "snapshot" || key === "help" || key === "apply" || key === "dry-run" || key === "calibrate" || key === "rearm") out[key] = true;
    else out[key] = argv[index + 1] ?? "";
  }
  return out;
}

export function defaultDbPath() {
  return join(homedir(), ".dsh", "fact-memory", "memory.db");
}

export function resolveDbPath(value) {
  const path = String(value || defaultDbPath());
  return path.startsWith("~") ? join(homedir(), path.slice(1)) : resolve(path);
}

export function resolveOutDir(value) {
  const path = String(value || join(process.cwd(), "docs", "reports"));
  return path.startsWith("~") ? join(homedir(), path.slice(1)) : resolve(path);
}

export function localDate(date = new Date()) {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return shifted.toISOString().slice(0, 10);
}

export function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

export function openReadOnly(dbPath) {
  if (!existsSync(dbPath)) throw new Error(`database not found: ${dbPath}`);
  const db = new DatabaseSync(dbPath, { readOnly: true });
  db.exec("PRAGMA query_only = ON");
  const check = db.prepare("PRAGMA query_only").get();
  if (Number(Object.values(check ?? {})[0] ?? 0) !== 1) throw new Error("could not enable query_only");
  return db;
}

/** Follow `entities.merged_into` so a report does not count one subject twice. */
export function entityResolver(db) {
  const rows = db.prepare("SELECT id, name, norm_name, merged_into FROM entities").all();
  // Entity ids are UUID strings, not numbers; keying by Number() collapsed every
  // subject onto the last row and made the report say "1 entity" for every name.
  const byId = new Map(rows.map((row) => [String(row.id), row]));
  const cache = new Map();
  return (entityId) => {
    const start = String(entityId ?? "");
    if (cache.has(start)) return cache.get(start);
    let current = byId.get(start);
    let guard = 0;
    while (current && current.merged_into !== null && current.merged_into !== undefined && guard < 20) {
      const next = byId.get(String(current.merged_into));
      if (!next) break;
      current = next;
      guard += 1;
    }
    cache.set(start, current ?? null);
    return current ?? null;
  };
}

/** All facts, with entity names resolved to the surviving entity. */
export function readFactRows(db) {
  const resolveEntity = entityResolver(db);
  const rows = db
    .prepare(
      `SELECT f.id, f.entity_id, f.predicate, f.status, f.evidence_level, f.created_at, f.updated_at,
              f.conflict_group_id, f.norm_text
         FROM facts f
        ORDER BY f.created_at ASC, f.id ASC`,
    )
    .all();
  return rows.map((row) => {
    const entity = resolveEntity(row.entity_id);
    return {
      ...row,
      entity_name: String(entity?.name ?? ""),
      entity_norm: String(entity?.norm_name ?? ""),
    };
  });
}

export function liveRows(rows) {
  return (Array.isArray(rows) ? rows : []).filter((row) => row.status === "active" || row.status === "scheduled");
}

/** Visible active entities: the denominator of the directory metric. */
export function visibleActiveEntities(db, { includeSensitive = false } = {}) {
  return Number(
    db
      .prepare(
        `SELECT COUNT(DISTINCT e.id) AS count
           FROM facts f JOIN entities e ON e.id = f.entity_id
          WHERE e.status = 'active' AND f.status IN ('active','scheduled','conflict')
            AND ${visibleSql({ alias: "f", includeSensitive })}`,
      )
      .get().count ?? 0,
  );
}

export function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export function ensureDir(path) {
  mkdirSync(path, { recursive: true });
}

export function dbInfo(path) {
  const stat = statSync(path);
  return { sha256: sha256File(path), bytes: Number(stat.size) };
}

export { casefold };
