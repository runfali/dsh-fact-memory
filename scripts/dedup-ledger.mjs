#!/usr/bin/env node
/**
 * The near-duplicate ledger: read it, and release pairs a transient failure left stuck.
 *
 * A pair is retried until `maxAttempts` (3) failed model calls, after which it is
 * skipped forever. Those failures are network errors and timeouts, not verdicts,
 * so a stuck pair is re-armed while both facts are still live and the vector
 * generation has not changed: the next consolidation run retries it, and it
 * either gets a verdict or fails back to the same state. Pairs with a dead side
 * are left alone - they can never be candidates again.
 *
 *   node scripts/dedup-ledger.mjs [--db PATH] [--out DIR] [--rearm] [--apply]
 *
 * Read-only by default; --rearm --apply backs the database up first.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { openReadOnly, parseArgs, resolveDbPath, resolveOutDir, localDate, sha256File, writeJson, ensureDir } from "./_readonly.mjs";

const MAX_ATTEMPTS = 3;
const args = parseArgs(process.argv.slice(2));
const dbPath = resolveDbPath(args.db);
const outDir = resolveOutDir(args.out);
const stamp = localDate(new Date());
const before = sha256File(dbPath);

const db = openReadOnly(dbPath);
let plan = [];
let summary = {};
try {
  const currentFingerprint = String(db.prepare("SELECT fingerprint FROM fact_vectors GROUP BY fingerprint ORDER BY COUNT(*) DESC LIMIT 1").get()?.fingerprint ?? "");
  const rows = db.prepare("SELECT pair_key, fingerprint, left_id, right_id, decision, reason, attempts, status, updated_at FROM dedup_judgements WHERE status IN ('failed','proposed') ORDER BY updated_at DESC").all();
  const statusOf = new Map(db.prepare("SELECT id, status FROM facts").all().map((row) => [String(row.id), String(row.status)]));
  const classify = (row) => {
    const left = statusOf.get(String(row.left_id)) ?? "missing";
    const right = statusOf.get(String(row.right_id)) ?? "missing";
    const live = left === "active" && right === "active";
    const sameGeneration = String(row.fingerprint) === currentFingerprint;
    const stuck = row.status === "failed" && Number(row.attempts) >= MAX_ATTEMPTS;
    return { ...row, left, right, live, sameGeneration, stuck, rearmable: stuck && live && sameGeneration };
  };
  const classified = rows.map(classify);
  plan = classified.filter((row) => row.rearmable);
  const failed = classified.filter((row) => row.status === "failed");
  summary = {
    ledgerRows: rows.length,
    failed: failed.length,
    stuck: failed.filter((row) => row.stuck).length,
    inert: failed.filter((row) => !row.live).length,
    otherGeneration: failed.filter((row) => !row.sameGeneration).length,
    rearmable: plan.length,
    proposed: classified.filter((row) => row.status === "proposed").length,
    currentFingerprint,
  };
} finally {
  db.close();
}

let applied = null;
if (args.rearm && args.apply && plan.length > 0) {
  const backupDir = join(dirname(dbPath), "backups");
  ensureDir(backupDir);
  const backup = join(backupDir, `memory.dedup-rearm.${new Date().toISOString().replace(/[:.]/g, "")}.sqlite3`);
  const writer = new DatabaseSync(dbPath);
  try {
    writer.exec(`VACUUM INTO '${backup.replaceAll("'", "''")}'`);
    writer.exec("BEGIN IMMEDIATE");
    const update = writer.prepare("UPDATE dedup_judgements SET attempts = 0, updated_at = ? WHERE pair_key = ? AND status = 'failed'");
    const at = new Date().toISOString();
    let changed = 0;
    for (const row of plan) changed += Number(update.run(at, row.pair_key).changes ?? 0);
    writer.prepare("UPDATE store_meta SET generation = generation + 1, updated_at = ? WHERE id = 1").run(at);
    writer.exec("COMMIT");
    const integrity = writer.prepare("PRAGMA integrity_check").get();
    applied = { changed, backup, integrity: Object.values(integrity ?? {})[0] ?? "" };
  } catch (error) {
    try { writer.exec("ROLLBACK"); } catch { /* already rolled back */ }
    throw error;
  } finally {
    writer.close();
  }
}

const after = args.apply ? null : sha256File(dbPath);
if (after !== null && after !== before) throw new Error("the ledger report changed the database");
const report = {
  generatedAt: new Date().toISOString(),
  db: dbPath,
  mode: args.rearm ? (args.apply ? "rearm" : "rearm-dry-run") : "report",
  summary,
  plan: plan.map((row) => ({ pairKey: row.pair_key, left: row.left_id, right: row.right_id, attempts: row.attempts, reason: row.reason, updatedAt: row.updated_at })),
  applied,
  dbBefore: { sha256: before },
  dbAfter: args.apply ? { sha256: sha256File(dbPath) } : { sha256: before, unchanged: true },
};
ensureDir(outDir);
const base = `${stamp}-dedup-ledger-${report.mode}`;
writeJson(join(outDir, `${base}.json`), report);
const lines = [
  `# 去重台账报告（${stamp}，${report.mode}）`,
  "",
  `- 台账行：${summary.ledgerRows}（failed ${summary.failed}，proposed ${summary.proposed}）`,
  `- 卡死（attempts ≥ ${MAX_ATTEMPTS}）：${summary.stuck}；其中两侧仍 active 可重试：${summary.rearmable}；一侧已不活跃（不再成为候选）：${summary.inert}；向量代际不同：${summary.otherGeneration}`,
  `- 本次重试队列：${plan.length} 对${applied ? `，已重置 ${applied.changed} 行（备份 ${applied.backup}，integrity ${applied.integrity}）` : "（未写入，加 --apply 执行）"}`,
  "",
  "| pair | attempts | 原因 | 左侧 | 右侧 |",
  "|---|---:|---|---|---|",
  ...plan.map((row) => `| ${String(row.pair_key).slice(0, 10)} | ${row.attempts} | ${String(row.reason ?? "").replaceAll("|", "/").slice(0, 40)} | ${row.left} | ${row.right} |`),
  "",
].join("\n");
writeFileSync(join(outDir, `${base}.md`), lines, "utf8");
console.log(JSON.stringify({ mode: report.mode, summary, applied, reports: [`${base}.json`, `${base}.md`] }, null, 2));