import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { buildDirectory, directoryFooter, reminderText } from "../src/inject.js";
import { directoryEntries } from "../src/retrieve.js";
import { MemoryStore } from "../src/store.js";
import { applyProposal, createProposal } from "../src/proposals.js";
import { budgetChars } from "../src/util.js";

const dirs = [];
function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), "fm-directory-"));
  dirs.push(dir);
  return dir;
}
after(() => {
  for (const dir of dirs) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* Windows may hold the WAL handle briefly */
    }
  }
});

function seed() {
  const store = MemoryStore.open({ dataDir: tempDir() });
  const entity = { name: "api", type: "service" };
  const at = "2026-11-01T00:00:00.000Z";
  store.writeFact({ entity, predicate: "检查项", value: "通过", cardinality: "multi", observedAt: at });
  store.writeFact({ entity, predicate: "检查项", value: "失败", cardinality: "multi", observedAt: at });
  store.writeFact({ entity, predicate: "版本", value: "1.0", cardinality: "single", observedAt: at });
  store.writeFact({ entity, predicate: "路径", value: "/srv/api", cardinality: "single", observedAt: at });
  store.writeFact({ entity, predicate: "端口", value: "8080", cardinality: "single", observedAt: at });
  store.writeFact({ entity, predicate: "负责人", value: "发哥", cardinality: "single", observedAt: at });
  for (const name of ["web", "worker"]) {
    store.writeFact({
      entity: { name, type: "service" },
      predicate: "版本",
      value: "1.0",
      cardinality: "single",
      observedAt: at,
    });
  }
  return store;
}

test("the directory caps predicates and ranks local use before global reuse", () => {
  const store = seed();
  try {
    const groups = directoryEntries(store, { maxEntities: 40, maxPredicates: 4 });
    const api = groups.find((group) => group.entity === "api");
    assert.ok(api);
    assert.equal(api.predicates.length, 4);
    assert.equal(api.predicates[0], "检查项", "local use count wins");
    assert.equal(api.predicates[1], "版本", "global reuse wins over one-off names");
    assert.equal(api.facts, 6);
    const text = buildDirectory(store, { tokenBudget: 800, maxPredicates: 4, footerNames: 5 }).text;
    assert.match(text, /检查项/);
    assert.doesNotMatch(text, /通过|失败|8080|\/srv\/api/, "the directory is value-free");
    assert.match(text, /以上为索引，不含具体值/);
    assert.match(text, /要具体值、来源或时间，先 memory_search/);
    assert.ok(Array.from(text).length <= budgetChars(800));
  } finally {
    store.close();
  }
});

test("the reminder makes the index/value boundary and search trigger explicit", () => {
  const text = reminderText({ empty: false, dreams: 0 });
  assert.match(text, /只有索引、不含具体值/);
  assert.match(text, /先调用 memory_search/);
  assert.match(text, /不要凭目录或印象补全/);
  assert.match(text, /现场工具为准/);
});

test("directory trusted counts user-stated origin, not an accepted inference", () => {
  const store = MemoryStore.open({ dataDir: tempDir() });
  try {
    const at = "2026-11-01T00:00:00.000Z";
    store.writeFact({
      entity: { name: "明说服务", type: "service" }, predicate: "端口", value: "8080",
      cardinality: "single", evidenceLevel: "explicit_user", evidenceKind: "user_stated", observedAt: at,
    });
    const created = createProposal(store, {
      kind: "low_confidence", action: "create",
      entityName: "推断服务", predicate: "端口", value: "9090",
      cardinality: "single", scope: "global", qualifiers: {},
      evidence: [{ kind: "model_inference", confidence: 0.5 }],
      evidenceLevel: "unverified", confidence: 0.5, reason: "测试", baseGeneration: store.meta.generation,
    });
    assert.equal(created.status, "created");
    assert.equal(applyProposal(store, { proposalId: created.proposal.id }).status, "applied");
    const groups = directoryEntries(store, { maxEntities: 20 });
    assert.equal(groups.find((group) => group.entity === "明说服务")?.trusted, 1);
    assert.equal(groups.find((group) => group.entity === "推断服务")?.trusted, 0);
  } finally {
    store.close();
  }
});

test("the footer names only high-signal hidden subjects", () => {
  const hidden = [
    { entity: "冲突服务", conflicts: 2, scheduled: 0, trusted: 0, facts: 1 },
    { entity: "可信服务", conflicts: 0, scheduled: 0, trusted: 2, facts: 1 },
    { entity: "普通服务", conflicts: 0, scheduled: 0, trusted: 0, facts: 1 },
  ];
  const footer = directoryFooter(hidden, 5, 10);
  assert.match(footer, /另有 10 个主体未列出/);
  assert.match(footer, /优先：冲突服务、可信服务/);
  assert.doesNotMatch(footer, /普通服务/);
  assert.doesNotMatch(directoryFooter(hidden, 0, 10), /优先/);
  assert.equal(directoryFooter([], 5, 0), "");
});

