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
