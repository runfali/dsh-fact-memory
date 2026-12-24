#!/usr/bin/env node
/**
 * The weekly quality report: one command, PASS/FAIL per metric, and the delta
 * against the previous report in the same folder.
 *
 * Read-only over the database. The report itself lives in src/weekly.js so the
 * settings panel can show the exact same numbers; by default reports go next to
 * the database (<dataDir>/reports) and --out still chooses any directory.
 *
 *   node scripts/weekly-report.mjs [--db PATH] [--out DIR]
 */
import { dirname, join } from "node:path";
import { openReadOnly, parseArgs, resolveDbPath, resolveOutDir } from "./_readonly.mjs";
import { writeWeeklyReport } from "../src/weekly.js";

const args = parseArgs(process.argv.slice(2));
const dbPath = resolveDbPath(args.db);
const outDir = args.out ? resolveOutDir(args.out) : join(dirname(dbPath), "reports");
const db = openReadOnly(dbPath);
try {
  const { report, files } = writeWeeklyReport({ db, dbPath, outDir });
  const cell = (value) => (value === null || value === undefined ? "-" : String(value));
  const mark = (pass) => (pass === null ? "·" : pass ? "PASS" : "FAIL");
  console.log(JSON.stringify({ status: report.status, metrics: Object.fromEntries(Object.entries(report.metrics).map(([k, m]) => [k, `${cell(m.value)} ${mark(m.pass)}`])), reports: files }, null, 2));
} finally {
  db.close();
}
