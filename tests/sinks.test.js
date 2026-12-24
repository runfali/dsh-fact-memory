import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { MemoryStore } from "../src/store.js";
import { commitImport, exportFile, previewImport } from "../src/jsonl.js";
import { deriveAutoScope, liftStaleSessionFacts, runGateBackfill } from "../index.js";
import { directoryEntries, search } from "../src/retrieve.js";

const dirs = [];
function fresh() {
  const dir = mkdtempSync(join(tmpdir(), "fm-sinks-"));
  dirs.push(dir);
  return { store: MemoryStore.open({ dataDir: dir }), dir };
}
after(() => {
  for (const dir of dirs) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* Windows may keep the WAL handle briefly */
    }
  }
});

const EVENT = {
  entity: { name: "svc", type: "service" },
  predicate: "改动内容",
  value: "已修复登录超时",
  occurredAt: "2026-03-01T08:00:00.000Z",
  evidenceLevel: "explicit_user",
};
const INTENT = {
  entity: { name: "svc", type: "service" },
  predicate: "待办",
  value: "迁移数据库到新机器",
  dueAt: "2026-12-31",
};

test("an event is append-only and returns a write-shaped receipt", () => {
  const { store } = fresh();
  const saved = store.insertEvent({ ...EVENT, evidenceLevel: "explicit_user" });
  assert.equal(saved.status, "event");
  assert.equal(saved.fact.category, "event");
  assert.equal(saved.fact.status, "active");
  assert.ok(saved.fact.id);
  const rows = store.listEvents({ entity: "svc" });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].value, EVENT.value);
  assert.equal(rows[0].evidenceLevel, "explicit_user");
  assert.equal(store.listEvents({ entity: "svc", query: "登录" }).length, 1);
  assert.equal(store.listEvents({ entity: "svc", query: "部署" }).length, 0);
  assert.equal(store.listEvents({ entity: "svc", scope: "global" }).length, 1);
  assert.equal(store.listEvents({ entity: "svc", scope: "session:x" }).length, 0);
  store.close();
});

test("an explicit event id makes a retried write idempotent", () => {
  const { store } = fresh();
  const first = store.insertEvent({ ...EVENT, id: "op-event-1" });
  assert.equal(first.status, "event");
  assert.equal(first.duplicate, undefined);
  const before = store.meta.generation;
  const replay = store.insertEvent({ ...EVENT, id: "op-event-1", value: "另一个值" });
  assert.equal(replay.status, "event");
  assert.equal(replay.duplicate, true, "the same operation key returns the existing event");
  assert.equal(replay.fact.id, first.fact.id);
  assert.equal(replay.fact.value, EVENT.value, "the stored event is never overwritten");
  assert.equal(store.listEvents({ limit: 10 }).length, 1, "the timeline still has one row");
  assert.equal(store.meta.generation, before, "a replay is not a new write");
  // A fresh event with no explicit key still appends even when the text repeats.
  store.insertEvent({ ...EVENT });
  assert.equal(store.listEvents({ limit: 10 }).length, 2);
  store.close();
});

test("an intent upserts on the open slot and closes once", () => {
  const { store } = fresh();
  const first = store.insertIntent(INTENT);
  const again = store.insertIntent({ ...INTENT, value: "迁移数据库（含备份）" });
  assert.equal(again.fact.id, first.fact.id, "one open errand per subject+predicate");
  const open = store.listIntents({ entity: "svc" });
  assert.equal(open.length, 1);
  assert.equal(open[0].text, "迁移数据库（含备份）");
  const closed = store.closeIntent({ id: open[0].id, action: "done" });
  assert.equal(closed.status, "ok");
  assert.equal(store.listIntents({ entity: "svc" }).length, 0);
  store.close();
});

