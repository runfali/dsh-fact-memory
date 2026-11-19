/**
 * T0 snapshot and 14-day predicate metrics (plan §4.6).
 *
 * The baseline is a set of predicate names captured at T0, keyed by folded entity
 * name. A later report compares every fact created in the window against that
 * frozen set, so "reuse" means "the model reused a name it could have seen",
 * not "the same spelling happened twice inside the same new cohort".
 */
import { casefold } from "./util.js";

export const METRIC_THRESHOLDS = {
  reuseGlobal: 0.3,
  conflictNew: 0.02,
  minNewFacts: 1,
};

export function normalizePredicateKey(predicate) {
  return casefold(predicate)
    .replace(/[\s_]+/g, "")
    .trim();
}

function entityKey(row) {
  return normalizePredicateKey(row?.entity_norm ?? row?.entity_name ?? "");
}

/**
 * Freeze the live predicate sets. `rows` may contain any status; conflict rows
 * are not part of the baseline because they are not settled memory.
 */
export function createSnapshot(rows, { t0 = "", dbSha256 = "", dbBytes = 0 } = {}) {
  const entities = {};
  const global = new Set();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (row?.status === "conflict") continue;
    const predicate = String(row?.predicate ?? "").trim();
    const key = entityKey(row);
    if (predicate === "" || key === "") continue;
    const entry = entities[key] ?? { name: String(row?.entity_name ?? ""), predicates: [] };
    if (!entry.predicates.includes(predicate)) entry.predicates.push(predicate);
    entities[key] = entry;
    global.add(predicate);
  }
  for (const entry of Object.values(entities)) entry.predicates.sort((left, right) => left.localeCompare(right));
  return {
    schema: 1,
    t0: String(t0 ?? ""),
    dbSha256: String(dbSha256 ?? ""),
    dbBytes: Number(dbBytes ?? 0),
    global: [...global].sort((left, right) => left.localeCompare(right)),
    entities,
  };
}

function inWindow(createdAt, since, until) {
  const time = Date.parse(String(createdAt ?? ""));
  if (!Number.isFinite(time)) return false;
  return time > since && time <= until;
}

/**
 * Compare one window of facts against a T0 snapshot. All ratios are fractions in
 * [0, 1]; a window with no new facts is `insufficient`, never a silent pass.
 */
export function computeMetrics({ rows, baseline, since, until, directory = null } = {}) {
  if (!baseline || typeof baseline !== "object" || !Array.isArray(baseline.global) || typeof baseline.entities !== "object") {
    throw new Error("baseline snapshot is missing or malformed");
  }
  const sinceMs = Date.parse(String(since ?? ""));
  const untilMs = Date.parse(String(until ?? ""));
  if (!Number.isFinite(sinceMs) || !Number.isFinite(untilMs) || untilMs <= sinceMs) {
    throw new Error("since/until must be valid and until must be after since");
  }
  const t0Ms = Date.parse(String(baseline.t0 ?? ""));
  if (Number.isFinite(t0Ms) && sinceMs < t0Ms) {
    throw new Error("since must be at or after the baseline t0 (a window that starts before T0 would count old facts as new)");
  }
  const cohort = (Array.isArray(rows) ? rows : [])
    .filter((row) => row?.status !== "forgotten")
    .filter((row) => inWindow(row?.created_at, sinceMs, untilMs))
    .sort(
      (left, right) =>
        String(left.created_at).localeCompare(String(right.created_at)) ||
        String(left.id ?? "").localeCompare(String(right.id ?? "")),
    );
  const newFacts = cohort.length;
  const baselineGlobal = new Set((baseline.global ?? []).map(normalizePredicateKey));
  const baselineEntities = baseline.entities ?? {};
  const predicateCounts = new Map();
  let reuseGlobal = 0;
  let reuseEntity = 0;
  let reuseSeq = 0;
  let conflictNew = 0;
  let conflictOpen = 0;
  const seen = new Set();
  const conflictGroups = new Map();
  for (const row of cohort) {
    const predicate = normalizePredicateKey(row.predicate);
    if (predicate !== "") {
      predicateCounts.set(predicate, (predicateCounts.get(predicate) ?? 0) + 1);
      if (baselineGlobal.has(predicate)) reuseGlobal += 1;
      const entity = baselineEntities[entityKey(row)];
      if (entity && entity.predicates?.some((name) => normalizePredicateKey(name) === predicate)) reuseEntity += 1;
      if (seen.has(predicate)) reuseSeq += 1;
      seen.add(predicate);
    }
    if (row.conflict_group_id !== null && row.conflict_group_id !== undefined) {
      conflictNew += 1;
      const key = String(row.conflict_group_id);
      const norms = conflictGroups.get(key) ?? new Set();
      norms.add(normalizePredicateKey(row.norm_text ?? ""));
      conflictGroups.set(key, norms);
    }
    if (row.status === "conflict") conflictOpen += 1;
  }
  const distinctPredicates = predicateCounts.size;
  const oneOff = [...predicateCounts.values()].filter((count) => count === 1).length;
  const formatSame = [...conflictGroups.values()].filter((norms) => norms.size <= 1).length;
  const metrics = {
    newFacts,
    reuseGlobal: newFacts > 0 ? reuseGlobal / newFacts : 0,
    reuseEntity: newFacts > 0 ? reuseEntity / newFacts : 0,
    reuseSeq: newFacts > 0 ? reuseSeq / newFacts : 0,
    oneOffNew: distinctPredicates > 0 ? oneOff / distinctPredicates : 0,
    conflictNew: newFacts > 0 ? conflictNew / newFacts : 0,
    conflictOpen: newFacts > 0 ? conflictOpen / newFacts : 0,
    formatConflict: conflictGroups.size > 0 ? formatSame / conflictGroups.size : 0,
    directoryShown: directory?.shown ?? null,
    directoryActive: directory?.active ?? null,
  };
  metrics.directoryRatio =
    Number(metrics.directoryActive) > 0 ? Number(metrics.directoryShown) / Number(metrics.directoryActive) : null;
  const counts = {
    reuseGlobal,
    reuseEntity,
    reuseSeq,
    oneOff,
    distinctPredicates,
    conflictNew,
    conflictOpen,
    conflictGroups: conflictGroups.size,
    formatSame,
  };
  const reasons = [];
  let status = "insufficient";
  let pass = null;
  if (newFacts > 0) {
    if (metrics.reuseGlobal < METRIC_THRESHOLDS.reuseGlobal) {
      reasons.push(`reuse_global ${(metrics.reuseGlobal * 100).toFixed(1)}% < 30%`);
    }
    if (metrics.conflictNew > METRIC_THRESHOLDS.conflictNew) {
      reasons.push(`conflict_new ${(metrics.conflictNew * 100).toFixed(1)}% > 2%`);
    }
    pass = reasons.length === 0;
    status = pass ? "pass" : "fail";
  } else {
    reasons.push("窗口内没有新事实");
  }
  return {
    meta: { baselineT0: String(baseline.t0 ?? ""), since: String(since), until: String(until) },
    cohort: { since: String(since), until: String(until), newFacts },
    metrics,
    counts,
    thresholds: { ...METRIC_THRESHOLDS },
    verdict: { status, pass, reasons },
  };
}

