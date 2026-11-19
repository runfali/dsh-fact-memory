#!/usr/bin/env node
/**
 * T0 snapshot and 14-day predicate metrics. Read-only: the database is opened
 * with `readOnly: true`, and the file hash is verified before and after.
 *
 *   node scripts/predicate-metrics.mjs --snapshot --t0 2026-11-19T16:00:00+08:00
 *   node scripts/predicate-metrics.mjs --since ... --until ... --baseline ...
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildDirectory } from "../src/inject.js";
import { computeMetrics, createSnapshot, renderMetricsMarkdown } from "../src/metrics.js";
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
  console.log(
    "usage:\n  node scripts/predicate-metrics.mjs --snapshot [--t0 ISO] [--db path] [--out dir]\n  node scripts/predicate-metrics.mjs --since ISO --until ISO --baseline file [--db path] [--out dir]",
  );
  process.exit(0);
}

const dbPath = resolveDbPath(args.db);
const outDir = resolveOutDir(args.out);
ensureDir(outDir);
const before = dbInfo(dbPath);
const db = openReadOnly(dbPath);
const date = localDate();
let payload;
let markdown = "";
let exitCode = 0;
try {
  const all = readFactRows(db);
  if (args.snapshot) {
    const t0 = String(args.t0 || new Date().toISOString());
    payload = createSnapshot(liveRows(all), { t0, dbSha256: before.sha256, dbBytes: before.bytes });
    payload.meta = { db: dbPath, dbSha256Before: before.sha256, dbSha256After: "" };
  } else {
    if (!args.since || !args.until) throw new Error("--since and --until are required");
    if (!args.baseline) throw new Error("--baseline is required");
    const baseline = JSON.parse(readFileSync(args.baseline, "utf8"));
    const directoryResult = buildDirectory(
      { db },
      { tokenBudget: 800, maxPredicates: 4, footerNames: 5, includeSensitive: false },
    );
    const active = visibleActiveEntities(db);
    payload = computeMetrics({
      rows: all,
      baseline,
      since: String(args.since),
      until: String(args.until),
      directory: { shown: directoryResult.count, active },
    });
    payload.meta.db = dbPath;
    payload.meta.dbSha256Before = before.sha256;
    payload.meta.dbSha256After = "";
    markdown = renderMetricsMarkdown(payload);
    exitCode = payload.verdict.status === "pass" ? 0 : payload.verdict.status === "fail" ? 1 : 2;
  }
} finally {
  db.close();
}
const after = dbInfo(dbPath);
if (before.sha256 !== after.sha256) {
  throw new Error(`read-only metrics run changed the database hash (${before.sha256} -> ${after.sha256})`);
}
payload.meta.dbSha256After = after.sha256;

if (args.snapshot) {
  const path = join(outDir, `${date}-t0-baseline.json`);
  writeJson(path, payload);
  console.log(
    JSON.stringify(
      {
        ok: true,
        snapshot: path,
        t0: payload.t0,
        entities: Object.keys(payload.entities).length,
        predicates: payload.global.length,
        dbSha256: after.sha256,
      },
      null,
      2,
    ),
  );
} else {
  const base = join(outDir, `${date}-predicate-metrics`);
  writeJson(`${base}.json`, payload);
  writeFileSync(`${base}.md`, markdown, "utf8");
  console.log(
    JSON.stringify(
      {
        ok: true,
        verdict: payload.verdict,
        metrics: payload.metrics,
        json: `${base}.json`,
        markdown: `${base}.md`,
      },
      null,
      2,
    ),
  );
  process.exitCode = exitCode;
}