test("backfill moves pre-gate rows once and leaves attributes alone", () => {
  const { store } = fresh();
  // Simulate a pre-gate database: the migration marks a fresh store done.
  store.db.prepare("UPDATE store_meta SET gate_backfill = 0 WHERE id = 1").run();
  const attribute = store.writeFact({ entity: { name: "api", type: "service" }, predicate: "端口", value: "8080", cardinality: "single" });
  const event = store.writeFact({ entity: { name: "api", type: "service" }, predicate: "改动内容", value: "已修复登录超时", cardinality: "single" });
  const intent = store.writeFact({ entity: { name: "api", type: "service" }, predicate: "待办", value: "迁移数据库", cardinality: "single" });
  const logs = [];
  const first = runGateBackfill(store, { logger: (line) => logs.push(line) });
  assert.equal(first.expectedEvent, 1);
  assert.equal(first.expectedIntent, 1);
  assert.equal(first.movedEvent, 1);
  assert.equal(first.movedIntent, 1);
  assert.ok(logs.some((line) => line.includes("dry-run")));
  assert.equal(store.getFact(event.fact.id).status, "expired");
  assert.equal(store.getFact(intent.fact.id).status, "expired");
  assert.equal(store.getFact(attribute.fact.id).status, "active");
  assert.equal(store.listEvents({ entity: "api" }).length, 1);
  assert.equal(store.listIntents({ entity: "api" }).length, 1);
  // The per-process guard makes a second timer tick a no-op.
  assert.equal(runGateBackfill(store), null);
  store.close();
});


test("the backfill marker survives a restart and keeps later facts active", () => {
  const dir = mkdtempSync(join(tmpdir(), "fm-sinks-"));
  dirs.push(dir);
  let store = MemoryStore.open({ dataDir: dir });
  store.db.prepare("UPDATE store_meta SET gate_backfill = 0 WHERE id = 1").run();
  store.writeFact({ entity: { name: "api", type: "service" }, predicate: "改动内容", value: "已修复旧接口", cardinality: "single" });
  assert.equal(runGateBackfill(store).movedEvent, 1);
  assert.equal(Number(store.db.prepare("SELECT gate_backfill FROM store_meta WHERE id = 1").get().gate_backfill), 1);
  store.close();

  // A fact explicitly stored after the gate existed: its predicate merely
  // contains an event keyword, which must not let a later boot archive it.
  store = MemoryStore.open({ dataDir: dir });
  const kept = store.writeFact({
    entity: { name: "代码审计", type: "project" },
    predicate: "修复范围与循环审计规则",
    value: "代码审计时必须修复所有 P0-P2 问题",
    cardinality: "single",
  });
  store.close();

  store = MemoryStore.open({ dataDir: dir });
  assert.equal(runGateBackfill(store), null, "a new process must not rescan a completed backfill");
  assert.equal(store.getFact(kept.fact.id).status, "active");
  assert.equal(store.listEvents({ entity: "代码审计" }).length, 0);
  store.close();
});

test("upgrading a store that already moved rows does not sweep again", () => {
  const { store, dir } = fresh();
  store.insertEvent({
    entity: { name: "api", type: "service" },
    predicate: "改动内容",
    value: "已修复登录超时",
    source: { kind: "backfill", factId: "old", gate: "m21c" },
  });
  const kept = store.writeFact({
    entity: { name: "代码审计", type: "project" },
    predicate: "修复范围与循环审计规则",
    value: "代码审计时必须修复所有 P0-P2 问题",
    cardinality: "single",
  });
  store.close();
  // Rebuild the pre-v21 shape: no marker column, schema 20, one prior move.
  const raw = new DatabaseSync(join(dir, "memory.db"));
  raw.exec("ALTER TABLE store_meta DROP COLUMN gate_backfill");
  raw.exec("UPDATE store_meta SET schema_version = 20");
  raw.exec("PRAGMA user_version = 20");
  raw.close();
  const upgraded = MemoryStore.open({ dataDir: dir });
  assert.equal(upgraded.meta.schemaVersion, 22);
  assert.equal(Number(upgraded.db.prepare("SELECT gate_backfill FROM store_meta WHERE id = 1").get().gate_backfill), 1);
  assert.equal(runGateBackfill(upgraded), null);
  assert.equal(upgraded.getFact(kept.fact.id).status, "active");
  upgraded.close();
});
test("forgetting a subject clears timeline rows even when no facts are left", () => {
  const { store } = fresh();
  store.insertEvent(EVENT);
  store.insertIntent(INTENT);
  const entityId = store.entityIdOf("svc");
  const gone = store.forget({ entityId, reasonCode: "user_request" });
  assert.equal(gone.status, "ok");
  assert.ok(gone.sinksCleared >= 2);
  assert.equal(store.listEvents({ entity: "svc" }).length, 0);
  assert.equal(store.listIntents({ entity: "svc", status: "open" }).length, 0);
  store.close();
});