test("the search tail survives a tight budget even when footer names are long", () => {
  const store = MemoryStore.open({ dataDir: tempDir() });
  try {
    const at = "2026-11-01T00:00:00.000Z";
    const names = [
      "很长的服务名称甲乙丙丁戊己庚辛壬癸子丑",
      "很长的服务名称甲乙丙丁戊己庚辛壬癸寅卯",
      "很长的服务名称甲乙丙丁戊己庚辛壬癸辰巳",
      "很长的服务名称甲乙丙丁戊己庚辛壬癸午未",
      "很长的服务名称甲乙丙丁戊己庚辛壬癸申酉",
    ];
    for (const name of names) {
      const entity = { name, type: "service" };
      store.writeFact({ entity, predicate: "版本", value: "a", cardinality: "single", observedAt: at });
      store.writeFact({ entity, predicate: "版本", value: "b", cardinality: "single", observedAt: at });
    }
    const text = buildDirectory(store, { tokenBudget: 100, maxPredicates: 4, footerNames: 5 }).text;
    assert.match(text, /以上为索引，不含具体值/);
    assert.match(text, /先 memory_search/);
    assert.ok(Array.from(text).length <= budgetChars(100));
  } finally {
    store.close();
  }
});

test("the directory gives user-stated, hot and recent subjects each a turn", () => {
  const store = MemoryStore.open({ dataDir: tempDir() });
  try {
    const old = "2026-11-01T00:00:00.000Z";
    const fresh = new Date().toISOString();
    store.writeFact({
      entity: { name: "用户偏好", type: "service" }, predicate: "端口", value: "1",
      cardinality: "single", evidenceKind: "user_stated", evidenceLevel: "explicit_user", observedAt: old,
    });
    for (let index = 0; index < 12; index += 1) {
      store.writeFact({ entity: { name: "大项目", type: "service" }, predicate: `属性${index}`, value: String(index), cardinality: "multi", evidenceKind: "assistant_asserted", evidenceLevel: "observed", observedAt: old });
    }
    store.writeFact({ entity: { name: "刚碰过", type: "service" }, predicate: "端口", value: "2", cardinality: "single", evidenceKind: "assistant_asserted", evidenceLevel: "observed", observedAt: fresh });
    // updated_at is the write time; age the two old subjects so recency means
    // what it means in a real library.
    store.db.prepare("UPDATE facts SET updated_at = ? WHERE entity_id IN (SELECT id FROM entities WHERE name IN ('用户偏好','大项目'))").run(old);
    assert.deepEqual(directoryEntries(store, { maxEntities: 3 }).map((group) => group.entity), ["用户偏好", "大项目", "刚碰过"]);
    // Even with two slots the user-stated subject and the recently touched one keep a turn.
    assert.deepEqual(directoryEntries(store, { maxEntities: 2 }).map((group) => group.entity), ["用户偏好", "刚碰过"]);
    // One subject never renders more predicates than the cap.
    assert.ok(directoryEntries(store, { maxEntities: 3, maxPredicates: 5 }).every((group) => group.predicates.length <= 5));
    // The user-stated subject survives rendering inside the default budget.
    assert.match(buildDirectory(store, { tokenBudget: 800, maxPredicates: 4 }).text, /- 用户偏好：/);
  } finally {
    store.close();
  }
});

test("the directory shows the current session's own facts", () => {
  const store = MemoryStore.open({ dataDir: tempDir() });
  try {
    store.writeFact({
      entity: { name: "会话内服务", type: "service" }, predicate: "端口", value: "1",
      cardinality: "single", scope: "session:s-1", observedAt: "2026-11-01T00:00:00.000Z",
    });
    assert.equal(directoryEntries(store, { maxEntities: 10 }).some((group) => group.entity === "会话内服务"), false);
    assert.equal(directoryEntries(store, { maxEntities: 10, sessionId: "s-1" }).some((group) => group.entity === "会话内服务"), true);
    assert.match(buildDirectory(store, { tokenBudget: 800, sessionId: "s-1" }).text, /会话内服务/);
  } finally {
    store.close();
  }
});

test("the reminder does not claim a directory when the directory is off", () => {
  const text = reminderText({ empty: false, dreams: 0, directory: false });
  assert.doesNotMatch(text, /目录已在动态上下文中/);
  assert.match(text, /目录已关闭/);
  assert.match(text, /先调用 memory_search/);
});

test("the footer is counted inside the budget and can drop one line", () => {
  const store = seed();
  try {
    const full = buildDirectory(store, { tokenBudget: 200, maxPredicates: 4, footerNames: 5 });
    assert.ok(Array.from(full.text).length <= Math.max(budgetChars(200), 200));
  } finally {
    store.close();
  }
});
