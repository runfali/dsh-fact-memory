import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { MemoryStore } from "../src/store.js";
import { claimKeyOf } from "../src/store.js";
import { createProposal, getProposal } from "../src/proposals.js";

const dirs = [];
function freshStore() {
  const dir = mkdtempSync(join(tmpdir(), "fm-store-"));
  dirs.push(dir);
  return { store: MemoryStore.open({ dataDir: dir }), dir };
}
after(() => {
  for (const dir of dirs) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* Windows may keep the WAL handle briefly; the temp dir is disposable */
    }
  }
});

const fact = (overrides = {}) => ({
  entity: { name: "api", type: "service" },
  predicate: "端口",
  value: "8080",
  cardinality: "single",
  evidenceLevel: "explicit_user",
  observedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

test("creates schema generation 3 and reports its identity", () => {
  const { store } = freshStore();
  const meta = store.meta;
  assert.equal(meta.schemaVersion, 22);
  assert.match(meta.storeId, /[0-9a-f-]{36}/);
  assert.equal(meta.generation, 0);
  assert.equal(store.integrity().ok, true);
  store.close();
});

test("a guess never silently replaces a measured value: it opens a conflict", () => {
  const { store } = freshStore();
  const measured = store.writeFact(fact({ value: "8080", evidenceLevel: "observed", evidenceKind: "tool_observed" }));
  assert.equal(measured.status, "inserted");
  const guessed = store.writeFact(fact({ value: "9090", evidenceLevel: "observed", evidenceKind: "assistant_asserted" }));
  assert.equal(guessed.status, "conflict");
  assert.ok(guessed.conflictGroupId);
  store.close();
});

test("a guess replaces a legacy observed row silently, without a conflict storm", () => {
  const { store } = freshStore();
  // A row written before the kind column existed: level observed, no kind = rank 1.
  store.writeFact(fact({ value: "8080", evidenceLevel: "observed" }));
  const guessed = store.writeFact(fact({ value: "9090", evidenceLevel: "observed", evidenceKind: "assistant_asserted" }));
  assert.equal(guessed.status, "superseded", "same rank is a correction, not a dispute");
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM conflict_groups").get().n, 0);
  store.close();
});

test("a duplicate raises the recorded provenance but never lowers it", () => {
  const { store } = freshStore();
  const first = store.writeFact(fact({ value: "8080", evidenceLevel: "observed", evidenceKind: "assistant_asserted" }));
  const upgraded = store.writeFact(fact({ value: "8080", evidenceLevel: "observed", evidenceKind: "tool_observed" }));
  assert.equal(upgraded.status, "duplicate");
  assert.equal(upgraded.fact.evidenceKind, "tool_observed", "a measurement outranks a guess");
  const weaker = store.writeFact(fact({ value: "8080", evidenceLevel: "observed", evidenceKind: "assistant_asserted" }));
  assert.equal(weaker.status, "duplicate");
  assert.equal(weaker.fact.evidenceKind, "tool_observed", "a later guess cannot erase the measurement");
  assert.equal(first.fact.id, weaker.fact.id);
  store.close();
});

test("a folded log line keeps the stronger provenance of the fold", () => {
  const { store } = freshStore();
  store.writeFact({
    entity: { name: "pipeline" },
    predicate: "回归测试通过",
    value: "回归测试通过 2026-01-01",
    cardinality: "single",
    evidenceLevel: "observed",
    evidenceKind: "assistant_asserted",
  });
  const folded = store.writeFact({
    entity: { name: "pipeline" },
    predicate: "回归测试通过",
    value: "回归测试通过 2026-01-02",
    cardinality: "single",
    evidenceLevel: "observed",
    evidenceKind: "tool_observed",
  });
  assert.equal(folded.status, "folded");
  assert.equal(folded.fact.evidenceKind, "tool_observed");
  store.close();
});

test("a duplicate does not close a conflict group that holds stronger evidence", () => {
  const { store } = freshStore();
  store.writeFact(fact({ value: "8080", evidenceLevel: "explicit_user" }));
  const dispute = store.writeFact(fact({ value: "9090", evidenceLevel: "observed", evidenceKind: "tool_observed" }));
  assert.equal(dispute.status, "conflict");
  // Same value as the user's row, from a tool: the user's own statement is still
  // the strongest thing in the group, so the group must stay open for the user.
  store.writeFact(fact({ value: "8080", evidenceLevel: "observed", evidenceKind: "tool_observed" }));
  const group = store.db.prepare("SELECT status FROM conflict_groups WHERE id = ?").get(dispute.conflictGroupId);
  assert.equal(group?.status, "open");
  const parked = store.db.prepare("SELECT COUNT(*) AS n FROM facts WHERE status = 'conflict'").get().n;
  assert.equal(parked, 2, "both sides of the dispute are still parked");
  store.close();
});

test("a v15 store upgrades to the current schema with the grading columns, approval, gate tables and a snapshot", () => {
  const { store, dir } = freshStore();
  const written = store.writeFact({ ...fact(), evidenceLevel: "observed" });
  // Recreate the shape 0.10.2 left behind: no grading columns, no gate tables.
  store.db.exec("DROP TABLE fact_events");
  store.db.exec("DROP TABLE fact_intents");
  store.db.exec("ALTER TABLE facts DROP COLUMN evidence_kind");
  store.db.exec("ALTER TABLE facts DROP COLUMN evidence_miss");
  store.db.exec("PRAGMA user_version = 15");
  store.db.prepare("UPDATE store_meta SET schema_version = 15").run();
  store.close();

  const reopened = MemoryStore.open({ dataDir: dir });
  assert.equal(reopened.meta.schemaVersion, 22);
  const tables = reopened.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => String(row.name));
  for (const table of ["fact_events", "fact_intents"]) assert.ok(tables.includes(table), table + " is missing");
  // A row written before the upgrade keeps its value and reads as ungraded:
  // null is the honest answer, a made-up kind would not be.
  const migrated = reopened.getFact(written.fact.id);
  assert.equal(migrated.evidenceLevel, "observed");
  assert.equal(migrated.evidenceKind, null);
  assert.equal(migrated.evidenceMiss, "");
  assert.equal(migrated.approval, "");
  // VACUUM INTO ran before the ladder, so a restore point exists.
  assert.equal(readdirSync(join(dir, "backups")).filter((name) => name.endsWith(".sqlite3")).length, 1);
  assert.equal(reopened.integrity().ok, true);
  reopened.close();
});

test("evidence kind and miss survive a write and a read", () => {
  const { store } = freshStore();
  const written = store.writeFact({ ...fact(), evidenceLevel: "observed", evidenceKind: "tool_observed", evidenceMiss: "204.6s" });
  const read = store.getFact(written.fact.id);
  assert.equal(read.evidenceKind, "tool_observed");
  assert.equal(read.evidenceMiss, "204.6s");
  // Each write carries its own grade; the store never inherits the old row's.
  const replaced = store.writeFact({ ...fact(), value: "9090", evidenceKind: "assistant_asserted" });
  assert.equal(replaced.fact.evidenceKind, "assistant_asserted");
  assert.equal(replaced.fact.evidenceMiss, "");
  store.close();
});

test("a parked batch is readable by id and can be marked done", () => {
  const { store } = freshStore();
  const id = store.addPending({ rawText: "记住：api 端口 9911", sourceRefs: [{ sessionId: "s-1" }], reason: "auto_extract_failed: boom" });
  const item = store.pendingItem({ id });
  assert.equal(item.status, "waiting");
  assert.equal(item.raw_text, "记住：api 端口 9911");
  assert.deepEqual(JSON.parse(item.source_refs), [{ sessionId: "s-1" }]);
  // A manual re-read consumes the row without deleting it, so the queue can
  // still explain what happened to that text.
  store.setPendingStatus({ id, status: "resolved" });
  assert.equal(store.pendingItem({ id }).status, "resolved");
  assert.equal(store.pending({ status: "waiting" }).length, 0);
  assert.equal(store.pendingItem({ id: "nope" }), null);
  store.close();
});

test("duplicate write is idempotent and does not create a second row", () => {
  const { store } = freshStore();
  const first = store.writeFact(fact());
  assert.equal(first.status, "inserted");
  const second = store.writeFact(fact({ observedAt: "2026-01-02T00:00:00.000Z" }));
  assert.equal(second.status, "duplicate");
  assert.equal(second.fact.id, first.fact.id);
  assert.equal(store.stats().facts, 1);
  store.close();
});

test("a trusted single-slot write supersedes the old value bi-temporally", () => {
  const { store } = freshStore();
  const first = store.writeFact(fact());
  const next = store.writeFact(fact({ value: "9090", observedAt: "2026-02-01T00:00:00.000Z" }));
  assert.equal(next.status, "superseded");
  assert.equal(next.previous.id, first.fact.id);
  const old = store.getFact(first.fact.id);
  assert.equal(old.status, "superseded");
  assert.equal(old.supersededBy, next.fact.id);
  assert.equal(old.validTo, "2026-02-01T00:00:00.000Z");
  assert.equal(store.stats().active, 1);
  store.close();
});

test("an untrusted contradiction keeps both rows and opens a conflict group", () => {
  const { store } = freshStore();
  const first = store.writeFact(fact());
  const rival = store.writeFact(fact({ value: "7070", evidenceLevel: "observed" }));
  assert.equal(rival.status, "conflict");
  assert.ok(rival.conflictGroupId);
  // C.5.8: no side of a conflict may keep looking authoritative.
  assert.equal(store.getFact(first.fact.id).status, "conflict");
  assert.equal(store.getFact(rival.fact.id).status, "conflict");
  const resolved = store.resolveConflict({ factId: rival.fact.id });
  assert.equal(resolved.status, "ok");
  assert.equal(store.getFact(rival.fact.id).status, "active");
  assert.equal(store.getFact(first.fact.id).status, "superseded");
  store.close();
});

test("a user statement settles the slot and closes the conflict group", () => {
  const { store } = freshStore();
  store.writeFact(fact());
  const rival = store.writeFact(fact({ value: "7070", evidenceLevel: "observed" }));
  assert.equal(rival.status, "conflict");
  // The user now states the guessed value themselves: the slot has an
  // authoritative answer, so the parked rivals must stop shadowing it.
  const settled = store.writeFact(fact({ value: "7070", evidenceLevel: "explicit_user" }));
  assert.equal(settled.status, "inserted");
  assert.equal(store.stats().conflict, 0);
  assert.equal(store.stats().active, 1);
  const group = store.db.prepare("SELECT status FROM conflict_groups WHERE id = ?").get(rival.conflictGroupId);
  assert.equal(group.status, "resolved");
  const rows = store.db.prepare("SELECT status FROM facts ORDER BY created_at").all();
  assert.deepEqual(rows.map((row) => row.status).sort(), ["active", "superseded", "superseded"]);
  store.close();
});

test("settling a conflict matches the predicate without regard to ASCII case", () => {
  const { store } = freshStore();
  const first = store.writeFact(fact({ predicate: "Status", value: "running" }));
  const rival = store.writeFact(fact({ predicate: "status", value: "stopped", evidenceLevel: "observed" }));
  assert.equal(rival.status, "conflict");
  assert.equal(store.getFact(first.fact.id).status, "conflict");
  const settled = store.writeFact(fact({ predicate: "Status", value: "stopped" }));
  assert.equal(settled.status, "inserted");
  assert.equal(store.getFact(rival.fact.id).status, "superseded", "the differently-cased rival is retired too");
  assert.equal(store.stats().conflict, 0);
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM conflict_groups WHERE status = 'open'").get().n, 0);
  store.close();
});

test("forget leaves the row, removes it from the index and writes a tombstone", () => {
  const { store } = freshStore();
  const { fact: saved } = store.writeFact(fact());
  const claim = claimKeyOf({ entityName: "api", predicate: "端口", qualifiers: {}, value: "8080" });
  const result = store.forget({ factId: saved.id, originStoreId: store.meta.storeId });
  assert.equal(result.status, "ok");
  assert.equal(store.getFact(saved.id).status, "forgotten");
  assert.equal(store.isTombstoned({ namespace: "tool", claimKey: claim }), true);
  assert.equal(store.isTombstoned({ namespace: "auto", claimKey: claim }), true);
  const ftsRow = store.db.prepare("SELECT COUNT(*) AS count FROM facts_fts WHERE fact_id = ?").get(saved.id);
  assert.equal(ftsRow.count, 0);
  store.close();
});

test("operation keys replay a receipt instead of writing twice", () => {
  const { store } = freshStore();
  const args = { operationKey: "write:abc", fingerprint: "fp", actor: "tool", action: "memory.write" };
  const begun = store.beginOperation(args);
  assert.equal(begun.status, "started");
  store.commitOperation({ operationId: begun.operationId, operationKey: "write:abc", fingerprint: "fp", receipt: { outcome: "saved" } });
  const again = store.beginOperation(args);
  assert.equal(again.status, "replay");
  assert.deepEqual(again.receipt, { outcome: "saved" });
  const collision = store.beginOperation({ ...args, fingerprint: "other" });
  assert.equal(collision.status, "collision");
  store.close();
});

test("FTS index is rebuildable and named-parameter binding works", () => {
  const { store } = freshStore();
  store.writeFact(fact({ entity: { name: "发哥的服务器", type: "host" }, predicate: "端口", value: "8080" }));
  assert.equal(store.rebuildAllFts(), 1);
  const hit = store.db.prepare("SELECT fact_id FROM facts_fts WHERE facts_fts MATCH ?").all('"端口"');
  assert.equal(hit.length, 1);
  const row = store.db.prepare("SELECT value_text FROM facts WHERE entity_id = :id").get({ id: hit[0].fact_id });
  assert.equal(row, undefined);
  store.close();
});

test("a generation 1 store migrates to the current schema in place, keeping its facts", () => {
  const { store, dir } = freshStore();
  store.writeFact(fact());
  // Simulate a store written by the previous build: generation 1 tables only.
  store.db.exec("DROP TABLE extract_runs");
  store.db.exec("DROP TABLE turn_summaries");
  store.db.exec("DROP TABLE fact_secrets");
  store.db.exec("DROP TABLE calibrations");
  store.db.exec("DROP TABLE fact_vectors");
  store.db.exec("DROP TABLE proposals");
  store.db.exec("PRAGMA user_version = 1");
  store.db.prepare("UPDATE store_meta SET schema_version = 1").run();
  store.close();

  const migrated = MemoryStore.open({ dataDir: dir });
  assert.equal(migrated.meta.schemaVersion, 22);
  assert.equal(migrated.stats().active, 1);
  const tables = migrated.db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('proposals','fact_vectors','calibrations')")
    .all()
    .map((row) => row.name)
    .sort();
  assert.deepEqual(tables, ["calibrations", "fact_vectors", "proposals"]);
  assert.equal(migrated.integrity().ok, true);
  migrated.close();
});

test("session facts carry the entity name the drawer prints", () => {
  const { store } = freshStore();
  const written = store.writeFact(
    fact({
      source: {
        sourceType: "session",
        namespace: "session",
        sessionId: "s-9",
        seq: 5,
        role: "user",
        quote: "订单服务的端口是 8123",
        evidenceHash: "abc",
      },
    }),
  );
  assert.equal(written.status, "inserted");
  assert.ok(written.fact.id);
  const rows = store.sessionFacts({ sessionId: "s-9" });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].entity, "api");
  assert.equal(store.sessionFacts({ sessionId: "s-9", sinceSeq: 9 }).length, 0);
  assert.equal(store.sessionsWithFacts()[0].sessionId, "s-9");
});

