/**
 * Retrieval evaluation over the real fact library.
 *
 * Opens a SNAPSHOT of the store (never the live file: opening a store runs
 * migrations), replays a fixed golden set through `search()`, and reports
 * recall@k, precision@k, MRR, current-value accuracy and latency. With a rerank
 * provider it also collects (score, relevant) pairs and can calibrate them.
 *
 *   node scripts/eval-retrieval.mjs [--db PATH] [--golden PATH] [--out DIR]
 *     [--limit 5] [--pairs-out PATH] [--calibrate]
 *     [--rerank-base-url URL --rerank-model ID [--rerank-api-key-env NAME] [--rerank-score-mode unit_interval]]
 *     [--embed-base-url URL --embed-model ID --embed-dim 1024 [--embed-api-key-env NAME]]
 *
 * NOTE: without the provider flags the vector and rerank channels are NOT
 * exercised (the run is lexical only). A bare `node scripts/eval-retrieval.mjs`
 * therefore cannot verify that the configured providers work.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { MemoryStore } from "../src/store.js";
import { search } from "../src/retrieve.js";
import { calibrate, rerankFingerprint } from "../src/semantic.js";
import { ensureDir, localDate, parseArgs, resolveDbPath, resolveOutDir, sha256File, writeJson } from "./_readonly.mjs";

const args = parseArgs(process.argv.slice(2));
const dbPath = resolveDbPath(args.db);
const goldenPath = String(args.golden ?? join(process.cwd(), "tests", "fixtures", "golden-retrieval.json"));
const outDir = resolveOutDir(args.out);
const limit = Math.max(1, Number(args.limit) || 5);
const stamp = localDate(new Date());

function providerOf(prefix) {
  const baseUrl = String(args[prefix + "-base-url"] ?? "").trim();
  const model = String(args[prefix + "-model"] ?? "").trim();
  if (!baseUrl || !model) return null;
  const keyEnv = String(args[prefix + "-api-key-env"] ?? (prefix === "rerank" ? "FACT_MEMORY_RERANK_KEY" : "FACT_MEMORY_EMBEDDING_KEY"));
  if (prefix === "rerank") {
    return { source: "json", baseUrl, model, apiKeyEnv: keyEnv, scoreMode: String(args["rerank-score-mode"] ?? "unit_interval") };
  }
  return { source: "openai", baseUrl, model, apiKeyEnv: keyEnv, dim: Math.max(0, Number(args["embed-dim"]) || 0) };
}
const rerankProvider = providerOf("rerank");
const vectorProvider = providerOf("embed");

const golden = JSON.parse(readFileSync(goldenPath, "utf8"));
const queries = Array.isArray(golden.queries) ? golden.queries : [];
if (queries.length === 0) throw new Error("no queries in " + goldenPath);

const before = sha256File(dbPath);
const workDir = mkdtempSync(join(tmpdir(), "fact-eval-"));
const snapshotPath = join(workDir, "memory.db");
try {
  const source = new DatabaseSync(dbPath, { readOnly: true });
  try {
    source.exec("VACUUM INTO '" + snapshotPath.replaceAll("'", "''") + "'");
  } finally {
    source.close();
  }
  if (sha256File(dbPath) !== before) throw new Error("the snapshot step changed the source database");
  const store = MemoryStore.open({ dataDir: workDir });
  const rows = [];
  const pairs = [];
  const degradedCounts = new Map();
  const channelTotals = { fts: 0, identifier: 0, vector: 0 };
  try {
    for (const entry of queries) {
      const entity = String(entry.expect?.entity ?? "");
      const predicates = Array.isArray(entry.expect?.predicates) ? entry.expect.predicates : [];
      const entityRow = entity ? store.db.prepare("SELECT id FROM entities WHERE name = ?").get(entity) : null;
      const relevant = entityRow && predicates.length > 0
        ? store.db.prepare("SELECT f.id, f.value_text, f.observed_at, f.updated_at FROM facts f WHERE f.entity_id = ? AND f.status = 'active' AND f.predicate IN (" + predicates.map(() => "?").join(",") + ")")
            .all(entityRow.id, ...predicates)
        : [];
      const relevantIds = new Set(relevant.map((row) => row.id));
      const startedAt = performance.now();
      const result = await search(store, {
        query: entry.query,
        limit: Math.max(limit, 20),
        vectorProvider,
        rerankProvider,
      });
      const latencyMs = performance.now() - startedAt;
      for (const [key, value] of Object.entries(result.channels ?? {})) channelTotals[key] = (channelTotals[key] ?? 0) + Number(value ?? 0);
      for (const item of result.degraded ?? []) degradedCounts.set(item, (degradedCounts.get(item) ?? 0) + 1);
      const returned = (result.items ?? []).slice(0, limit);
      const hitIds = returned.filter((fact) => relevantIds.has(fact.id)).map((fact) => fact.id);
      const rank = returned.findIndex((fact) => relevantIds.has(fact.id));
      const newest = relevant.slice().sort((a, b) => String(b.observed_at ?? b.updated_at).localeCompare(String(a.observed_at ?? a.updated_at)))[0] ?? null;
      const negative = predicates.length === 0;
      const absent = Array.isArray(entry.expect?.absent) ? entry.expect.absent : [];
      // A negative asks for a fact the library does not hold. Anything may come
      // back, but nothing attributed to the asked entity may claim the attribute.
      const own = returned.filter((fact) => fact.entity === entity);
      const negativePass = negative
        ? absent.length > 0
          ? !own.some((fact) => absent.some((word) => String(fact.predicate ?? "").toLowerCase().includes(String(word).toLowerCase())))
          : own.length === 0
        : null;
      rows.push({
        id: entry.id,
        query: entry.query,
        tags: entry.tags ?? [],
        expected: relevantIds.size,
        hits: hitIds.length,
        hit: hitIds.length > 0,
        recall: relevantIds.size > 0 ? hitIds.length / relevantIds.size : null,
        precision: returned.length > 0 ? hitIds.length / returned.length : null,
        rr: rank >= 0 ? 1 / (rank + 1) : 0,
        currentValue: (entry.tags ?? []).includes("state") && newest ? returned[0]?.id === newest.id : null,
        negative,
        negativePass,
        latencyMs: Math.round(latencyMs * 10) / 10,
        degraded: result.degraded ?? [],
        top1: returned[0] ? { id: returned[0].id, entity: returned[0].entity, predicate: returned[0].predicate, value: returned[0].value } : null,
      });
      if (result.rerank?.scores) {
        // The pool the reranker actually scored, not just the returned top-k:
        // cutting the negative tail would make every threshold look precise.
        for (const item of result.rerank.scores) pairs.push({ query: entry.query, factId: item.factId, score: item.score, relevant: relevantIds.has(item.factId) });
      } else if (!rerankProvider) {
        returned.forEach((fact) => pairs.push({ query: entry.query, factId: fact.id, relevant: relevantIds.has(fact.id) }));
      }
    }
    const scored = rows.filter((row) => !row.negative);
    const mean = (values) => (values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length);
    const latencies = rows.map((row) => row.latencyMs).sort((a, b) => a - b);
    const percentile = (p) => (latencies.length === 0 ? null : latencies[Math.min(latencies.length - 1, Math.floor(p * latencies.length))]);
    const aggregate = {
      queries: rows.length,
      withRelevant: scored.length,
      hitRate: mean(scored.map((row) => (row.hit ? 1 : 0))),
      recall: mean(scored.filter((row) => row.recall !== null).map((row) => row.recall)),
      precision: mean(scored.filter((row) => row.precision !== null).map((row) => row.precision)),
      mrr: mean(scored.map((row) => row.rr)),
      currentValueAccuracy: mean(scored.filter((row) => row.currentValue !== null).map((row) => (row.currentValue ? 1 : 0))),
      negativePass: mean(rows.filter((row) => row.negative).map((row) => (row.negativePass ? 1 : 0))),
      latencyAvgMs: round1(mean(latencies)),
      latencyP50Ms: round1(percentile(0.5)),
      latencyP95Ms: round1(percentile(0.95)),
    };
    const byTag = {};
    for (const row of scored) {
      for (const tag of row.tags) {
        const bucket = (byTag[tag] ??= { queries: 0, hitRate: 0, mrr: 0, currentValueCorrect: 0, currentValueTotal: 0 });
        bucket.queries += 1;
        bucket.hitRate += row.hit ? 1 : 0;
        bucket.mrr += row.rr;
        if (row.currentValue !== null) {
          bucket.currentValueTotal += 1;
          bucket.currentValueCorrect += row.currentValue ? 1 : 0;
        }
      }
    }
    for (const bucket of Object.values(byTag)) {
      bucket.hitRate = round3(bucket.hitRate / bucket.queries);
      bucket.mrr = round3(bucket.mrr / bucket.queries);
      bucket.currentValueAccuracy = bucket.currentValueTotal === 0 ? null : round3(bucket.currentValueCorrect / bucket.currentValueTotal);
      delete bucket.currentValueCorrect;
      delete bucket.currentValueTotal;
    }
    let calibration = null;
    if (args.calibrate !== undefined && rerankProvider) {
      const result = calibrate(pairs.map((pair) => ({ score: pair.score, relevant: pair.relevant })));
      // The threshold is applied by the running plugin, which reads the same
      // calibrations table; this report only computes it.
      calibration = { ...result, fingerprint: rerankFingerprint(rerankProvider) };
    }
    const data = {
      generatedAt: new Date().toISOString(),
      db: dbPath,
      golden: goldenPath,
      limit,
      providers: { rerank: Boolean(rerankProvider), vector: Boolean(vectorProvider) },
      aggregate,
      byTag,
      channels: channelTotals,
      degraded: [...degradedCounts.entries()].sort((a, b) => b[1] - a[1]).map(([key, count]) => ({ key, count })),
      calibration,
      rows,
    };
    const markdown = [
      "# 检索评测报告（" + stamp + "）",
      "",
      "- 数据库快照：" + dbPath,
      "- 黄金集：" + goldenPath + "（" + rows.length + " 条查询）",
      "- 通道：rerank=" + Boolean(rerankProvider) + "，vector=" + Boolean(vectorProvider) + "，top-k=" + limit,
      "",
      "## 汇总",
      "",
      "| 指标 | 值 |",
      "|---|---:|",
      "| 有期望结果的查询 | " + aggregate.withRelevant + " |",
      "| hit@" + limit + " | " + fmt(aggregate.hitRate) + " |",
      "| recall@" + limit + " | " + fmt(aggregate.recall) + " |",
      "| precision@" + limit + " | " + fmt(aggregate.precision) + " |",
      "| MRR | " + fmt(aggregate.mrr) + " |",
      "| 当前值正确率（state） | " + fmt(aggregate.currentValueAccuracy) + " |",
      "| 否定查询通过率 | " + fmt(aggregate.negativePass) + " |",
      "| 延迟 avg / p50 / p95 (ms) | " + aggregate.latencyAvgMs + " / " + aggregate.latencyP50Ms + " / " + aggregate.latencyP95Ms + " |",
      "",
      "降级：" + (data.degraded.map((item) => item.key + "×" + item.count).join("、") || "无"),
      "",
      "## 逐条",
      "",
      "| id | 标签 | 期望 | 命中 | RR | 当前值 | 否定通过 | top1 |",
      "|---|---|---:|---:|---:|---|---|---|",
      ...rows.map((row) => "| " + row.id + " | " + row.tags.join(",") + " | " + row.expected + " | " + row.hits + " | " + row.rr.toFixed(3) + " | " + (row.currentValue === null ? "-" : row.currentValue ? "✓" : "✗") + " | " + (row.negativePass === null ? "-" : row.negativePass ? "✓" : "✗") + " | " + (row.top1 ? escapeCell(row.top1.entity + " · " + row.top1.predicate + ": " + row.top1.value) : "-") + " |"),
      "",
    ].join("\n");
    ensureDir(outDir);
    const base = stamp + "-retrieval-eval";
    writeJson(join(outDir, base + ".json"), data);
    writeFileSync(join(outDir, base + ".md"), markdown, "utf8");
    if (args["pairs-out"]) writeJson(String(args["pairs-out"]), { queryCount: queries.length, pairs });
    console.log(JSON.stringify({ aggregate, providers: data.providers, degraded: data.degraded, calibration, reports: [join(outDir, base + ".json"), join(outDir, base + ".md")] }, null, 2));
  } finally {
    store.close();
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

function fmt(value) {
  return value === null || value === undefined ? "-" : Number(value).toFixed(3);
}
function round1(value) {
  return value === null || value === undefined ? null : Math.round(value * 10) / 10;
}
function round3(value) {
  return value === null || value === undefined ? null : Math.round(value * 1000) / 1000;
}
function escapeCell(value) {
  return String(value ?? "").replaceAll("|", "\\|").replaceAll("\n", " ").slice(0, 100);
}