const pct = (value) => `${(Number(value ?? 0) * 100).toFixed(1)}%`;

/** One-page Markdown for `docs/reports/<date>-predicate-metrics.md`. */
export function renderMetricsMarkdown(report) {
  const metrics = report.metrics ?? {};
  const verdict = report.verdict ?? {};
  const lines = [
    "# 谓词指标报告",
    "",
    `- 窗口：${report.cohort?.since} → ${report.cohort?.until}`,
    `- T0 基线：${report.meta?.baselineT0 || "未记录"}`,
    `- 新事实：${report.cohort?.newFacts} 条`,
    "",
    "## 判定",
    "",
    verdict.status === "pass" ? "**PASS**" : verdict.status === "fail" ? "**FAIL**" : "**数据不足**",
    "",
  ];
  if ((verdict.reasons ?? []).length > 0) {
    for (const reason of verdict.reasons) lines.push(`- ${reason}`);
    lines.push("");
  }
  lines.push("## 指标", "");
  lines.push("| 指标 | 数值 | 目标 |", "| --- | ---: | ---: |");
  lines.push(`| 全局复用 reuse_global | ${pct(metrics.reuseGlobal)} | ≥30% |`);
  lines.push(`| 同主体复用 reuse_entity | ${pct(metrics.reuseEntity)} | 诊断 |`);
  lines.push(`| 窗口内顺序复用 reuse_seq | ${pct(metrics.reuseSeq)} | 诊断 |`);
  lines.push(`| 新谓词 one-off | ${pct(metrics.oneOffNew)} | 诊断（≤70%） |`);
  lines.push(`| 新事实冲突 conflict_new | ${pct(metrics.conflictNew)} | ≤2% |`);
  lines.push(`| 仍待裁决 conflict_open | ${pct(metrics.conflictOpen)} | 诊断 |`);
  lines.push(`| 格式冲突 format_conflict | ${pct(metrics.formatConflict)} | 诊断（≤30%） |`);
  if (metrics.directoryShown !== null) {
    lines.push(`| 目录可见主体 | ${metrics.directoryShown} / ${metrics.directoryActive} | ≥21 |`);
  }
  lines.push("", "## 计数", "");
  lines.push(`- 复用（全局）：${report.counts?.reuseGlobal ?? 0}`);
  lines.push(`- 复用（同主体）：${report.counts?.reuseEntity ?? 0}`);
  lines.push(`- 窗口内不同谓词：${report.counts?.distinctPredicates ?? 0}`);
  lines.push(`- 冲突组：${report.counts?.conflictGroups ?? 0}（格式相同 ${report.counts?.formatSame ?? 0}）`);
  lines.push("");
  return `${lines.join("\n")}\n`;
}