test("forgetting a subject also forgets its superseded history and hit ledger", async () => {
  const { store } = fresh();
  const entity = { name: "svc", type: "service" };
  const old = store.writeFact({ entity, predicate: "版本", value: "1.0-secret", scope: "global", evidenceKind: "user_stated", evidenceLevel: "explicit_user" });
  const current = store.writeFact({ entity, predicate: "版本", value: "2.0", scope: "global", evidenceKind: "user_stated", evidenceLevel: "explicit_user" });
  assert.equal(store.getFact(old.fact.id).status, "superseded");
  store.recordSearch({ results: 2, latencyMs: 3, degraded: [], paths: {}, hitIds: [old.fact.id, current.fact.id] });
  const gone = store.forget({ entityId: store.entityIdOf("svc"), scope: "global", reasonCode: "user_request", originStoreId: store.meta.storeId });
  assert.equal(gone.status, "ok");
  assert.deepEqual([...gone.factIds].sort(), [old.fact.id, current.fact.id].sort());
  assert.equal(store.getFact(old.fact.id).status, "forgotten", "superseded history must not survive an entity forget");
  assert.equal(store.getFact(current.fact.id).status, "forgotten");
  const hit = store.db.prepare("SELECT COUNT(*) AS n FROM fact_hits WHERE fact_id IN (?, ?)").get(old.fact.id, current.fact.id);
  assert.equal(Number(hit.n), 0, "usage counters for the erased history go too");
  const res = await search(store, { query: "1.0-secret", includeHistory: true, limit: 10 });
  assert.equal(res.items.length, 0, "history search must not resurrect a forgotten value");
  store.close();
});

test("absorbing a subject reassigns its events and merges its open errands", () => {
  const { store } = fresh();
  store.insertEvent({ entity: { name: "api-old", type: "service" }, predicate: "改动内容", value: "已合并旧服务" });
  store.insertIntent({ entity: { name: "api-old", type: "service" }, predicate: "待办", value: "旧服务遗留清理" });
  store.insertIntent({ entity: { name: "api", type: "service" }, predicate: "待办", value: "新服务上线" });
  const done = store.insertIntent({ entity: { name: "api-old", type: "service" }, predicate: "已办", value: "旧服务已下线" });
  store.closeIntent({ id: done.fact.id, action: "done" });
  const intoId = store.entityIdOf("api");
  const fromId = store.entityIdOf("api-old");
  const merged = store.absorbEntity({ fromId, intoId });
  assert.ok(!["refused", "not_found"].includes(merged.status));
  const events = store.listEvents({ entity: "api" });
  assert.equal(events.length, 1);
  assert.equal(events[0].value, "已合并旧服务");
  const open = store.listIntents({ entity: "api" });
  assert.equal(open.length, 1, "the two errands collapse into one open slot");
  assert.match(open[0].text, /旧服务遗留清理/);
  assert.match(open[0].text, /新服务上线/);
  const history = store.listIntents({ entity: "api", status: "all" });
  const closed = history.find((row) => row.status === "done");
  assert.ok(closed, "a finished errand follows its subject instead of staying on the merged one");
  assert.equal(store.listIntents({ entity: "api-old", status: "all" }).length, 0);
  store.close();
});

test("automatic scope is session-local until the subject crosses sessions", () => {
  const { store } = fresh();
  assert.equal(deriveAutoScope(store, "orders", "s1"), "session:s1");
  const first = store.writeFact({ entity: { name: "orders", type: "project" }, predicate: "端口", value: "8123", cardinality: "single", scope: "session:s1" });
  assert.equal(first.status, "inserted");
  assert.equal(deriveAutoScope(store, "orders", "s1"), "session:s1", "same session stays local");
  assert.equal(deriveAutoScope(store, "orders", "s2"), "global", "another session upgrades the subject");
  store.writeFact({ entity: { name: "orders", type: "project" }, predicate: "环境", value: "staging", cardinality: "single", scope: "global" });
  assert.equal(deriveAutoScope(store, "orders", "s1"), "global");
  store.close();
});

