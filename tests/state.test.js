import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { MemoryStore } from "../src/store.js";
import { chooseStateKeeper, isStatePredicate, planStateCleanup } from "../src/state.js";

const dirs = [];
function freshStore() {
  const dir = mkdtempSync(join(tmpdir(), "fm-state-"));
  dirs.push(dir);
  return MemoryStore.open({ dataDir: dir });
}
after(() => {
  for (const dir of dirs) {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows WAL handle */ }
  }
});

const fact = (overrides = {}) => ({
  entity: { name: "svc", type: "service" },
  predicate: "版本号",
  value: "1.0.0",
  cardinality: "unknown",
  evidenceLevel: "observed",
  evidenceKind: "assistant_asserted",
  observedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

test("the state predicate family is small and does not swallow durable properties", () => {
  for (const name of ["运行状态", "部署状态", "测试结果", "版本号", "版本", "显存占用", "全链路耗时", "deploy status", "test result"]) {
    assert.equal(isStatePredicate(name), true, name);
  }
  for (const name of ["端口", "配置路径", "修改内容", "退款政策", "兼容机制"]) {
    assert.equal(isStatePredicate(name), false, name);
  }
});

test("cleanup planning keeps the newest snapshot and skips durable slots", () => {
  const rows = [
    { id: "old", entity_id: "e1", entity_name: "svc", predicate: "版本号", scope: "global", qualifiers_key: "{}", value_text: "0.9.0", evidence_kind: "user_stated", evidence_level: "observed", observed_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z", rowid: 1 },
    { id: "new", entity_id: "e1", entity_name: "svc", predicate: "版本号", scope: "global", qualifiers_key: "{}", value_text: "1.0.0", evidence_kind: "assistant_asserted", evidence_level: "observed", observed_at: "2026-02-01T00:00:00.000Z", updated_at: "2026-02-01T00:00:00.000Z", rowid: 2 },
    { id: "port-a", entity_id: "e1", entity_name: "svc", predicate: "端口", scope: "global", qualifiers_key: "{}", value_text: "7001", evidence_kind: "assistant_asserted", evidence_level: "observed", observed_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z", rowid: 3 },
    { id: "port-b", entity_id: "e1", entity_name: "svc", predicate: "端口", scope: "global", qualifiers_key: "{}", value_text: "7002", evidence_kind: "assistant_asserted", evidence_level: "observed", observed_at: "2026-02-01T00:00:00.000Z", updated_at: "2026-02-01T00:00:00.000Z", rowid: 4 },
  ];
  const plan = planStateCleanup(rows);
  assert.equal(plan.length, 1);
  assert.equal(plan[0].keep.id, "new", "current state is the latest observation");
  assert.deepEqual(plan[0].drop.map((row) => row.id), ["old"]);
  assert.equal(chooseStateKeeper(rows.slice(0, 1)).id, "old");
});

test("writing a state predicate forces one single-valued active row and keeps history", () => {
  const store = freshStore();
  try {
    const first = store.writeFact(fact({ value: "0.9.0", cardinality: "unknown", observedAt: "2026-01-01T00:00:00.000Z" }));
    assert.equal(first.fact.cardinality, "single");
    const second = store.writeFact(fact({ value: "1.0.0", cardinality: "multi", observedAt: "2026-02-01T00:00:00.000Z" }));
    assert.equal(second.status, "superseded");
    assert.equal(second.fact.cardinality, "single");
    const active = store.db.prepare("SELECT id, value_text, cardinality FROM facts WHERE status = 'active'").all();
    assert.equal(active.length, 1);
    assert.equal(active[0].value_text, "1.0.0");
    assert.equal(active[0].cardinality, "single");
    const old = store.getFact(first.fact.id);
    assert.equal(old.status, "superseded");
    assert.equal(old.supersededBy, second.fact.id);
    assert.ok(old.validTo);
    const history = store.factHistory({ factId: second.fact.id });
    assert.deepEqual(history.rows.map((row) => row.status), ["active", "superseded"]);
  } finally { store.close(); }
});

test("a legacy unknown-cardinality state row collapses on the next write", () => {
  const store = freshStore();
  try {
    const first = store.writeFact(fact({ value: "v1", predicate: "自定义快照", observedAt: "2026-01-01T00:00:00.000Z" }));
    store.db.prepare("UPDATE facts SET cardinality = 'unknown' WHERE id = ?").run(first.fact.id);
    const second = store.writeFact(fact({ value: "v2", kind: "state", predicate: "自定义快照", observedAt: "2026-02-01T00:00:00.000Z" }));
    const rows = store.db.prepare("SELECT id, value_text, status, cardinality, superseded_by FROM facts ORDER BY observed_at").all();
    assert.equal(rows.length, 2);
    assert.equal(rows[0].status, "superseded");
    assert.equal(rows[0].superseded_by, second.fact.id);
    assert.equal(rows[1].status, "active");
    assert.equal(rows[1].value_text, "v2");
    assert.equal(rows[1].cardinality, "single");
  } finally { store.close(); }
});
