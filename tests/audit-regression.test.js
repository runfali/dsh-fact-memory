import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { MemoryStore } from "../src/store.js";
import { exportFile, previewImport, commitImport } from "../src/jsonl.js";

const dirs = [];
function freshStore() {
  const dir = mkdtempSync(join(tmpdir(), "fm-audit-"));
  dirs.push(dir);
  return { store: MemoryStore.open({ dataDir: dir }), dir };
}
after(() => {
  for (const dir of dirs) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* Windows keeps the WAL briefly; temp dirs are disposable */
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

// ── P0: an uncommitted operation must not replay an empty receipt ─────────

test("P0: beginOperation retries an uncommitted row instead of replaying {}", () => {
  const { store } = freshStore();
  const args = { operationKey: "op-p0", fingerprint: "fp-1", actor: "tool", action: "write", baseGeneration: 0 };
  const first = store.beginOperation(args);
  assert.equal(first.status, "started");
  const again = store.beginOperation(args);
  assert.equal(again.status, "started", "uncommitted row must be resumed, not replayed");
  assert.equal(again.operationId, first.operationId);
  store.close();
});

test("P0: a committed operation still replays its receipt", () => {
  const { store } = freshStore();
  const args = { operationKey: "op-p0b", fingerprint: "fp-1", actor: "tool", action: "write", baseGeneration: 0 };
  const first = store.beginOperation(args);
  store.commitOperation({
    operationId: first.operationId,
    operationKey: args.operationKey,
    fingerprint: args.fingerprint,
    receipt: { ok: true, factId: "f-1" },
  });
  const again = store.beginOperation(args);
  assert.equal(again.status, "replay");
  assert.equal(again.receipt.factId, "f-1");
  store.close();
});

test("P0: commitOperation refuses a wrong fingerprint and a double commit", () => {
  const { store } = freshStore();
  const args = { operationKey: "op-p0c", fingerprint: "fp-1", actor: "tool", action: "write" };
  const first = store.beginOperation(args);
  assert.throws(
    () => store.commitOperation({ operationId: first.operationId, operationKey: args.operationKey, fingerprint: "other", receipt: {} }),
    /fingerprint|already committed/i,
  );
  const committed = store.commitOperation({ operationId: first.operationId, operationKey: args.operationKey, fingerprint: "fp-1", receipt: { ok: true } });
  assert.ok(committed.generation > 0);
  assert.throws(
    () => store.commitOperation({ operationId: first.operationId, operationKey: args.operationKey, fingerprint: "fp-1", receipt: {} }),
    /already committed/i,
  );
  store.close();
});

// ── P2: tx depth must survive a failed COMMIT ─────────────────────────────

test("P2: a failed COMMIT does not poison the transaction depth", () => {
  const { store } = freshStore();
  // Force the COMMIT to fail by dropping the table the transaction touched?
  // Simpler: sabotage exec for COMMIT only, once.
  const originalExec = store.db.exec.bind(store.db);
  let armed = true;
  store.db.exec = (sql) => {
    if (armed && sql === "COMMIT") {
      armed = false;
      throw new Error("simulated commit failure");
    }
    return originalExec(sql);
  };
  assert.throws(() => store.tx(() => {}), /simulated commit failure/);
  store.db.exec = originalExec;
  assert.equal(store.depth, 0, "depth must reset to 0 after a failed COMMIT");
  // And a normal transaction still works afterwards.
  store.tx(() => {
    store.db.prepare("UPDATE store_meta SET generation = generation WHERE id = 1").run();
  });
  assert.equal(store.depth, 0);
  store.close();
});

// ── P2/v5: direct writes must bump the generation ─────────────────────────

test("P2: writeFact bumps the generation once per write", () => {
  const { store } = freshStore();
  const before = store.meta.generation;
  store.writeFact(fact());
  assert.equal(store.meta.generation, before + 1);
  store.close();
});

test("P2: insertEvent and insertIntent bump the generation", () => {
  const { store } = freshStore();
  const g0 = store.meta.generation;
  store.insertEvent({ entity: { name: "svc", type: "service" }, predicate: "部署", value: "v1" });
  assert.ok(store.meta.generation > g0, "event insert bumps");
  const g1 = store.meta.generation;
  store.insertIntent({ entity: { name: "svc", type: "service" }, value: "ship it" });
  assert.ok(store.meta.generation > g1, "intent insert bumps");
  const g2 = store.meta.generation;
  const todo = store.listIntents({ status: "open" })[0];
  store.closeIntent({ id: todo.id, action: "done" });
  assert.ok(store.meta.generation > g2, "intent close bumps");
  store.close();
});

// ── P2/v4: FTS must drop rows that leave the live set ─────────────────────

test("P2: expired facts leave facts_fts", () => {
  const { store } = freshStore();
  const written = store.writeFact(fact({ value: "8080" }));
  const id = written.fact.id;
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM facts_fts WHERE fact_id = ?").get(id).n, 1);
  store.expireFact({ factId: id });
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM facts_fts WHERE fact_id = ?").get(id).n, 0);
  // Restoring brings the FTS row back.
  store.restoreFact({ factId: id });
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM facts_fts WHERE fact_id = ?").get(id).n, 1);
  store.close();
});

test("P2: superseded rows leave facts_fts", () => {
  const { store } = freshStore();
  const first = store.writeFact(fact({ value: "8080" }));
  store.writeFact(fact({ value: "9090" }));
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM facts_fts WHERE fact_id = ?").get(first.fact.id).n, 0);
  store.close();
});

// ── P2/v4: CAS inside the transaction ─────────────────────────────────────

test("P2: expireFact refuses a stale revision even after the row changed", () => {
  const { store } = freshStore();
  const written = store.writeFact(fact());
  const staleRevision = written.fact.recordRevision;
  // Someone edits the fact: revision moves.
  store.updateFact({ factId: written.fact.id, value: "7070" });
  const result = store.expireFact({ factId: written.fact.id, expectedRevision: staleRevision });
  assert.equal(result.status, "stale");
  store.close();
});

// ── P2/v9: scheduled detection uses Date.parse on both paths ──────────────

test("P2: a date-only validFrom is scheduled by instant comparison", () => {
  const { store } = freshStore();
  // writeFact compares against now (at = nowIso()), not observedAt, so the
  // future bound must be relative to today: +30 days, date-only form.
  const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const future = store.writeFact(fact({ value: "1111", validFrom: futureDate }));
  assert.equal(future.fact.status, "scheduled", "future validFrom must schedule");
  assert.equal(future.fact.timePrecision, "day", "date-only validFrom keeps day precision");
  store.close();
});

// ── P2 LIMIT clamps (NaN must never reach LIMIT) ──────────────────────────

test("P2: listEvents keeps limit 0 clamped instead of falling back to 50", () => {
  const { store } = freshStore();
  store.insertEvent({ entity: { name: "svc", type: "service" }, predicate: "部署", value: "a" });
  store.insertEvent({ entity: { name: "svc", type: "service" }, predicate: "部署", value: "b" });
  const rows = store.listEvents({ limit: 0 });
  assert.equal(rows.length, 1, "limit 0 clamps to min 1");
  store.close();
});

// ── P3: entityDetail must not crash on one bad JSON column ────────────────

test("P3: entityDetail tolerates a corrupt aliases column", () => {
  const { store } = freshStore();
  store.writeFact(fact());
  store.db.prepare("UPDATE entities SET aliases = '{broken' WHERE norm_name = 'api'").run();
  const detail = store.entityDetail({ entity: "api" });
  assert.deepEqual(detail.entity.aliases, []);
  assert.ok(detail.facts.length >= 1);
  store.close();
});

// ── P3: backup rotation only matches its own generated names ──────────────

test("P2: backup rotation never deletes a foreign memory-keep file", async () => {
  const { store, dir } = freshStore();
  const keepPath = join(dir, "memory-keep.sqlite3");
  writeFileSync(keepPath, "user data");
  store.writeFact(fact());
  const dest = join(dir, "memory-2026-01-01T00-00-00.sqlite3");
  await store.backup(dest, { keep: 1 });
  assert.equal(existsSync(keepPath), true, "foreign file must survive rotation");
  assert.equal(readFileSync(keepPath, "utf8"), "user data");
  store.close();
});

// ── P3/system: confidence derives from evidence, not a constant 1.0 ───────

test("P3: confidence is not a constant 1.0 for guessed evidence", () => {
  const { store } = freshStore();
  const weak = store.writeFact(fact({ value: "2222", evidenceLevel: "observed", evidenceKind: "assistant_asserted" }));
  assert.notEqual(weak.fact.confidence, 1.0, "a guess must not carry full confidence");
  const strong = store.writeFact(fact({ value: "3333", evidenceLevel: "explicit_user", evidenceKind: "user_stated" }));
  assert.ok(Number(strong.fact.confidence) >= Number(weak.fact.confidence));
  store.close();
});

// ── P2: JSONL export excludes secret facts and uses a unique temp name ────

test("P2: exportFile never writes a secret fact's value", () => {
  const { store, dir } = freshStore();
  store.writeFact(fact({ value: "8080" }));
  // A credential-shaped value is marked secret by writeFact.
  store.writeFact(fact({
    entity: { name: "vault", type: "service" },
    predicate: "token",
    value: "sk-abcdefghijklmnopqrstuvwxyz0123456789",
    cardinality: "single",
    evidenceLevel: "explicit_user",
  }));
  const out = exportFile(store, { dir: join(dir, "exp") });
  const body = readFileSync(out.path, "utf8");
  assert.ok(!body.includes("sk-abcdefghijklmnopqrstuvwxyz0123456789"), "secret value must not be exported");
  assert.ok(out.excludedSecretFacts >= 1, "manifest/count must surface the exclusion");
  const names = readdirSync(join(dir, "exp"));
  assert.ok(!names.some((name) => name.endsWith(".tmp")), "no temp file may be left behind");
  store.close();
});

test("P2: previewImport returns ok:false for a malformed file instead of throwing", () => {
  const { store, dir } = freshStore();
  const bad = join(dir, "bad.jsonl");
  writeFileSync(bad, "not json at all\n", "utf8");
  const preview = previewImport(store, bad);
  assert.equal(preview.ok, false);
  assert.ok(preview.error, "coded error is surfaced, not thrown");
  store.close();
});

test("P2: commitImport with nothing applied does not bump the generation", () => {
  const { store, dir } = freshStore();
  store.writeFact(fact({ value: "8080" }));
  const out = exportFile(store, { dir: join(dir, "exp2") });
  const before = store.meta.generation;
  const preview = previewImport(store, out.path);
  assert.equal(preview.ok, true);
  const result = commitImport(store, { path: out.path, token: preview.token });
  assert.equal(result.applied, 0, "everything is a duplicate");
  assert.equal(store.meta.generation, before, "a no-op import must not bump");
  store.close();
});