test("a session fact is visible only to its own session, never to a background caller", async () => {
  const { store } = fresh();
  const entity = { name: "orders", type: "project" };
  store.writeFact({ entity, predicate: "端口", value: "8123", cardinality: "single", scope: "session:s1" });
  store.writeFact({ entity, predicate: "端口", value: "9000", cardinality: "single", scope: "global" });
  const own = await search(store, { query: "端口", sessionId: "s1", limit: 5 });
  assert.equal(own.items.length, 2);
  const other = await search(store, { query: "端口", sessionId: "s2", limit: 5 });
  assert.deepEqual(other.items.map((fact) => fact.value), ["9000"]);
  const none = await search(store, { query: "端口", limit: 5 });
  assert.deepEqual(none.items.map((fact) => fact.value), ["9000"]);
  assert.equal(directoryEntries(store).length, 1, "the directory is a no-session surface: global only");
  assert.equal(directoryEntries(store, { sessionId: "s1" }).length, 1);
  store.close();
});
test("export and import carry events and intents as their own kinds", () => {
  const source = fresh();
  source.store.writeFact({ entity: { name: "api", type: "service" }, predicate: "端口", value: "8080", cardinality: "single" });
  source.store.insertEvent(EVENT);
  source.store.insertIntent(INTENT);
  const out = exportFile(source.store, {});
  assert.equal(out.count, 3);
  const lines = readFileSync(out.path, "utf8").trimEnd().split("\n");
  const kinds = lines.slice(1).map((line) => JSON.parse(line).kind).sort();
  assert.deepEqual(kinds, ["event", "fact", "intent"]);
  const target = fresh();
  const preview = previewImport(target.store, out.path);
  assert.equal(preview.ok, true);
  assert.equal(preview.counts.new, 3);
  assert.equal(preview.counts.invalid, 0);
  const committed = commitImport(target.store, { path: out.path, token: preview.token });
  assert.equal(committed.applied, 3);
  assert.equal(target.store.stats().facts, 1);
  const importedEvent = target.store.listEvents({ entity: "svc" })[0];
  assert.equal(importedEvent.occurredAt, EVENT.occurredAt, "the event keeps when it happened");
  assert.equal(importedEvent.evidenceLevel, "explicit_user", "the event keeps its evidence level");
  const importedIntent = target.store.listIntents({ entity: "svc" })[0];
  assert.equal(importedIntent.dueAt, INTENT.dueAt, "the errand keeps its due date");
  // Re-import is idempotent for sinks too: the id already exists, and preview
  // must count it as a duplicate rather than promise a write commit will skip.
  const again = previewImport(target.store, out.path);
  assert.equal(again.counts.duplicate, 3, "fact, event and intent all already exist");
  assert.equal(again.counts.new, 0);
  commitImport(target.store, { path: out.path, token: again.token });
  assert.equal(target.store.listEvents({ entity: "svc" }).length, 1);
  assert.equal(target.store.listIntents({ entity: "svc" }).length, 1);
  source.store.close();
  target.store.close();
});

test("a <=15 manifest skips sink records instead of rejecting the file", () => {
  const source = fresh();
  source.store.writeFact({ entity: { name: "api", type: "service" }, predicate: "端口", value: "8080", cardinality: "single" });
  source.store.insertEvent(EVENT);
  source.store.insertIntent(INTENT);
  const out = exportFile(source.store, {});
  const lines = readFileSync(out.path, "utf8").trimEnd().split("\n");
  const manifest = JSON.parse(lines[0]);
  const oldPath = join(source.dir, "facts-old.jsonl");
  writeFileSync(oldPath, [JSON.stringify({ ...manifest, schema_version: 15 }), ...lines.slice(1)].join("\n") + "\n", "utf8");
  const target = fresh();
  const preview = previewImport(target.store, oldPath);
  assert.equal(preview.ok, true);
  assert.equal(preview.counts.skipped, 2);
  assert.equal(preview.counts.new, 1);
  commitImport(target.store, { path: oldPath, token: preview.token });
  assert.equal(target.store.stats().facts, 1);
  assert.equal(target.store.listEvents({}).length, 0);
  assert.equal(target.store.listIntents({ status: "all" }).length, 0);
  source.store.close();
  target.store.close();
});

test("moving every rival out of a conflict group resolves the group", () => {
  const { store } = fresh();
  store.db.prepare("UPDATE store_meta SET gate_backfill = 0 WHERE id = 1").run();
  store.writeFact({ entity: { name: "api", type: "service" }, predicate: "改动内容", value: "已修复登录超时", cardinality: "single", evidenceLevel: "explicit_user" });
  const rival = store.writeFact({ entity: { name: "api", type: "service" }, predicate: "改动内容", value: "已修复支付超时", cardinality: "single", evidenceLevel: "observed" });
  assert.equal(rival.status, "conflict");
  const groupId = store.getFact(rival.fact.id).conflictGroupId;
  const result = runGateBackfill(store);
  assert.equal(result.movedEvent, 2);
  const group = store.db.prepare("SELECT status FROM conflict_groups WHERE id = ?").get(groupId);
  assert.equal(group.status, "resolved", "no open conflict group may be left without a parked row");
  store.close();
});

