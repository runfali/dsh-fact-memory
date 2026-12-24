import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import plugin from "../index.js";
import {
  QUALITY_ADVICE_ALL_CLEAR,
  QUALITY_ADVICE_COMMANDS,
  QUALITY_ADVICE_POLICY_VERSION,
  QUALITY_ADVICE_SCHEMA,
  QUALITY_ADVICE_SYSTEM,
  QUALITY_ADVICE_SYSTEM_EN,
  buildQualityAdvicePrompt,
  parseQualityAdvice,
  readQualityAdvice,
  scopeAdviceToReport,
  writeQualityAdvice,
} from "../src/quality-advice.js";

const dirs = [];
const tempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-fm-quality-"));
  dirs.push(dir);
  return dir;
};
after(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

function fakeContext(config, { llm } = {}) {
  const routes = [];
  const disposers = [];
  const scoped = {
    connection: { fetch: { register: (spec) => (routes.push(spec), () => {}) } },
    effect: (fn) => {
      const dispose = fn();
      if (typeof dispose === "function") disposers.push(dispose);
      return dispose;
    },
  };
  return {
    logger: { warn: () => {}, info: () => {}, debug: () => {} },
    effect: (fn) => {
      const dispose = fn();
      if (typeof dispose === "function") disposers.push(dispose);
      return dispose;
    },
    systemPrompt: { context: () => () => {}, section: () => () => {} },
    tools: { register: () => () => {} },
    on: () => () => {},
    get: (service) => (service === "llm" ? llm : undefined),
    inject: (names, callback) => {
      if (names.includes("connection")) callback(scoped);
    },
    __routes: routes,
    __dispose: () => {
      for (const dispose of disposers) dispose();
    },
  };
}

function scriptedLlm(answers) {
  const calls = [];
  return {
    calls,
    stream(options) {
      calls.push(options);
      const answer = answers[Math.min(calls.length - 1, answers.length - 1)];
      return (async function* streamed() {
        yield { type: "text-delta", text: answer };
        yield { type: "finish", reason: { kind: "stop" } };
      })();
    },
  };
}

function boot({ llm, overrides = {}, dataDir = tempDir() } = {}) {
  const config = {
    dataDir,
    injectDirectory: false,
    injectReminder: false,
    autoCapture: false,
    autoExtract: false,
    llmSource: "host",
    extractDelayMs: 0,
    extractConfidenceMin: 0.6,
    extractMaxChars: 24_000,
    ...overrides,
  };
  const ctx = fakeContext(config, { llm });
  plugin.apply(ctx, { get: () => config });
  return { ctx, dataDir, config };
}

async function callRoute(ctx, path, body = {}) {
  const route = ctx.__routes.find((item) => item.path === path);
  assert.ok(route, `route ${path} must be registered`);
  const headers = new Map([
    ["content-type", "application/json"],
    ["host", "127.0.0.1:35411"],
    ["origin", "http://127.0.0.1:35411"],
    ["sec-fetch-site", "same-origin"],
  ]);
  const request = {
    headers: { get: (name) => headers.get(String(name).toLowerCase()) ?? null },
    text: async () => JSON.stringify(body),
    json: async () => body,
  };
  const response = await route.fetch(request);
  return { status: response.status, body: await response.json() };
}

test("quality advice parsing keeps usable items, clamps severity and drops junk", () => {
  assert.equal(QUALITY_ADVICE_SCHEMA.additionalProperties, false);
  assert.deepEqual(QUALITY_ADVICE_SCHEMA.properties.items.items.required, ["severity", "title", "evidence", "advice", "command"]);
  const raw = "```json\n" + JSON.stringify({
    summary: "本周有一项未通过。",
    items: [
      { severity: "HIGH", title: "  处理状态重复  ", evidence: "stateMultiValueSlots=2", advice: "先 dry-run 再备份。", command: "node scripts/migrate-state-slots.mjs" },
      { severity: "weird", title: "处理状态重复", evidence: "dup", advice: "dup title is dropped" },
      { severity: "weird", title: "看检索", evidence: "goldenHit5=0.95", advice: "保持评测。", command: "  `node scripts/eval-retrieval.mjs`  " },
      { severity: "low", title: "", evidence: "x", advice: "no title" },
      "junk",
      { severity: "low", title: "空建议", evidence: "x", advice: "   " },
    ],
  }) + "\n```";
  const parsed = parseQualityAdvice(raw);
  assert.equal(parsed.summary, "本周有一项未通过。");
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].severity, "high");
  assert.equal(parsed.items[0].title, "处理状态重复");
  assert.equal(parsed.items[0].command, "node scripts/migrate-state-slots.mjs");
  assert.equal(parsed.items[1].severity, "info");
  assert.equal(parsed.items[1].command, "", "bare eval-retrieval is no longer offered: it does not exercise configured channels");
  assert.deepEqual(Object.keys(parsed.items[0]), ["severity", "title", "evidence", "advice", "command"]);
  assert.throws(() => parseQualityAdvice("not json at all"), /无法解析/);
  assert.throws(() => parseQualityAdvice(JSON.stringify({ summary: "", items: [] })), /为空/);
  // A missing summary falls back to the item titles instead of an empty card header.
  assert.equal(parseQualityAdvice(JSON.stringify({ items: [{ severity: "low", title: "A", advice: "B" }] })).summary, "A");
  // Only the four read-only entry points survive; flags, shell payloads and invented scripts are cleared.
  assert.deepEqual(QUALITY_ADVICE_COMMANDS, [
    "node scripts/weekly-report.mjs",
    "node scripts/audit-predicates.mjs",
    "node scripts/dedup-ledger.mjs",
    "node scripts/migrate-state-slots.mjs",
  ]);
  const gated = parseQualityAdvice(JSON.stringify({
    summary: "x",
    items: [
      { severity: "high", title: "A", advice: "a", command: "node scripts/migrate-state-slots.mjs --apply" },
      { severity: "high", title: "B", advice: "a", command: "rm -rf /" },
      { severity: "high", title: "C", advice: "a", command: "node scripts/weekly-report.mjs\n--out x" },
      { severity: "high", title: "D", advice: "a", command: "node scripts/dedup-ledger.mjs --rearm --apply" },
      { severity: "info", title: "E", advice: "a", command: "node scripts/audit-predicates.mjs" },
    ],
  }));
  assert.deepEqual(gated.items.map((item) => item.command), ["", "", "", "", "node scripts/audit-predicates.mjs"]);
});

