import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyzePredicates,
  classifyPredicate,
  exactSynonymGroups,
  normalizePredicate,
  prefixSynonymGroups,
  renderPredicateMarkdown,
  superEntitySimulation,
} from "../src/report.js";

test("exact synonyms differ only by spacing or case", () => {
  assert.equal(normalizePredicate("Schema 版本"), normalizePredicate("schema版本"));
  const report = analyzePredicates([
    { entity: "api", predicate: "schema 版本" },
    { entity: "api", predicate: "schema版本" },
    { entity: "web", predicate: "端口" },
  ]);
  const exact = report.synonyms.filter((group) => group.kind === "exact");
  assert.equal(exact.length, 1);
  assert.equal(exact[0].members.length, 2);
  assert.equal(exact[0].factCount, 2);
});

test("prefix candidates stay candidates and are not merged", () => {
  const report = analyzePredicates([
    { entity: "dsh-fact-memory", predicate: "版本" },
    { entity: "dsh-fact-memory", predicate: "版本号" },
    { entity: "dsh-fact-memory", predicate: "版本号策略" },
  ]);
  const prefix = report.synonyms.filter((group) => group.kind === "prefix");
  assert.ok(prefix.length >= 1, "expected a prefix candidate");
  assert.equal(prefix[0].confidence, "candidate");
  assert.ok(prefix[0].members.length >= 2);
});

test("formatting groups are pure functions over the same map", () => {
  const groups = new Map([
    ["schema版本", { normalized: "schema版本", representative: "schema 版本", members: new Map([["schema 版本", 1], ["schema版本", 1]]), entities: new Set(["api"]), facts: 2 }],
  ]);
  assert.equal(exactSynonymGroups(groups).length, 1);
  assert.equal(prefixSynonymGroups(groups).length, 0, "an exact group is not also a prefix candidate");
});

test("the summary separates one-off, repeated and cross-entity reuse", () => {
  const report = analyzePredicates([
    { entity: "a", predicate: "端口" },
    { entity: "a", predicate: "端口" },
    { entity: "a", predicate: "版本" },
    { entity: "b", predicate: "版本" },
    { entity: "a", predicate: "一次" },
  ]);
  assert.equal(report.predicates.total, 3);
  assert.equal(report.predicates.oneOff, 1);
  assert.equal(report.predicates.reused, 2);
  assert.equal(report.predicates.crossEntity, 1);
});

test("event, narrative and property names are classified conservatively", () => {
  assert.equal(classifyPredicate("端口").kind, "durable_property");
  assert.equal(classifyPredicate("测试结果").kind, "time_varying");
  assert.equal(classifyPredicate("问题原因").kind, "narrative");
  assert.equal(classifyPredicate("带,逗号").kind, "invalid");
});

test("a super entity reports cross-module reuse without asking to split automatically", () => {
  const simulated = superEntitySimulation(
    new Map([
      ["big\u0000测试模型", 30],
      ["big\u0000端口", 30],
    ]),
  );
  assert.equal(simulated.length, 1);
  assert.equal(simulated[0].entity, "big");
  assert.ok(simulated[0].reuseGain > 0.1);
  assert.equal(simulated[0].recommendation, "另立计划");
});

test("the Markdown report carries names and counts but no values", () => {
  const report = analyzePredicates([
    { entity: "api", predicate: "端口" },
    { entity: "api", predicate: "端口" },
    { entity: "api", predicate: "测试结果" },
  ]);
  report.meta = { at: "2026-11-19T00:00:00.000Z", db: "/tmp/memory.db", dbSha256Before: "a", dbSha256After: "a", entities: 1, live: 3 };
  const markdown = renderPredicateMarkdown(report);
  assert.match(markdown, /谓词体检报告/);
  assert.match(markdown, /端口/);
  assert.doesNotMatch(markdown, /8080/);
});

test("an empty library produces a valid report", () => {
  const report = analyzePredicates([]);
  assert.equal(report.predicates.total, 0);
  assert.equal(report.synonyms.length, 0);
  assert.equal(report.superEntities.length, 0);
  assert.ok(report.recommendations.length >= 1);
});
