import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { MemoryStore } from "../src/store.js";
import { commitImport, exportFile, previewImport } from "../src/jsonl.js";
import { deriveAutoScope, runGateBackfill } from "../index.js";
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

test("absorbing a subject reassigns its events and merges its open errands", () => {
  const { store } = fresh();
  store.insertEvent({ entity: { name: "api-old", type: "service" }, predicate: "改动内容", value: "已合并旧服务" });
  store.insertIntent({ entity: { name: "api-old", type: "service" }, predicate: "待办", value: "旧服务遗留清理" });
  store.insertIntent({ entity: { name: "api", type: "service" }, predicate: "待办", value: "新服务上线" });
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
  // Re-import is idempotent for sinks too: the id already exists.
  const again = previewImport(target.store, out.path);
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