test("a turn summary outlives the process that wrote it", () => {
  const { store, dir } = freshStore();
  store.recordTurnSummary({ sessionId: "s-1", seq: 12, fromSeq: 3, saved: 2, proposals: 1, conflicts: 1, status: "ok" });
  assert.equal(store.turnSummary({ sessionId: "s-1", seq: 12 }).saved, 2);
  // Re-recording the same turn replaces it instead of stacking duplicates.
  store.recordTurnSummary({ sessionId: "s-1", seq: 12, fromSeq: 3, saved: 3, proposals: 0 });
  assert.equal(store.turnSummary({ sessionId: "s-1", seq: 12 }).saved, 3);
  assert.equal(store.turnSummary({ sessionId: "s-1", seq: 40 }), null);
  store.close();

  const reopened = MemoryStore.open({ dataDir: dir });
  const summary = reopened.turnSummary({ sessionId: "s-1", seq: 12 });
  assert.equal(summary.saved, 3);
  assert.equal(summary.proposals, 0);
  assert.equal(summary.fromSeq, 3);
  reopened.close();
});

test("the extraction run log survives a restart and keeps only the newest rows", () => {
  const { store, dir } = freshStore();
  for (let index = 0; index < 25; index += 1) {
    store.recordExtractRun({
      sessionId: "s-run",
      sessionTitle: "事实记忆",
      status: "ok",
      fromSeq: index * 10,
      toSeq: index * 10 + 10,
      saved: index,
      chars: 120,
      chunks: 1,
      model: "fake-model",
      durationMs: 400,
      at: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
      keep: 20,
    });
  }
  assert.equal(store.extractRuns({ limit: 50 }).length, 20, "the log is trimmed to its bound");
  const newest = store.extractRuns({ limit: 10 });
  assert.equal(newest.length, 10);
  assert.equal(newest[0].saved, 24, "newest first");
  assert.equal(newest[0].title, "事实记忆");
  assert.equal(newest[0].durationMs, 400);
  assert.equal(newest[0].toSeq, 250);
  assert.equal(store.recordExtractRun({ sessionId: "" }), null, "a row without a session is not a run");
  store.close();

  const reopened = MemoryStore.open({ dataDir: dir });
  const afterRestart = reopened.extractRuns({ limit: 10 });
  assert.equal(afterRestart.length, 10, "a restart does not empty the queue page");
  assert.equal(afterRestart[0].saved, 24);
  // The log is operational, not memory content: clearing the library is exactly
  // when the user wants to watch the next pass run.
  reopened.wipe();
  assert.equal(reopened.extractRuns({ limit: 10 }).length, 10, "a wipe keeps the run history");
  reopened.close();
});

