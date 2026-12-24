/**
 * The weekly quality report, shared by the CLI and the panel route.
 *
 * Read-only over the database it is handed. Every number is defined once in
 * `definitions` (and repeated in the Markdown), so two weeks are comparable:
 * a metric that changes its meaning is a new metric, not a silent edit.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sha256 } from "./util.js";
import { isStatePredicate } from "./state.js";

export const REPORT_VERSION = 2;
export const RULE_VERSION = "2026-12-24.1";

const count = (db, sql, ...params) => Number(db.prepare(sql).get(...params)?.n ?? 0);
// The live store can lag the code (a running plugin migrates on its next
// start), so a newer column is used only when the table already has it.
const hasColumn = (db, table, column) => db.prepare(`PRAGMA table_info(${table})`).all().some((row) => row.name === column);
const hasTable = (db, table) => db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table) !== undefined;
const localDate = (date) => {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
const listDir = (dir) => (existsSync(dir) ? readdirSync(dir) : []);
// A half-written or hand-edited report in the history folder must not take the
// whole page down; unreadable candidates are simply skipped.
const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};

/** Build the report and its Markdown without touching disk. */
export function buildWeeklyReport({ db, dbPath = "", outDir, now = new Date() }) {
  const stamp = localDate(now);
  const since = new Date(now.getTime() - 7 * 24 * 3600 * 1000).toISOString();
  const files = listDir(outDir);
  const facts = (where = "1 = 1") => count(db, `SELECT COUNT(*) AS n FROM facts f WHERE ${where}`);
  const origin = Object.fromEntries(db.prepare("SELECT COALESCE(evidence_kind, 'none') AS k, COUNT(*) AS n FROM facts WHERE status = 'active' GROUP BY k ORDER BY n DESC").all().map((row) => [row.k, Number(row.n)]));
  // Source only: assistant-originated rows that no proposal has upgraded. The old
  // confidence<0.85 metric was mostly the assistant source default (0.6), not a
  // model score, so it says nothing about quality.
  const assistantOnly = count(
    db,
    "SELECT COUNT(*) AS n FROM facts WHERE status = 'active' AND COALESCE(evidence_kind, 'assistant_asserted') = 'assistant_asserted' AND COALESCE(approval, '') != 'proposal_accepted'",
  );
  const accepted = hasColumn(db, "facts", "approval")
    ? count(db, "SELECT COUNT(*) AS n FROM facts WHERE status = 'active' AND approval = 'proposal_accepted'")
    : 0;
  // A slot is entity+predicate+scope+qualifiers with more than one live value;
  // state-like predicates should never be here after P0-2. Group exactly like
  // the store's slot (predicate NOCASE) and classify state predicates with the
  // same isStatePredicate family the writer and migration use.
  const activeRows = db.prepare("SELECT f.entity_id, f.predicate, f.scope, f.qualifiers_key, e.name AS entity_name FROM facts f LEFT JOIN entities e ON e.id = f.entity_id WHERE f.status = 'active'").all();
  const slots = new Map();
  for (const row of activeRows) {
    const key = JSON.stringify([String(row.entity_id ?? ""), String(row.predicate ?? "").toLowerCase(), String(row.scope ?? ""), String(row.qualifiers_key ?? "")]);
    const slot = slots.get(key) ?? { n: 0, state: false, entity: "", predicate: "" };
    slot.n += 1;
    slot.state = slot.state || isStatePredicate(row.predicate);
    slot.entity = slot.entity || String(row.entity_name ?? row.entity_id ?? "");
    slot.predicate = slot.predicate || String(row.predicate ?? "");
    slots.set(key, slot);
  }
  const multiSlots = [...slots.values()].filter((slot) => slot.n > 1).length;
  const stateMulti = [...slots.values()].filter((slot) => slot.n > 1 && slot.state);
  const stateMultiSlots = stateMulti.length;
  const proposals = Object.fromEntries(db.prepare("SELECT status, COUNT(*) AS n FROM proposals GROUP BY status").all().map((row) => [row.status, Number(row.n)]));
  const runs = db.prepare("SELECT session_id, status, at FROM extract_runs WHERE at >= ? ORDER BY at").all(since);
  const errorRuns = runs.filter((row) => row.status === "error" || row.status === "invalid");
  const recovered = errorRuns.filter((row) => runs.some((later) => later.session_id === row.session_id && later.at > row.at && later.status === "ok")).length;
  const errorCodes = hasColumn(db, "extract_runs", "error_code")
    ? Object.fromEntries(db.prepare("SELECT COALESCE(NULLIF(error_code, ''), 'unknown') AS k, COUNT(*) AS n FROM extract_runs WHERE at >= ? AND status IN ('error','invalid') GROUP BY k ORDER BY n DESC").all(since).map((row) => [row.k, Number(row.n)]))
    : Object.fromEntries(db.prepare("SELECT 'unrecorded' AS k, COUNT(*) AS n FROM extract_runs WHERE at >= ? AND status IN ('error','invalid')").all(since).map((row) => [row.k, Number(row.n)]));
  const pending = count(db, "SELECT COUNT(*) AS n FROM pending_items WHERE status = 'waiting'");
  const dedup = Object.fromEntries(db.prepare("SELECT status, COUNT(*) AS n FROM dedup_judgements GROUP BY status").all().map((row) => [row.status, Number(row.n)]));
  const dedupStuck = count(db, "SELECT COUNT(*) AS n FROM dedup_judgements WHERE status = 'failed' AND attempts >= 3");
  const dreams = Object.fromEntries(db.prepare("SELECT status, COUNT(*) AS n FROM dreams GROUP BY status").all().map((row) => [row.status, Number(row.n)]));
  const dreamHeat = { hit: count(db, "SELECT COALESCE(SUM(hit_count), 0) AS n FROM dreams"), read: count(db, "SELECT COALESCE(SUM(read_count), 0) AS n FROM dreams") };
  const calibrations = count(db, "SELECT COUNT(*) AS n FROM calibrations");
  const vectors = count(db, "SELECT COUNT(*) AS n FROM fact_vectors");
  const vectorGenerations = count(db, "SELECT COUNT(*) AS n FROM (SELECT fingerprint FROM fact_vectors GROUP BY fingerprint)");
  const dbBytes = Number(db.prepare("SELECT page_count * page_size AS n FROM pragma_page_count(), pragma_page_size()").get().n);
  // Search usage is aggregate-only (day counters plus one row per fact ever
  // returned; no query text, no values). A store that has not run the v20
  // migration yet simply has no tables to read.
  const usage = hasTable(db, "search_stats")
    ? {
        counters: Object.fromEntries(
          db
            .prepare("SELECT name, SUM(value) AS n FROM search_stats WHERE day >= ? GROUP BY name")
            .all(since.slice(0, 10))
            .map((row) => [row.name, Number(row.n)]),
        ),
        factsHit: count(db, "SELECT COUNT(*) AS n FROM fact_hits"),
        topFacts: db
          .prepare(
            "SELECT h.fact_id, h.hits, h.last_at, e.name AS entity, f.predicate FROM fact_hits h LEFT JOIN facts f ON f.id = h.fact_id LEFT JOIN entities e ON e.id = f.entity_id ORDER BY h.hits DESC, h.last_at DESC LIMIT 5",
          )
          .all(),
      }
    : null;
  const searches = usage?.counters.searches ?? 0;
  const rate = (name) => (searches > 0 ? Math.round(((usage.counters[name] ?? 0) / searches) * 1000) / 1000 : null);
  // Only reports older than today: a second run on the same day must not pick
  // up today's own output as its "previous" and report a delta of zero.
  const previousCandidates = files
    .filter((name) => /^\d{4}-\d{2}-\d{2}-weekly-report\.json$/.test(name) && name.slice(0, 10) < stamp)
    .sort()
    .reverse();
  let previous = null;
  let previousReport = null;
  for (const name of previousCandidates) {
    const parsed = readJson(join(outDir, name));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      previous = name;
      previousReport = parsed;
      break;
    }
  }
  const evalReport = files.filter((name) => name.endsWith("-retrieval-eval.json")).sort().reverse().find((name) => readJson(join(outDir, name))?.aggregate) ?? null;
  const golden = evalReport ? readJson(join(outDir, evalReport)).aggregate : null;
  const metrics = {
    activeFacts: { value: facts("f.status = 'active'"), pass: null, rule: "informational" },
    supersededFacts: { value: facts("f.status = 'superseded'"), pass: null, rule: "informational" },
    assistantOnlyActive: { value: assistantOnly, pass: null, rule: "informational: assistant_asserted active rows not accepted through a proposal" },
    proposalAcceptedActive: { value: accepted, pass: null, rule: "informational: active rows with approval=proposal_accepted (any origin)" },
    multiValueSlots: { value: multiSlots, pass: multiSlots <= 400, rule: "<= 400 (distinct predicates legitimately repeat)" },
    stateMultiValueSlots: { value: stateMultiSlots, pass: stateMultiSlots === 0, rule: "= 0 (state slots are single-valued since P0-2)" },
    pendingWaiting: { value: pending, pass: pending <= 10, rule: "<= 10" },
    extractErrors7d: { value: errorRuns.length, pass: runs.length === 0 || errorRuns.length / runs.length <= 0.3, rule: "<= 30% of runs in 7 days" },
    extractRecovered7d: { value: recovered, pass: null, rule: "informational: error runs whose session later succeeded" },
    dedupStuck: { value: dedupStuck, pass: dedupStuck <= 5, rule: "<= 5 (failed pairs at the attempt cap)" },
    pendingProposals: { value: proposals.pending ?? 0, pass: null, rule: "informational" },
    calibrations: { value: calibrations, pass: null, rule: "informational: calibration retired by P1-1 decision; rerank sorts only (rerank_uncalibrated)" },
    vectorGenerations: { value: vectorGenerations, pass: vectorGenerations <= 1, rule: "<= 1 (old generations are dead weight)" },
    goldenHit5: { value: golden?.hitRate ?? null, pass: golden ? golden.hitRate >= 0.8 : null, rule: ">= 0.8 (latest retrieval eval)" },
    goldenMrr: { value: golden?.mrr ?? null, pass: golden ? golden.mrr >= 0.7 : null, rule: ">= 0.7 (latest retrieval eval)" },
    searchCalls7d: { value: usage ? searches : null, pass: null, rule: "informational: memory_search calls in 7 days" },
    searchZeroRate7d: { value: usage ? rate("zero_results") : null, pass: null, rule: "informational: share of searches that returned nothing" },
    searchDegradedRate7d: { value: usage ? rate("degraded") : null, pass: usage && searches > 0 ? (usage.counters.degraded ?? 0) / searches <= 0.2 : null, rule: "<= 0.2 (a configured channel that failed)" },
    searchAvgMs7d: { value: usage && searches > 0 ? Math.round((usage.counters.latency_ms ?? 0) / searches) : null, pass: null, rule: "informational: mean latency per memory_search" },
    dbBytes: { value: dbBytes, pass: null, rule: "informational" },
  };
  // Only compare like with like: a report written under another metric definition
  // or report version is still named as the previous file, but its deltas are unknown.
  for (const [key, metric] of Object.entries(metrics)) {
    const before = previousReport?.metrics?.[key];
    const comparable = Number(previousReport?.reportVersion) === REPORT_VERSION && before?.rule === metric.rule;
    metric.delta = comparable && typeof before?.value === "number" && typeof metric.value === "number"
      ? Math.round((metric.value - before.value) * 1000) / 1000
      : null;
  }
  const status = Object.values(metrics).some((metric) => metric.pass === false) ? "FAIL" : "PASS";
  // The signature covers every metric value and verdict (advice may quote
  // informational metrics too); an unchanged report keeps the same advice.
  const signature = sha256(JSON.stringify({ reportVersion: REPORT_VERSION, ruleVersion: RULE_VERSION, status, metrics: Object.fromEntries(Object.entries(metrics).map(([key, metric]) => [key, { value: metric.value, pass: metric.pass }])) }));
  const report = {
    reportVersion: REPORT_VERSION,
    ruleVersion: RULE_VERSION,
    generatedAt: now.toISOString(),
    stamp,
    signature,
    weekStart: since,
    db: dbPath,
    definitions: {
      window: "last 7 days for run-based metrics; point-in-time for the rest",
      multiValueSlots: "active rows grouped by entity_id+predicate+scope+qualifiers_key with >1 value",
      stateMultiValueSlots: "the same, restricted to predicates recognised by src/state.js isStatePredicate (状态/结果/版本/耗时/速度/显存占用/内存占用/status/version/...)",
      extractRecovered7d: "error runs in the window whose session has a later ok run",
      golden: "tests/fixtures/golden-retrieval.json replayed by scripts/eval-retrieval.mjs",
      searchUsage: "aggregate counters from memory_search (search_stats) and per-fact hit counts (fact_hits); no query text or values are stored",
      assistantOnlyActive: "active facts whose evidence_kind is assistant_asserted and which were not accepted through a proposal; source description only, not a quality score",
      proposalAcceptedActive: "active facts approved through a proposal, regardless of original origin",
    },
    status,
    metrics,
    detail: {
      origin,
      proposals,
      dedup,
      dreams,
      dreamHeat,
      errorCodes,
      extractRuns: runs.length,
      vectors,
      search: usage,
      previousReport: previous,
      evalReport,
      // Names only (no values): enough for an advisor to point at the slots.
      stateMultiSlots: stateMulti.slice(0, 12).map((slot) => ({ entity: slot.entity, predicate: slot.predicate, active: slot.n })),
    },
  };
  const cell = (value) => (value === null || value === undefined ? "-" : String(value));
  const mark = (pass) => (pass === null ? "·" : pass ? "PASS" : "FAIL");
  const lines = [
    `# 记忆质量周报（${stamp}）`,
    "",
    `- 总体：**${report.status}**`,
    `- 口径版本：reportVersion ${REPORT_VERSION} / ${RULE_VERSION}`,
    `- 窗口：${report.weekStart} 起 7 天（运行类指标）；其余为当前时点`,
    `- 上期报告：${report.detail.previousReport ?? "无"}；黄金集：${report.detail.evalReport ?? "无"}`,
    "",
    "| 指标 | 值 | 变化 | 判定 | 口径 |",
    "|---|---:|---:|---|---|",
    ...Object.entries(report.metrics).map(([key, metric]) => `| ${key} | ${cell(metric.value)} | ${metric.delta === null ? "-" : (metric.delta > 0 ? "+" : "") + metric.delta} | ${mark(metric.pass)} | ${metric.rule} |`),
    "",
    "## 三项队列",
    "",
    "| 队列 | 数量 | 处理 |",
    "|---|---:|---|",
    `| 抽取待办 pending | ${report.metrics.pendingWaiting.value} | ${report.metrics.pendingWaiting.value === 0 ? "无积压" : "检查 pending_items 的原因，必要时清理"} |`,
    `| 提案待裁决 | ${report.metrics.pendingProposals.value} | ${report.metrics.pendingProposals.value === 0 ? "无积压" : "在面板逐条判断，不批量采纳"} |`,
    `| 去重失败卡死 | ${report.metrics.dedupStuck.value} | ${report.metrics.dedupStuck.value === 0 ? "无积压" : "scripts/dedup-ledger.mjs --rearm --apply 释放可重试的对"} |`,
    "",
    "梦层承接叙事与试错，事实库承接可检索事实，两者分表（dreams / facts），互不写入。",
    "",
    "## 检索使用（7 天）",
    "",
    report.detail.search
      ? `- 调用 ${report.metrics.searchCalls7d.value} 次：零结果率 ${report.metrics.searchZeroRate7d.value ?? "-"}、降级率 ${report.metrics.searchDegradedRate7d.value ?? "-"}、平均 ${report.metrics.searchAvgMs7d.value ?? "-"} ms；命中过的事实 ${report.detail.search.factsHit} 条`
      : "- 本库还没有检索计数：插件尚未在 v20 schema 上运行过。",
    ...(report.detail.search?.topFacts ?? []).map((row) => `- 最常命中：${row.entity ?? row.fact_id} · ${row.predicate ?? "?"}（${row.hits} 次，最后 ${row.last_at}）`),
    "",
    "## 明细",
    "",
    `- 来源分布（active）：${Object.entries(report.detail.origin).map(([k, n]) => `${k} ${n}`).join("、")}`,
    `- 提案：${Object.entries(report.detail.proposals).map(([k, n]) => `${k} ${n}`).join("、")}`,
    `- 去重台账：${Object.entries(report.detail.dedup).map(([k, n]) => `${k} ${n}`).join("、")}`,
    `- 抽取错误码（7 天）：${Object.entries(report.detail.errorCodes).map(([k, n]) => `${k} ${n}`).join("、") || "无"}（共 ${report.detail.extractRuns} 次运行）`,
    `- 梦：${Object.entries(report.detail.dreams).map(([k, n]) => `${k} ${n}`).join("、")}；命中 ${report.detail.dreamHeat.hit}、读取 ${report.detail.dreamHeat.read}`,
    `- 向量：${report.detail.vectors} 条`,
    "",
    "指标口径见 JSON 的 `definitions`；价值判断以现场为准。",
    "",
  ].join("\n");
  return { stamp, report, markdown: lines };
}

/** Build and persist the report pair (`<stamp>-weekly-report.{json,md}`). */
export function writeWeeklyReport({ db, dbPath = "", outDir, now = new Date() }) {
  const built = buildWeeklyReport({ db, dbPath, outDir, now });
  mkdirSync(outDir, { recursive: true });
  const base = `${built.stamp}-weekly-report`;
  // Atomic replace: a concurrent reader (CLI or a second panel tab) sees either
  // the old pair or the new pair, never a truncated JSON file.
  const writeAtomic = (file, text) => {
    const tmp = `${file}.tmp-${process.pid}`;
    try {
      writeFileSync(tmp, text, "utf8");
      renameSync(tmp, file);
    } catch (error) {
      try { unlinkSync(tmp); } catch { /* already renamed or never created */ }
      throw error;
    }
  };
  writeAtomic(join(outDir, `${base}.json`), JSON.stringify(built.report, null, 2) + "\n");
  writeAtomic(join(outDir, `${base}.md`), built.markdown);
  return { ...built, files: [`${base}.json`, `${base}.md`] };
}
