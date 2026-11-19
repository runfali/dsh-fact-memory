#!/usr/bin/env node
/**
 * Read-only predicate audit: classify names, find near-synonyms, simulate a
 * super-entity split, and render the current directory. Never writes to the
 * database; the runner hashes the file before and after and refuses to report if
 * the bytes changed.
 */
import { join } from "node:path";
import { buildDirectory } from "../src/inject.js";
import { analyzePredicates, renderPredicateMarkdown } from "../src/report.js";
import {
  dbInfo,
  ensureDir,
  liveRows,
  localDate,
  openReadOnly,
  parseArgs,
  readFactRows,
  resolveDbPath,
  resolveOutDir,
  visibleActiveEntities,
  writeJson,
} from "./_readonly.mjs";

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log("usage: node scripts/audit-predicates.mjs [--db path] [--out dir]");
  process.exit(0);
}

const dbPath = resolveDbPath(args.db);
const outDir = resolveOutDir(args.out);
ensureDir(outDir);
const before = dbInfo(dbPath);
const db = openReadOnly(dbPath);
let report;
try {
  const all = readFactRows(db);
  const rows = liveRows(all);
  const directoryResult = buildDirectory(
    { db },
    { tokenBudget: 800, maxPredicates: 4, footerNames: 5, includeSensitive: false },
  );
  const footer = directoryResult.text.split("\n").find((line) => line.startsWith("… 另有")) ?? "";
  const active = visibleActiveEntities(db);
  const at = new Date().toISOString();
  report = analyzePredicates(rows, {
    meta: {
      at,
      db: dbPath,
      dbSha256Before: before.sha256,
      dbSha256After: "",
      dbBytes: before.bytes,
      entities: active,
    },
    directory: {
      shown: directoryResult.count,
      active,
      chars: Array.from(directoryResult.text).length,
      footer,
    },
  });
} finally {
  db.close();
}
const after = dbInfo(dbPath);
report.meta.dbSha256After = after.sha256;
if (before.sha256 !== after.sha256) {
  throw new Error(`read-only audit changed the database hash (${before.sha256} -> ${after.sha256})`);
}

const date = localDate();
const base = join(outDir, `${date}-predicate-audit`);
writeJson(`${base}.json`, report);
const markdown = renderPredicateMarkdown(report);
const { writeFileSync } = await import("node:fs");
writeFileSync(`${base}.md`, markdown, "utf8");
console.log(
  JSON.stringify(
    {
      ok: true,
      db: dbPath,
      dbSha256: after.sha256,
      predicates: report.predicates.total,
      oneOff: report.predicates.oneOff,
      synonyms: report.synonyms.length,
      superEntities: report.superEntities.length,
      directory: report.directory,
      json: `${base}.json`,
      markdown: `${base}.md`,
    },
    null,
    2,
  ),
);