test("wipe clears the vector projection along with the facts", () => {
  const { store } = freshStore();
  const written = store.writeFact(fact());
  store.db
    .prepare("INSERT INTO fact_vectors (fact_id, fingerprint, dim, vector, updated_at) VALUES (?, ?, ?, ?, ?)")
    .run(written.fact.id, "fp", 3, Buffer.from(new Float32Array([1, 2, 3]).buffer), new Date().toISOString());
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM fact_vectors").get().n, 1);
  const result = store.wipe();
  assert.equal(result.cleared.fact_vectors, 1);
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM fact_vectors").get().n, 0, "a stale vector must not survive the wipe");
  store.close();
});

test("search usage keeps aggregate counters and per-fact hits", () => {
  const { store } = freshStore();
  try {
    store.recordSearch({ at: "2026-12-01T10:00:00.000Z", results: 2, latencyMs: 12, paths: { vectorUsed: true, rerankUsed: false }, hitIds: ["f1", "f2"] });
    store.recordSearch({ at: "2026-12-01T11:00:00.000Z", results: 0, latencyMs: 8, degraded: ["vector_timeout"], hitIds: [] });
    store.recordSearch({ at: "2026-12-02T09:00:00.000Z", results: 1, latencyMs: 30, paths: { vectorUsed: false, rerankUsed: true }, hitIds: ["f1", "f1"] });
    const usage = store.searchUsage({ days: 7, at: "2026-12-03T00:00:00.000Z" });
    assert.equal(usage.counters.searches, 3);
    assert.equal(usage.counters.results, 3);
    assert.equal(usage.counters.zero_results, 1);
    assert.equal(usage.counters.degraded, 1);
    assert.equal(usage.counters.vector_used, 1);
    assert.equal(usage.counters.rerank_used, 1);
    assert.equal(usage.counters.latency_ms, 50);
    // One row per fact, not per hit: the count lives in the row.
    assert.equal(usage.facts.length, 2);
    assert.equal(usage.facts[0].fact_id, "f1");
    assert.equal(usage.facts[0].hits, 2);
    // A one-day window keeps only the newer day.
    assert.equal(store.searchUsage({ days: 1, at: "2026-12-03T00:00:00.000Z" }).counters.searches, 1);
    // Privacy by shape: there is nowhere to put a query or a value.
    const columns = store.db.prepare("PRAGMA table_info(search_stats)").all().map((row) => String(row.name));
    assert.deepEqual(columns, ["day", "name", "value"]);
    // The ledger follows forget: no hit count outlives the content it counted.
    const written = store.writeFact(fact());
    store.recordSearch({ hitIds: [written.fact.id] });
    const hitCount = () => store.db.prepare("SELECT COUNT(*) AS n FROM fact_hits WHERE fact_id = ?").get(written.fact.id).n;
    assert.equal(Number(hitCount()), 1);
    store.forget({ factId: written.fact.id, originStoreId: store.meta.storeId });
    assert.equal(Number(hitCount()), 0);
    // A bad window degrades to the documented default instead of throwing.
    assert.equal(store.searchUsage({ days: "nope", at: "nope" }).days, 7);
  } finally {
    store.close();
  }
});

