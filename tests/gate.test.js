import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CATEGORY,
  classifyFact,
  isEvent,
  isIntent,
  whitelistEntries,
} from "../src/gate.js";

test("the whitelist decides the predicates that a keyword router gets wrong", () => {
  // Every entry here is a real high-traffic predicate from the live library.
  const cases = [
    ["版本", CATEGORY.ATTRIBUTE],          // a property, though "版本" looks like state
    ["服务端版本", CATEGORY.ATTRIBUTE],
    ["测试通过数", CATEGORY.ATTRIBUTE],    // a statistic, not an event
    ["测试结果", CATEGORY.STATE],          // newest value is the answer -> facts
    ["验证结果", CATEGORY.STATE],
    ["提交状态", CATEGORY.STATE],
    ["最新提交内容", CATEGORY.STATE],      // contains 提交, must not be archived
    ["改动内容", CATEGORY.EVENT],
    ["待办", CATEGORY.INTENT],
  ];
  for (const [predicate, expected] of cases) {
    const got = classifyFact("any-entity", predicate, "some value");
    assert.equal(got.category, expected, `${predicate} -> ${got.category} (${got.reason})`);
    assert.equal(got.reason, "whitelist", `${predicate} must be decided by the whitelist`);
  }
});

test("the 2026-11-26 rehearsal additions survive", () => {
  // Found by scripts/gate-preview.mjs against the live library; see report §四.
  assert.equal(classifyFact("e", "发布标签", "v0.2.2-rc.5").category, CATEGORY.ATTRIBUTE);
  assert.equal(classifyFact("e", "日志路径", "/var/log/sd-server.log").category, CATEGORY.ATTRIBUTE);
  assert.equal(classifyFact("e", "最新提交", "90a2f4f 新增配置版本历史").category, CATEGORY.STATE);
  assert.equal(classifyFact("e", "工作树状态", "干净，没有遗留未提交的改动").category, CATEGORY.STATE);
  assert.equal(classifyFact("e", "安装状态", "已安装").category, CATEGORY.STATE);
});

test("the whitelist is exactly the set it claims to be", () => {
  const entries = whitelistEntries();
  assert.ok(entries.length >= 18, "expected the plan §11.3 table to be fully listed");
  for (const { predicate, category } of entries) {
    const got = classifyFact("e", predicate, "");
    assert.equal(got.category, category, `${predicate} drifted to ${got.category}`);
  }
});

test("whitespace and case do not defeat an exact match", () => {
  assert.equal(classifyFact("e", "CUDA 支持", "").category, CATEGORY.ATTRIBUTE);
  assert.equal(classifyFact("e", "CUDA支持", "").category, CATEGORY.ATTRIBUTE);
  assert.equal(classifyFact("e", "  版本  ", "").category, CATEGORY.ATTRIBUTE);
  assert.equal(classifyFact("e", "todo", "").category, CATEGORY.INTENT);
  assert.equal(classifyFact("e", "Todo", "").category, CATEGORY.INTENT);
});

test("regexes fire in the contract order intent -> event -> state", () => {
  assert.equal(classifyFact("e", "下一步计划", "").category, CATEGORY.INTENT);
  assert.equal(classifyFact("e", "未完成事项", "").category, CATEGORY.INTENT);
  assert.equal(classifyFact("e", "修复记录", "").category, CATEGORY.EVENT);
  assert.equal(classifyFact("e", "回归日志", "").category, CATEGORY.EVENT);
  assert.equal(classifyFact("e", "部署状态", "").category, CATEGORY.STATE);
  assert.equal(classifyFact("e", "运行版本", "").category, CATEGORY.STATE);
});

test("a long-tail predicate containing 测试结果 reaches the state branch, not event", () => {
  // The event regex must not carry these two words, otherwise they are archived
  // and memory_search can never answer "did the tests pass?".
  const got = classifyFact("e", "e2e 测试结果", "");
  assert.equal(got.category, CATEGORY.STATE);
  assert.equal(got.reason, "state_keyword");
});

test("an unmatched predicate falls back to attribute", () => {
  const got = classifyFact("e", "端口", "7860");
  assert.equal(got.category, CATEGORY.ATTRIBUTE);
  assert.equal(got.reason, "fallback");
  assert.equal(got.matched, null);
});

test("the entity never changes the outcome", () => {
  for (const entity of ["", "dsh-fact-memory", "sd-server", "随便什么主体"]) {
    assert.equal(classifyFact(entity, "版本", "1").category, classifyFact("e", "版本", "1").category);
    assert.equal(classifyFact(entity, "端口", "1").category, CATEGORY.ATTRIBUTE);
  }
});

