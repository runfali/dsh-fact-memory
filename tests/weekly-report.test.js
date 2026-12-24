import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { MemoryStore } from "../src/store.js";
import { REPORT_VERSION, RULE_VERSION } from "../src/weekly.js";

const repo = fileURLToPath(new URL("..", import.meta.url));
const script = join(repo, "scripts", "weekly-report.mjs");
const dirs = [];
after(() => {
  for (const dir of dirs) {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows WAL handle */ }
  }
});

function localStamp() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function freshEnv() {
  const dir = mkdtempSync(join(tmpdir(), "fm-weekly-"));
  dirs.push(dir);
  const outDir = join(dir, "reports");
  mkdirSync(outDir, { recursive: true });
  const store = MemoryStore.open({ dataDir: dir });
  return { dir, outDir, store, dbPath: join(dir, "memory.db") };
}

function runReport(dbPath, outDir) {
  const result = spawnSync(process.execPath, [script, "--db", dbPath, "--out", outDir], { cwd: repo, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return JSON.parse(readFileSync(join(outDir, `${localStamp()}-weekly-report.json`), "utf8"));
}

const durable = (predicate, value, extra = {}) => ({
  entity: { name: "svc", type: "service" },
  predicate,
  value,
  cardinality: "multi",
  kind: "durable_fact",
  evidenceKind: "assistant_asserted",
  evidenceLevel: "observed",
  ...extra,
});

test("weekly report counts the whole state predicate family and groups slots like the store", () => {
  const { store, dbPath, outDir } = freshEnv();
  try {
    const wide = ["副本一", "副本二"].map((suffix, index) => store.writeFact(durable(`显存副本${suffix}`, `v${index}`)).fact);
    const en = ["Status", "status"].map((predicate, index) => store.writeFact(durable(`状态副本${index === 0 ? "甲" : "乙"}`, `s${index}`)).fact);
    store.writeFact(durable("端口", "7001"));
    store.writeFact(durable("端口", "7002"));
    // Legacy multi-active state rows, as an old plugin process leaves them.
    for (const row of wide) store.db.prepare("UPDATE facts SET predicate = '显存占用' WHERE id = ?").run(row.id);
    store.db.prepare("UPDATE facts SET predicate = 'Status' WHERE id = ?").run(en[0].id);
    store.db.prepare("UPDATE facts SET predicate = 'status' WHERE id = ?").run(en[1].id);
  } finally { store.close(); }
  const report = runReport(dbPath, outDir);
  assert.equal(report.metrics.multiValueSlots.value, 3);
  assert.equal(report.metrics.stateMultiValueSlots.value, 2, "显存占用 and case-insensitive Status/status are both state slots");
  assert.equal(report.metrics.stateMultiValueSlots.pass, false);
});

test("weekly report uses the previous older report and treats retired calibration as informational", () => {
  const prior = {
    reportVersion: REPORT_VERSION,
    ruleVersion: RULE_VERSION,
    status: "PASS",
    metrics: { activeFacts: { value: 0, pass: null, rule: "informational" } },
  };
  const { store, dbPath, outDir } = freshEnv();
  try {
    store.writeFact(durable("端口", "7001", { cardinality: "single" }));
  } finally { store.close(); }
  writeFileSync(join(outDir, "2000-01-01-weekly-report.json"), JSON.stringify(prior), "utf8");
  const first = runReport(dbPath, outDir);
  assert.equal(first.reportVersion, REPORT_VERSION);
  assert.equal(first.ruleVersion, RULE_VERSION);
  assert.equal(first.detail.previousReport, "2000-01-01-weekly-report.json");
  assert.equal(first.metrics.activeFacts.delta, 1);
  assert.equal(first.metrics.calibrations.value, 0);
  assert.equal(first.metrics.calibrations.pass, null, "calibration is retired by the P1-1 decision, not a failing gate");
  assert.equal(first.status, "PASS");

  // Running again on the same day must not compare today's file against itself.
  const second = runReport(dbPath, outDir);
  assert.equal(second.detail.previousReport, "2000-01-01-weekly-report.json");
  assert.equal(second.metrics.activeFacts.delta, 1);
  assert.equal(second.status, "PASS");
});

test("a damaged history or eval snapshot is skipped instead of failing the whole report", () => {
  const { store, dbPath, outDir } = freshEnv();
  try { store.close(); } catch { /* ignore */ }
  writeFileSync(join(outDir, "2000-01-01-weekly-report.json"), "{broken", "utf8");
  writeFileSync(join(outDir, "2000-01-02-weekly-report.json"), "[]", "utf8");
  writeFileSync(join(outDir, "2000-01-03-weekly-report.json"), JSON.stringify({ metrics: { activeFacts: { value: 7 } } }), "utf8");
  writeFileSync(join(outDir, "2001-01-03-retrieval-eval.json"), "{broken", "utf8");
  writeFileSync(join(outDir, "2001-01-02-retrieval-eval.json"), JSON.stringify({ aggregate: { hitRate: 0.9, mrr: 0.8 } }), "utf8");
  const report = runReport(dbPath, outDir);
  assert.equal(report.detail.previousReport, "2000-01-03-weekly-report.json", "newest non-array readable report wins");
  assert.equal(report.metrics.activeFacts.delta, null, "a legacy report without reportVersion is named but not compared");
  assert.equal(report.metrics.goldenHit5.value, 0.9);
  assert.equal(report.metrics.goldenMrr.value, 0.8);
});

test("weekly report counts only real search failures in searchDegradedRate7d", () => {
  const clean = freshEnv();
  let report;
  try {
    clean.store.recordSearch({ results: 2, latencyMs: 40, degraded: ["rerank_uncalibrated"], paths: { vectorUsed: true, rerankUsed: true } });
    clean.store.recordSearch({ results: 0, latencyMs: 20, degraded: ["no_match", "no_vector_match"] });
  } finally { clean.store.close(); }
  report = runReport(clean.dbPath, clean.outDir);
  assert.equal(report.metrics.searchCalls7d.value, 2);
  assert.equal(report.metrics.searchDegradedRate7d.value, 0);
  assert.equal(report.metrics.searchDegradedRate7d.pass, true, "uncalibrated rerank and zero-hit searches are not channel failures");
  assert.equal(report.status, "PASS");
  assert.equal(report.detail.search.counters.degraded, 2, "raw degraded counter stays for observation");
  assert.equal(report.detail.search.counters.failed, undefined);
  assert.equal(report.detail.search.counters.degraded_rerank_uncalibrated, 1);

  const failing = freshEnv();
  try {
    for (let index = 0; index < 3; index += 1) failing.store.recordSearch({ results: 1, latencyMs: 10, degraded: [] });
    failing.store.recordSearch({ results: 0, latencyMs: 10, degraded: ["embedding_failed"] });
  } finally { failing.store.close(); }
  report = runReport(failing.dbPath, failing.outDir);
  assert.equal(report.metrics.searchCalls7d.value, 4);
  assert.equal(report.metrics.searchDegradedRate7d.value, 0.25);
  assert.equal(report.metrics.searchDegradedRate7d.pass, false, "a real channel failure above 20% fails the gate");
});

test("weekly report separates source metrics from old confidence and only counts accepted proposals", () => {
  const { store, dbPath, outDir } = freshEnv();
  try {
    store.writeFact(durable("端口", "7001", { cardinality: "single" }));
    store.writeFact(durable("负责人", "张三", { cardinality: "single", evidenceKind: "user_stated", evidenceLevel: "explicit_user" }));
    const accepted = store.writeFact(durable("部署方式", "docker", { cardinality: "single" })).fact;
    store.db.prepare("UPDATE facts SET approval = 'proposal_accepted' WHERE id = ?").run(accepted.id);
  } finally { store.close(); }
  const report = runReport(dbPath, outDir);
  assert.equal(report.metrics.activeFacts.value, 3);
  assert.equal(report.metrics.assistantOnlyActive.value, 1, "accepted assistant fact is excluded; user-stated is not assistant-only");
  assert.equal(report.metrics.assistantOnlyActive.pass, null);
  assert.equal(report.metrics.proposalAcceptedActive.value, 1);
  assert.equal(report.metrics.proposalAcceptedActive.pass, null);
  assert.equal(report.metrics.lowConfidenceActive, undefined);
  assert.equal(report.metrics.acceptedInference, undefined);
  assert.equal(report.status, "PASS", "reference metrics never drive the verdict");
});

test("M2 report carries definitions, provenance and independent model self-score coverage", () => {
  const { store, dbPath, outDir } = freshEnv();
  let report;
  try {
    for (const [entity, predicate, score] of [
      ["mc-a", "分数", 0.6],
      ["mc-b", "分数", 0.59],
      ["mc-c", "分数", 0.9],
      ["mc-d", "分数", null],
    ]) store.writeFact({ ...durable(predicate, String(score)), entity: { name: entity, type: "service" }, cardinality: "single", modelConfidence: score });
    store.writeFact(durable("负责人", "张三", { entity: { name: "mc-user", type: "service" }, cardinality: "single", evidenceKind: "user_stated", evidenceLevel: "explicit_user" }));
    store.writeFact(durable("实测值", "17", { entity: { name: "mc-tool", type: "service" }, cardinality: "single", evidenceKind: "tool_observed" }));
    const accepted = store.writeFact(durable("约定", "每天", { entity: { name: "mc-ok", type: "service" }, cardinality: "single", modelConfidence: 0.8 })).fact;
    store.db.prepare("UPDATE facts SET approval = 'proposal_accepted' WHERE id = ?").run(accepted.id);
  } finally { store.close(); }
  report = runReport(dbPath, outDir);
  assert.equal(report.reportVersion, REPORT_VERSION);
  assert.equal(report.ruleVersion, "2026-12-24.3");
  assert.equal(report.status, "PASS");
  assert.equal(report.metrics.modelConfidenceKnown.value, 4, "0.6, 0.59, 0.9 and 0.8 are known; NULL is not");
  assert.equal(report.metrics.modelConfidenceKnown.pass, null);
  assert.equal(report.metrics.modelLowConfidenceActive.value, 1, "0.59 is low; the 0.6 boundary is not");
  assert.equal(report.metrics.modelLowConfidenceActive.pass, null);
  assert.deepEqual(report.provenance.origin, { assistant_asserted: 5, user_stated: 1, tool_observed: 1, none: 0 });
  assert.deepEqual(report.provenance.approval, { proposal_accepted: 1, none: 6 });
  assert.deepEqual(report.provenance.modelConfidence, { known: 4, unknown: 3, lt060: 1, gte060: 3 });
  assert.deepEqual(report.detail.origin, { assistant_asserted: 5, user_stated: 1, tool_observed: 1 }, "detail.origin stays compatible");
  assert.equal(report.detail.governance.pendingWaiting, report.metrics.pendingWaiting.value);
  assert.equal(typeof report.detail.governance.proposals.byStatus, "object");
  assert.equal(typeof report.detail.governance.dedup.byStatus, "object");
  assert.equal(report.detail.governance.extract.runs7d, report.detail.extractRuns);
  assert.equal(report.detail.governance.dreams.hit, report.detail.dreamHeat.hit);
  assert.deepEqual(Object.keys(report.definitions.metrics), Object.keys(report.metrics), "definitions cover every metric in one order");
  for (const [key, def] of Object.entries(report.definitions.metrics)) {
    assert.equal(def.label, key);
    assert.equal(def.rule, report.metrics[key].rule, key + " shares its rule with the definition table");
    assert.ok(["threshold", "reference"].includes(def.kind), key + " has a kind");
    assert.equal(typeof def.unit, "string");
    assert.equal(typeof def.description, "string");
  }
  assert.equal(report.definitions.metrics.stateMultiValueSlots.kind, "threshold");
  assert.equal(report.definitions.metrics.modelConfidenceKnown.kind, "reference");
});

test("M2 delta needs the same report version and metric rule", () => {
  const { store, dbPath, outDir } = freshEnv();
  try { store.writeFact(durable("端口", "7001", { cardinality: "single" })); } finally { store.close(); }
  writeFileSync(join(outDir, "2000-01-01-weekly-report.json"), JSON.stringify({
    reportVersion: REPORT_VERSION,
    ruleVersion: "old-rule",
    status: "PASS",
    metrics: { activeFacts: { value: 0, pass: null, rule: "old rule text" } },
  }), "utf8");
  const report = runReport(dbPath, outDir);
  assert.equal(report.detail.previousReport, "2000-01-01-weekly-report.json");
  assert.equal(report.metrics.activeFacts.value, 1);
  assert.equal(report.metrics.activeFacts.delta, null, "an older rule wording is not silently compared");
});

test("M2 report without the model_confidence column reports zero known without failing", async () => {
  const { store, dbPath, outDir } = freshEnv();
  try { store.writeFact(durable("端口", "7001", { cardinality: "single" })); } finally { store.close(); }
  // Simulate a reader pointed at a v21-era database that has no new column.
  const { DatabaseSync } = await import("node:sqlite");
  const raw = new DatabaseSync(dbPath);
  try { raw.exec("ALTER TABLE facts DROP COLUMN model_confidence"); } finally { raw.close(); }
  const report = runReport(dbPath, outDir);
  assert.equal(report.metrics.modelConfidenceKnown.value, 0);
  assert.equal(report.metrics.modelLowConfidenceActive.value, 0);
  assert.deepEqual(report.provenance.modelConfidence, { known: 0, unknown: 1, lt060: 0, gte060: 0 });
});