test("search usage counts channel failures separately from notice-only markers", () => {
  const { store } = freshStore();
  try {
    const at = new Date().toISOString();
    store.recordSearch({ at, results: 2, latencyMs: 5, degraded: ["rerank_uncalibrated", "no_vector_match"], paths: { vectorUsed: true, rerankUsed: true } });
    store.recordSearch({ at, results: 0, latencyMs: 6, degraded: ["no_match"] });
    store.recordSearch({ at, results: 0, latencyMs: 7, degraded: ["embedding_failed"] });
    store.recordSearch({ at, results: 0, latencyMs: 8, degraded: ["deadline_before_rerank"] });
    store.recordSearch({ at, results: 0, latencyMs: 9, degraded: ["search_failed"] });
    const usage = store.searchUsage({ days: 7, at });
    assert.equal(usage.counters.searches, 5);
    assert.equal(usage.counters.degraded, 5, "raw degraded counter still records every marker");
    assert.equal(usage.counters.failed, 3, "only real channel/search failures count as failed");
    assert.equal(usage.counters.degraded_rerank_uncalibrated, 1);
    assert.equal(usage.counters.degraded_no_match, 1);
    assert.equal(usage.counters.degraded_embedding_failed, 1);
    assert.equal(usage.counters.degraded_search_failed, 1);
  } finally {
    store.close();
  }
});