test("a sensitive fact is never moved into a sink", () => {
  const { store } = fresh();
  store.db.prepare("UPDATE store_meta SET gate_backfill = 0 WHERE id = 1").run();
  const privateFact = store.writeFact({
    entity: { name: "github", type: "service" },
    predicate: "提交身份",
    value: "runfali@outlook.com",
    cardinality: "single",
    privacyClass: "sensitive",
    modelUseAllowed: false,
  });
  const logs = [];
  const result = runGateBackfill(store, { logger: (line) => logs.push(line) });
  assert.equal(result.expectedEvent, 0, "the dry-run does not even plan to move it");
  assert.equal(result.movedEvent, 0);
  assert.equal(store.getFact(privateFact.fact.id).status, "active");
  assert.equal(store.listEvents({ entity: "github" }).length, 0);
  // The store-level guard holds even if a caller bypasses the backfill filter.
  const direct = store.moveFactToSink({ factId: privateFact.fact.id, sink: "event" });
  assert.equal(direct.status, "skipped");
  assert.equal(direct.reason, "private");
  store.close();
});

test("a subject that crosses sessions lifts the earlier session's rows", () => {
  const { store } = fresh();
  const entity = { name: "orders", type: "project" };
  store.writeFact({ entity, predicate: "端口", value: "8123", cardinality: "single", scope: "session:s1" });
  const entityId = store.entityIdOf("orders");
  const scopeOf = (predicate) =>
    store.db.prepare("SELECT scope FROM facts WHERE entity_id = ? AND predicate = ?").get(entityId, predicate)?.scope;
  assert.equal(scopeOf("端口"), "session:s1");

  // The session that owns the rows keeps them: lifting is for earlier sessions.
  assert.equal(liftStaleSessionFacts(store, "orders", "s1"), 0);
  assert.equal(scopeOf("端口"), "session:s1");

  // A second session writing the subject makes it long-term.
  assert.equal(liftStaleSessionFacts(store, "orders", "s2"), 1);
  assert.equal(scopeOf("端口"), "global");
  store.close();
});

test("lifting skips a slot a global row already owns", () => {
  const { store } = fresh();
  const entity = { name: "api", type: "service" };
  store.writeFact({ entity, predicate: "端口", value: "8123", cardinality: "single", scope: "session:s1" });
  store.writeFact({ entity, predicate: "端口", value: "9000", cardinality: "single", scope: "global" });
  assert.equal(liftStaleSessionFacts(store, "api", "s2"), 0, "the global single slot must not be duplicated");
  const scopes = store.db
    .prepare("SELECT scope FROM facts WHERE entity_id = ? AND predicate = '端口' ORDER BY scope")
    .all(store.entityIdOf("api"))
    .map((row) => row.scope);
  assert.deepEqual(scopes, ["global", "session:s1"]);
  store.close();
});
test("a scheduled row lifts even into a slot a global row owns", () => {
  // Scheduled rows sit outside the partial unique index (status='active' only),
  // so the lift may move one next to an active global row; advanceTime will
  // adjudicate the overlap when the scheduled row matures (AUDIT §9 P3-R8).
  const { store } = fresh();
  const entity = { name: "gpu", type: "service" };
  store.writeFact({ entity, predicate: "驱动版本", value: "566.14", cardinality: "single", scope: "session:s1" });
  const factId = store.db
    .prepare("SELECT id FROM facts WHERE entity_id = ? AND predicate = '驱动版本'")
    .get(store.entityIdOf("gpu"))?.id;
  store.db.prepare("UPDATE facts SET status = 'scheduled', valid_from = ? WHERE id = ?")
    .run("2030-01-01T00:00:00.000Z", factId);
  store.writeFact({ entity, predicate: "驱动版本", value: "580.00", cardinality: "single", scope: "global" });
  assert.equal(liftStaleSessionFacts(store, "gpu", "s2"), 1, "the scheduled row lifts");
  const scopes = store.db
    .prepare("SELECT scope, status FROM facts WHERE entity_id = ? AND predicate = '驱动版本' ORDER BY scope")
    .all(store.entityIdOf("gpu"));
  assert.deepEqual(
    scopes.map((row) => `${row.scope}:${row.status}`),
    ["global:active", "global:scheduled"],
  );
  store.close();
});
