import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDirectory, dreamCue, dreamCueText, reminderText, REMINDER_WITH_FACTS, REMINDER_DREAM_HINT } from "../src/inject.js";
import { formatDirectoryEntry, formatFact, renderHits } from "../src/retrieve.js";
import { budgetChars, clampCodepoints } from "../src/util.js";

const fact = {
  id: "abcdef123456", entity: "api", predicate: "port", value: "8080",
  status: "scheduled", privacyClass: "sensitive", evidenceKind: "user_stated",
  observedAt: "2026-12-01T00:00:00.000Z", foldedCount: 1,
};
const group = { entity: "api", entityId: "12345678", scope: "global", predicates: ["port"], facts: 2, conflicts: 1, scheduled: 1 };

test("English fact receipts translate metadata and keep source values verbatim", () => {
  const value = "中文值 😀";
  const rendered = renderHits([{ ...fact, value }], { lang: "en" });
  assert.ok(rendered.includes(value));
  assert.ok(rendered.includes("[user stated]"));
  assert.match(rendered, /2 occurrences/);
  assert.match(rendered, /not yet effective/);
  assert.match(rendered, /sensitive/);
  assert.doesNotMatch(rendered.replace(value, ""), /[㐀-鿿]/u);
  for (const [evidenceKind, evidenceLevel, expected] of [
    ["tool_observed", null, "[tool observed]"], ["assistant_asserted", null, "[assistant stated]"],
    [null, "confirmed_user", "[user stated]"], [null, "unverified", "[inferred]"],
  ]) assert.ok(formatFact({ ...fact, evidenceKind, evidenceLevel }, { lang: "en" }).includes(expected));
  assert.ok(formatFact({ ...fact, evidenceKind: "assistant_asserted", approval: "proposal_accepted" }, { lang: "en" }).includes("[assistant stated·accepted]"));
  assert.match(formatFact({ ...fact, status: "conflict" }, { lang: "en" }), /unresolved conflict/);
  const omitted = renderHits([fact, { ...fact, id: "second" }], { lang: "en", maxChars: 170 });
  assert.match(omitted, /more fact/);
  assert.doesNotMatch(omitted, /[㐀-鿿]/u);
});

test("English directory entries translate counts and flags only", () => {
  const entry = formatDirectoryEntry({ ...group, entity: "服务", predicates: ["端口"], scope: "project" }, { lang: "en" });
  assert.ok(entry.includes("服务"));
  assert.ok(entry.includes("端口"));
  assert.match(entry, /2 facts/);
  assert.match(entry, /1 unresolved/);
  assert.match(entry, /1 not yet effective/);
  assert.doesNotMatch(entry.replace("服务", "").replace("端口", ""), /[㐀-鿿]/u);
});

test("English dream cues retain the exact lookup key and narrative boundary", () => {
  const notes = [{ title: "部署 API", topicKey: "api-deploy" }, { title: "Deploy", topicKey: "api-deploy-2" }];
  const cue = dreamCueText(notes, { lang: "en" });
  assert.ok(cue.includes("部署 API"));
  assert.match(cue, /dream_read/);
  assert.match(cue, /api-deploy/);
  assert.match(cue, /1 more/);
  assert.match(cue, /not current facts/);
  assert.match(cue, /not.*permission/);
  assert.doesNotMatch(cue.replace("部署 API", ""), /[㐀-鿿]/u);
  assert.equal(dreamCue(notes, "api deploy", { lang: "en" }), cue);
  assert.equal(dreamCueText([], { lang: "en" }), "");
  assert.match(dreamCueText([{ title: "Deploy" }], { lang: "en" }), /dream_read/);
});

test("English reminders fit the default budget without losing lookup or safety", () => {
  for (const empty of [false, true]) for (const directory of [false, true]) {
    const text = reminderText({ lang: "en", dreams: 1, empty, directory });
    assert.ok(Array.from(text).length <= budgetChars(300));
    const body = clampCodepoints(text, budgetChars(300)).text;
    assert.match(body, /memory_search/);
    assert.match(body, /dream_read/);
    assert.match(body, /historical/);
    assert.match(body, /not.*permission/);
  }
});

test("English minimum-budget directories keep complete safety and search text", () => {
  const row = { entity_id: "e1", entity_name: "api", entity_scope: "global", fact_id: "f1", predicate: "port", status: "active", evidence_level: "explicit_user", updated_at: "2026-12-01", fact_scope: "global" };
  const store = { db: { prepare: () => ({ all: () => [row], get: () => ({ count: 1 }) }) } };
  const result = buildDirectory(store, { tokenBudget: 100, lang: "en" });
  assert.ok(Array.from(result.text).length <= 200);
  assert.match(result.text, /memory_search/);
  assert.match(result.text, /Historical evidence/);
  assert.match(result.text, /not.*permission/);
  assert.match(result.text, /live state wins/);
  assert.match(result.text, /port/);
  assert.equal(result.count, 1);
  assert.doesNotMatch(result.text, /[㐀-鿿]/u);
});

test("English empty and hidden directories retain safety within 100 tokens", () => {
  for (const live of [0, 1]) {
    const store = { db: { prepare: () => ({ all: () => [], get: () => ({ count: live }) }) } };
    const { text } = buildDirectory(store, { tokenBudget: 100, lang: "en" });
    assert.ok(Array.from(text).length <= 200);
    assert.match(text, live ? /hidden/i : /empty/i);
    assert.match(text, /memory_search/);
    assert.match(text, /historical evidence/i);
    assert.match(text, /not.*permission/);
  }
});

test("Chinese defaults remain byte-identical across all changed renderers", () => {
  assert.equal(formatFact(fact), "- api · port: 8080 [用户陈述] · 2026-12-01 · 共 2 次（未生效，敏感） 〔abcdef12〕");
  assert.equal(formatDirectoryEntry(group), "- api：port 等 2 条 〔#123456 · 1 处待裁决 · 1 条未生效〕");
  assert.equal(dreamCueText([{ title: "Deploy", topicKey: "api-deploy" }]), "【梦境】这次话题在整理记录里有一篇「Deploy」，需要细节时调用 dream_read，query 用「api-deploy」。这些是当时的叙述，不是现在成立的事实。");
  assert.equal(reminderText({ dreams: 1 }), REMINDER_WITH_FACTS + REMINDER_DREAM_HINT(1));
});