test("a run keeps the text it read and what it refused, bounded", () => {
  const { store } = freshStore();
  const run = store.recordExtractRun({
    sessionId: "s-text",
    status: "skipped",
    reason: "no_signal",
    chars: 30,
    inputText: "照一下 别乱记",
    rejected: [
      { reason: "quote_not_in_source", count: 2 },
      { reason: "missing_field", count: 1 },
    ],
  });
  // The list view stays small: it says a detail exists instead of carrying it.
  const listed = store.extractRuns({ limit: 1 })[0];
  assert.equal(listed.hasDetail, true);
  assert.equal(listed.inputText, undefined);
  const detail = store.extractRun({ id: run.id });
  assert.equal(detail.inputText, "照一下 别乱记");
  assert.deepEqual(detail.rejected, [
    { reason: "quote_not_in_source", count: 2 },
    { reason: "missing_field", count: 1 },
  ]);
  assert.equal(detail.inputTruncated, false, "a short text is kept whole");
  assert.equal(store.extractRun({ id: "nope" }), null);
  // Even a hostile caller cannot grow one row into a second copy of the chat.
  const capped = store.recordExtractRun({ sessionId: "s-text-2", chars: 25_000, inputText: "x".repeat(25_000) });
  const cappedDetail = store.extractRun({ id: capped.id });
  assert.equal(cappedDetail.inputText.length, 20_000);
  assert.equal(cappedDetail.inputTruncated, true, "the cap is recorded instead of silently guessed");
  store.close();
});

