import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import plugin from "../index.js";
import { QUALITY_ADVICE_SCHEMA, buildQualityAdvicePrompt, parseQualityAdvice, readQualityAdvice } from "../src/quality-advice.js";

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
  assert.equal(parsed.items[1].command, "node scripts/eval-retrieval.mjs");
  assert.deepEqual(Object.keys(parsed.items[0]), ["severity", "title", "evidence", "advice", "command"]);
  assert.throws(() => parseQualityAdvice("not json at all"), /无法解析/);
  assert.throws(() => parseQualityAdvice(JSON.stringify({ summary: "", items: [] })), /为空/);
  // A missing summary falls back to the item titles instead of an empty card header.
  assert.equal(parseQualityAdvice(JSON.stringify({ items: [{ severity: "low", title: "A", advice: "B" }] })).summary, "A");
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
    assert.equal(first.body.advice.summary, "整体通过；提案队列有少量积压。");
    assert.equal(first.body.advice.model, "fake/fake-model");
    assert.equal(first.body.advice.reportSignature, first.body.report.signature);
    assert.equal(first.body.advice.items.length, 2);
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