test("the value only matters when every rule missed", () => {
  // Rule-matched predicates ignore the value entirely.
  assert.equal(classifyFact("e", "版本", "2026-11-26 升级到 0.10.2").category, CATEGORY.ATTRIBUTE);
  assert.equal(classifyFact("e", "测试结果", "2026-11-26 修复后通过").category, CATEGORY.STATE);
  // Unmatched predicate + a log-shaped value -> archive.
  assert.equal(classifyFact("e", "里程碑", "2026-11-26 完成硬件更换").category, CATEGORY.EVENT);
  assert.equal(classifyFact("e", "里程碑", "2026-11-26 完成硬件更换").reason, "value_event");
  // A date alone is not enough; neither is an action alone.
  assert.equal(classifyFact("e", "里程碑", "2026-11-26").category, CATEGORY.ATTRIBUTE);
  assert.equal(classifyFact("e", "里程碑", "完成硬件更换").category, CATEGORY.ATTRIBUTE);
  assert.equal(classifyFact("e", "里程碑", "2026-11-26 完成硬件更换").matched, "2026-11-26|完成");
});

test("a report-shaped value is archived even when the predicate reads like a property", () => {
  // The four live samples from the 2026-11-26 rehearsal (plan §12.1).
  const knowledgeId = classifyFact("e", "知识库 ID", "文章对应的 WeKnora knowledge ID。");
  assert.equal(knowledgeId.category, CATEGORY.ATTRIBUTE, "a plain explanation has no shape to catch: the known 1/4 miss");
  assert.equal(knowledgeId.reason, "fallback");

  const reportPath = classifyFact("e", "审计报告路径", "最终两轮审计报告位于 wiki_doc/_work 目录。");
  assert.equal(reportPath.category, CATEGORY.EVENT);
  assert.equal(reportPath.reason, "value_narrative");
  assert.match(reportPath.matched, /位于/);

  // Already an event through the predicate keyword: the value rule must not steal its reason.
  assert.equal(classifyFact("e", "孤儿页修复", "该页面与导航链接已修复").reason, "event_keyword");

  const merged = classifyFact("e", "相似内容处理结果", "该页面与另一条未进行合并。");
  assert.equal(merged.category, CATEGORY.EVENT);
  assert.equal(merged.reason, "value_narrative");
  assert.match(merged.matched, /该/);
});

test("a version, path or number is never a report", () => {
  for (const value of ["v0.2.2-rc.5", "/var/log/x.log", "0.11.0", "7801"]) {
    const got = classifyFact("e", "里程碑", value);
    assert.equal(got.category, CATEGORY.ATTRIBUTE, value + " must stay an attribute (" + got.reason + ")");
    assert.equal(got.reason, "fallback");
  }
  // 已安装 / 已启用 are states, deliberately outside the completion verb list.
  assert.equal(classifyFact("e", "里程碑", "已安装").category, CATEGORY.ATTRIBUTE);
  assert.equal(classifyFact("e", "里程碑", "已启用").category, CATEGORY.ATTRIBUTE);
  // Known false positive, narrowed: a bare doc path stays an attribute, the report wording is caught.
  assert.equal(classifyFact("e", "文档备注", "文档位于 D:/DSH/docs").category, CATEGORY.ATTRIBUTE);
  assert.equal(classifyFact("e", "文档备注", "文档位于 D:/DSH/docs 目录").category, CATEGORY.EVENT);
});

test("a pending status or a suggestion is not a report", () => {
  assert.equal(classifyFact("e", "里程碑", "尚未修改项目代码").category, CATEGORY.ATTRIBUTE);
  assert.equal(classifyFact("e", "里程碑", "ExecStart 改为 /data/asset/bin/gunicorn").category, CATEGORY.ATTRIBUTE);
  // The 2026-12-04 target sample still matches, through the referent rule.
  const merged = classifyFact("e", "里程碑", "该页面与另一条未进行合并。");
  assert.equal(merged.category, CATEGORY.EVENT);
  assert.match(merged.matched, /该/);
});

test("date plus action keeps its own reason, ahead of the narrative rule", () => {
  const got = classifyFact("e", "里程碑", "2026-11-26 完成硬件更换");
  assert.equal(got.category, CATEGORY.EVENT);
  assert.equal(got.reason, "value_event");
});

test("empty and non-string predicates are attribute, never a crash", () => {
  for (const predicate of ["", "   ", null, undefined]) {
    const got = classifyFact("e", predicate, "x");
    assert.equal(got.category, CATEGORY.ATTRIBUTE);
    assert.equal(got.reason, "predicate_empty");
  }
  assert.equal(classifyFact("e", 12345, "x").category, CATEGORY.ATTRIBUTE);
  assert.equal(classifyFact("e", {}, "x").category, CATEGORY.ATTRIBUTE);
});

test("isEvent / isIntent agree with the category", () => {
  assert.equal(isEvent("e", "改动内容", ""), true);
  assert.equal(isIntent("e", "改动内容", ""), false);
  assert.equal(isIntent("e", "待办", ""), true);
  assert.equal(isEvent("e", "待办", ""), false);
  assert.equal(isEvent("e", "版本", ""), false);
});
