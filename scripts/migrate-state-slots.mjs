/**
 * Collapse multi-active state slots into one current snapshot per slot.
 * Default is a read-only dry run; --apply takes a VACUUM INTO backup first.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { dbInfo, ensureDir, localDate, parseArgs, resolveDbPath, resolveOutDir, writeJson } from "./_readonly.mjs";
import { isStatePredicate, planStateCleanup } from "../src/state.js";
import { nowIso } from "../src/util.js";

const args = parseArgs(process.argv.slice(2));
const dbPath = resolveDbPath(args.db);
const outDir = resolveOutDir(args.out);
const apply = Boolean(args.apply) && !args["dry-run"];
const stamp = localDate(new Date());

const ACTIVE_SQL = `SELECT f.id, f.entity_id, e.name AS entity_name, f.predicate, f.value_text AS value,
       f.cardinality, f.scope, f.qualifiers_key, f.evidence_kind, f.evidence_level,
       f.observed_at, f.updated_at, f.rowid AS rowid
  FROM facts f JOIN entities e ON e.id = f.entity_id
 WHERE f.status = 'active'`;

function summarizeRow(row) {
  return {
    id: row.id, value: row.value ?? row.value_text, cardinality: row.cardinality,
    evidenceKind: row.evidence_kind ?? null, evidenceLevel: row.evidence_level,
    observedAt: row.observed_at, updatedAt: row.updated_at,
  };
}

function report(plan, active, mode, extra = {}) {
  const dropCount = plan.reduce((sum, item) => sum + item.drop.length, 0);
  const predicates = new Map();
  for (const item of plan) predicates.set(item.predicate, (predicates.get(item.predicate) ?? 0) + item.drop.length);
  return {
    generatedAt: nowIso(),
    mode,
    db: dbPath,
    counts: {
      activeFacts: active.length,
      activeStateFacts: active.filter((row) => isStatePredicate(row.predicate)).length,
      multiStateSlots: plan.length,
      rowsToSupersede: dropCount,
    },
    note: "Only the state predicate family is touched; durable configuration facts are never modified. Old snapshots stay as superseded rows with valid_to/superseded_by.",
    predicates: [...predicates.entries()].sort((a, b) => b[1] - a[1]).map(([predicate, rows]) => ({ predicate, rows })),
    plan: plan.map((item) => ({
      entity: item.entity, predicate: item.predicate, scope: item.scope,
      keep: summarizeRow(item.keep),
      drop: item.drop.map(summarizeRow),
    })),
    ...extra,
  };
}

function markdown(data) {
  const lines = [
    `# 状态槽位单值化报告（${data.mode === "apply" ? "已执行" : "dry-run"}）`,
    "",
    `- 生成时间：${data.generatedAt}`,
    `- 数据库：${data.db}`,
    `- 活跃事实：${data.counts.activeFacts}，其中状态谓词活跃事实：${data.counts.activeStateFacts}`,
    `- 多值状态槽位：${data.counts.multiStateSlots}，将转为 superseded 的旧行：${data.counts.rowsToSupersede}`,
    `- 说明：${data.note}`,
  ];
  if (data.backup) lines.push(`- 执行前备份：${data.backup}`);
  if (data.applied !== undefined) lines.push(`- 实际标记 superseded 行数：${data.applied}`);
  lines.push("", "## 涉及谓词", "", "| 谓词 | 待归档行数 |", "|---|---:|");
  for (const row of data.predicates) lines.push(`| ${row.predicate.replaceAll("|", "\\|")} | ${row.rows} |`);
  lines.push("", "## 明细（前 80 个槽位）", "", "| 主体 | 谓词 | 保留值 | 证据 | 归档行 | 归档值（前 3 个） |", "|---|---|---|---|---:|---|");
  for (const item of data.plan.slice(0, 80)) {
    const esc = (value) => String(value ?? "").replaceAll("|", "\\|").replaceAll("\n", " ").slice(0, 120);
    const values = item.drop.slice(0, 3).map((row) => esc(row.value)).join("；");
    lines.push(`| ${esc(item.entity)} | ${esc(item.predicate)} | ${esc(item.keep.value)} | ${esc(item.keep.evidenceKind ?? item.keep.evidenceLevel)} | ${item.drop.length} | ${values} |`);
  }
  lines.push("");
  return lines.join("\n");
}

if (!existsSync(dbPath)) throw new Error(`database not found: ${dbPath}`);
ensureDir(outDir);
const before = dbInfo(dbPath);
const readonly = !apply;
const db = new DatabaseSync(dbPath, { readOnly: readonly });
let plan;
let active;
try {
  if (readonly) db.exec("PRAGMA query_only = ON");
  active = db.prepare(ACTIVE_SQL).all();
  plan = planStateCleanup(active);
} finally {
  db.close();
}

let applied = 0;
let backup = null;
if (apply) {
  const backupDir = join(dirname(dbPath), "backups");
  mkdirSync(backupDir, { recursive: true });
  const when = new Date().toISOString().replace(/[:.]/g, "");
  backup = join(backupDir, `memory.state-cleanup.${when}.sqlite3`);
  const source = new DatabaseSync(dbPath);
  try {
    source.exec(`VACUUM INTO '${backup.replace(/'/g, "''")}'`);
  } finally {
    source.close();
  }
  const writer = new DatabaseSync(dbPath);
  try {
    writer.exec("BEGIN IMMEDIATE");
    try {
      const at = nowIso();
      for (const item of plan) {
        for (const old of item.drop) {
          const keep = item.keep;
          const result = writer
            .prepare("UPDATE facts SET status = 'superseded', superseded_by = ?, valid_to = COALESCE(valid_to, ?), updated_at = ?, record_revision = record_revision + 1 WHERE id = ? AND status = 'active'")
            .run(keep.id, keep.observed_at ?? keep.updated_at ?? at, at, old.id);
          if (Number(result.changes) > 0) {
            applied += 1;
            writer.prepare("DELETE FROM facts_fts WHERE fact_id = ?").run(old.id);
          }
        }
        const keeperRow = writer.prepare("SELECT cardinality FROM facts WHERE id = ? AND status = 'active'").get(item.keep.id);
        if (keeperRow && keeperRow.cardinality !== "single") {
          writer.prepare("UPDATE facts SET cardinality = 'single', updated_at = ? WHERE id = ?").run(at, item.keep.id);
        }
      }
      writer.prepare("UPDATE store_meta SET generation = generation + 1, updated_at = ? WHERE id = 1").run(at);
      writer.exec("COMMIT");
    } catch (error) {
      try { writer.exec("ROLLBACK"); } catch { /* keep original */ }
      throw error;
    }
    const integrity = writer.prepare("PRAGMA integrity_check").all().map((row) => String(row.integrity_check ?? ""));
    if (integrity.some((line) => line !== "ok")) throw new Error(`integrity_check failed after apply: ${integrity.join("; ")}`);
  } finally {
    writer.close();
  }
}

const after = dbInfo(dbPath);
if (readonly && before.sha256 !== after.sha256) throw new Error("dry run changed the database bytes");
const data = report(plan, active, apply ? "apply" : "dry-run", {
  backup,
  ...(apply ? { applied } : {}),
  dbBefore: before,
  dbAfter: after,
});
const base = `${stamp}-state-slots-${apply ? "apply" : "dryrun"}`;
writeJson(join(outDir, `${base}.json`), data);
writeFileSync(join(outDir, `${base}.md`), markdown(data), "utf8");
console.log(JSON.stringify({ mode: data.mode, counts: data.counts, backup, applied: apply ? applied : undefined, reports: [join(outDir, `${base}.json`), join(outDir, `${base}.md`)] }, null, 2));