test("backup rotation keeps only the newest files it created", async () => {
  const { store, dir } = freshStore();
  const backups = join(dir, "backups");
  for (const stamp of ["2026-01-01T00-00-00-000Z", "2026-01-02T00-00-00-000Z", "2026-01-03T00-00-00-000Z"]) {
    await store.backup(join(backups, `memory-${stamp}.sqlite3`), { keep: 2 });
  }
  const { readdirSync } = await import("node:fs");
  const kept = readdirSync(backups).filter((name) => name.endsWith(".sqlite3"));
  assert.equal(kept.length, 2);
  assert.ok(kept.some((name) => name.includes("2026-01-03")));
  assert.equal(kept.some((name) => name.includes("2026-01-01")), false);
});

test("editing a plain fact into a phone number does not make it model-visible", () => {
  const { store } = freshStore();
  const first = store.writeFact(fact({ value: "8080" }));
  const updated = store.updateFact({ factId: first.fact.id, value: "13900002222" });
  assert.equal(updated.status, "ok");
  const row = store.db.prepare("SELECT privacy_class AS privacy, model_use_allowed AS visible FROM facts WHERE id = ?").get(updated.result.fact.id);
  assert.equal(row.privacy, "sensitive");
  assert.equal(row.visible, 0);
});

test("a re-spelling of one subject does not create a second entity", () => {
  const { store } = freshStore();
  const first = store.writeFact(fact({ entity: { name: "DSH Fact Memory", type: "project" }, predicate: "首轮开发状态", value: "首轮开发完成，基础功能已实现（2026-11-13）" }));
  assert.equal(first.status, "inserted");
  store.writeFact(fact({ entity: { name: "dsh-fact-memory插件", type: "project" }, predicate: "开发状态", value: "首轮开发完成，基础功能已实现" }));
  const entities = store.db.prepare("SELECT name, aliases FROM entities").all();
  assert.equal(entities.length, 1);
  assert.ok(JSON.parse(entities[0].aliases).includes("dsh-fact-memory插件"));
});

test("absorbing an entity keeps its name and aliases on the survivor", () => {
  const { store } = freshStore();
  const from = store.ensureEntity({ name: "dsh-m2", type: "project" });
  const into = store.ensureEntity({ name: "asset", type: "project" });
  store.addEntityAlias({ entityId: from.id, alias: "m2-front" });
  const absorbed = store.absorbEntity({ fromId: from.id, intoId: into.id });
  assert.equal(absorbed.status, "ok");
  const aliases = JSON.parse(store.getEntity(into.id).aliases || "[]");
  assert.ok(aliases.includes("dsh-m2"), "the absorbed entity name stays a known spelling");
  assert.ok(aliases.includes("m2-front"), "the absorbed entity's aliases stay known spellings");
});