test("the advice prompt carries the report metrics, not fact values", () => {
  const report = {
    generatedAt: "2026-12-24T01:00:00.000Z",
    status: "FAIL",
    metrics: { stateMultiValueSlots: { value: 2, pass: false, rule: "= 0", delta: -1 } },
    detail: { origin: { none: 10 }, previousReport: { status: "FAIL", metrics: {} }, stateMultiSlots: [{ entity: "svc", predicate: "状态", active: 2 }] },
  };
  const zh = buildQualityAdvicePrompt(report);
  const en = buildQualityAdvicePrompt(report, { lang: "en" });
  assert.match(zh, /"stateMultiValueSlots": \{/);
  assert.match(zh, /"entity": "svc"/);
  assert.match(en, /quality report as JSON/);
  assert.ok(!zh.includes("技能树"), "report contains no fact values");
  // The prompts describe the panel as it actually is instead of promising bulk/sort features.
  assert.match(QUALITY_ADVICE_SYSTEM, /没有按置信度排序/);
  assert.match(QUALITY_ADVICE_SYSTEM, /去重台账/);
  assert.match(QUALITY_ADVICE_SYSTEM_EN, /no sorting by confidence/);
  assert.match(QUALITY_ADVICE_SYSTEM_EN, /dedup ledger/);
  assert.ok(!QUALITY_ADVICE_COMMANDS.includes("node scripts/eval-retrieval.mjs"));
  assert.match(QUALITY_ADVICE_SYSTEM, /裸跑 `node scripts\/eval-retrieval\.mjs`.*不能.*验证.*向量\/重排通道/);
  assert.match(QUALITY_ADVICE_SYSTEM_EN, /bare `node scripts\/eval-retrieval\.mjs`.*does not.*configured vector\/rerank channels/);
  for (const system of [QUALITY_ADVICE_SYSTEM, QUALITY_ADVICE_SYSTEM_EN]) {
    assert.match(system, /dry-run/, "write actions stay behind dry-run/backup/confirmation");
    assert.doesNotMatch(system, /只看到.*汇总数字|only the aggregated numbers above/);
  }
  assert.match(QUALITY_ADVICE_SYSTEM, /只有 pass=false 的阈值指标才算异常/);
  assert.match(QUALITY_ADVICE_SYSTEM, /items 必须为空数组/);
  assert.match(QUALITY_ADVICE_SYSTEM, /delta 为 null 表示不可比/);
  assert.doesNotMatch(QUALITY_ADVICE_SYSTEM, /其次关注 delta/);
  assert.match(QUALITY_ADVICE_SYSTEM_EN, /Only metrics with pass=false/);
  assert.match(QUALITY_ADVICE_SYSTEM_EN, /items must be an empty array/);
  assert.match(QUALITY_ADVICE_SYSTEM_EN, /null delta means not comparable/);
  assert.equal(zh.includes('"reportVersion"'), true, "the brief carries the report version");
});

test("no-failing report scope overrides any model action item deterministically", () => {
  const model = { summary: "建议关注参考指标", items: [{ severity: "high", title: "清理", evidence: "info=100", advice: "清理", command: "" }] };
  const passing = { status: "PASS", metrics: { threshold: { value: 0, pass: true }, info: { value: 100, pass: null } } };
  assert.deepEqual(scopeAdviceToReport(model, passing, { lang: "zh" }), { summary: QUALITY_ADVICE_ALL_CLEAR.zh, items: [] });
  assert.deepEqual(scopeAdviceToReport(model, passing, { lang: "en" }), { summary: QUALITY_ADVICE_ALL_CLEAR.en, items: [] });
  const failing = { status: "FAIL", metrics: { threshold: { value: 2, pass: false }, info: { value: 100, pass: null } } };
  assert.equal(scopeAdviceToReport(model, failing), model, "a real threshold failure keeps the model advice for review");
});

test("M2 advice policy treats provenance and model self-scores as reference data only", () => {
  assert.equal(QUALITY_ADVICE_POLICY_VERSION, 4);
  for (const system of [QUALITY_ADVICE_SYSTEM, QUALITY_ADVICE_SYSTEM_EN]) {
    assert.match(system, /modelConfidenceKnown/);
    assert.match(system, /assistantOnlyActive/);
    assert.match(system, /参考项一律不进 action items|No reference metric may ever become an action item/);
  }
  assert.match(QUALITY_ADVICE_SYSTEM, /绝不能推断事实质量差/);
  assert.match(QUALITY_ADVICE_SYSTEM, /未记录自评的事实不显示该分/);
  assert.match(QUALITY_ADVICE_SYSTEM, /不得仅因为这两个数字大就建议按来源批量删除/);
  assert.match(QUALITY_ADVICE_SYSTEM_EN, /never implies poor quality/);
  assert.match(QUALITY_ADVICE_SYSTEM_EN, /Never suggest bulk deletion, expiry or rewriting by origin/);
  const report = {
    reportVersion: 2,
    ruleVersion: "2026-12-24.3",
    status: "PASS",
    definitions: { metrics: { assistantOnlyActive: { kind: "reference", rule: "informational" } } },
    metrics: {
      stateMultiValueSlots: { value: 0, pass: true, rule: "= 0", delta: null },
      assistantOnlyActive: { value: 999, pass: null, rule: "informational", delta: 500 },
      modelConfidenceKnown: { value: 0, pass: null, rule: "informational", delta: -12 },
      modelLowConfidenceActive: { value: 40, pass: null, rule: "informational", delta: 40 },
    },
    provenance: {
      origin: { assistant_asserted: 999, user_stated: 0, tool_observed: 0, none: 0 },
      approval: { proposal_accepted: 0, none: 999 },
      modelConfidence: { known: 0, unknown: 999, lt060: 0, gte060: 0 },
    },
    detail: {
      origin: { assistant_asserted: 999 },
      governance: { proposals: { pending: 30 }, dedup: { stuck: 0 }, extract: { errors7d: 0 }, dreams: { hit: 0, read: 0 }, pendingWaiting: 0 },
      previousReport: "2026-12-23-weekly-report.json",
    },
  };
  const prompt = buildQualityAdvicePrompt(report, { lang: "zh" });
  assert.ok(prompt.includes('"reportVersion": 2'));
  assert.ok(prompt.includes('"ruleVersion": "2026-12-24.3"'));
  assert.ok(prompt.includes('"provenance"'));
  assert.ok(prompt.includes('"governance"'));
  assert.ok(prompt.includes('"modelConfidenceKnown": {'));
  assert.match(prompt, /"known": 0/);
  assert.match(prompt, /"unknown": 999/);
  // Even a wildly populated reference metric never yields an action item.
  const fromModel = { summary: "清理 999 条助手事实", items: [{ severity: "high", title: "清理", evidence: "assistantOnlyActive=999", advice: "批量失效", command: "" }] };
  assert.deepEqual(scopeAdviceToReport(fromModel, report, { lang: "zh" }), { summary: QUALITY_ADVICE_ALL_CLEAR.zh, items: [] });
  assert.deepEqual(scopeAdviceToReport(fromModel, report, { lang: "en" }), { summary: QUALITY_ADVICE_ALL_CLEAR.en, items: [] });
});

test("the panel route returns the live report and saves it with the shared report files", async () => {
  const { ctx, dataDir } = boot({ llm: scriptedLlm(["{}"]) });
  try {
    const { status, body } = await callRoute(ctx, "/api/fact-memory/quality");
    assert.equal(status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.report.status, "PASS");
    assert.equal(body.report.metrics.activeFacts.value, 0);
    assert.equal(typeof body.report.signature, "string");
    assert.equal(body.advice, null);
    assert.deepEqual(body.files, [`${body.report.stamp}-weekly-report.json`, `${body.report.stamp}-weekly-report.md`]);
    const saved = JSON.parse(readFileSync(join(dataDir, "reports", body.files[0]), "utf8"));
    assert.equal(saved.signature, body.report.signature);
    assert.ok(existsSync(join(dataDir, "reports", body.files[1])));
    // A second open on the same day still reports a clean state, not a stale one.
    const again = await callRoute(ctx, "/api/fact-memory/quality");
    assert.equal(again.body.advice, null);
    assert.equal(again.body.staleAdvice, null);
  } finally {
    ctx.__dispose();
  }
});

test("quality advice is generated once by the configured model, persisted and reused while the metrics hold", async () => {
  const answer = JSON.stringify({
    summary: "整体通过；提案队列有少量积压。",
    items: [
      { severity: "low", title: "逐条处理待裁决提案", evidence: "pendingProposals=1", advice: "打开提案页签逐条判断，不批量采纳。", command: "" },
      { severity: "info", title: "保持检索评测", evidence: "goldenHit5=0.95", advice: "改动检索参数后重跑评测。", command: "node scripts/eval-retrieval.mjs" },
    ],
  });
  const llm = scriptedLlm([answer]);
  const { ctx, dataDir } = boot({ llm, overrides: { extractModelRef: "fake/fake-model", extractReasoningEffort: "low" } });
  try {
    const first = await callRoute(ctx, "/api/fact-memory/quality-advice", { lang: "zh" });
    assert.equal(first.status, 200);
    assert.equal(first.body.ok, true);
    assert.equal(first.body.saved, true);
    assert.equal(first.body.advice.summary, QUALITY_ADVICE_ALL_CLEAR.zh, "information-only output is replaced by the all-clear state");
    assert.equal(first.body.advice.model, "fake/fake-model");
    assert.equal(first.body.advice.policyVersion, QUALITY_ADVICE_POLICY_VERSION);
    assert.equal(first.body.advice.reportVersion, first.body.report.reportVersion);
    assert.equal(first.body.advice.reportSignature, first.body.report.signature);
    assert.equal(first.body.advice.items.length, 0);
    assert.equal(llm.calls.length, 1);
    const asked = String(llm.calls[0].messages?.[0]?.content?.[0]?.text ?? "");
    assert.ok(asked.includes('"activeFacts"'), "the prompt carries the report metrics");
    assert.ok(asked.includes("本周质量周报"), "the prompt is in the requested language");
    assert.match(String(llm.calls[0].system), /dry-run/);
    assert.equal(llm.calls[0].model, "fake-model");
    assert.equal(llm.calls[0].reasoningEffort, "low", "advice follows the picked extraction effort");
    // Stored beside the database; reading through the quality route returns it as current.
    assert.equal(readQualityAdvice(dataDir).reportSignature, first.body.report.signature);
    const reopened = await callRoute(ctx, "/api/fact-memory/quality");
    assert.equal(reopened.body.advice.summary, first.body.advice.summary);
    assert.equal(reopened.body.staleAdvice, null);
    assert.equal(llm.calls.length, 1);
    // Advice from an older policy version is dropped, not shown as current or stale.
    writeQualityAdvice(dataDir, { ...first.body.advice, policyVersion: QUALITY_ADVICE_POLICY_VERSION - 1, reportSignature: "older-policy-and-signature" });
    const oldPolicy = await callRoute(ctx, "/api/fact-memory/quality", { lang: "zh" });
    assert.equal(oldPolicy.body.advice, null);
    assert.equal(oldPolicy.body.staleAdvice, null);
  } finally {
    ctx.__dispose();
  }
});

test("a stale saved advice is not shown as current, and an unparseable model answer is a readable error", async () => {
  const llm = scriptedLlm(["这不是 JSON"]);
  const { ctx, dataDir } = boot({ llm, overrides: { extractModelRef: "fake/fake-model" } });
  try {
    const failed = await callRoute(ctx, "/api/fact-memory/quality-advice", { lang: "zh" });
    assert.equal(failed.status, 200);
    assert.equal(failed.body.ok, false);
    assert.equal(failed.body.code, "advice_failed");
    assert.match(failed.body.error, /无法解析/);
    // An older report's advice stays on disk but is not passed off as this report's advice.
    const quality = await callRoute(ctx, "/api/fact-memory/quality");
    assert.equal(quality.body.advice, null);
    assert.equal(quality.body.staleAdvice, null);
  } finally {
    ctx.__dispose();
  }
});

test("quality advice without a model selection is reported as no_model, not an exception", async () => {
  const { ctx } = boot();
  try {
    const res = await callRoute(ctx, "/api/fact-memory/quality-advice", {});
    assert.equal(res.body.ok, false);
    assert.equal(res.body.code, "no_model");
  } finally {
    ctx.__dispose();
  }
});

function deferredLlm() {
  const calls = [];
  const release = [];
  return {
    calls,
    release,
    stream(options) {
      calls.push(options);
      let open;
      const gate = new Promise((resolve) => { open = resolve; });
      release.push(open);
      return (async function* streamed() {
        await gate;
        yield { type: "text-delta", text: JSON.stringify({ summary: "ok", items: [] }) };
        yield { type: "finish", reason: { kind: "stop" } };
      })();
    },
  };
}

async function waitFor(predicate, message) {
  const deadline = Date.now() + 3000;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error(message);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

test("stored advice with malformed items is sanitized or ignored, never rendered raw", () => {
  const dir = tempDir();
  assert.equal(readQualityAdvice(dir), null);
  const file = join(dir, "quality", "advice.json");
  mkdirSync(join(dir, "quality"), { recursive: true });
  writeFileSync(file, JSON.stringify({ reportSignature: "s", summary: 123, items: [null, 1, { severity: "high", title: "x", advice: "y" }, "junk"] }), "utf8");
  const read = readQualityAdvice(dir);
  assert.equal(read.summary, "");
  assert.deepEqual(read.items, [{ severity: "high", title: "x", advice: "y" }]);
  writeFileSync(file, JSON.stringify({ reportSignature: "s", summary: "x", items: "nope" }), "utf8");
  assert.equal(readQualityAdvice(dir), null);
  writeFileSync(file, "{bad json", "utf8");
  assert.equal(readQualityAdvice(dir), null);
});

test("advice is language-specific: another UI language never receives the cached text, and a stale signature is flagged", async () => {
  const answers = [
    JSON.stringify({ summary: "中文总结", items: [{ severity: "info", title: "保持", advice: "继续观察。", command: "" }] }),
    JSON.stringify({ summary: "English summary", items: [{ severity: "info", title: "Keep", advice: "Keep watching.", command: "" }] }),
  ];
  const llm = scriptedLlm(answers);
  const { ctx, dataDir } = boot({ llm, overrides: { extractModelRef: "fake/fake-model" } });
  try {
    const zh = await callRoute(ctx, "/api/fact-memory/quality-advice", { lang: "zh" });
    assert.equal(zh.body.ok, true);
    assert.equal(zh.body.advice.lang, "zh");
    assert.equal(zh.body.advice.summary, QUALITY_ADVICE_ALL_CLEAR.zh);
    assert.equal((await callRoute(ctx, "/api/fact-memory/quality", { lang: "zh" })).body.advice.summary, QUALITY_ADVICE_ALL_CLEAR.zh);
    const enView = await callRoute(ctx, "/api/fact-memory/quality", { lang: "en" });
    assert.equal(enView.body.advice, null, "Chinese cache is not served to the English UI");
    assert.equal(enView.body.staleAdvice, null, "wrong language is not reported as a stale report");
    const en = await callRoute(ctx, "/api/fact-memory/quality-advice", { lang: "en" });
    assert.equal(en.body.ok, true);
    assert.equal(en.body.advice.lang, "en");
    assert.equal(en.body.advice.summary, QUALITY_ADVICE_ALL_CLEAR.en);
    assert.notEqual(en.body.advice.summary, zh.body.advice.summary);
    assert.equal(readQualityAdvice(dataDir).lang, "en");
    assert.match(String(llm.calls[1].system), /quality report advisor/);
    const zhAfter = await callRoute(ctx, "/api/fact-memory/quality", { lang: "zh" });
    assert.equal(zhAfter.body.advice, null, "English cache is not served to the Chinese UI either");
    assert.equal((await callRoute(ctx, "/api/fact-memory/quality", { lang: "en" })).body.advice.summary, QUALITY_ADVICE_ALL_CLEAR.en);
    // Same signature, older stored label vs a changed report signature.
    writeQualityAdvice(dataDir, { reportSignature: "older-signature", policyVersion: QUALITY_ADVICE_POLICY_VERSION, generatedAt: "2026-12-23T01:00:00.000Z", reportDate: "2026-12-23", lang: "zh", summary: "旧", items: [] });
    const stale = await callRoute(ctx, "/api/fact-memory/quality", { lang: "zh" });
    assert.equal(stale.body.advice, null);
    assert.equal(stale.body.staleAdvice.reportDate, "2026-12-23");
    assert.equal((await callRoute(ctx, "/api/fact-memory/quality", { lang: "en" })).body.staleAdvice?.reportDate, "2026-12-23");
  } finally {
    ctx.__dispose();
  }
});

test("same-language advice requests share one call and another language queues behind it", async () => {
  const llm = deferredLlm();
  const { ctx } = boot({ llm, overrides: { extractModelRef: "fake/fake-model" } });
  try {
    const first = callRoute(ctx, "/api/fact-memory/quality-advice", { lang: "zh" });
    const second = callRoute(ctx, "/api/fact-memory/quality-advice", { lang: "zh" });
    await waitFor(() => llm.calls.length === 1, "first advice call did not start");
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(llm.calls.length, 1, "a second zh request joins the in-flight call");
    llm.release[0]();
    const [a, b] = await Promise.all([first, second]);
    assert.equal(a.body.ok, true);
    assert.equal(b.body.ok, true);
    assert.equal(a.body.advice.reportSignature, b.body.advice.reportSignature);
    assert.equal(llm.calls.length, 1);
    // Start a fresh zh run; an English request must wait rather than overlap it.
    const third = callRoute(ctx, "/api/fact-memory/quality-advice", { lang: "zh" });
    await waitFor(() => llm.calls.length === 2, "third advice call did not start");
    const fourth = callRoute(ctx, "/api/fact-memory/quality-advice", { lang: "en" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(llm.calls.length, 2, "a different language queues behind the active call");
    llm.release[1]();
    await waitFor(() => llm.calls.length === 3, "queued English advice call did not start");
    assert.match(String(llm.calls[2].system), /quality report advisor/);
    llm.release[2]();
    const [c, d] = await Promise.all([third, fourth]);
    assert.equal(c.body.ok, true);
    assert.equal(d.body.ok, true);
    assert.equal(d.body.advice.lang, "en");
  } finally {
    ctx.__dispose();
  }
});
