#!/usr/bin/env node
/**
 * Gate rehersal: run classifyFact over the live library and show where every
 * predicate would land. Read-only - the database is opened with readOnly: true,
 * query_only is enforced, and the file hash is verified before and after.
 *
 *   node scripts/gate-preview.mjs [--db path] [--out dir] [--top 60]
 *
 * Why this exists: the gate physically moves rows out of `facts`. A rule that
 * misclassifies "版本" is cheap to fix today and expensive after the backfill,
 * because the row is already in another table and memory_search no longer sees
 * it. Run this before the migration, read section "四", and add the whitelist
 * entries it asks for.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { classifyFact, whitelistEntries } from "../src/gate.js";
import { dbInfo, ensureDir, entityResolver, localDate, openReadOnly, parseArgs, resolveDbPath, resolveOutDir, writeJson } from "./_readonly.mjs";

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log("usage: node scripts/gate-preview.mjs [--db path] [--out dir] [--top 60]");
  process.exit(0);
}

const LIVE = new Set(["active", "scheduled", "conflict"]);
const TOP = Math.max(10, Number(args.top) || 60);
const dbPath = resolveDbPath(args.db);
const outDir = resolveOutDir(args.out);
ensureDir(outDir);
const before = dbInfo(dbPath);
const db = openReadOnly(dbPath);

let payload;
let markdown = "";
try {
  const resolveEntity = entityResolver(db);
  const rows = db
    .prepare(
      `SELECT f.id, f.entity_id, f.predicate, f.value_text, f.status, f.created_at
         FROM facts f
        ORDER BY f.created_at ASC, f.id ASC`,
    )
    .all();

  const byCategory = new Map();
  const byReason = new Map();
  const byPredicate = new Map();
  let live = 0;
  let total = 0;

  for (const row of rows) {
    total += 1;
    const entity = resolveEntity(row.entity_id);
    const entityName = String(entity?.name ?? "");
    const predicate = String(row.predicate ?? "").trim();
    const decision = classifyFact(entityName, predicate, row.value_text);
    const isLive = LIVE.has(String(row.status));

    byReason.set(decision.reason, (byReason.get(decision.reason) ?? 0) + 1);
    if (!isLive) continue;
    live += 1;

    const bucket = byCategory.get(decision.category) ?? { facts: 0, predicates: new Set() };
    bucket.facts += 1;
    bucket.predicates.add(predicate);
    byCategory.set(decision.category, bucket);

    const key = `${decision.category}\u0000${predicate}`;
    const entry = byPredicate.get(key) ?? {
      category: decision.category,
      predicate,
      facts: 0,
      reason: decision.reason,
      matched: decision.matched,
      entities: new Set(),
    };
    entry.facts += 1;
    entry.entities.add(entityName);
    byPredicate.set(key, entry);
  }

  const predicates = [...byPredicate.values()]
    .map((entry) => ({ ...entry, entities: [...entry.entities].sort() }))
    .sort((left, right) => right.facts - left.facts || left.predicate.localeCompare(right.predicate));

  const order = ["attribute", "state", "event", "intent"];
  const categoryRows = order.map((category) => {
    const bucket = byCategory.get(category) ?? { facts: 0, predicates: new Set() };
    return {
      category,
      facts: bucket.facts,
      share: live > 0 ? Number(((bucket.facts / live) * 100).toFixed(1)) : 0,
      predicates: bucket.predicates.size,
    };
  });

  const moving = predicates.filter((entry) => (entry.category === "event" || entry.category === "intent") && entry.facts >= 3);
  const movingFacts = moving.reduce((sum, entry) => sum + entry.facts, 0);
  const movingShare = live > 0 ? Number(((movingFacts / live) * 100).toFixed(1)) : 0;
  const fallbackHot = predicates.filter((entry) => entry.reason === "fallback" && entry.facts >= 2);

  payload = {
    meta: {
      generatedAt: new Date().toISOString(),
      date: localDate(),
      db: dbPath,
      dbSha256Before: before.sha256,
      dbSha256After: "",
      dbBytes: before.bytes,
      totalFacts: total,
      liveFacts: live,
      top: TOP,
    },
    categories: categoryRows,
    reasons: [...byReason.entries()].map(([reason, facts]) => ({ reason, facts })).sort((a, b) => b.facts - a.facts),
    predicates,
    moving: { rows: moving, facts: movingFacts, share: movingShare },
    fallbackHot,
    whitelist: whitelistEntries(),
  };

  const lines = [];
  lines.push("# 事实门禁分类预演（只读）", "");
  lines.push(`- 库：\`${dbPath}\``);
  lines.push(`- 快照：\`${before.sha256}\`（${before.bytes} 字节）`);
  lines.push(`- 生成：${payload.meta.generatedAt}`);
  lines.push(`- 全量事实：${total} 条；live（active/scheduled/conflict）：${live} 条`, "");

  lines.push("## 一、四类分布（按 live 事实条数）", "");
  lines.push("| 归类 | 事实条数 | 占比 | 谓词种类 | 去往 |");
  lines.push("|---|---|---|---|---|");
  const sink = { attribute: "facts", state: "facts（旧值 supersede）", event: "fact_events（只追加）", intent: "fact_intents" };
  for (const row of categoryRows) {
    lines.push(`| \`${row.category}\` | ${row.facts} | ${row.share}% | ${row.predicates} | ${sink[row.category]} |`);
  }
  lines.push("");

  lines.push("## 二、判定依据分布（全量）", "");
  lines.push("| reason | 条数 |");
  lines.push("|---|---|");
  for (const row of payload.reasons) lines.push(`| \`${row.reason}\` | ${row.facts} |`);
  lines.push("");

  lines.push(`## 三、Top ${TOP} 谓词`, "");
  lines.push("| # | 谓词 | 条数 | 归类 | 依据 | 命中 |");
  lines.push("|---|---|---|---|---|---|");
  predicates.slice(0, TOP).forEach((entry, index) => {
    lines.push(`| ${index + 1} | ${entry.predicate} | ${entry.facts} | \`${entry.category}\` | ${entry.reason} | ${entry.matched ?? ""} |`);
  });
  lines.push("");

  lines.push(`## 四、搬迁清单（event/intent 且条数 ≥ 3）：${moving.length} 条谓词 / ${movingFacts} 条事实（${movingShare}%）`, "");
  lines.push("这些事实迁移后会从 `memory_search` / 目录 / 图谱里消失，只能在 `memory_timeline` / `memory_todos` 查到。**逐条核对：任何一条你认为「以后还会用 memory_search 直接问」的，都要补进白名单。**", "");
  if (moving.length === 0) lines.push("（无）", "");
  else {
    lines.push("| 谓词 | 条数 | 归类 | 依据 | 命中 | 主体样例 |");
    lines.push("|---|---|---|---|---|---|");
    for (const entry of moving) {
      lines.push(`| ${entry.predicate} | ${entry.facts} | \`${entry.category}\` | ${entry.reason} | ${entry.matched ?? ""} | ${entry.entities.slice(0, 3).join("、")} |`);
    }
    lines.push("");
  }

  lines.push(`## 五、兜底 attribute 的高频谓词（条数 ≥ 2）：${fallbackHot.length} 条`, "");
  lines.push("这些没命中任何规则，靠兜底留在 facts。留在 facts 是正确的方向，但若其中混着明显的日志/待办，说明白名单还缺条目。", "");
  if (fallbackHot.length === 0) lines.push("（无）", "");
  else {
    lines.push("| 谓词 | 条数 | 主体样例 |");
    lines.push("|---|---|---|");
    for (const entry of fallbackHot.slice(0, 40)) {
      lines.push(`| ${entry.predicate} | ${entry.facts} | ${entry.entities.slice(0, 3).join("、")} |`);
    }
    lines.push("");
  }

  markdown = `${lines.join("\n")}\n`;
} finally {
  db.close();
}

const after = dbInfo(dbPath);
if (after.sha256 !== before.sha256) {
  throw new Error(`database changed during a read-only report: ${before.sha256} -> ${after.sha256}`);
}
payload.meta.dbSha256After = after.sha256;

const stamp = `${payload.meta.date}-gate-preview`;
const mdPath = join(outDir, `${stamp}.md`);
const jsonPath = join(outDir, `${stamp}.json`);
writeFileSync(mdPath, markdown, "utf8");
writeJson(jsonPath, payload);
console.log(`live ${payload.meta.liveFacts} / total ${payload.meta.totalFacts}`);
for (const row of payload.categories) console.log(`  ${row.category.padEnd(10)} ${String(row.facts).padStart(5)}  ${row.share}%  ${row.predicates} predicates`);
console.log(`moving(event+intent >=3): ${payload.moving.rows.length} predicates / ${payload.moving.facts} facts (${payload.moving.share}%)`);
console.log(`report: ${mdPath}`);
console.log(`json:   ${jsonPath}`);
