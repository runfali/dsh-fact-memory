#!/usr/bin/env node
/**
 * A2 migration: lift the facts an earlier session kept private to global scope,
 * for subjects that are already known outside one session.
 *
 * Only subjects with at least one global fact are touched - a subject that lives
 * in a single session is isolated on purpose, and lifting it would leak that
 * session's notes into every future session.
 *
 * Idempotent: a lifted row no longer matches scope LIKE 'session:%', so a second
 * run finds nothing. A row whose single-value slot is already owned by a global
 * row is skipped by the store (see MemoryStore.liftSessionScope).
 *
 *   node scripts/lift-session-scopes.mjs [--db path] [--dry-run]
 */
import { dirname } from "node:path";
import { MemoryStore } from "../src/store.js";
import { resolveDbPath } from "./_readonly.mjs";

const argv = process.argv.slice(2);
const args = { dryRun: false };
for (let index = 0; index < argv.length; index += 1) {
  const arg = argv[index];
  if (arg === "--dry-run") args.dryRun = true;
  else if (arg.startsWith("--")) args[arg.slice(2)] = argv[index + 1] ?? "";
}

const dbPath = resolveDbPath(args.db);
const store = MemoryStore.open({ dataDir: dirname(dbPath) });
try {
  const subjects = store.db
    .prepare(
      `SELECT DISTINCT e.id, e.name
         FROM facts f JOIN entities e ON e.id = f.entity_id
        WHERE f.status IN ('active', 'scheduled')
          AND f.scope LIKE 'session:%'
          AND EXISTS (SELECT 1 FROM facts g WHERE g.entity_id = f.entity_id AND g.scope = 'global')
        ORDER BY e.name`,
    )
    .all();

  let lifted = 0;
  let skipped = 0;
  const touched = [];
  for (const subject of subjects) {
    const pending = store.db
      .prepare(
        `SELECT count(*) AS c FROM facts
          WHERE entity_id = ? AND status IN ('active', 'scheduled') AND scope LIKE 'session:%'`,
      )
      .get(subject.id).c;
    if (args.dryRun) {
      lifted += Number(pending);
      touched.push({ subject: subject.name, rows: Number(pending) });
      continue;
    }
    const changed = store.liftSessionScope(subject.id, "session:__migration__");
    lifted += changed;
    skipped += Number(pending) - changed;
    if (changed > 0) touched.push({ subject: subject.name, rows: changed });
  }

  console.log(
    JSON.stringify(
      { db: dbPath, dryRun: args.dryRun, subjects: subjects.length, lifted, skipped, touched },
      null,
      2,
    ),
  );
} finally {
  store.close();
}
