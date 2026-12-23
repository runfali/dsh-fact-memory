import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { after, test } from "node:test";
import { MemoryStore } from "../src/store.js";
import { createProposal } from "../src/proposals.js";

const scriptPath = fileURLToPath(new URL("../scripts/backfill-proposal-origin.mjs", import.meta.url));
const dirs = [];
const tempDir = () => { const dir = mkdtempSync(join(tmpdir(), "fm-backfill-")); dirs.push(dir); return dir; };
after(() => { for (const dir of dirs) { try { rmSync(dir, { recursive: true, force: true }); } catch { /* temp */ } } });

function runScript(dbPath, outDir, ...flags) {
  const output = execFileSync(process.execPath, [scriptPath, "--db", dbPath, "--out", outDir, ...flags], { encoding: "utf8" });
  return JSON.parse(output);
}

test("proposal origin backfill is dry-run first, backs up, preserves origin/confidence and is idempotent", () => {
  const dir = tempDir();
  const outDir = join(dir, "reports");
  const dbPath = join(dir, "memory.db");
  const store = MemoryStore.open({ dataDir: dir });
  try {
    const assistantFact = store.writeFact({
      entity: { name: "svc", type: "service" }, predicate: "端口", value: "8080", cardinality: "single",
      evidenceLevel: "confirmed_user", evidenceKind: null, confidence: 1, observedAt: "2026-01-01T00:00:00.000Z",
      source: { sourceType: "manual", namespace: "proposal", role: "user", quote: "提案采纳", evidenceHash: "h-assistant" },
    }).fact;
    const userFact = store.writeFact({
      entity: { name: "svc", type: "service" }, predicate: "负责人", value: "发哥", cardinality: "single",
      evidenceLevel: "confirmed_user", evidenceKind: null, confidence: 1, observedAt: "2026-01-02T00:00:00.000Z",
      source: { sourceType: "session", namespace: "session", role: "user", quote: "负责人是发哥", evidenceHash: "h-user" },
    }).fact;
    store.writeFact({
      entity: { name: "legacy", type: "service" }, predicate: "端口", value: "7000", cardinality: "single",
      evidenceLevel: "confirmed_user", evidenceKind: null, confidence: 1,
    });
    for (const [fact, confidence] of [[assistantFact, 0.4], [userFact, 0.55]]) {
      const proposal = createProposal(store, {
        kind: "low_confidence", action: "create", entityName: "svc", predicate: fact.predicate, value: fact.value,
        cardinality: "single", scope: "global", qualifiers: {}, evidence: [{ kind: "model_inference", confidence }],
        evidenceLevel: "unverified", confidence, reason: "测试", baseGeneration: store.meta.generation,
      });
      store.db.prepare("UPDATE proposals SET status = 'applied', decision = 'applied', applied_fact_id = ? WHERE id = ?").run(fact.id, proposal.proposal.id);
    }
  } finally {
    store.close();
  }
  const dry = runScript(dbPath, outDir, "--dry-run");
  assert.equal(dry.mode, "dry-run");
  assert.equal(dry.counts.scannedConfirmedWithoutKind, 3);
  assert.equal(dry.counts.toBackfill, 2);
  assert.equal(dry.counts.skippedNoProposal, 1);
  assert.equal(dry.counts.confidenceAdjusted, 2);
  assert.equal(dry.backup, null);
  const dryJson = readdirSync(outDir).find((name) => name.endsWith("-proposal-origin-dryrun.json"));
  assert.ok(dryJson);
  const applied = runScript(dbPath, outDir, "--apply");
  assert.equal(applied.mode, "apply");
  assert.equal(applied.applied, 2);
  assert.ok(applied.backup && existsSync(applied.backup));
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const rows = new Map(db.prepare("SELECT predicate, evidence_kind, evidence_level, approval, confidence FROM facts").all().map((row) => [row.predicate + ":" + row.confidence, row]));
    const assistant = rows.get("端口:0.4");
    assert.equal(assistant.evidence_kind, "assistant_asserted");
    assert.equal(assistant.evidence_level, "observed");
    assert.equal(assistant.approval, "proposal_accepted");
    const user = rows.get("负责人:0.55");
    assert.equal(user.evidence_kind, "user_stated");
    assert.equal(user.evidence_level, "explicit_user");
    assert.equal(user.approval, "proposal_accepted");
    const untouched = rows.get("端口:1");
    assert.equal(untouched.evidence_kind, null);
    assert.equal(untouched.evidence_level, "confirmed_user");
    const backupDb = new DatabaseSync(applied.backup, { readOnly: true });
    try {
      const before = backupDb.prepare("SELECT COUNT(*) AS n FROM facts WHERE evidence_kind IS NULL AND evidence_level = 'confirmed_user'").get();
      assert.equal(Number(before.n), 3);
    } finally {
      backupDb.close();
    }
  } finally {
    db.close();
  }
  const again = runScript(dbPath, outDir, "--dry-run");
  assert.equal(again.counts.toBackfill, 0);
  assert.equal(again.counts.scannedConfirmedWithoutKind, 1);
  assert.equal(again.counts.skippedNoProposal, 1);
});