test("one subject cannot hold the same value under two property words", () => {
  const { store } = freshStore();
  store.writeFact(fact({ entity: { name: "DSH Fact Memory" }, predicate: "首轮开发状态", value: "首轮开发完成" }));
  const again = store.writeFact(fact({ entity: { name: "DSH Fact Memory" }, predicate: "开发状态", value: "首轮开发完成" }));
  assert.equal(again.status, "duplicate");
  assert.equal(again.matchedBy, "same_value");
});

test("two services that share a port are not merged", () => {
  const { store } = freshStore();
  store.writeFact(fact({ entity: { name: "api", type: "service" }, predicate: "端口", value: "7801" }));
  const other = store.writeFact(fact({ entity: { name: "web", type: "service" }, predicate: "端口", value: "7801" }));
  assert.equal(other.status, "inserted");
  assert.equal(store.db.prepare("SELECT COUNT(*) AS count FROM facts WHERE status = 'active'").get().count, 2);
});


test("a restore refuses a slot that a newer value already took", () => {
  const { store } = freshStore();
  const first = store.writeFact(fact({ value: "8080" }));
  assert.equal(store.expireFact({ factId: first.fact.id }).status, "ok");
  const newer = store.writeFact(fact({ value: "9090", observedAt: "2026-02-01T00:00:00.000Z" }));
  const restored = store.restoreFact({ factId: first.fact.id });
  assert.equal(restored.status, "occupied");
  assert.equal(restored.fact.id, newer.fact.id);
  assert.equal(store.getFact(first.fact.id).status, "expired", "the undo must not resurrect a shadow truth");
});

test("listFacts treats LIKE metacharacters literally and clamps a NaN limit", () => {
  const { store } = freshStore();
  store.writeFact(fact({ entity: { name: "50% service" }, predicate: "状态", value: "ok" }));
  store.writeFact(fact({ entity: { name: "500 service" }, predicate: "状态", value: "ok" }));
  store.writeFact(fact({ entity: { name: "a_b service" }, predicate: "状态", value: "ok" }));
  store.writeFact(fact({ entity: { name: "axb service" }, predicate: "状态", value: "ok" }));
  assert.deepEqual(store.listFacts({ query: "50%" }).map((row) => row.entity), ["50% service"]);
  assert.deepEqual(store.listFacts({ query: "a_b" }).map((row) => row.entity), ["a_b service"]);
  for (let index = 0; index < 101; index += 1) {
    store.writeFact(fact({ entity: { name: "bulk" }, predicate: `编号${index}`, value: String(index), cardinality: "multi" }));
  }
  assert.equal(store.listFacts({ query: "bulk", limit: Number.NaN }).length, 100, "NaN must not become LIMIT NULL");
});

test("a reworded statement merges once the corpus is large enough", () => {
  const { store } = freshStore();
  store.writeFact(fact({ entity: { name: "DSH Fact Memory", type: "project" }, predicate: "首轮开发状态", value: "首轮开发完成，基础功能已实现（2026-11-13）" }));
  for (let index = 0; index < 12; index += 1) {
    store.writeFact(fact({ entity: { name: `svc${index}`, type: "service" }, predicate: "端口", value: String(9000 + index) }));
  }
  const again = store.writeFact(fact({ entity: { name: "dsh-fact-memory插件", type: "project" }, predicate: "开发状态", value: "首轮开发完成，基础功能已实现" }));
  assert.equal(again.status, "duplicate");
  assert.equal(again.matchedBy, "candidate");
});

test("a property spelled with different case is still the same single-valued slot", () => {
  const { store } = freshStore();
  const base = { entity: { name: "api", type: "service" }, cardinality: "single", evidenceLevel: "explicit_user" };
  const first = store.writeFact({ ...base, predicate: "Port", value: "8080", observedAt: "2026-01-01T00:00:00.000Z" });
  assert.equal(first.status, "inserted");
  // claim_key already folds case; the slot lookup has to agree, or the same
  // property ends up holding two live values (and the unique index never notices).
  const second = store.writeFact({ ...base, predicate: "port", value: "9090", observedAt: "2026-01-02T00:00:00.000Z" });
  assert.equal(second.status, "superseded", "a case variant replaces instead of adding a row");
  const live = store.db
    .prepare("SELECT COUNT(*) AS n FROM facts WHERE status = 'active' AND cardinality = 'single' AND LOWER(predicate) = 'port'")
    .get();
  assert.equal(Number(live.n), 1, "one live value for the slot");
  const duplicate = store.writeFact({ ...base, predicate: "PORT", value: "9090", observedAt: "2026-01-03T00:00:00.000Z" });
  assert.equal(duplicate.status, "duplicate", "the same value under another spelling is not a new fact");
});

