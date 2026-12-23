/**
 * Backfill proposal origin/approval that older versions flattened into confirmed_user.
 * Default is a read-only dry run; --apply takes a VACUUM INTO backup first and
 * only touches rows with an applied proposal link. Re-running is idempotent.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { dbInfo, ensureDir, localDate, parseArgs, resolveDbPath, resolveOutDir, writeJson } from "./_readonly.mjs";
import { proposalOriginKind } from "../src/evidence.js";
import { nowIso } from "../src/util.js";

const args = parseArgs(process.argv.slice(2));
const dbPath = resolveDbPath(args.db);
const outDir = resolveOutDir(args.out);
const apply = Boolean(args.apply) && !args["dry-run"];
const stamp = localDate(new Date());

function parseEvidence(raw) {
  try {
    const value = JSON.parse(String(raw ?? "[]"));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function confidenceFor(kind) {
  return kind === "user_stated" ? 1.0 : kind === "tool_observed" ? 0.85 : 0.6;
}

function buildPlan({ facts, proposalsByFact, sourcesByFact }) {
  const plan = [];
  let skippedNoProposal = 0;
  for (const fact of facts) {
    const proposals = proposalsByFact.get(fact.id) ?? [];
    if (proposals.length === 0) { skippedNoProposal += 1; continue; }
    const sources = sourcesByFact.get(fact.id) ?? [];
    const sessionUser = sources.some((s) => s.namespace === "session" && s.role === "user");
    const sessionAssistant = sources.some((s) => s.namespace === "session" && s.role === "assistant");
    let originKind = sessionUser ? "user_stated" : sessionAssistant ? "assistant_asserted" : null;
    if (!originKind) {
      for (const proposal of proposals) {
        const kind = proposalOriginKind(parseEvidence(proposal.evidence_refs));
        if (kind !== "assistant_asserted" || proposal.kind === "low_confidence") { originKind = kind; break; }
      }
    }
    originKind = originKind ?? "assistant_asserted";
    const low = proposals
      .filter((p) => p.kind === "low_confidence")
      .sort((a, b) => String(b.updated_at ?? "").localeCompare(String(a.updated_at ?? "")))[0];
    const lowConfidence = low && low.confidence !== null && low.confidence !== undefined && Number.isFinite(Number(low.confidence))
      ? Number(low.confidence) : null;
    const confidenceAfter = low ? (lowConfidence ?? confidenceFor(originKind)) : Number(fact.confidence);
    plan.push({
      id: fact.id, entity: fact.entity_name, predicate: fact.predicate, value: fact.value_text, status: fact.status,
      from: { evidenceKind: fact.evidence_kind ?? null, evidenceLevel: fact.evidence_level, approval: fact.approval ?? "", confidence: Number(fact.confidence) },
      to: {
        evidenceKind: originKind,
        evidenceLevel: originKind === "user_stated" ? "explicit_user" : "observed",
        approval: "proposal_accepted",
        confidence: confidenceAfter,
      },
      proposalKinds: [...new Set(proposals.map((p) => p.kind))].sort(),
      confidenceAdjusted: Math.abs(confidenceAfter - Number(fact.confidence)) > 1e-9,
    });
  }
  return { plan, skippedNoProposal };
}

function summarize(plan, scanned, skippedNoProposal, mode, extra = {}) {
  const tally = (fn) => {
    const map = new Map();
    for (const row of plan) { const key = fn(row); map.set(key, (map.get(key) ?? 0) + 1); }
    return [...map.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).map(([key, count]) => ({ key, count }));
  };
  return {
    generatedAt: nowIso(),
    mode,
    db: dbPath,
    counts: {
      scannedConfirmedWithoutKind: scanned,
      toBackfill: plan.length,
      skippedNoProposal,
      confidenceAdjusted: plan.filter((row) => row.confidenceAdjusted).length,
    },
    byOrigin: tally((row) => row.to.evidenceKind),
    byLevel: tally((row) => row.to.evidenceLevel),
    byProposalKind: tally((row) => row.proposalKinds.join("+")),
    note: "Only confirmed_user rows with NULL evidence_kind and an applied proposal link are touched. Origin comes from session source roles or proposal evidence; human acceptance is recorded as approval=proposal_accepted. Run again after apply to confirm toBackfill=0.",
    plan,
    ...extra,
  };
}

function markdown(data) {
  const lines = [
    `# 提案来源与采纳状态回填报告（${data.mode === "apply" ? "已执行" : "dry-run"}）`,
    "",
    `- 生成时间：${data.generatedAt}`,
    `- 数据库：${data.db}`,
    `- 扫描 confirmed_user 且 evidence_kind 为空的行：${data.counts.scannedConfirmedWithoutKind}`,
    `- 待回填：${data.counts.toBackfill}；无已采纳提案链接而跳过：${data.counts.skippedNoProposal}`,
    `- 置信度调整行数：${data.counts.confidenceAdjusted}`,
    `- 说明：${data.note}`,
  ];
  if (data.backup) lines.push(`- 执行前备份：${data.backup}`);
  if (data.applied !== undefined) lines.push(`- 实际回填行数：${data.applied}`);
  lines.push("", "## 来源分布", "", "| 原始来源 evidence_kind | 行数 |", "|---|---:|");
  for (const row of data.byOrigin) lines.push(`| ${row.key} | ${row.count} |`);
  lines.push("", "## 提案类型", "", "| 提案类型 | 行数 |", "|---|---:|");
  for (const row of data.byProposalKind) lines.push(`| ${row.key} | ${row.count} |`);
  lines.push("", "## 明细（前 100 行）", "", "| 主体 | 谓词 | 值（截断） | 状态 | 原始 | 回填后 | 提案 | 置信度 |", "|---|---|---|---|---|---|---|---|");
  const esc = (value) => String(value ?? "").replaceAll("|", "\\|").replaceAll("\n", " ").slice(0, 100);
  for (const row of data.plan.slice(0, 100)) {
    lines.push(`| ${esc(row.entity)} | ${esc(row.predicate)} | ${esc(row.value)} | ${row.status} | ${row.from.evidenceLevel}/${row.from.evidenceKind ?? "-"} | ${row.to.evidenceLevel}/${row.to.evidenceKind}/proposal_accepted | ${row.proposalKinds.join("+")} | ${row.from.confidence} → ${row.to.confidence} |`);
  }
  lines.push("");
  return lines.join("\n");
}

if (!existsSync(dbPath)) throw new Error(`database not found: ${dbPath}`);
ensureDir(outDir);
const before = dbInfo(dbPath);
const readonly = !apply;
const db = new DatabaseSync(dbPath, { readOnly: readonly });
let facts;
let plan;
let skippedNoProposal;
let scanned;
let needsApprovalColumn = false;
try {
  if (readonly) db.exec("PRAGMA query_only = ON");
  const columns = db.prepare("PRAGMA table_info(facts)").all().map((col) => col.name);
  const hasApproval = columns.includes("approval");
  // A v16 store may still be served by the running (old) plugin process. --apply
  // adds the v17 column exactly as migration 16 would, but leaves user_version
  // alone: the old process keeps reading schema 16, and the plugin migrates it
  // on its next start (addColumnIfMissing makes that a no-op).
  needsApprovalColumn = apply && !hasApproval;
  const factsSql = `SELECT f.id, f.predicate, f.value_text, f.status, f.evidence_kind, f.evidence_level,
         ${hasApproval ? "f.approval" : "'' AS approval"}, f.confidence, e.name AS entity_name
    FROM facts f JOIN entities e ON e.id = f.entity_id
   WHERE f.evidence_kind IS NULL AND f.evidence_level = 'confirmed_user'
     ${hasApproval ? "AND f.approval = ''" : ""}
   ORDER BY e.name COLLATE NOCASE, f.predicate, f.id`;
  facts = db.prepare(factsSql).all();
  scanned = facts.length;
  const proposalsByFact = new Map();
  for (const proposal of db.prepare("SELECT * FROM proposals WHERE status = 'applied' AND applied_fact_id IS NOT NULL").all()) {
    const list = proposalsByFact.get(proposal.applied_fact_id) ?? [];
    list.push(proposal);
    proposalsByFact.set(proposal.applied_fact_id, list);
  }
  const sourcesByFact = new Map();
  for (const source of db.prepare("SELECT fact_id, namespace, role FROM fact_sources").all()) {
    const list = sourcesByFact.get(source.fact_id) ?? [];
    list.push(source);
    sourcesByFact.set(source.fact_id, list);
  }
  ({ plan, skippedNoProposal } = buildPlan({ facts, proposalsByFact, sourcesByFact }));
} finally {
  db.close();
}

let applied = 0;
let backup = null;
if (apply) {
  const backupDir = join(dirname(dbPath), "backups");
  mkdirSync(backupDir, { recursive: true });
  const when = new Date().toISOString().replace(/[:.]/g, "");
  backup = join(backupDir, `memory.proposal-origin.${when}.sqlite3`);
  const source = new DatabaseSync(dbPath);
  try {
    source.exec(`VACUUM INTO '${backup.replace(/'/g, "''")}'`);
  } finally {
    source.close();
  }
  const writer = new DatabaseSync(dbPath);
  try {
    if (needsApprovalColumn) {
      writer.exec("ALTER TABLE facts ADD COLUMN approval TEXT NOT NULL DEFAULT '' CHECK (approval IN ('','proposal_accepted'))");
    }
    writer.exec("BEGIN IMMEDIATE");
    try {
      const at = nowIso();
      const update = writer.prepare(`UPDATE facts
           SET evidence_kind = ?, evidence_level = ?, approval = ?, confidence = ?,
               updated_at = ?, record_revision = record_revision + 1
         WHERE id = ? AND evidence_kind IS NULL AND evidence_level = 'confirmed_user' AND approval = ''`);
      for (const row of plan) {
        const result = update.run(row.to.evidenceKind, row.to.evidenceLevel, row.to.approval, row.to.confidence, at, row.id);
        if (Number(result.changes) > 0) applied += 1;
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
const data = summarize(plan, scanned, skippedNoProposal, apply ? "apply" : "dry-run", {
  backup,
  ...(apply ? { applied } : {}),
  dbBefore: before,
  dbAfter: after,
});
const base = `${stamp}-proposal-origin-${apply ? "apply" : "dryrun"}`;
writeJson(join(outDir, `${base}.json`), data);
writeFileSync(join(outDir, `${base}.md`), markdown(data), "utf8");
console.log(JSON.stringify({ mode: data.mode, counts: data.counts, byOrigin: data.byOrigin, byLevel: data.byLevel, byProposalKind: data.byProposalKind, backup, applied: apply ? applied : undefined, reports: [join(outDir, `${base}.json`), join(outDir, `${base}.md`)] }, null, 2));
