import assert from "node:assert/strict";
import { test } from "node:test";
import { computeMetrics, createSnapshot, renderMetricsMarkdown } from "../src/metrics.js";

const T0 = "2026-11-19T00:00:00.000Z";
const T14 = "2026-12-03T00:00:00.000Z";

function fact(overrides = {}) {
  return {
    id: "f1",
    entity_name: "api",
    entity_norm: "api",
    predicate: "端口",
    status: "active",
    created_at: "2026-11-20T00:00:00.000Z",
    conflict_group_id: null,
    norm_text: "api\u0000端口\u00007801",
    ...overrides,
  };
}

test("a snapshot keys predicates by folded entity name and skips conflicts", () => {
  const snapshot = createSnapshot(
    [
      fact({ entity_name: "API", entity_norm: "api", predicate: "端口" }),
      fact({ id: "f2", entity_name: "API", entity_norm: "api", predicate: "端口" }),
      fact({ id: "f3", entity_name: "API", entity_norm: "api", predicate: "版本" }),
      fact({ id: "f4", status: "conflict", predicate: "冲突项" }),
    ],
    { t0: T0, dbSha256: "abc", dbBytes: 10 },
  );
  assert.deepEqual(snapshot.global.sort(), ["版本", "端口"].sort());
  assert.deepEqual(snapshot.entities.api.predicates, ["版本", "端口"]);
});

test("29% reuse fails and 30% passes", () => {
  const baseline = createSnapshot([fact({ predicate: "端口" })], { t0: T0 });
  const make = (reused) => {
    const rows = [];
    for (let index = 0; index < 100; index += 1) {
      rows.push(
        fact({
          id: `n${index}`,
          predicate: index < reused ? "端口" : `一次性属性${index}`,
        }),
      );
    }
    return rows;
  };
  const below = computeMetrics({ rows: make(29), baseline, since: T0, until: T14 });
  assert.equal(below.verdict.status, "fail");
  assert.equal(below.metrics.reuseGlobal, 0.29);
  const at = computeMetrics({ rows: make(30), baseline, since: T0, until: T14 });
  assert.equal(at.verdict.status, "pass");
  assert.equal(at.metrics.reuseGlobal, 0.3);
});

test("2% conflict passes and 3% fails", () => {
  const baseline = createSnapshot([fact({ predicate: "端口" })], { t0: T0 });
  const make = (conflicts) =>
    Array.from({ length: 100 }, (_, index) =>
      fact({
        id: `c${index}`,
        predicate: index < 50 ? "端口" : `属性${index}`,
        conflict_group_id: index < conflicts ? `g${index}` : null,
      }),
    );
  assert.equal(computeMetrics({ rows: make(2), baseline, since: T0, until: T14 }).verdict.status, "pass");
  assert.equal(computeMetrics({ rows: make(3), baseline, since: T0, until: T14 }).verdict.status, "fail");
});

test("a window that starts before T0 is refused instead of counting old facts", () => {
  const baseline = createSnapshot([fact()], { t0: T0 });
  assert.throws(
    () => computeMetrics({ rows: [], baseline, since: "2026-11-18T00:00:00.000Z", until: T14 }),
    /since must be at or after the baseline t0/,
  );
});

test("an empty window is insufficient, not a pass", () => {
  const baseline = createSnapshot([fact()], { t0: T0 });
  const report = computeMetrics({ rows: [fact({ created_at: "2026-11-18T00:00:00.000Z" })], baseline, since: T0, until: T14 });
  assert.equal(report.verdict.status, "insufficient");
  assert.equal(report.verdict.pass, null);
});

test("reuse is counted against the T0 snapshot, not earlier rows in the window", () => {
  const baseline = createSnapshot([], { t0: T0 });
  const rows = [
    fact({ id: "a", predicate: "新属性", created_at: "2026-11-20T00:00:00.000Z" }),
    fact({ id: "b", predicate: "新属性", created_at: "2026-11-21T00:00:00.000Z" }),
  ];
  const report = computeMetrics({ rows, baseline, since: T0, until: T14 });
  assert.equal(report.metrics.reuseGlobal, 0, "the second use is sequential reuse, not baseline reuse");
  assert.equal(report.metrics.reuseSeq, 0.5);
});

test("the Markdown report renders PASS and the metrics", () => {
  const baseline = createSnapshot([fact({ predicate: "端口" })], { t0: T0 });
  const report = computeMetrics({
    rows: [fact({ id: "a", predicate: "端口" }), fact({ id: "b", predicate: "端口" })],
    baseline,
    since: T0,
    until: T14,
  });
  const markdown = renderMetricsMarkdown(report);
  assert.match(markdown, /PASS/);
  assert.match(markdown, /reuse_global/);
  assert.match(markdown, /100.0%/);
});