test("model-reported confidence persists separately from provenance strength", () => {
  const { store } = freshStore();
  const base = { ...fact(), evidenceLevel: "observed", evidenceKind: "assistant_asserted" };
  const written = store.writeFact({ ...base, modelConfidence: 0.73 });
  assert.equal(written.fact.modelConfidence, 0.73);
  assert.equal(written.fact.confidence, 0.6, "the legacy source default stays untouched");
  const refreshed = store.writeFact({ ...base, modelConfidence: 0.91 });
  assert.equal(refreshed.status, "duplicate");
  assert.equal(refreshed.fact.modelConfidence, 0.91, "a new finite score refreshes the existing row");
  const kept = store.writeFact({ ...base, modelConfidence: null });
  assert.equal(kept.fact.modelConfidence, 0.91, "a later write without a score keeps the recorded one");
  const upgraded = store.writeFact({ ...base, evidenceLevel: "explicit_user", evidenceKind: "user_stated" });
  assert.equal(upgraded.fact.evidenceKind, "user_stated");
  assert.equal(upgraded.fact.modelConfidence, 0.91, "upgrading provenance does not rewrite the model score");
  assert.equal(store.getFact(written.fact.id).modelConfidence, 0.91);
  store.close();
});

test("superseding a fact leaves the older row and its model score as history", () => {
  const { store } = freshStore();
  const base = { ...fact(), evidenceLevel: "observed", evidenceKind: "assistant_asserted" };
  const older = store.writeFact({ ...base, value: "8080", modelConfidence: 0.91, observedAt: "2026-01-01T00:00:00.000Z" });
  const newer = store.writeFact({ ...base, value: "9090", modelConfidence: 0.42, observedAt: "2026-01-02T00:00:00.000Z" });
  assert.equal(newer.status, "superseded");
  assert.equal(newer.fact.modelConfidence, 0.42);
  const old = store.getFact(older.fact.id);
  assert.equal(old.status, "superseded");
  assert.equal(old.modelConfidence, 0.91);
  store.close();
});

test("model confidence is clamped to its range and non-numeric input is unknown", () => {
  const { store } = freshStore();
  const cases = [[1.7, 1], [-0.3, 0], [0.42, 0.42], ["0.9", null], [NaN, null], [null, null]];
  cases.forEach(([input, expected], index) => {
    const written = store.writeFact(fact({ entity: { name: `range-${index}` }, predicate: "score", value: `value-${index}`, modelConfidence: input }));
    assert.equal(written.fact.modelConfidence, expected, `input ${String(input)}`);
    assert.equal(store.getFact(written.fact.id).modelConfidence, expected);
  });
  store.close();
});

test("a v21 store upgrades to model_confidence columns without inventing scores", () => {
  const { store, dir } = freshStore();
  const written = store.writeFact({ ...fact(), evidenceLevel: "observed", evidenceKind: "assistant_asserted", modelConfidence: 0.77 });
  const created = createProposal(store, { kind: "low_confidence", action: "create", entityName: "api", predicate: "待定", value: "x", modelConfidence: 0.42 });
  store.db.exec("ALTER TABLE facts DROP COLUMN model_confidence");
  store.db.exec("ALTER TABLE proposals DROP COLUMN model_confidence");
  store.db.exec("PRAGMA user_version = 21");
  store.db.prepare("UPDATE store_meta SET schema_version = 21").run();
  store.close();
  const reopened = MemoryStore.open({ dataDir: dir });
  try {
    assert.equal(reopened.meta.schemaVersion, 22);
    const migrated = reopened.getFact(written.fact.id);
    assert.equal(migrated.value, "8080");
    assert.equal(migrated.confidence, 0.6, "the legacy confidence column is untouched");
    assert.equal(migrated.modelConfidence, null);
    const proposal = getProposal(reopened, created.proposal.id);
    assert.equal(proposal.modelConfidence, null);
    assert.equal(proposal.confidence, 0.5);
    assert.ok(reopened.db.prepare("PRAGMA table_info(facts)").all().some((column) => column.name === "model_confidence"));
    assert.equal(reopened.integrity().ok, true);
  } finally {
    reopened.close();
  }
});
