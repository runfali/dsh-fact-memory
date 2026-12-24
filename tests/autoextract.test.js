import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import plugin from "../index.js";
import { MemoryStore } from "../src/store.js";
import { EXTRACT_FAILURE, MERGE_SCHEMA, buildExtractPrompt, classifyExtractFailure, markUnanchoredEntities, mergeCandidates, normalizeCandidates, packChunks, pairTranscript, parseExtraction, parseMerge, shouldExtract, splitText } from "../src/autoextract.js";
import { callCustomText } from "../src/llm.js";
import { buildRepairPrompt, EXTRACT_SCHEMA, EXTRACT_SYSTEM } from "../src/autoextract.js";

test("the extract prompts keep rows instead of teaching the model to drop them", () => {
  // The old repair line said "Drop every row ... that has no verbatim evidence";
  // a paraphrasing model obeyed it, answered facts:[] and every retry failed the
  // same way (measured: six invalid rows with empty rejected_json).
  assert.match(String(EXTRACT_SYSTEM), /character for character/);
  const repair = buildRepairPrompt({ previous: "{}", error: "bad json", text: "源文本" });
  assert.ok(!/Drop every row/.test(repair), "the drop instruction must be gone");
  assert.match(repair, /keep the row/);
  assert.match(repair, /exact span/);
});

test("a fabricated first pass that repairs to an empty list keeps the first reasons and the model", async () => {
  // First pass invents a quote (rejected quote_not_in_source), the repair pass
  // answers facts:[]. The invalid report must still say WHY and WHO answered.
  const bad = JSON.stringify({
    facts: [{ entity: "e2e", predicate: "端口", value: "9911", confidence: 0.9, quote: "这句原文里根本没有" }],
  });
  const llm = scriptedLlm([bad, JSON.stringify({ facts: [] })]);
  const { ctx } = boot({ llm });
  const events = [userEvent("m1", "记住：e2e 服务的端口是 9911"), assistantEvent("好的")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, events[1]);
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  const run = await until(async () => {
    const queue = await postRoute(ctx, "/api/fact-memory/queue", {});
    return (queue.recent ?? []).find((row) => row.sessionId === session.id && row.seq === events.length) ?? null;
  });
  assert.equal(run.state, "invalid");
  const detail = await postRoute(ctx, "/api/fact-memory/extract-run", { id: run.id });
  assert.equal(detail.run.reason, "no candidate matched the schema");
  assert.ok((detail.run.rejected ?? []).some((r) => r.reason === "quote_not_in_source"),
    "the first pass's quote_not_in_source must survive in rejected_json");
  assert.notEqual(detail.run.model ?? "", "", "a non-ok run still records the model");
  ctx.__dispose();
});

const dirs = [];
function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), "fm-extract-"));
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

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(predicate, { timeoutMs = 2000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await predicate();
    if (value) return value;
    if (Date.now() > deadline) throw new Error("condition not reached");
    await wait(20);
  }
}

// ── pure helpers ─────────────────────────────────────────────────────────

test("the signal prefilter keeps a decision and drops small talk", () => {
  assert.equal(shouldExtract("记住：e2e 服务的端口是 9911"), true);
  assert.equal(shouldExtract("以后都用 pnpm 而不是 npm"), true);
  assert.equal(shouldExtract("你好"), false);
  assert.equal(shouldExtract("今天天气不错，适合散步"), false);
  // The same cues in English, plus the peer-system categories (standing
  // decisions, conventions, preferences, property-value bindings).
  assert.equal(shouldExtract("Remember: the e2e service port is 9911"), true);
  assert.equal(shouldExtract("From now on we use pnpm instead of npm"), true);
  assert.equal(shouldExtract("We decided to deploy the api on 10.0.0.5"), true);
  assert.equal(shouldExtract("统一用 pnpm，别再装 npm 了"), true);
  assert.equal(shouldExtract("the api port is 9911"), true);
  assert.equal(shouldExtract("订单服务的端口是 8123"), true);
  assert.equal(shouldExtract("这个版本看起来有点乱"), false);
  assert.equal(shouldExtract("hello there, how are you?"), false);
});

test("model output is parsed strictly and a broken answer is not a partial success", () => {
  const ok = parseExtraction('```json\n{"facts":[]}\n```');
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.facts, []);
  assert.equal(parseExtraction("no json here").ok, false);
  assert.equal(parseExtraction('{"facts":["nope"]}').ok, true);
  assert.equal(parseExtraction('{"items":[]}').ok, false);
});

test("a candidate whose quote is not in the input is dropped", () => {
  const source = "记住：e2e 服务的端口是 9911，以后不要再改了。";
  const { candidates, rejected } = normalizeCandidates(
    [
      { entity: "e2e", predicate: "端口", value: "9911", quote: "e2e 服务的端口是 9911", confidence: 0.9 },
      { entity: "e2e", predicate: "端口", value: "8080", quote: "端口改成 8080 了", confidence: 0.9 },
      { entity: "e2e", predicate: "端口", value: "9911", quote: "e2e 服务的端口是 9911", confidence: 0.9 },
      { entity: "", predicate: "端口", value: "9911", quote: "e2e 服务的端口是 9911" },
    ],
    source,
  );
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].value, "9911");
  assert.deepEqual(
    rejected.map((entry) => entry.reason),
    ["quote_not_in_source", "duplicate_in_batch", "missing_field"],
  );
});

test("low confidence becomes a proposal candidate, not a fact", () => {
  const source = "我觉得端口大概可能是 9911 吧";
  const { candidates } = normalizeCandidates(
    [{ entity: "e2e", predicate: "端口", value: "9911", quote: "端口大概可能是 9911", confidence: 0.4 }],
    source,
    { confidenceMin: 0.6 },
  );
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].pendingOnly, true);
  assert.equal(candidates[0].evidenceLevel, "unverified");
  assert.equal(candidates[0].modelConfidence, 0.4);
});

test("a candidate without a numeric confidence is pending with an unknown score", () => {
  const source = "svc 端口可能是 9901";
  const { candidates } = normalizeCandidates(
    [{ entity: "svc", predicate: "端口", value: "9901", quote: source }],
    source,
    { confidenceMin: 0.6 },
  );
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].pendingOnly, true);
  assert.equal(candidates[0].evidenceLevel, "unverified");
  assert.equal(candidates[0].modelConfidence, null);
  assert.equal(candidates[0].confidence, null);
});

test("a failure is classified by whether asking again can help", () => {
  assert.equal(
    classifyExtractFailure({ error: "write_failed: CHECK constraint failed: evidence_level IN ('explicit_user','confirmed_user','observed','unverified')" }),
    EXTRACT_FAILURE.DETERMINISTIC,
  );
  assert.equal(classifyExtractFailure({ error: "timeout" }), EXTRACT_FAILURE.TIMEOUT);
  assert.equal(classifyExtractFailure({ error: "custom model returned 502: connect-refused ECONNREFUSED" }), EXTRACT_FAILURE.NETWORK);
  assert.equal(classifyExtractFailure({ error: "disk full" }), EXTRACT_FAILURE.MODEL);
});

test("a below-bar candidate is proposed, never written with an invalid level", async () => {
  const answer = JSON.stringify({
    facts: [{ entity: "svc", entityType: "service", predicate: "端口", value: "9901", cardinality: "single", confidence: 0.4, quote: "svc 的端口大概是 9901" }],
  });
  const { ctx, dataDir } = boot({ llm: scriptedLlm([answer]) });
  const events = [userEvent("m1", "记住：svc 的端口大概是 9901")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");
  const store = MemoryStore.open({ dataDir });
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM facts WHERE value_text = ?").get("9901").n, 0);
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM proposals WHERE status = 'pending'").get().n, 1);
  const pending = store.db.prepare("SELECT model_confidence, confidence FROM proposals WHERE status = 'pending'").get();
  assert.equal(pending.model_confidence, 0.4);
  assert.equal(pending.confidence, 0.4);
  store.close();
  ctx.__dispose();
});

test("four English words are a property name, not a length violation", () => {
  // Regression: an English event produced "staging deployment status" (3 words)
  // and the character gate rejected it before the fact was ever stored.
  const source = "The dsh-fact-memory staging deployment status is deployed.";
  const { candidates, rejected } = normalizeCandidates(
    [{ entity: "dsh-fact-memory", predicate: "staging deployment status", value: "deployed", quote: "staging deployment status is deployed", confidence: 0.9 }],
    source,
  );
  assert.deepEqual(rejected, []);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].predicate, "staging deployment status");
});

test("extraction assigns each candidate a lifetime kind and states are single-valued", () => {
  assert.ok(EXTRACT_SCHEMA.properties.facts.items.required.includes("kind"));
  assert.deepEqual(EXTRACT_SCHEMA.properties.facts.items.properties.kind.enum, ["durable_fact", "state", "event"]);
  const prompt = buildExtractPrompt({ text: "测试结果和端口" });
  assert.match(prompt, /durable_fact/);
  assert.match(prompt, /state/);
  assert.match(prompt, /event/);
  const source = "记住：svc 的端口是 7001，测试通过 508 项，我刚刚修改了抽取逻辑。";
  const { candidates, rejected } = normalizeCandidates(
    [
      { entity: "svc", predicate: "端口", value: "7001", kind: "durable_fact", cardinality: "unknown", quote: "svc 的端口是 7001", confidence: 0.9 },
      { entity: "svc", predicate: "测试结果", value: "508 项通过", kind: "state", cardinality: "multi", quote: "测试通过 508 项", confidence: 0.9 },
      { entity: "svc", predicate: "修改内容", value: "修改了抽取逻辑", kind: "event", cardinality: "unknown", quote: "我刚刚修改了抽取逻辑", confidence: 0.9 },
    ],
    source,
  );
  assert.deepEqual(rejected, []);
  assert.deepEqual(candidates.map((item) => item.kind), ["durable_fact", "state", "event"]);
  assert.equal(candidates[0].cardinality, "unknown");
  assert.equal(candidates[1].cardinality, "single", "state always occupies a single-valued slot");
  assert.equal(candidates[2].cardinality, "unknown");
});

test("chunks keep whole messages and split on the budget", () => {
  const chunks = packChunks(
    [
      { seq: 1, text: "a".repeat(40) },
      { seq: 2, text: "b".repeat(40) },
      { seq: 3, text: "c".repeat(10) },
    ],
    { maxChars: 60 },
  );
  assert.equal(chunks.length, 2);
  assert.deepEqual(chunks[0].items.map((item) => item.seq), [1]);
  assert.deepEqual(chunks[1].items.map((item) => item.seq), [2, 3]);
});

test("a transcript is paired into question and answer turns", () => {
  const items = pairTranscript([
    { seq: 1, role: "user", text: "端口是多少？" },
    { seq: 2, role: "assistant", text: "8090" },
    { seq: 3, role: "user", text: "   " },
    { seq: 4, role: "system", text: "原文" },
  ]);
  assert.deepEqual(items.map((item) => item.text), ["【第1轮】\n问：端口是多少？\n答：8090", "原文"]);
  assert.equal(items[0].seq, 1);
  // parts is what lets a later stage tell who said which half of the turn.
  assert.deepEqual(items[0].parts, [
    { role: "user", text: "端口是多少？" },
    { role: "assistant", text: "8090" },
  ]);
});

test("a paired transcript is split on a round boundary, not between question and answer", () => {
  const round = (n) => `【第${n}轮】\n问：第${n}个问题？\n答：第${n}个回答。`;
  const text = [round(1), round(2), round(3)].join("\n\n");
  const parts = splitText(text, 40);
  assert.ok(parts.length > 1, "the text did not need splitting");
  assert.ok(parts[1].startsWith("【第2轮】"), `the cut landed inside a turn: ${parts[1].slice(0, 20)}`);
});

test("pairing reads the message body, not the extractor's role prefix", () => {
  const items = pairTranscript([
    { seq: 1, role: "user", text: "用户：端口是多少？", raw: "端口是多少？" },
    { seq: 2, role: "assistant", text: "助手：8090", raw: "8090" },
  ]);
  assert.equal(items[0].text, "【第1轮】\n问：端口是多少？\n答：8090");
});

test("packed chunks honour the caller's separator", () => {
  const chunks = packChunks(
    [
      { seq: 1, role: "user", text: "问：甲" },
      { seq: 2, role: "assistant", text: "答：乙" },
    ],
    { maxChars: 200, separator: "\n\n" },
  );
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].text, "问：甲\n\n答：乙");
});

// ── host context double ─────────────────────────────────────────────────

function fakeContext(config, { llm } = {}) {
  const contexts = [];
  const tools = new Map();
  const listeners = new Map();
  const agentListeners = new Map();
  const routes = [];
  const disposers = [];
  const agents = new Map();
  const scoped = {
    connection: { fetch: { register: (spec) => (routes.push(spec), () => {}) } },
    effect: (fn) => {
      const dispose = fn();
      if (typeof dispose === "function") disposers.push(dispose);
      return dispose;
    },
  };
  const ctx = {
    logger: { warn: () => {}, info: () => {}, debug: () => {} },
    effect: (fn) => {
      const dispose = fn();
      if (typeof dispose === "function") disposers.push(dispose);
      return dispose;
    },
    systemPrompt: { context: (spec) => (contexts.push(spec), () => {}), section: () => () => {} },
    tools: { register: (definition) => (tools.set(definition.name, definition), () => {}) },
    on: (event, handler) => {
      const list = listeners.get(event) ?? [];
      list.push(handler);
      listeners.set(event, list);
      return () => {};
    },
    get: (service) => {
      if (service === "agents") return { list: () => [...agents.values()] };
      if (service === "llm") return llm;
      return undefined;
    },
    inject: (names, callback) => {
      if (names.includes("connection")) callback(scoped);
    },
    __contexts: contexts,
    __tools: tools,
    __routes: routes,
    __agent: (id, session) => {
      const agent = {
        id,
        session,
        ctx: {
          on: (event, handler) => {
            const list = agentListeners.get(event) ?? [];
            list.push(handler);
            agentListeners.set(event, list);
            return () => {};
          },
        },
      };
      agents.set(id, agent);
      for (const handler of listeners.get("agent/created") ?? []) handler({ agent });
      return agent;
    },
    __preStep: () => agentListeners.get("agent/pre-step") ?? [],
    __agentDisposed: (id) => {
      for (const handler of listeners.get("agent/disposed") ?? []) handler({ agent: agents.get(id) ?? { id } });
    },
    __sessionEvent: (session, event) => {
      for (const handler of listeners.get("session/event") ?? []) handler(session, event);
    },
    __dispose: () => {
      for (const dispose of disposers) dispose();
    },
  };
  return ctx;
}

function fakeSession(events, header = {}) {
  const id = header.id ?? "sess-1";
  return {
    id,
    header: { id, ...header },
    get seq() {
      return events.length;
    },
    eventAt: (seq) => events[seq],
  };
}

const userEvent = (id, text) => ({ type: "user/message", data: { id, role: "user", content: [{ type: "text", text }], source: { kind: "user" } } });
const assistantEvent = (text) => ({ type: "assistant/message", data: { message: { role: "assistant", content: [{ type: "text", text }] } }, surfaceOp: "append" });
const turnEnd = (turn = 1, seq = 0) => ({ type: "turn/end", seq, data: { turn, reason: { kind: "stop" } } });
const toolCallEvent = (callId, name, args = {}) => ({ type: "tool/call", data: { turn: 1, step: 1, callId, name, arguments: args } });
const toolResultEvent = (callId, text, { isError = false } = {}) => ({
  type: "tool/result",
  data: { turn: 1, step: 2, toolCallId: callId, message: { content: [{ type: "text", text }], isError } },
});

/** Facts written for one value, with the evidence columns the token check sets. */
function evidenceRows(dataDir, value) {
  const store = MemoryStore.open({ dataDir });
  const rows = store.db
    .prepare("SELECT evidence_kind AS kind, evidence_miss AS miss FROM facts WHERE value_text = ?")
    .all(value);
  store.close();
  return rows;
}

function slowLlm(answers, delayMs) {
  const calls = [];
  let concurrent = 0;
  let maxConcurrent = 0;
  return {
    calls,
    get maxConcurrent() {
      return maxConcurrent;
    },
    stream(options) {
      calls.push(options);
      concurrent += 1;
      maxConcurrent = Math.max(maxConcurrent, concurrent);
      const answer = answers[Math.min(calls.length - 1, answers.length - 1)];
      return (async function* streamed() {
        await wait(delayMs);
        yield { type: "text-delta", text: answer };
        yield { type: "finish", reason: { kind: "stop" } };
        concurrent -= 1;
      })();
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
    injectDirectory: true,
    directoryBudget: 800,
    injectReminder: false,
    autoCapture: false,
    searchLimit: 5,
    backupBeforeExport: true,
    autoExtract: true,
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

async function postRoute(ctx, path, body) {
  const route = ctx.__routes.find((item) => item.path === path);
  const response = await route.fetch({
    headers: {
      get: (name) =>
        ({
          "content-type": "application/json",
          host: "127.0.0.1:1",
          origin: "http://127.0.0.1:1",
          "sec-fetch-site": "same-origin",
        })[name] ?? null,
    },
    text: async () => JSON.stringify(body ?? {}),
    json: async () => body ?? {},
  });
  return response.json();
}

const status = (ctx) => postRoute(ctx, "/api/fact-memory/status", {});

test("a turn ending in an answer triggers one extraction that writes a fact", async () => {
  const llm = scriptedLlm([
    JSON.stringify({
      facts: [
        {
          entity: "e2e",
          entityType: "service",
          predicate: "端口",
          value: "9911",
          cardinality: "single",
          confidence: 0.9,
          quote: "e2e 服务的端口是 9911",
        },
      ],
    }),
  ]);
  const { ctx, dataDir } = boot({ llm });
  const events = [
    userEvent("m1", "记住：e2e 服务的端口是 9911"),
    assistantEvent("好的，已记下。"),
  ];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  // The model selection arrives with a real step; extraction reuses it.
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: events[0].data.content ? [events[0].data] : [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [events[0].data] }),
  );
  ctx.__sessionEvent(session, events[1]);
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");

  const snapshot = await status(ctx);
  assert.equal(snapshot.extraction.enabled, true);
  assert.equal(snapshot.extraction.lastRun.saved, 1);

  // The turn-tail card reads this route: the summary must be anchored to the
  // seq the host hands the slot (the turn's closing node seq), or the card
  // silently disappears even though the pass saved facts.
  const turnSeq = events.length;
  // The queue tab reads its own route: once the pass settled, nothing may still
  // look in flight, and the finished pass must be listed with the same boundary.
  const queue = await postRoute(ctx, "/api/fact-memory/queue", {});
  assert.equal(queue.ok, true);
  assert.equal(queue.totals.active, 0, "a settled pass leaves nothing running");
  assert.equal(queue.recent[0]?.state, "ok");
  assert.equal(queue.recent[0]?.seq, turnSeq);
  assert.equal(queue.recent[0]?.saved, 1, "the finished row carries what the pass wrote");
  assert.ok(Number(queue.recent[0]?.durationMs) >= 0, "and how long it took");
  const activity = await postRoute(ctx, "/api/fact-memory/activity", { sessionId: session.id, seq: turnSeq, limit: 3 });
  assert.equal(activity.lastRun?.saved, 1);
  assert.equal(activity.lastRun?.toSeq, turnSeq);

  assert.equal(llm.calls.length, 1);
  assert.equal(llm.calls[0].maxTokens, 2048);
  assert.equal(llm.calls[0].temperature, 0);
  assert.equal(llm.calls[0].provider, "fake");
  assert.equal(llm.calls[0].tools, undefined);
  assert.match(llm.calls[0].messages[0].content[0].text, /e2e 服务的端口是 9911/);

  const store = MemoryStore.open({ dataDir });
  const rows = store.db.prepare("SELECT * FROM facts WHERE status = 'active'").all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].value_text, "9911");
  assert.equal(store.cursor("session", session.id).next_seq, 2);
  store.close();

  // A later turn's pass must not steal the earlier turn's card: the store is
  // authoritative and the in-memory "latest run" is only a fallback.
  events.push(userEvent("m2", "记住：e2e 服务的端口是 9911"));
  const secondSeq = session.seq;
  ctx.__sessionEvent(session, turnEnd(2, secondSeq));
  await until(async () => (await status(ctx)).extraction.lastRun?.snapshot?.toSeq === secondSeq);
  const again = await postRoute(ctx, "/api/fact-memory/activity", { sessionId: session.id, seq: turnSeq, limit: 3 });
  assert.equal(again.lastRun?.toSeq, turnSeq, "the earlier turn keeps its own summary");
});

test("the queue shows a pass inside the debounce window before it runs", async () => {
  const llm = scriptedLlm([JSON.stringify({ facts: [] })]);
  const { ctx } = boot({ llm, overrides: { extractDelayMs: 15_000 } });
  const events = [userEvent("m1", "记住：e2e 服务的端口是 9911"), assistantEvent("好的")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, events[1]);
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  const queue = await postRoute(ctx, "/api/fact-memory/queue", {});
  assert.equal(queue.config.enabled, true);
  assert.equal(queue.config.delayMs, 15000);
  assert.equal(queue.totals.waiting, 1, "the pass sits in the debounce window");
  assert.equal(queue.waiting[0].sessionId, session.id);
  assert.ok(queue.waiting[0].dueInMs > 0, "the page can count down to the pass");
  assert.equal(queue.totals.running, 0);
  // The turn card polls the activity route while the pass is still armed: the
  // debounce has to read as pending there too, or the card sees "nothing running,
  // nothing queued" and stops asking before the pass has started.
  const waitingActivity = await postRoute(ctx, "/api/fact-memory/activity", { sessionId: session.id, seq: events.length, limit: 3 });
  assert.equal(waitingActivity.extraction.enabled, true);
  assert.equal(waitingActivity.extraction.running, false);
  assert.equal(waitingActivity.extraction.queued, 0);
  assert.ok(waitingActivity.extraction.waiting, "the debounce is reported as pending");
  assert.ok(waitingActivity.extraction.waiting.dueInMs > 0);
  assert.equal(llm.calls.length, 0, "nothing has called the model yet");
  ctx.__dispose();
});

test("a transcript prompt is never captured as user input", async () => {
  const { ctx, dataDir } = boot({ overrides: { autoCapture: true } });
  ctx.__agent("session-summary");
  const transcript = [
    "USER: 记一下，dsh-fact-memory插件首轮开发完成，基础功能已实现",
    "",
    "ASSISTANT[tools: run_code]",
    "",
    "ASSISTANT: 已记录。页签上的数字是这四项之和，不打开页签也能看到「有没有东西在跑」。",
  ].join("\n");
  await ctx.__preStep()[0](
    {
      agent: { id: "session-summary" },
      messages: [{ id: "m1", source: { kind: "user" }, content: [{ type: "text", text: transcript }] }],
      step: 1,
    },
    async () => ({ kind: "enter", messages: [] }),
  );
  const store = MemoryStore.open({ dataDir });
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM facts").get().n, 0, "a transcript is not the user speaking");
  store.close();
  ctx.__dispose();
});

test("the model pass never reads a transcript prompt, but does read the reply", async () => {
  const llm = scriptedLlm([JSON.stringify({ facts: [] })]);
  const { ctx, dataDir } = boot({ llm });
  const transcript = [
    "USER: 记一下，dsh-fact-memory插件首轮开发完成",
    "",
    "ASSISTANT: 已记录。e2e 服务的端口是 9911。",
  ].join("\n");
  const events = [userEvent("m1", transcript), assistantEvent("已确认，e2e 服务的端口是 9911。")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => llm.calls.length > 0);
  const prompt = llm.calls[0].messages[0].content[0].text;
  assert.doesNotMatch(prompt, /USER:|ASSISTANT:|首轮开发完成/, "the compaction transcript is not conversation");
  assert.match(prompt, /答：已确认/, "the assistant's own report is read");
  await until(async () => ["ok", "skipped"].includes((await status(ctx)).extraction.lastRun?.status));
  const store = MemoryStore.open({ dataDir });
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM facts").get().n, 0);
  const run = store.extractRuns({ limit: 1 })[0];
  if (run) assert.doesNotMatch(String(store.extractRun({ id: run.id })?.inputText ?? ""), /USER:/);
  store.close();
  ctx.__dispose();
});

test("a whitelisted tool's output certifies the value it printed", async () => {
  const answer = JSON.stringify({
    facts: [
      { entity: "gpu", entityType: "host", predicate: "温度", value: "67°C", cardinality: "single", confidence: 0.9, quote: "查下来 GPU 温度是 67°C" },
    ],
  });
  const llm = scriptedLlm([answer]);
  const { ctx, dataDir } = boot({ llm });
  const events = [
    userEvent("m1", "记住：以后随时告诉我 GPU 现在的温度"),
    toolCallEvent("c1", "ops_bash", { command: "nvidia-smi --query-gpu=temperature.gpu" }),
    toolResultEvent("c1", "GPU 温度 67°C\n显存 8192MiB"),
    assistantEvent("查下来 GPU 温度是 67°C"),
  ];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");
  const prompt = llm.calls[0].messages[0].content[0].text;
  assert.doesNotMatch(prompt, /8192MiB/, "tool output never enters the prompt");
  assert.doesNotMatch(prompt, /nvidia-smi/, "tool arguments never enter the prompt");
  const rows = evidenceRows(dataDir, "67°C");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "tool_observed", "the printed temperature is the evidence");
  assert.equal(rows[0].miss, "");
  ctx.__dispose();
});

test("code execution output cannot certify a value only the assistant asserted", async () => {
  const answer = JSON.stringify({
    facts: [
      { entity: "gpu2", entityType: "host", predicate: "温度", value: "67°C", cardinality: "single", confidence: 0.9, quote: "查下来 GPU 温度是 67°C" },
    ],
  });
  const llm = scriptedLlm([answer]);
  const { ctx, dataDir } = boot({ llm });
  const events = [
    userEvent("m1", "记住：以后随时告诉我 GPU 现在的温度"),
    // run_code is not an evidence tool: its stdout is code the assistant wrote.
    toolCallEvent("c1", "run_code", { code: "console.log('GPU 温度 67°C')" }),
    toolResultEvent("c1", "GPU 温度 67°C"),
    assistantEvent("查下来 GPU 温度是 67°C"),
  ];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");
  const rows = evidenceRows(dataDir, "67°C");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "assistant_asserted");
  assert.match(String(rows[0].miss), /67°C/, "the token nobody else printed is named");
  ctx.__dispose();
});

test("a tool result is clipped before it can certify a value past the budget", async () => {
  const answer = JSON.stringify({
    facts: [
      { entity: "gpu3", entityType: "host", predicate: "温度", value: "42°C", cardinality: "single", confidence: 0.9, quote: "查下来 GPU 温度是 42°C" },
    ],
  });
  const llm = scriptedLlm([answer]);
  const { ctx, dataDir } = boot({ llm });
  // One result above the 1 MB clip: the printed value sits after the cut, so it
  // must not be readable as evidence.
  const events = [
    userEvent("m1", "记住：以后随时告诉我 GPU 现在的温度"),
    toolCallEvent("c1", "ops_bash", { command: "cat big.log" }),
    toolResultEvent("c1", `${"x".repeat(1_000_100)}\nGPU 温度 42°C`),
    assistantEvent("查下来 GPU 温度是 42°C"),
  ];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok", { timeoutMs: 8000 });
  const rows = evidenceRows(dataDir, "42°C");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "assistant_asserted", "a value past the clip was never read");
  assert.match(String(rows[0].miss), /42°C/);
  ctx.__dispose();
});

test("a negative claim only the assistant asserted waits as a proposal", async () => {
  const answer = JSON.stringify({
    facts: [
      { entity: "assistant", entityType: "service", predicate: "定位", value: "不是 AI", cardinality: "single", confidence: 0.9, quote: "它不是 AI" },
    ],
  });
  const llm = scriptedLlm([answer]);
  const { ctx, dataDir } = boot({ llm });
  const events = [userEvent("m1", "记住：记录一下它的定位"), assistantEvent("它不是 AI")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");
  const store = MemoryStore.open({ dataDir });
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM facts WHERE value_text = ?").get("不是 AI").n, 0, "an absence nobody measured is not a fact");
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM proposals WHERE status = 'pending'").get().n, 1);
  store.close();
  ctx.__dispose();
});

test("a session without eventAt is reported, not skipped past", async () => {
  const { ctx, dataDir } = boot({ llm: scriptedLlm([JSON.stringify({ facts: [] })]) });
  const session = { id: "sess-no-event", get seq() { return 1; } };
  ctx.__sessionEvent(session, turnEnd(1, 1));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "error");
  const st = await status(ctx);
  assert.match(String(st.extraction.lastRun.error), /session_events_unavailable/);
  const store = MemoryStore.open({ dataDir });
  assert.equal(store.cursor("session", "sess-no-event")?.next_seq ?? null, null, "the cursor must not move past unread messages");
  store.close();
  ctx.__dispose();
});

test("a write failure keeps the range for a retry instead of consuming it", async () => {
  const answer = JSON.stringify({ facts: [{ entity: "svc", entityType: "service", predicate: "端口", value: "9901", cardinality: "single", confidence: 0.9, quote: "svc 的端口是 9901" }] });
  const { ctx, dataDir } = boot({ llm: scriptedLlm([answer]) });
  const events = [userEvent("m1", "记住：svc 的端口是 9901")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  const original = MemoryStore.prototype.writeFact;
  MemoryStore.prototype.writeFact = () => { throw new Error("disk full"); };
  try {
    ctx.__sessionEvent(session, turnEnd(1, 1));
    await until(async () => (await status(ctx)).extraction.lastRun?.status === "error");
    const store = MemoryStore.open({ dataDir });
    assert.equal(store.cursor("session", session.id)?.next_seq ?? null, null, "the range was not written, so it is not consumed");
    const run = store.extractRuns({ limit: 1 })[0];
    assert.match(String(run?.reason), /write_failed/);
    store.close();
  } finally {
    MemoryStore.prototype.writeFact = original;
    ctx.__dispose();
  }
});

test("a fact in the assistant's report is extracted even when the user only asked for work", async () => {
  const answer = JSON.stringify({
    facts: [
      {
        entity: "orders",
        entityType: "service",
        predicate: "端口",
        value: "8123",
        cardinality: "single",
        confidence: 0.9,
        quote: "订单服务的端口是 8123",
      },
    ],
  });
  const llm = scriptedLlm([answer]);
  const { ctx, dataDir } = boot({ llm });
  const events = [userEvent("m1", "帮我看下订单服务跑在哪个端口"), assistantEvent("查到了，订单服务的端口是 8123")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");
  const prompt = llm.calls[0].messages[0].content[0].text;
  assert.match(prompt, /问：帮我看下/, "the user's instruction is kept as context");
  assert.match(prompt, /答：查到了/, "the assistant's report is read too");
  const store = MemoryStore.open({ dataDir });
  const row = store.db
    .prepare("SELECT e.name AS entity, f.predicate AS predicate, f.value_text AS value, f.evidence_kind AS kind, f.model_confidence AS model_confidence FROM facts f JOIN entities e ON e.id = f.entity_id")
    .get();
  assert.equal(row?.entity, "orders");
  assert.equal(row?.value, "8123");
  assert.equal(row?.kind, "assistant_asserted");
  assert.equal(row?.model_confidence, 0.9);
  const source = store.db
    .prepare("SELECT s.role AS role FROM fact_sources s JOIN facts f ON f.id = s.fact_id LIMIT 1")
    .get();
  assert.equal(source?.role, "assistant", "the trail says who actually said it");
  store.close();
  ctx.__dispose();
});

test("a deterministic write failure is parked, not retried", async () => {
  const answer = JSON.stringify({ facts: [{ entity: "svc", entityType: "service", predicate: "端口", value: "9901", cardinality: "single", confidence: 0.9, quote: "svc 的端口是 9901" }] });
  const { ctx, dataDir } = boot({ llm: scriptedLlm([answer]) });
  const events = [userEvent("m1", "记住：svc 的端口是 9901")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  const original = MemoryStore.prototype.writeFact;
  MemoryStore.prototype.writeFact = () => {
    throw new Error("CHECK constraint failed: evidence_level IN ('explicit_user','confirmed_user','observed','unverified')");
  };
  try {
    ctx.__sessionEvent(session, turnEnd(1, 1));
    await until(() => {
      const store = MemoryStore.open({ dataDir });
      const advanced = (store.cursor("session", session.id)?.next_seq ?? null) !== null;
      store.close();
      return advanced;
    });
    const store = MemoryStore.open({ dataDir });
    const parked = store.pending({ status: "waiting" });
    assert.equal(parked.length, 1, "the range is parked for a human");
    assert.match(String(parked[0].reason), /write_failed/);
    const run = store.extractRuns({ limit: 1 })[0];
    assert.equal(run.status, "error");
    assert.equal(run.errorCode, "write_failed");
    assert.ok(run.model, "an error run names the model that was asked");
    assert.ok(run.provider, "and its provider");
    assert.ok(run.attempt >= 1);
    store.close();
  } finally {
    MemoryStore.prototype.writeFact = original;
    ctx.__dispose();
  }
});

test("parking a range clears the retry timer an earlier attempt armed", async () => {
  const bad = JSON.stringify({ facts: [{ entity: "e2e", predicate: "端口", value: "9911", confidence: 0.9, quote: "这句原文里根本没有" }] });
  const good = JSON.stringify({ facts: [{ entity: "svc", entityType: "service", predicate: "端口", value: "9901", cardinality: "single", confidence: 0.9, quote: "svc 的端口是 9901" }] });
  // First pass: an unverifiable answer spends its answer and repair calls and
  // arms the 60s retry. Second pass: a deterministic write failure parks the
  // range and must cancel that timer instead of letting it wake on consumed text.
  const llm = scriptedLlm([bad, bad, good]);
  const { ctx, dataDir } = boot({ llm });
  const events = [userEvent("m1", "记住：e2e 服务的端口是 9911"), assistantEvent("好的")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  const realSetTimeout = globalThis.setTimeout;
  const realClearTimeout = globalThis.clearTimeout;
  const armed = [];
  const cleared = [];
  globalThis.setTimeout = (fn, ms, ...args) => {
    // Other plugin timers also use a 60s cadence; only the extraction retry
    // timer is under test here.
    if (ms === 60000 && String(new Error().stack).includes("scheduleRetry")) {
      const handle = { fakeRetry: true, unref() {} };
      armed.push(handle);
      return handle;
    }
    return realSetTimeout(fn, ms, ...args);
  };
  globalThis.clearTimeout = (handle) => {
    if (handle?.fakeRetry) {
      cleared.push(handle);
      return;
    }
    return realClearTimeout(handle);
  };
  const originalWriteFact = MemoryStore.prototype.writeFact;
  try {
    ctx.__sessionEvent(session, events[1]);
    ctx.__sessionEvent(session, turnEnd(1, events.length));
    await until(async () => (await status(ctx)).extraction.lastRun?.status === "invalid");
    assert.equal(armed.length, 1, "the unverifiable first pass arms one retry timer");
    assert.equal((await postRoute(ctx, "/api/fact-memory/queue", {})).totals.retrying, 1);
    MemoryStore.prototype.writeFact = () => {
      throw new Error("CHECK constraint failed: evidence_level IN ('explicit_user','confirmed_user','observed','unverified')");
    };
    events.push(userEvent("m2", "记住：svc 的端口是 9901"), assistantEvent("已记下 svc 端口 9901。"));
    ctx.__sessionEvent(session, events[2]);
    ctx.__sessionEvent(session, events[3]);
    ctx.__sessionEvent(session, turnEnd(2, events.length));
    await until(async () => {
      const store = MemoryStore.open({ dataDir });
      const advanced = (store.cursor("session", session.id)?.next_seq ?? null) === events.length;
      store.close();
      return advanced;
    }, { timeoutMs: 4000 });
    const store = MemoryStore.open({ dataDir });
    const parked = store.pending({ status: "waiting" });
    assert.equal(parked.length, 1, "the deterministic failure parked the range");
    assert.match(String(parked[0].reason), /write_failed/);
    store.close();
    assert.deepEqual(cleared, [armed[0]], "parking cancelled the timer armed by the earlier attempt");
    const queue = await postRoute(ctx, "/api/fact-memory/queue", {});
    assert.equal(queue.totals.retrying, 0);
    assert.equal(queue.totals.waiting, 0);
  } finally {
    MemoryStore.prototype.writeFact = originalWriteFact;
    globalThis.setTimeout = realSetTimeout;
    globalThis.clearTimeout = realClearTimeout;
    ctx.__dispose();
  }
});

test("a retried extraction reuses the event it already wrote instead of duplicating it", async () => {
  const answer = JSON.stringify({
    facts: [
      { entity: "svc", entityType: "service", predicate: "修改内容", value: "修改了抽取逻辑", kind: "event", cardinality: "unknown", confidence: 0.9, quote: "我刚刚修改了抽取逻辑" },
      { entity: "svc", entityType: "service", predicate: "端口", value: "7001", kind: "durable_fact", cardinality: "unknown", confidence: 0.9, quote: "svc 的端口是 7001" },
    ],
  });
  const { ctx, dataDir } = boot({ llm: scriptedLlm([answer]) });
  const events = [userEvent("m1", "记住：svc 的端口是 7001"), assistantEvent("我刚刚修改了抽取逻辑。")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  const realSetTimeout = globalThis.setTimeout;
  const realClearTimeout = globalThis.clearTimeout;
  const armed = [];
  globalThis.setTimeout = (fn, ms, ...args) => {
    if (ms === 60000 && String(new Error().stack).includes("scheduleRetry")) {
      const handle = { fakeRetry: true, fn, unref() {} };
      armed.push(handle);
      return handle;
    }
    return realSetTimeout(fn, ms, ...args);
  };
  globalThis.clearTimeout = (handle) => {
    if (handle?.fakeRetry) return;
    return realClearTimeout(handle);
  };
  const originalWriteFact = MemoryStore.prototype.writeFact;
  let failures = 1;
  MemoryStore.prototype.writeFact = function (...args) {
    if (failures > 0) {
      failures -= 1;
      throw new Error("disk full");
    }
    return originalWriteFact.apply(this, args);
  };
  try {
    ctx.__sessionEvent(session, events[1]);
    ctx.__sessionEvent(session, turnEnd(1, events.length));
    await until(async () => (await status(ctx)).extraction.lastRun?.status === "error");
    assert.equal(armed.length, 1, "a transient write failure armed one retry");
    let store = MemoryStore.open({ dataDir });
    assert.equal(store.listEvents({ limit: 10 }).length, 1, "the event was appended before the later candidate failed");
    assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM facts WHERE value_text = ?").get("7001").n, 0);
    store.close();
    MemoryStore.prototype.writeFact = originalWriteFact;
    armed[0].fn();
    await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok", { timeoutMs: 4000 });
    store = MemoryStore.open({ dataDir });
    assert.equal(store.listEvents({ limit: 10 }).length, 1, "the retry replayed the event key instead of appending a duplicate");
    assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM facts WHERE value_text = ?").get("7001").n, 1);
    assert.equal(store.cursor("session", session.id)?.next_seq, events.length);
    store.close();
  } finally {
    MemoryStore.prototype.writeFact = originalWriteFact;
    globalThis.setTimeout = realSetTimeout;
    globalThis.clearTimeout = realClearTimeout;
    ctx.__dispose();
  }
});

test("a quote that spans the question and the answer is filed under the answer", async () => {
  const answer = JSON.stringify({
    facts: [
      {
        entity: "orders",
        entityType: "service",
        predicate: "端口",
        value: "8123",
        cardinality: "single",
        confidence: 0.9,
        quote: "帮我看下订单服务跑在哪个端口\n答：查到了，订单服务的端口是 8123",
      },
    ],
  });
  const llm = scriptedLlm([answer]);
  const { ctx, dataDir } = boot({ llm });
  const events = [userEvent("m1", "帮我看下订单服务跑在哪个端口"), assistantEvent("查到了，订单服务的端口是 8123")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");
  const store = MemoryStore.open({ dataDir });
  const source = store.db
    .prepare("SELECT s.role AS role FROM fact_sources s JOIN facts f ON f.id = s.fact_id LIMIT 1")
    .get();
  assert.equal(source?.role, "assistant", "the claim is what the answer said, not what the question asked");
  store.close();
  ctx.__dispose();
});

test("with the assistant switch off only the user's words are read", async () => {
  const llm = scriptedLlm([JSON.stringify({ facts: [] })]);
  const { ctx, dataDir } = boot({ llm, overrides: { extractIncludeAssistant: false } });
  const events = [userEvent("m1", "帮我看下订单服务跑在哪个端口"), assistantEvent("查到了，订单服务的端口是 8123")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "skipped");
  assert.equal(llm.calls.length, 0, "the assistant's report alone must not trigger a pass");
  assert.equal((await status(ctx)).extraction.lastRun.reason, "no_signal");
  const store = MemoryStore.open({ dataDir });
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM facts").get().n, 0);
  store.close();
  ctx.__dispose();
});

test("when the model will read a message, the rule path stays silent", async () => {
  const llm = scriptedLlm([
    JSON.stringify({
      facts: [
        { entity: "e2e", entityType: "service", predicate: "端口", value: "9911", cardinality: "single", confidence: 0.9, quote: "e2e 服务的端口是 9911" },
      ],
    }),
  ]);
  const { ctx, dataDir } = boot({ llm, overrides: { autoCapture: true } });
  const events = [userEvent("m1", "e2e 服务的端口是 9911"), assistantEvent("好的")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    {
      agent: { id: session.id },
      messages: [{ id: "m1", source: { kind: "user" }, content: [{ type: "text", text: "e2e 服务的端口是 9911" }] }],
      step: 1,
      modelSelection: { provider: "fake", model: "fake-model" },
    },
    async () => ({ kind: "enter", messages: [] }),
  );
  const before = MemoryStore.open({ dataDir });
  assert.equal(
    before.db.prepare("SELECT COUNT(*) AS n FROM facts").get().n,
    0,
    "the rule path must not write what the model pass will read",
  );
  before.close();
  ctx.__sessionEvent(session, events[1]);
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");
  const after = MemoryStore.open({ dataDir });
  const rows = after.db.prepare("SELECT value_text, evidence_level FROM facts WHERE status = 'active'").all();
  assert.equal(rows.length, 1, "one statement is one fact");
  assert.equal(rows[0].value_text, "9911");
  assert.equal(rows[0].evidence_level, "observed");
  after.close();
  ctx.__dispose();
});

test("a real user message still captures with autoCapture on", async () => {
  const { ctx, dataDir } = boot({ overrides: { autoCapture: true } });
  ctx.__agent("session-1");
  await ctx.__preStep()[0](
    {
      agent: { id: "session-1" },
      messages: [{ id: "m1", source: { kind: "user" }, content: [{ type: "text", text: "记住：e2e 服务的端口是 9911" }] }],
      step: 1,
    },
    async () => ({ kind: "enter", messages: [] }),
  );
  const store = MemoryStore.open({ dataDir });
  const rows = store.db.prepare("SELECT value_text FROM facts WHERE status = 'active'").all();
  assert.equal(rows.length, 1, "the transcript guard must not block real input");
  assert.equal(rows[0].value_text, "9911");
  store.close();
  ctx.__dispose();
});

test("a delegated subagent session is neither auto-captured nor auto-extracted", async () => {
  const llm = scriptedLlm([JSON.stringify({ facts: [{ entity: "alpha", predicate: "端口", value: "7001", quote: "alpha 的端口是 7001", confidence: 0.9 }] })]);
  const { ctx, dataDir } = boot({ llm, overrides: { autoCapture: true } });
  const events = [userEvent("m1", "记住：alpha 的端口是 7001"), assistantEvent("好")];
  const session = fakeSession(events, { origin: "subagent", delegationDepth: 1, parentSession: "parent-1" });
  ctx.__agent(session.id, session);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [events[0].data], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await wait(50);
  assert.equal(llm.calls.length, 0, "a worker transcript must not reach the extractor");
  assert.equal((await status(ctx)).extraction.lastRun, null);
  const store = MemoryStore.open({ dataDir });
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM facts WHERE status='active'").get().n, 0, "the rule path must stay silent too");
  store.close();
  ctx.__dispose();
});

test("a second turn only sends the new text", async () => {
  const llm = scriptedLlm([JSON.stringify({ facts: [] })]);
  const { ctx } = boot({ llm });
  const events = [userEvent("m1", "记住：e2e 服务的端口是 9911"), assistantEvent("好")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, events[1]);
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");
  const firstPrompt = llm.calls[0].messages[0].content[0].text;

  events.push(userEvent("m2", "以后都用 pnpm 装依赖"), assistantEvent("好"));
  ctx.__sessionEvent(session, turnEnd(2, session.seq));
  await until(async () => llm.calls.length === 2);
  const secondPrompt = llm.calls[1].messages[0].content[0].text;
  assert.match(firstPrompt, /9911/);
  assert.match(secondPrompt, /pnpm/);
  assert.doesNotMatch(secondPrompt, /9911/);
});

test("small talk is skipped without a model call and still advances the cursor", async () => {
  const llm = scriptedLlm([JSON.stringify({ facts: [] })]);
  // Pure prefilter: the fallback pass is covered by its own test below.
  const { ctx } = boot({ llm, overrides: { extractFallbackTurns: 0 } });
  const events = [userEvent("m1", "你好，随便聊聊"), assistantEvent("你好")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "skipped");
  assert.equal(llm.calls.length, 0);
  const snapshot = await status(ctx);
  assert.equal(snapshot.extraction.lastRun.reason, "no_signal");

  // A pass that saved nothing is still a finished pass: the turn card has to
  // see that so it can stop waiting instead of polling forever.
  const activity = await postRoute(ctx, "/api/fact-memory/activity", { sessionId: session.id, seq: events.length, limit: 3 });
  assert.equal(activity.lastRun, null);
  assert.equal(activity.extraction.running, false);
  assert.ok(activity.extraction.settledSeq >= events.length, "the settled seq covers the triggering turn");
});

test("signal-free text is kept and read by the model once the fallback turns run out", async () => {
  const llm = scriptedLlm([JSON.stringify({ facts: [] })]);
  const { ctx } = boot({ llm });
  const events = [userEvent("m1", "我们用的是 8123"), assistantEvent("好")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  // The provider comes from the agent's own model selection, so a pass with no
  // pre-step has nobody to ask; register it the way a real turn would.
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "skipped");
  assert.equal(llm.calls.length, 0, "the first signal-free turn is deferred, not sent");

  events.push(userEvent("m2", "这台机器跑得还行"), assistantEvent("嗯"));
  const secondSeq = session.seq;
  ctx.__sessionEvent(session, turnEnd(2, secondSeq));
  await until(async () => (await status(ctx)).extraction.lastRun?.snapshot?.toSeq === secondSeq);
  assert.equal(llm.calls.length, 0, "the second one still waits");

  // The third pass is the safety net: the model finally reads the whole stretch
  // instead of the words being dropped for lacking a magic word.
  events.push(userEvent("m3", "今天先这样"), assistantEvent("好"));
  const thirdSeq = session.seq;
  ctx.__sessionEvent(session, turnEnd(3, thirdSeq));
  await until(async () => llm.calls.length > 0);
  assert.match(llm.calls[0].messages[0].content[0].text, /8123/);
});

test("after three failures the range becomes a pending item and the cursor advances", async () => {
  const failing = {
    calls: 0,
    stream() {
      this.calls += 1;
      return (async function* broken() {
        yield { type: "finish", reason: { kind: "error", failure: { message: "connection reset" } } };
      })();
    },
  };
  const { ctx, dataDir } = boot({ llm: failing });
  const events = [userEvent("m1", "记住：e2e 服务的端口是 9911"), assistantEvent("好")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  // createExtraction fails before the cursor moves; the retry is a new trigger.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    ctx.__sessionEvent(session, turnEnd(attempt + 1, session.seq));
    await wait(60);
  }
  const store = MemoryStore.open({ dataDir });
  const pending = store.pending({ status: "waiting" });
  assert.equal(pending.length, 1);
  assert.match(pending[0].reason, /auto_extract_failed/);
  assert.equal(store.cursor("session", session.id).next_seq, 2);
  store.close();
});

test("a fallback model takes attempts 4-6 before the range is parked", async () => {
  const models = [];
  const failing = {
    stream(options) {
      models.push(`${options.provider}/${options.model}`);
      return (async function* broken() {
        yield { type: "finish", reason: { kind: "error", failure: { message: "connection reset" } } };
      })();
    },
  };
  const { ctx, dataDir } = boot({
    llm: failing,
    // Only the fallback pick changes; the primary stays the session's own model.
    overrides: { extractFallbackModelRef: "alt/backup-model" },
  });
  const events = [userEvent("m1", "记住：e2e 服务的端口是 9911"), assistantEvent("好")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  // Each turn boundary is a new attempt on the same unread range.
  for (let attempt = 1; attempt <= 9; attempt += 1) {
    ctx.__sessionEvent(session, turnEnd(attempt, session.seq));
    await until(async () => {
      const run = (await status(ctx)).extraction.lastRun;
      return models.length >= attempt && (run?.attempt === attempt || run?.status === "pending");
    });
  }
  assert.deepEqual(models, [
    "fake/fake-model",
    "fake/fake-model",
    "fake/fake-model",
    "alt/backup-model",
    "alt/backup-model",
    "alt/backup-model",
    "fake/fake-model",
    "fake/fake-model",
    "fake/fake-model",
  ]);
  // Nine calls is the whole budget: only now does the range wait for a human.
  const store = MemoryStore.open({ dataDir });
  try {
    const waiting = store.pending({ status: "waiting" });
    assert.equal(waiting.length, 1);
    assert.match(waiting[0].reason, /auto_extract_failed/);
    assert.equal(store.cursor("session", session.id).next_seq, 2);
  } finally {
    store.close();
    ctx.__dispose();
  }
});

test("the fallback extraction model has its own picked thinking effort", async () => {
  const calls = [];
  const failing = {
    stream(options) {
      calls.push(options);
      return (async function* broken() {
        yield { type: "finish", reason: { kind: "error", failure: { message: "connection reset" } } };
      })();
    },
  };
  const { ctx } = boot({
    llm: failing,
    overrides: { extractFallbackModelRef: "alt/backup-model", extractReasoningEffort: "low", extractFallbackReasoningEffort: "high" },
  });
  const events = [userEvent("m1", "记住：e2e 服务的端口是 9911"), assistantEvent("好")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    ctx.__sessionEvent(session, turnEnd(attempt, session.seq));
    await until(async () => {
      const run = (await status(ctx)).extraction.lastRun;
      return calls.length >= attempt && (run?.attempt === attempt || run?.status === "pending");
    });
  }
  try {
    assert.equal(calls.length, 6);
    for (const call of calls.slice(0, 3)) {
      assert.equal(call.provider, "fake");
      assert.equal(call.reasoningEffort, "low");
      assert.equal(call.maxTokens, 6144);
    }
    for (const call of calls.slice(3, 6)) {
      assert.equal(call.provider, "alt");
      assert.equal(call.model, "backup-model");
      assert.equal(call.reasoningEffort, "high");
      assert.equal(call.maxTokens, 6144, "fallback effort opens the thinking budget");
    }
  } finally {
    ctx.__dispose();
  }
});

test("a host ref left in an old config does not rotate once the switch says none", async () => {
  const models = [];
  const failing = {
    stream(options) {
      models.push(`${options.provider}/${options.model}`);
      return (async function* broken() {
        yield { type: "finish", reason: { kind: "error", failure: { message: "connection reset" } } };
      })();
    },
  };
  const { ctx, dataDir } = boot({
    llm: failing,
    // Upgraded configs keep the ref; the switch is what decides, and the card
    // greys the ref row out in this mode, so it cannot be what runs.
    overrides: { extractFallbackModelRef: "alt/backup-model", extractFallbackSource: "none" },
  });
  const events = [userEvent("m1", "记住：e2e 服务的端口是 9911"), assistantEvent("好")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    ctx.__sessionEvent(session, turnEnd(attempt, session.seq));
    await until(async () => {
      const run = (await status(ctx)).extraction.lastRun;
      return models.length >= attempt && (run?.attempt === attempt || run?.status === "pending");
    });
  }
  assert.deepEqual(models, ["fake/fake-model", "fake/fake-model", "fake/fake-model", "fake/fake-model"]);
  const store = MemoryStore.open({ dataDir });
  try {
    assert.equal(store.pending({ status: "waiting" }).length, 1, "the old four-call budget parks the range");
  } finally {
    store.close();
    ctx.__dispose();
  }
});

test("the manual route extracts a pasted text through the same validation", async () => {
  const llm = scriptedLlm([
    JSON.stringify({
      facts: [
        { entity: "aml", predicate: "端口", value: "7803", confidence: 0.9, quote: "aml 的端口是 7803" },
        { entity: "aml", predicate: "端口", value: "7801", confidence: 0.9, quote: "这句话原文里没有" },
      ],
    }),
  ]);
  const { ctx } = boot({ llm });
  ctx.__agent("sess-manual");
  await ctx.__preStep()[0](
    { agent: { id: "sess-manual" }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  const payload = await postRoute(ctx, "/api/fact-memory/extract", { text: "记住：aml 的端口是 7803" });
  assert.equal(payload.ok, true);
  assert.equal(payload.status, "ok");
  assert.equal(payload.saved, 1);
  assert.equal(payload.rejected, 1);
});

test("two turns in one session run FIFO: no overlap, second sees only its own text", async () => {
  const llm = slowLlm([JSON.stringify({ facts: [] }), JSON.stringify({ facts: [] })], 80);
  const { ctx } = boot({ llm });
  const events = [userEvent("m1", "记住：e2e 服务的端口是 9911"), assistantEvent("好")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  events.push(userEvent("m2", "以后都用 pnpm 装依赖"), assistantEvent("好"));
  ctx.__sessionEvent(session, turnEnd(2, events.length));

  await until(async () => {
    const snapshot = await status(ctx);
    return llm.calls.length === 2 && snapshot.extraction.running === 0 && snapshot.extraction.queued === 0;
  });
  assert.equal(llm.maxConcurrent, 1, "a session must not run two passes at once");
  assert.match(llm.calls[0].messages[0].content[0].text, /9911/);
  assert.match(llm.calls[1].messages[0].content[0].text, /pnpm/);
  assert.doesNotMatch(llm.calls[1].messages[0].content[0].text, /9911/);
});

test("different sessions are allowed to run in parallel", async () => {
  const llm = slowLlm([JSON.stringify({ facts: [] }), JSON.stringify({ facts: [] })], 80);
  const { ctx } = boot({ llm });
  const eventsA = [userEvent("a1", "记住：alpha 的端口是 7001"), assistantEvent("好")];
  const eventsB = [userEvent("b1", "记住：beta 的端口是 7002"), assistantEvent("好")];
  const sessionA = fakeSession(eventsA);
  const sessionB = fakeSession(eventsB);
  sessionA.id = "sess-a";
  sessionB.id = "sess-b";
  for (const session of [sessionA, sessionB]) {
    ctx.__agent(session.id);
    await ctx.__preStep()[0](
      { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
      async () => ({ kind: "enter", messages: [] }),
    );
    ctx.__sessionEvent(session, turnEnd(1, session.seq));
  }
  await until(() => llm.calls.length === 2);
  assert.equal(llm.maxConcurrent, 2, "sessions must not serialise against each other");
});

test("disposing an agent flushes a pass that is still waiting on the delay", async () => {
  const llm = scriptedLlm([JSON.stringify({ facts: [] })]);
  const { ctx } = boot({ llm, overrides: { extractDelayMs: 60_000 } });
  const events = [userEvent("m1", "记住：e2e 服务的端口是 9911"), assistantEvent("好")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  ctx.__agentDisposed(session.id);
  await until(() => llm.calls.length === 1);
});

// ── custom endpoint ─────────────────────────────────────────────────────

test("a custom endpoint that streams anyway still yields its text", async () => {
  const server = createServer((request, response) => {
    request.resume();
    request.on("end", () => {
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.write(`data: ${JSON.stringify({ choices: [{ delta: { content: '{"facts"' } }] })}\n\n`);
      response.write(`data: ${JSON.stringify({ choices: [{ delta: { content: ":[]}" } }] })}\n\n`);
      response.write("data: [DONE]\n\n");
      response.end();
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const port = server.address().port;
    const text = await callCustomText(
      { baseUrl: `http://127.0.0.1:${port}/v1`, model: "small", apiKeyEnv: "" },
      { system: "s", prompt: "p", timeoutMs: 5000 },
    );
    assert.equal(text, '{"facts":[]}');
  } finally {
    server.close();
  }
});

test("the custom endpoint is called with JSON mode and its text comes back", async () => {
  let seen = null;
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      seen = JSON.parse(body);
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ choices: [{ message: { content: '{"facts":[]}' } }] }));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  try {
    const text = await callCustomText(
      { baseUrl: `http://127.0.0.1:${port}/v1`, model: "small", apiKeyEnv: "" },
      { system: "s", prompt: "p", timeoutMs: 5000 },
    );
    assert.equal(text, '{"facts":[]}');
    assert.equal(seen.model, "small");
    assert.equal(seen.temperature, 0);
    assert.deepEqual(seen.response_format, { type: "json_object" });
    assert.equal(seen.messages[0].role, "system");
  } finally {
    server.close();
  }
});

test("one oversized message is cut at the chunk budget instead of becoming one huge prompt", () => {
  const huge = "记住：" + "x".repeat(5000);
  const chunks = packChunks([{ seq: 1, text: huge }], { maxChars: 1000 });
  assert.equal(chunks.length, 1);
  assert.ok(chunks[0].text.length <= 1000, `chunk was ${chunks[0].text.length} chars`);
  assert.match(chunks[0].text, /已截断/);
});

test("merging chunks folds duplicates and reports value collisions", () => {
  const base = (value, chunk, confidence = 0.8) => ({
    entity: { name: "svc", type: "service" },
    predicate: "端口",
    value,
    cardinality: "single",
    qualifiers: {},
    scope: "global",
    confidence,
    quote: `svc 端口 ${value}`,
    sources: [chunk],
  });
  const merged = mergeCandidates([base("8080", 0, 0.6), base("8080", 1, 0.9), base("9090", 1)]);
  assert.equal(merged.candidates.length, 2);
  assert.equal(merged.duplicates, 1);
  assert.equal(merged.collisions.length, 1);
  const first = merged.candidates.find((candidate) => candidate.value === "8080");
  assert.deepEqual(first.sources, [0, 1]);
  assert.equal(first.confidence, 0.9);
  assert.equal(first.quotes.length, 1);
});

test("a merge answer may not invent a value outside the candidates it cites", () => {
  const candidates = [
    { entity: { name: "svc", type: "service" }, predicate: "端口", value: "8080", cardinality: "single", qualifiers: {}, confidence: 0.8, sources: [0], quotes: [] },
  ];
  const invented = parseMerge(JSON.stringify({ facts: [{ entity: "svc", predicate: "端口", value: "9999", sources: [0] }] }), candidates);
  assert.equal(invented.ok, false);
  const outOfRange = parseMerge(JSON.stringify({ facts: [{ entity: "svc", predicate: "端口", value: "8080", sources: [3] }] }), candidates);
  assert.equal(outOfRange.ok, false);
  const good = parseMerge(JSON.stringify({ facts: [{ entity: "svc", predicate: "端口", value: "8080", sources: [0], confidence: 0.7 }] }), candidates);
  assert.equal(good.ok, true);
  assert.equal(good.candidates[0].value, "8080");
  // A bare array is documented as acceptable; it must not crash on `parsed.facts`.
  const bare = parseMerge(JSON.stringify([{ entity: "svc", predicate: "端口", value: "8080", sources: [0] }]), candidates);
  assert.equal(bare.ok, true);
  // The strict schema must require sources: without them the merge is unusable.
  assert.deepEqual(MERGE_SCHEMA.properties.facts.items.required, ["entity", "predicate", "value", "sources"]);
});

test("a merged claim keeps the kind and cardinality of the candidate that owns it", () => {
  const candidates = [
    { entity: { name: "svc", type: "service" }, predicate: "端口", value: "7001", kind: "durable_fact", cardinality: "unknown", qualifiers: {}, confidence: 0.9, sources: [0], quotes: [] },
    { entity: { name: "svc", type: "service" }, predicate: "运行状态", value: "运行中", kind: "state", cardinality: "single", qualifiers: {}, confidence: 0.9, sources: [1], quotes: [] },
  ];
  const merged = parseMerge(JSON.stringify({ facts: [{ entity: "svc", predicate: "运行状态", value: "运行中", sources: [0, 1], confidence: 0.9 }] }), candidates);
  assert.equal(merged.ok, true);
  assert.equal(merged.candidates[0].kind, "state", "kind follows the cited candidate that owns predicate+value, not sources[0]");
  assert.equal(merged.candidates[0].cardinality, "single");
  assert.equal(merged.candidates[0].predicate, "运行状态");
});

test("one pass covers two chunks, applies once, and advances past both", async () => {
  const llm = scriptedLlm([
    JSON.stringify({ facts: [{ entity: "alpha", entityType: "project", predicate: "端口", value: "7001", cardinality: "single", confidence: 0.9, quote: "alpha 的端口是 7001" }] }),
    JSON.stringify({ facts: [{ entity: "beta", entityType: "project", predicate: "端口", value: "7002", cardinality: "single", confidence: 0.9, quote: "beta 的端口是 7002" }] }),
  ]);
  const { ctx, dataDir } = boot({ llm, overrides: { extractMaxChars: 500, extractChunksPerPass: 2 } });
  const pad = "说明文字".repeat(160);
  const events = [
    userEvent("m1", `记住：alpha 的端口是 7001。${pad}`),
    userEvent("m2", `记住：beta 的端口是 7002。${pad}`),
  ];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(2, 2));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");

  assert.equal(llm.calls.length, 2, "one model call per chunk");
  assert.equal((await status(ctx)).extraction.lastRun.snapshot.chunks, 2);
  const store = MemoryStore.open({ dataDir });
  const rows = store.db.prepare("SELECT value_text FROM facts WHERE status = 'active' ORDER BY value_text").all();
  assert.deepEqual(rows.map((row) => row.value_text), ["7001", "7002"]);
  assert.equal(store.cursor("session", session.id).next_seq, 2);
  store.close();
});


test("a model merge runs on duplicated chunks and reports modelMerged", async () => {
  const first = JSON.stringify({
    facts: [
      { entity: "alpha", entityType: "project", predicate: "端口", value: "7001", cardinality: "single", confidence: 0.9, quote: "alpha 的端口是 7001" },
      { entity: "beta", entityType: "project", predicate: "端口", value: "7002", cardinality: "single", confidence: 0.9, quote: "beta 的端口是 7002" },
    ],
  });
  const second = JSON.stringify({
    facts: [{ entity: "alpha", entityType: "project", predicate: "端口", value: "7001", cardinality: "single", confidence: 0.9, quote: "alpha 的端口是 7001" }],
  });
  const merge = JSON.stringify({
    facts: [
      { entity: "alpha", predicate: "端口", value: "7001", sources: [0], confidence: 0.9 },
      { entity: "beta", predicate: "端口", value: "7002", sources: [1], confidence: 0.9 },
    ],
  });
  const llm = scriptedLlm([first, second, merge]);
  const { ctx, dataDir } = boot({ llm, overrides: { extractMaxChars: 500, extractChunksPerPass: 2, extractMerge: true } });
  const pad = "说明文字".repeat(160);
  const events = [
    userEvent("m1", `记住：alpha 的端口是 7001，beta 的端口是 7002。${pad}`),
    userEvent("m2", `记住：alpha 的端口是 7001。${pad}`),
  ];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(2, 2));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");
  assert.equal(llm.calls.length, 3, "two extraction calls plus one merge call");
  assert.equal((await status(ctx)).extraction.lastRun.modelMerged, true, "the merge answer must be the one applied");
  const store = MemoryStore.open({ dataDir });
  const rows = store.db.prepare("SELECT value_text FROM facts WHERE status = 'active' ORDER BY value_text").all();
  assert.deepEqual(rows.map((row) => row.value_text), ["7001", "7002"]);
  store.close();
  ctx.__dispose();
});

test("a model merge that lowers confidence sends the claim to review instead of auto-writing", async () => {
  const first = JSON.stringify({
    facts: [
      { entity: "alpha", entityType: "project", predicate: "端口", value: "7001", cardinality: "single", confidence: 0.9, quote: "alpha 的端口是 7001" },
      { entity: "beta", entityType: "project", predicate: "端口", value: "7002", cardinality: "single", confidence: 0.9, quote: "beta 的端口是 7002" },
    ],
  });
  const second = JSON.stringify({ facts: [{ entity: "alpha", entityType: "project", predicate: "端口", value: "7001", cardinality: "single", confidence: 0.4, quote: "alpha 的端口是 7001" }] });
  const merge = JSON.stringify({
    facts: [
      { entity: "alpha", predicate: "端口", value: "7001", sources: [0], confidence: 0.4 },
      { entity: "beta", predicate: "端口", value: "7002", sources: [1], confidence: 0.9 },
    ],
  });
  const llm = scriptedLlm([first, second, merge]);
  const { ctx, dataDir } = boot({ llm, overrides: { extractMaxChars: 500, extractChunksPerPass: 2, extractMerge: true } });
  const pad = "说明文字".repeat(160);
  const session = fakeSession([userEvent("m1", `记住：alpha 的端口是 7001，beta 的端口是 7002。${pad}`), userEvent("m2", `记住：alpha 的端口是 7001。${pad}`)]);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(2, 2));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");
  assert.equal(llm.calls.length, 3, "two extraction calls plus one merge call");
  const store = MemoryStore.open({ dataDir });
  try {
    const facts = store.db.prepare("SELECT value_text FROM facts WHERE status = 'active'").all();
    assert.deepEqual(facts.map((row) => row.value_text), ["7002"], "merged low confidence must not auto-write");
    const proposal = store.db.prepare("SELECT model_confidence, confidence, kind, status FROM proposals").get();
    assert.equal(proposal?.status, "pending");
    assert.equal(proposal?.model_confidence, 0.4);
    assert.equal(proposal?.confidence, 0.4);
  } finally {
    store.close();
    ctx.__dispose();
  }
});

test("a signal in one chunk does not drop the signal-free chunks of the same range", async () => {
  const llm = scriptedLlm([
    JSON.stringify({ facts: [{ entity: "alpha", entityType: "project", predicate: "端口", value: "7001", cardinality: "single", confidence: 0.9, quote: "alpha 的端口是 7001" }] }),
    JSON.stringify({ facts: [{ entity: "beta", entityType: "project", predicate: "端口", value: "7002", cardinality: "single", confidence: 0.9, quote: "beta 用的是 7002" }] }),
  ]);
  const { ctx, dataDir } = boot({ llm, overrides: { extractMaxChars: 500, extractChunksPerPass: 2 } });
  const pad = "说明文字".repeat(60);
  const events = [
    userEvent("m1", `记住：alpha 的端口是 7001。${pad}`),
    userEvent("m2", `beta 用的是 7002。${pad}`),
  ];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(2, 2));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");

  assert.equal(llm.calls.length, 2, "the whole range is read once a signal is found");
  const store = MemoryStore.open({ dataDir });
  const rows = store.db.prepare("SELECT value_text FROM facts WHERE status = 'active' ORDER BY value_text").all();
  assert.deepEqual(rows.map((row) => row.value_text), ["7001", "7002"]);
  store.close();
  ctx.__dispose();
});

test("with thinking off the host is asked for the cheapest effort and falls back when refused", async () => {
  const calls = [];
  let attempt = 0;
  const llm = {
    stream(options) {
      calls.push(options);
      attempt += 1;
      const refuse = attempt === 1;
      return (async function* streamed() {
        if (refuse) {
          const error = new Error("reasoning effort unsupported");
          error.code = "UNSUPPORTED_REASONING_EFFORT";
          throw error;
        }
        yield { type: "text-delta", text: JSON.stringify({ facts: [{ entity: "svc", entityType: "service", predicate: "端口", value: "6001", cardinality: "single", confidence: 0.9, quote: "svc 端口 6001" }] }) };
        yield { type: "finish", reason: { kind: "stop" } };
      })();
    },
  };
  const { ctx, dataDir } = boot({ llm });
  const events = [userEvent("m1", "记住：svc 端口 6001"), assistantEvent("好")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");

  assert.equal(calls[0].reasoningEffort, "none");
  assert.equal(calls[1].reasoningEffort, "off");
  const store = MemoryStore.open({ dataDir });
  assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM facts WHERE status='active'").get().n, 1);
  store.close();
});

test("a custom endpoint is told not to think and retried without that field when rejected", async () => {
  const bodies = [];
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      const parsed = JSON.parse(body);
      bodies.push(parsed);
      if (parsed.enable_thinking !== undefined || parsed.reasoning_effort !== undefined) {
        response.writeHead(400, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: { message: "unknown field enable_thinking" } }));
        return;
      }
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ choices: [{ message: { content: '{"facts":[]}' } }] }));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const port = server.address().port;
    const text = await callCustomText(
      { baseUrl: `http://127.0.0.1:${port}/v1`, model: "small", apiKeyEnv: "" },
      { system: "s", prompt: "p", timeoutMs: 5000, thinking: false },
    );
    assert.equal(text, '{"facts":[]}');
    // full (every spelling, rejected) → legacy (OpenAI pair + thinking, rejected)
    // → thinking (DeepSeek's field alone, accepted).
    assert.equal(bodies.length, 3);
    assert.deepEqual(bodies[0].chat_template_kwargs, { enable_thinking: false });
    assert.equal(bodies[0].enable_thinking, false);
    assert.equal(bodies[0].reasoning_effort, "none");
    assert.equal(bodies[1].chat_template_kwargs, undefined);
    assert.equal(bodies[1].enable_thinking, false);
    assert.deepEqual(bodies[2].thinking, { type: "disabled" });
    assert.equal(bodies[2].enable_thinking, undefined);
    assert.equal(bodies[2].reasoning_effort, undefined);
  } finally {
    server.close();
  }
});

test("splitting a long text keeps every character and stays under the budget", () => {
  const text = `${"甲".repeat(300)}。${"乙".repeat(300)}。${"丙".repeat(300)}。`;
  const parts = splitText(text, 350);
  assert.ok(parts.length >= 3);
  assert.equal(parts.join(""), text);
  assert.ok(parts.every((part) => part.length <= 350));
});

test("an unusable answer gets exactly one repair call before the range is marked invalid", async () => {
  const llm = scriptedLlm([
    "我抽到了两条事实：svc 的端口是 6101。",
    JSON.stringify({ facts: [{ entity: "svc", entityType: "service", predicate: "端口", value: "6101", cardinality: "single", confidence: 0.9, quote: "svc 的端口是 6101" }] }),
  ]);
  const { ctx, dataDir } = boot({ llm });
  const events = [userEvent("m1", "记住：svc 的端口是 6101"), assistantEvent("好")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");
  assert.equal(llm.calls.length, 2, "one extraction call plus one repair");
  // Behaviour, not wording: the repair call must hand the model its own answer
  // back together with the source text and the required JSON shape.
  const repair = llm.calls[1].messages[0].content[0].text;
  assert.match(repair, /svc 的端口是 6101/, "the repair call carries the source text back");
  assert.match(repair, /"facts":\[\{/, "the repair call restates the JSON shape");
  const store = MemoryStore.open({ dataDir });
  assert.equal(store.db.prepare("SELECT value_text FROM facts WHERE status='active'").get().value_text, "6101");
  store.close();
});

test("the queue page still lists the last ten passes after a restart", async () => {
  // The queue page is read when the user suspects the plugin is dead — usually
  // right after a restart. The list therefore has to come from the store, not
  // from the in-memory counters that the restart just wiped.
  const dataDir = tempDir();
  const seed = MemoryStore.open({ dataDir });
  for (let index = 0; index < 12; index += 1) {
    seed.recordExtractRun({
      sessionId: `s-${index}`,
      sessionTitle: `会话 ${index}`,
      status: index === 11 ? "skipped" : "ok",
      reason: index === 11 ? "no_candidates" : "",
      saved: index,
      toSeq: index * 10,
      durationMs: 1200,
      at: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
    });
  }
  seed.close();

  const { ctx } = boot({ dataDir });
  const queue = await postRoute(ctx, "/api/fact-memory/queue", {});
  assert.equal(queue.ok, true);
  assert.equal(queue.recent.length, 10, "ten persisted rows, not an empty page");
  assert.equal(queue.recent[0].sessionId, "s-11", "newest first");
  assert.equal(queue.recent[0].state, "skipped");
  assert.equal(queue.recent[0].reason, "no_candidates");
  assert.equal(queue.recent[0].title, "会话 11", "the title survives the restart too");
  assert.equal(queue.recent[0].durationMs, 1200);
  assert.equal(queue.recent[9].sessionId, "s-2");
  ctx.__dispose();
});

test("the extraction prompt reuses the subjects that already exist", () => {
  const prompt = buildExtractPrompt({ text: "端口从 7801 改成 7802", knownEntities: ["支付服务", "  ", "支付服务", "订单服务"] });
  assert.match(prompt, /【已经记过的主体/);
  assert.equal((prompt.match(/支付服务/g) ?? []).length, 1, "a repeated known name is listed once");
  assert.equal((prompt.match(/订单服务/g) ?? []).length, 1);
  assert.equal(buildExtractPrompt({ text: "端口从 7801 改成 7802" }).includes("已经记过"), false, "no hint when nothing is known");
  const many = Array.from({ length: 100 }, (_, index) => `服务${index}`);
  const listed = buildExtractPrompt({ text: "x", knownEntities: many });
  assert.ok((listed.match(/服务\d+/g) ?? []).length > 40, "the hint list is not cut at table row 40");
  assert.match(listed, /服务99/, "the last known subject still reaches the prompt");
});

test("the extraction prompt anchors the subject this session already records", () => {
  const prompt = buildExtractPrompt({
    text: "M2 也请开始",
    knownEntities: ["dsh-fact-memory", "asset"],
    sessionSubject: "asset",
  });
  assert.match(prompt, /【本会话此前记录的主体/);
  assert.ok(prompt.includes("asset"), "the session subject reaches the prompt");
});

test("a known entity the text never names is proposed, not auto-written", () => {
  const candidate = {
    entity: { name: "dsh-fact-memory", type: "project" },
    predicate: "最新提交",
    value: "433e30c",
    confidence: 0.9,
    evidenceLevel: "observed",
    pendingOnly: false,
  };
  const [mismatch] = markUnanchoredEntities([candidate], {
    text: "M2 也请开始",
    knownEntities: ["dsh-fact-memory", "asset"],
    sessionSubject: "asset",
  });
  assert.equal(mismatch.pendingOnly, true, "a different project is not written as a fact");
  assert.equal(mismatch.pendingReason, "entity_not_named_in_text");

  const [anchored] = markUnanchoredEntities([{ ...candidate, entity: { name: "asset", type: "project" } }], {
    text: "M2 也请开始",
    knownEntities: ["dsh-fact-memory", "asset"],
    sessionSubject: "asset",
  });
  assert.equal(anchored.pendingOnly, false, "the session subject is allowed even when the text omits it");
});

test("a spelling variant of a known entity is guarded by its canonical name", () => {
  const candidate = {
    entity: { name: "dsh-amazon-image-studio插件", type: "project" },
    predicate: "unit测试通过数",
    value: "96",
    confidence: 0.9,
    evidenceLevel: "observed",
    pendingOnly: false,
  };
  const [mismatch] = markUnanchoredEntities([candidate], {
    text: "web-custom 的测试从 172 变成 96",
    knownEntities: ["dsh-amazon-image-studio", "dsh-web-custom"],
    sessionSubject: "dsh-web-custom",
  });
  assert.equal(mismatch.pendingOnly, true, "a canonical twin must not slip past the guard");
  assert.equal(mismatch.pendingReason, "entity_not_named_in_text");

  const [named] = markUnanchoredEntities([candidate], {
    text: "dsh-amazon-image-studio 的测试是 96",
    knownEntities: ["dsh-amazon-image-studio", "dsh-web-custom"],
    sessionSubject: "dsh-web-custom",
  });
  assert.equal(named.pendingOnly, false, "an explicit known spelling still anchors the fact");

  const [viaAlias] = markUnanchoredEntities([{ ...candidate, entity: { name: "windows-mcp", type: "project" } }], {
    text: "web-custom 的测试从 172 变成 96",
    knownEntities: ["dsh-windows-mcp", "dsh-web-custom"],
    knownAliases: [{ alias: "windows-mcp", entity: "dsh-windows-mcp" }],
    sessionSubject: "dsh-web-custom",
  });
  assert.equal(viaAlias.pendingOnly, true, "an alias of another subject is guarded too");
});

test("an anchored candidate drops a stale pending mark from an earlier chunk", () => {
  const candidate = {
    entity: { name: "dsh-amazon-image-studio插件", type: "project" },
    predicate: "unit测试通过数",
    value: "96",
    confidence: 0.9,
    evidenceLevel: "observed",
    pendingOnly: true,
    pendingReason: "entity_not_named_in_text",
  };
  const [named] = markUnanchoredEntities([candidate], {
    text: "dsh-amazon-image-studio 的测试是 96",
    knownEntities: ["dsh-amazon-image-studio", "dsh-web-custom"],
    sessionSubject: "dsh-web-custom",
  });
  assert.equal(named.pendingOnly, undefined, "a named spelling must clear the old pending flag");
  assert.equal(named.pendingReason, undefined);

  const [subjectAllowed] = markUnanchoredEntities([candidate], {
    text: "M2 也请开始",
    knownEntities: ["dsh-amazon-image-studio", "dsh-web-custom"],
    sessionSubject: "dsh-amazon-image-studio",
  });
  assert.equal(subjectAllowed.pendingOnly, undefined, "the session subject must clear it too");

  const lowConfidence = { ...candidate, confidence: 0.4, modelConfidence: 0.4, evidenceLevel: "unverified", pendingOnly: true };
  assert.equal(markUnanchoredEntities([lowConfidence], { text: "dsh-amazon-image-studio 的测试是 96", knownEntities: ["dsh-amazon-image-studio"], sessionSubject: "dsh-web-custom" })[0].pendingOnly, true, "an anchored entity never clears a low-confidence pending gate");
  const anchoredLow = { ...lowConfidence, pendingReason: "entity_not_named_in_text" };
  assert.equal(markUnanchoredEntities([anchoredLow], { text: "dsh-amazon-image-studio 的测试是 96", knownEntities: ["dsh-amazon-image-studio"], sessionSubject: "dsh-web-custom" })[0].pendingOnly, true, "releasing an anchor keeps the low-confidence pending gate");
});

test("merge keeps the first flags, and the full-text guard releases them", () => {
  const base = {
    entity: { name: "dsh-amazon-image-studio插件", type: "project" },
    predicate: "unit测试通过数",
    value: "96",
    confidence: 0.9,
    evidenceLevel: "observed",
  };
  const merged = mergeCandidates([
    { ...base, pendingOnly: true, pendingReason: "entity_not_named_in_text", sources: [0], quote: "172 变成 96" },
    { ...base, sources: [1], quote: "dsh-amazon-image-studio 的测试是 96" },
  ]);
  assert.equal(merged.candidates.length, 1);
  assert.equal(merged.candidates[0].pendingOnly, true, "merge keeps the first candidate's flags");
  const [released] = markUnanchoredEntities(merged.candidates, {
    text: "dsh-amazon-image-studio 的测试是 96",
    knownEntities: ["dsh-amazon-image-studio", "dsh-web-custom"],
    sessionSubject: "dsh-web-custom",
  });
  assert.equal(released.pendingOnly, undefined, "the merged candidate is released by the full text");
});

test("the extraction prompt carries the subject this session already recorded", async () => {
  const answer = JSON.stringify({
    facts: [
      {
        entity: "dsh-fact-memory",
        entityType: "project",
        predicate: "待办",
        value: "M3",
        cardinality: "single",
        confidence: 0.9,
        quote: "M2 也请开始",
      },
    ],
  });
  const llm = scriptedLlm([answer]);
  const { ctx, dataDir } = boot({ llm });
  const store = MemoryStore.open({ dataDir });
  store.writeFact({
    entity: { name: "dsh-fact-memory", type: "project" },
    predicate: "版本",
    value: "0.10.0",
  });
  store.writeFact({
    entity: { name: "asset", type: "project" },
    predicate: "阶段",
    value: "M2",
    source: {
      sourceType: "session",
      namespace: "extract",
      sessionId: "sess-1",
      seq: 1,
      messageId: "m0",
      role: "user",
      quote: "asset 阶段 M2",
      evidenceHash: "asset-m2",
    },
  });
  store.close();

  const events = [userEvent("m1", "记住：M2 也请开始")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => llm.calls.length > 0);
  const prompt = llm.calls[0].messages[0].content[0].text;
  assert.match(prompt, /【本会话此前记录的主体/);
  assert.match(prompt, /asset/, "the session subject reaches the prompt");
  await until(async () => ["ok", "skipped", "invalid"].includes((await status(ctx)).extraction.lastRun?.status));
  const after = MemoryStore.open({ dataDir });
  assert.equal(after.db.prepare("SELECT COUNT(*) AS n FROM facts").get().n, 2, "the mismatched subject is queued, not written");
  assert.equal(
    after.db.prepare("SELECT COUNT(*) AS n FROM proposals WHERE status = 'pending'").get().n,
    1,
    "the mismatch is waiting for a human",
  );
  after.close();
  ctx.__dispose();
});

test("the extraction prompt reuses predicate names without closing the vocabulary", () => {
  const prompt = buildExtractPrompt({
    text: "dsh-fact-memory 的检查通过了",
    knownEntities: ["dsh-fact-memory"],
    knownPredicates: ["测试结果", "版本", "  ", "测试结果", "带,逗号"],
    entityPredicates: [{ entity: "dsh-fact-memory", predicates: ["测试结果", "目录 token 上限"] }],
  });
  assert.match(prompt, /【已经用过的属性名/);
  assert.match(prompt, /【命名规则】/);
  assert.equal((prompt.match(/测试结果/g) ?? []).length, 1, "global and anchor hints dedupe");
  assert.doesNotMatch(prompt, /带,逗号/, "invalid predicate shapes are not fed back");
  const plain = buildExtractPrompt({ text: "x", knownEntities: ["a"] });
  assert.equal(plain.includes("已经用过的属性名"), false);
  assert.equal(plain.includes("命名规则"), false);
});

test("autoExtract with no usable model does not silence the rule path", async () => {
  const { ctx, dataDir } = boot({ overrides: { autoCapture: true, autoExtract: true } });
  ctx.__agent("session-1");
  await ctx.__preStep()[0](
    {
      agent: { id: "session-1" },
      messages: [{ id: "m1", source: { kind: "user" }, content: [{ type: "text", text: "e2e 服务的端口是 9911" }] }],
      step: 1,
    },
    async () => ({ kind: "enter", messages: [] }),
  );
  const store = MemoryStore.open({ dataDir });
  const rows = store.db.prepare("SELECT value_text FROM facts WHERE status = 'active'").all();
  assert.equal(rows.length, 1, "a switch without a model must not lose the sentence");
  assert.equal(rows[0].value_text, "9911");
  store.close();
  ctx.__dispose();
});

// ── a schema verdict is not a failed pass ────────────────────────────────
// The model answered, every field was there and the quote was verbatim; the
// ledger's own shape gate refused the property name. Retrying that range cannot
// change the verdict, and doing it anyway is what kept the queue badge on 1 with
// the cursor frozen behind the refused text.
test("a candidate the shape gate refuses is consumed, not retried forever", async () => {
  const refused = JSON.stringify({
    facts: [
      {
        entity: "事实记忆插件",
        entityType: "project",
        // "修复" is still a change event: it reports what a commit did. The state
        // form of the same verb ("上线状态") is a property and is covered below.
        predicate: "修复",
        value: "2026-11-13 正式开始上线使用",
        cardinality: "single",
        confidence: 0.9,
        quote: "事实记忆插件经过多轮开发",
      },
    ],
  });
  // One refused pass spends two calls: the answer, then the repair attempt.
  const llm = scriptedLlm([refused, refused]);
  const { ctx, dataDir } = boot({ llm });
  const events = [
    userEvent("m1", "记住：事实记忆插件经过多轮开发、调试、测试，于今天正式开始上线使用。"),
    assistantEvent("记下了。"),
  ];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, events[1]);
  ctx.__sessionEvent(session, turnEnd(1, events.length));

  const run = await until(async () => {
    const queue = await postRoute(ctx, "/api/fact-memory/queue", {});
    return (queue.recent ?? []).find((row) => row.sessionId === session.id && row.seq === events.length) ?? null;
  });
  assert.equal(run.state, "skipped", "a shape refusal is a decision about the text, not a failed pass");
  assert.equal(run.reason, "policy_rejected");

  const queue = await postRoute(ctx, "/api/fact-memory/queue", {});
  assert.equal(queue.totals.retrying, 0, "no retry is armed for text the same model will refuse again");
  assert.equal(queue.totals.active, 0, "and nothing looks in flight on the queue tab");

  const detail = await postRoute(ctx, "/api/fact-memory/extract-run", { id: run.id });
  assert.equal(detail.ok, true);
  // Two passes, one refused row each: the count is the model being refused
  // twice, not one verdict. Pre-aggregating the rows upstream used to collapse
  // this to 1 and hide how many candidates were actually thrown away.
  assert.deepEqual(
    detail.run.rejected,
    [{ reason: "predicate_is_change_event", count: 2 }],
    "the reason the scope refused it is still readable, and counted per pass",
  );

  const store = MemoryStore.open({ dataDir });
  assert.equal(store.cursor("session", session.id).next_seq, events.length, "the refused range sits behind the cursor");
  store.close();
  ctx.__dispose();
});

// The compound form is the fact the changelog was standing in for: a pass that finds
// it must store it instead of refusing the answer as a change event.
test("a state property is stored, not refused as a change event", async () => {
  const answer = JSON.stringify({
    facts: [
      {
        entity: "dsh-fact-memory",
        entityType: "project",
        predicate: "上线状态",
        value: "2026-11-13 正式开始上线使用",
        cardinality: "single",
        confidence: 0.9,
        quote: "于今天正式开始上线使用",
      },
    ],
  });
  const llm = scriptedLlm([answer]);
  const { ctx } = boot({ llm });
  const events = [
    userEvent("m1", "记住：事实记忆插件经过多轮开发、调试、测试，于今天正式开始上线使用。"),
    assistantEvent("记下了。"),
  ];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, events[1]);
  ctx.__sessionEvent(session, turnEnd(1, events.length));

  const run = await until(async () => {
    const queue = await postRoute(ctx, "/api/fact-memory/queue", {});
    return (queue.recent ?? []).find((row) => row.sessionId === session.id && row.seq === events.length) ?? null;
  });
  assert.equal(run.state, "ok", "the candidate is a property, so the pass succeeds");
  assert.equal(run.saved, 1);
  const facts = await postRoute(ctx, "/api/fact-memory/facts", { query: "dsh-fact-memory", limit: 5 });
  assert.ok(
    (facts.items ?? []).some((fact) => fact.predicate === "上线状态"),
    "the state reaches the library instead of dying on the gate",
  );
  ctx.__dispose();
});

test("a fabricated quote is still a model failure and still retries", async () => {
  const bad = JSON.stringify({
    facts: [{ entity: "e2e", predicate: "端口", value: "9911", confidence: 0.9, quote: "这句原文里根本没有" }],
  });
  const llm = scriptedLlm([bad, bad]);
  const { ctx } = boot({ llm });
  const events = [userEvent("m1", "记住：e2e 服务的端口是 9911"), assistantEvent("好的")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, events[1]);
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  const run = await until(async () => {
    const queue = await postRoute(ctx, "/api/fact-memory/queue", {});
    return (queue.recent ?? []).find((row) => row.sessionId === session.id && row.seq === events.length) ?? null;
  });
  assert.equal(run.state, "invalid", "an unverifiable answer is not a verdict about the text");
  const queue = await postRoute(ctx, "/api/fact-memory/queue", {});
  assert.equal(queue.totals.retrying, 1, "a genuine model failure still waits out its retry");
  ctx.__dispose();
});

// ── a turn the assistant classified itself ───────────────────────────────
// memory_write already decided what this turn was worth keeping, so asking a second
// model about the same text is how the library ends up with two spellings of one
// fact — the near-identical pair the user then sees twice.
test("a turn the tool wrote into is consumed without a second model pass", async () => {
  // The only scripted answer is for the *second* turn: the first turn must never
  // reach the model at all, so the answer at index 0 is the one turn two consumes.
  const llm = scriptedLlm([
    JSON.stringify({
      facts: [
        {
          entity: "e2e-2",
          entityType: "service",
          predicate: "端口",
          value: "7801",
          cardinality: "single",
          confidence: 0.9,
          quote: "另一个端口是 7801",
        },
      ],
    }),
  ]);
  const { ctx, dataDir } = boot({ llm });
  const events = [userEvent("m1", "记住：e2e 服务的端口是 9911")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [events[0].data], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [events[0].data] }),
  );
  // The assistant stores the triple itself, then finishes the turn.
  const write = ctx.__tools.get("memory_write");
  const receipt = await write.execute({ entity: "事实记忆插件", predicate: "环境", value: "生产" }, { agent: { session } });
  assert.equal(receipt.outcome, "saved");
  events.push(assistantEvent("好的，已记下。"));
  ctx.__sessionEvent(session, events[1]);
  const turnSeq = events.length;
  ctx.__sessionEvent(session, turnEnd(1, turnSeq));

  const snapshot = await until(async () => {
    const value = await status(ctx);
    return value.extraction.lastRun?.reason === "manual_capture" ? value : null;
  });
  assert.equal(snapshot.extraction.lastRun.status, "skipped");
  assert.equal(llm.calls.length, 0, "the model is never asked about a turn the assistant already stored");
  assert.equal(
    MemoryStore.open({ dataDir }).cursor("session", session.id).next_seq,
    turnSeq,
    "the turn is consumed, so no later pass can re-read it",
  );

  // The card still reports what the turn kept; the count comes from the tool.
  const activity = await postRoute(ctx, "/api/fact-memory/activity", { sessionId: session.id, seq: turnSeq, limit: 3 });
  assert.equal(activity.lastRun?.status, "manual_capture");
  assert.equal(activity.lastRun?.saved, 1);
  assert.equal(activity.lastRun?.toSeq, turnSeq);
  assert.equal(activity.extraction.lastStatus, "manual_capture");

  // One shot: a turn with no tool write goes back to the normal pass.
  events.push(userEvent("m2", "记住：另一个端口是 7801"), assistantEvent("好"));
  ctx.__sessionEvent(session, turnEnd(2, session.seq));
  const second = await until(async () => {
    const value = await status(ctx);
    return value.extraction.lastRun?.snapshot?.toSeq === session.seq ? value : null;
  });
  assert.equal(llm.calls.length, 1, "the next turn goes back to the model");
  assert.equal(second.extraction.lastRun.saved, 1, "and the pass writes what it finds");
  ctx.__dispose();
});

// ── the turn card for a fact written through the tool ────────────────────
test("a fact written by the tool still gets its turn card", async () => {
  const accepted = JSON.stringify({
    facts: [
      {
        entity: "e2e",
        entityType: "service",
        predicate: "端口",
        value: "9911",
        cardinality: "single",
        confidence: 0.9,
        quote: "e2e 服务的端口是 9911",
      },
    ],
  });
  const llm = scriptedLlm([accepted]);
  const { ctx } = boot({ llm });
  const events = [userEvent("m1", "记住：e2e 服务的端口是 9911"), assistantEvent("好的")];
  const session = fakeSession(events);
  ctx.__agent(session.id);
  await ctx.__preStep()[0](
    { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  ctx.__sessionEvent(session, events[1]);
  ctx.__sessionEvent(session, turnEnd(1, events.length));
  await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");

  // The next turn writes its fact through the tool after many messages, so no pass
  // has run over this turn and there is no summary for it at all. The session's
  // *latest* run is the previous turn's pass — returning that unconditionally is
  // what made the card compare two distant seqs and draw nothing.
  for (let index = 0; index < 38; index += 1) events.push(assistantEvent("调用工具"));
  const write = ctx.__tools.get("memory_write");
  const receipt = await write.execute({ entity: "事实记忆插件", predicate: "环境", value: "生产" }, { agent: { session } });
  assert.equal(receipt.outcome, "saved");

  const turnSeq = session.seq;
  const activity = await postRoute(ctx, "/api/fact-memory/activity", { sessionId: session.id, seq: turnSeq, limit: 3 });
  assert.equal(activity.lastRun?.status, "derived", "the card is derived from the facts this turn wrote");
  assert.equal(activity.lastRun?.toSeq, turnSeq, "and is anchored to this turn so the card accepts it");
  assert.equal(activity.lastRun?.saved, 1);
  ctx.__dispose();
});

// ── manual retry ────────────────────────────────────────────────────────
/** A gateway that answers each request from a list, and records what it got. */
async function serveReplies(replies, trail = null, tag = "primary") {
  const seen = [];
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      const index = seen.length;
      if (trail) trail.push(tag);
      // The authorization header rides along so a test can prove each endpoint
      // got its own key; it is an extra key on the body, never a new shape.
      seen.push({ ...JSON.parse(body), __auth: String(request.headers.authorization ?? "") });
      const reply = replies[Math.min(index, replies.length - 1)];
      response.writeHead(reply.status ?? 200, { "content-type": "application/json" });
      response.end(reply.text);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    seen,
    url: `http://127.0.0.1:${server.address().port}/v1`,
    close: () => server.close(),
  };
}

const ACCEPTED = JSON.stringify({
  facts: [
    { entity: "manual", entityType: "service", predicate: "端口", value: "9922", cardinality: "single", confidence: 0.9, quote: "manual 服务的端口是 9922" },
  ],
});
const ANSWERED = { status: 200, text: JSON.stringify({ choices: [{ message: { content: ACCEPTED }, finish_reason: "stop" }] }) };
const BROKEN = { status: 500, text: JSON.stringify({ error: { message: "upstream exploded" } }) };

test("a custom endpoint hands over to a different fallback endpoint before parking", async () => {
  // A spare is its own provider: another address, its own model, its own key.
  const trail = [];
  const gateway = await serveReplies([BROKEN], trail, "primary");
  const spare = await serveReplies([BROKEN], trail, "spare");
  process.env.FACT_MEMORY_LLM_KEY = "sk-primary-key";
  process.env.FACT_MEMORY_FALLBACK_KEY = "sk-spare-key";
  try {
    const { ctx, dataDir } = boot({
      overrides: {
        llmSource: "custom",
        llmBaseUrl: gateway.url,
        llmModel: "primary-model",
        llmApiKeyEnv: "FACT_MEMORY_LLM_KEY",
        extractFallbackSource: "custom",
        fallbackBaseUrl: spare.url,
        fallbackModel: "spare-model",
        fallbackApiKeyEnv: "FACT_MEMORY_FALLBACK_KEY",
      },
    });
    const events = [userEvent("m1", "记住：spare 服务的端口是 9933"), assistantEvent("好")];
    const session = fakeSession(events);
    ctx.__agent(session.id);
    await ctx.__preStep()[0](
      { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
      async () => ({ kind: "enter", messages: [] }),
    );
    for (let attempt = 1; attempt <= 9; attempt += 1) {
      ctx.__sessionEvent(session, turnEnd(attempt, session.seq));
      await until(async () => {
        const run = (await status(ctx)).extraction.lastRun;
        return trail.length >= attempt && (run?.attempt === attempt || run?.status === "pending");
      });
    }
    assert.deepEqual(trail, [
      "primary", "primary", "primary",
      "spare", "spare", "spare",
      "primary", "primary", "primary",
    ]);
    assert.deepEqual(gateway.seen.map((body) => body.model), ["primary-model", "primary-model", "primary-model", "primary-model", "primary-model", "primary-model"]);
    assert.deepEqual(spare.seen.map((body) => body.model), ["spare-model", "spare-model", "spare-model"]);
    // Independent provider means independent credentials: the spare must carry
    // its own key, and must never be handed the primary's.
    assert.deepEqual(new Set(gateway.seen.map((body) => body.__auth)), new Set(["Bearer sk-primary-key"]));
    assert.deepEqual(new Set(spare.seen.map((body) => body.__auth)), new Set(["Bearer sk-spare-key"]));
    const store = MemoryStore.open({ dataDir });
    try {
      const waiting = store.pending({ status: "waiting" });
      assert.equal(waiting.length, 1, "nine failures park one range for a human");
      assert.match(waiting[0].reason, /auto_extract_failed/);
      assert.equal(store.cursor("session", session.id).next_seq, 2);
    } finally {
      store.close();
      ctx.__dispose();
    }
  } finally {
    delete process.env.FACT_MEMORY_LLM_KEY;
    delete process.env.FACT_MEMORY_FALLBACK_KEY;
    gateway.close();
    spare.close();
  }
});

test("a host primary hands over to a custom fallback endpoint", async () => {
  // The primary is the session's host model; the spare is an unrelated service,
  // so the two halves of the card can be different kinds.
  const spare = await serveReplies([ANSWERED]);
  const calls = [];
  const failing = {
    stream(options) {
      calls.push(`${options.provider}/${options.model}`);
      return (async function* broken() {
        yield { type: "finish", reason: { kind: "error", failure: { message: "connection reset" } } };
      })();
    },
  };
  try {
    const { ctx, dataDir } = boot({
      llm: failing,
      overrides: {
        extractFallbackSource: "custom",
        fallbackBaseUrl: spare.url,
        fallbackModel: "rescue-model",
        fallbackApiKeyEnv: "",
      },
    });
    const events = [userEvent("m1", "记住：spare 服务的端口是 9933"), assistantEvent("好")];
    const session = fakeSession(events);
    ctx.__agent(session.id);
    await ctx.__preStep()[0](
      { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
      async () => ({ kind: "enter", messages: [] }),
    );
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      ctx.__sessionEvent(session, turnEnd(attempt, session.seq));
      await until(async () => {
        const run = (await status(ctx)).extraction.lastRun;
        return run?.status === "ok" || run?.status === "pending" || run?.attempt === attempt;
      });
      await wait(20);
    }
    assert.deepEqual(calls, ["fake/fake-model", "fake/fake-model", "fake/fake-model"], "three host failures first");
    assert.ok(spare.seen.length >= 1, "the spare answered");
    assert.ok(spare.seen.every((body) => body.model === "rescue-model"), "every spare call names the spare model");
    const store = MemoryStore.open({ dataDir });
    try {
      assert.equal(store.pending({ status: "waiting" }).length, 0, "a spare that answers leaves nothing parked");
    } finally {
      store.close();
      ctx.__dispose();
    }
  } finally {
    spare.close();
  }
});

test("a failed pass can be read again by hand once the model answers", async () => {
  const gateway = await serveReplies([BROKEN, ANSWERED]);
  try {
    const { ctx } = boot({ overrides: { llmSource: "custom", llmBaseUrl: gateway.url, llmModel: "manual-model", llmApiKeyEnv: "" } });
    const events = [userEvent("m1", "记住：manual 服务的端口是 9922"), assistantEvent("好")];
    const session = fakeSession(events);
    ctx.__agent(session.id);
    await ctx.__preStep()[0](
      { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
      async () => ({ kind: "enter", messages: [] }),
    );
    ctx.__sessionEvent(session, turnEnd(1, events.length));
    await until(async () => (await status(ctx)).extraction.lastRun?.status === "error");
    assert.equal(gateway.seen.length, 1);

    const queue = await postRoute(ctx, "/api/fact-memory/queue", {});
    const failed = queue.recent.find((row) => row.state === "error");
    assert.ok(failed, "the failed pass stays listed so the page can offer a retry");
    // Automatic retries stop by design; the human clicking retry is what makes
    // the second call happen.
    const retried = await postRoute(ctx, "/api/fact-memory/extract-retry", { runId: failed.id });
    assert.equal(retried.ok, true);
    assert.equal(retried.retried, true);
    assert.equal(retried.saved, 1);
    assert.equal(gateway.seen.length, 2);
    // The manual pass records its own run row; the store is the shared truth the
    // page reads, so the newest row is what must say ok.
    const after = await postRoute(ctx, "/api/fact-memory/queue", {});
    const newest = after.recent.find((row) => row.state === "ok" && row.saved === 1);
    assert.ok(newest, `expected a saved pass in the queue, got ${JSON.stringify(after.recent.slice(0, 3))}`);
    ctx.__dispose();
  } finally {
    gateway.close();
  }
});

test("manual retries retain language drift counts in the persisted run log", async () => {
  const content = JSON.stringify({ facts: [{
    entity: "certd", predicate: "listening port", value: "7001", cardinality: "single", confidence: 0.9,
    quote: "certd 服务的监听端口是 7001",
  }, {
    entity: "certd", predicate: "监听端口", value: "7001", cardinality: "single", confidence: 0.9,
    quote: "certd 服务的监听端口是 7001",
  }] });
  const gateway = await serveReplies([{ status: 200, text: JSON.stringify({ choices: [{ message: { content }, finish_reason: "stop" }] }) }]);
  const { ctx, dataDir } = boot({ overrides: { llmSource: "custom", llmBaseUrl: gateway.url, llmModel: "manual-model", llmApiKeyEnv: "" } });
  try {
    const seed = MemoryStore.open({ dataDir });
    let pendingId;
    try { pendingId = seed.addPending({ rawText: "记住：certd 服务的监听端口是 7001。", reason: "previous model failure" }); }
    finally { seed.close(); }
    const result = await postRoute(ctx, "/api/fact-memory/extract-retry", { pendingId });
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.equal(result.rejected, 1);
    assert.equal(result.saved, 1);
    const queue = await postRoute(ctx, "/api/fact-memory/queue", {});
    const detail = await postRoute(ctx, "/api/fact-memory/extract-run", { id: queue.recent[0].id });
    assert.deepEqual(detail.run.rejected, [{ reason: "language_drift", count: 1 }]);
  } finally { ctx.__dispose(); gateway.close(); }
});

test("a fully drifted answer is repaired with a plain-language instruction", async () => {
  const drifted = JSON.stringify({ facts: [{
    entity: "certd", predicate: "listening port", value: "7001", cardinality: "single", confidence: 0.9,
    quote: "certd 服务的监听端口是 7001",
  }] });
  const fixed = JSON.stringify({ facts: [{
    entity: "certd", predicate: "监听端口", value: "7001", cardinality: "single", confidence: 0.9,
    quote: "certd 服务的监听端口是 7001",
  }] });
  const gateway = await serveReplies([
    { status: 200, text: JSON.stringify({ choices: [{ message: { content: drifted }, finish_reason: "stop" }] }) },
    { status: 200, text: JSON.stringify({ choices: [{ message: { content: fixed }, finish_reason: "stop" }] }) },
  ]);
  const { ctx, dataDir } = boot({ overrides: { llmSource: "custom", llmBaseUrl: gateway.url, llmModel: "repair-model", llmApiKeyEnv: "" } });
  try {
    const seed = MemoryStore.open({ dataDir });
    let pendingId;
    try { pendingId = seed.addPending({ rawText: "记住：certd 服务的监听端口是 7001。", reason: "previous model failure" }); }
    finally { seed.close(); }
    const result = await postRoute(ctx, "/api/fact-memory/extract-retry", { pendingId });
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.equal(result.saved, 1, "the repair answer is what gets stored");
    assert.equal(gateway.seen.length, 2, "one repair call, not a retry loop");
    const repair = JSON.stringify(gateway.seen[1]?.messages ?? []);
    assert.match(repair, /用原文的语言重写|rewrite them in the source language/, "a bare reason code does not tell the model what to change");
  } finally { ctx.__dispose(); gateway.close(); }
});

test("a parked range keeps its whole text, so the retry still reads the tail", async () => {
  const tail = "尾部标记-Zx9";
  // Longer than the 2000-character cap this used to store, shorter than one chunk
  // (extractMaxChars defaults to 12000), so the tail lands in the same pass.
  const longText = "记住：svc 服务的端口是 9911。" + "补充说明。".repeat(800) + tail;
  assert.ok(longText.length > 4000);
  let failing = true;
  const prompts = [];
  const llm = {
    stream(options) {
      prompts.push(options.messages[0].content[0].text);
      return (async function* streamed() {
        if (failing) {
          yield { type: "finish", reason: { kind: "error", failure: { message: "upstream exploded" } } };
          return;
        }
        yield {
          type: "text-delta",
          text: JSON.stringify({
            facts: [{ entity: "svc", entityType: "service", predicate: "端口", value: "9911", cardinality: "single", confidence: 0.9, quote: "svc 服务的端口是 9911" }],
          }),
        };
        yield { type: "finish", reason: { kind: "stop" } };
      })();
    },
  };
  const { ctx, dataDir } = boot({ llm });
  try {
    const events = [userEvent("m1", longText), assistantEvent("好")];
    const session = fakeSession(events);
    ctx.__agent(session.id);
    await ctx.__preStep()[0](
      { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
      async () => ({ kind: "enter", messages: [] }),
    );
    // No fallback model: the fourth failure parks the range.
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      ctx.__sessionEvent(session, turnEnd(attempt, session.seq));
      await until(async () => {
        const run = (await status(ctx)).extraction.lastRun;
        return run?.attempt === attempt || run?.status === "pending";
      });
    }
    const store = MemoryStore.open({ dataDir });
    const parked = store.pending({ status: "waiting" })[0];
    store.close();
    assert.ok(parked, "the failed range was parked");
    assert.ok(parked.raw_text.length > 4000, "the parked row kept the whole range, not a 2000-char prefix");
    assert.ok(parked.raw_text.includes(tail), "the tail is inside the stored text");

    failing = false;
    const retried = await postRoute(ctx, "/api/fact-memory/extract-retry", { pendingId: parked.id });
    assert.equal(retried.ok, true, JSON.stringify(retried));
    assert.ok(prompts[prompts.length - 1].includes(tail), "the retry asked the model about the tail");
  } finally {
    ctx.__dispose();
  }
});

test("a parked batch is retried from its stored text and then marked done", async () => {
  const gateway = await serveReplies([
    {
      status: 200,
      text: JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                facts: [{ entity: "svc", entityType: "service", predicate: "端口", value: "8123", cardinality: "single", confidence: 0.9, quote: "服务跑在 8123 上" }],
              }),
            },
            finish_reason: "stop",
          },
        ],
      }),
    },
  ]);
  try {
    const { ctx, dataDir } = boot({ overrides: { llmSource: "custom", llmBaseUrl: gateway.url, llmModel: "manual-model", llmApiKeyEnv: "" } });
    const seeding = MemoryStore.open({ dataDir });
    // Deliberately a sentence the prefilter does not recognise: the retry is a
    // human decision, so the model must be called anyway.
    const rescued = "部署完了，服务跑在 8123 上。";
    assert.equal(shouldExtract(rescued), false);
    const parkedId = seeding.addPending({ rawText: rescued, reason: "auto_extract_failed: upstream exploded" });
    seeding.close();

    const retried = await postRoute(ctx, "/api/fact-memory/extract-retry", { pendingId: parkedId });
    assert.equal(retried.ok, true);
    assert.equal(retried.saved, 1);

    const check = MemoryStore.open({ dataDir });
    assert.equal(check.pendingItem({ id: parkedId }).status, "resolved", "a pass that answered consumes the parked row");
    check.close();
    // One-click only: the row cannot be spent twice.
    const again = await postRoute(ctx, "/api/fact-memory/extract-retry", { pendingId: parkedId });
    assert.equal(again.ok, false);
    assert.match(String(again.error), /处理过/);
    ctx.__dispose();
  } finally {
    gateway.close();
  }
});

test("manual extraction reads a text the signal prefilter would skip", async () => {
  const gateway = await serveReplies([
    {
      status: 200,
      text: JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                facts: [{ entity: "svc", entityType: "service", predicate: "端口", value: "8300", cardinality: "single", confidence: 0.9, quote: "服务跑在 8300 上" }],
              }),
            },
            finish_reason: "stop",
          },
        ],
      }),
    },
  ]);
  try {
    const { ctx } = boot({ overrides: { llmSource: "custom", llmBaseUrl: gateway.url, llmModel: "manual-model", llmApiKeyEnv: "" } });
    const text = "部署完了，服务跑在 8300 上。";
    assert.equal(shouldExtract(text), false);
    const payload = await postRoute(ctx, "/api/fact-memory/extract", { text });
    assert.equal(payload.ok, true);
    assert.equal(payload.saved, 1);
    assert.equal(gateway.seen.length, 1, "the model is called even without a cue word");
    ctx.__dispose();
  } finally {
    gateway.close();
  }
});

test("a picked host model and effort are what the extraction call uses", async () => {
  const llm = scriptedLlm([JSON.stringify({ facts: [] })]);
  const { ctx } = boot({ llm, overrides: { extractModelRef: "other/deep-think", extractReasoningEffort: "max" } });
  ctx.__agent("sess-pick");
  await ctx.__preStep()[0](
    { agent: { id: "sess-pick" }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  const payload = await postRoute(ctx, "/api/fact-memory/extract", { text: "记住：aml 的端口是 7803" });
  assert.equal(payload.ok, true);
  assert.equal(llm.calls.length, 1);
  // The settings pick wins over the session's own model selection.
  assert.equal(llm.calls[0].provider, "other");
  assert.equal(llm.calls[0].model, "deep-think");
  assert.equal(llm.calls[0].reasoningEffort, "max");
  assert.equal(llm.calls[0].maxTokens, 6144, "a picked on-effort allows thinking and gets its budget");
  ctx.__dispose();
});

test("the host path with auto effort tries the cheapest effort on the small budget", async () => {
  const llm = scriptedLlm([JSON.stringify({ facts: [] })]);
  const { ctx } = boot({ llm });
  ctx.__agent("sess-think");
  await ctx.__preStep()[0](
    // Unique ids: the accepted-effort cache is module-level and keyed by
    // provider/model, so a shared fake could start this pass at "off".
    { agent: { id: "sess-think" }, messages: [], step: 1, modelSelection: { provider: "host-think", model: "m-think" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  const payload = await postRoute(ctx, "/api/fact-memory/extract", { text: "记住：aml 的端口是 7803" });
  assert.equal(payload.ok, true);
  // No effort pick: the host path runs the effort ladder, so its first attempt
  // is the first off id and it stays on the small output budget.
  assert.equal(llm.calls[0].reasoningEffort, "none");
  assert.equal(llm.calls[0].maxTokens, 2048, "auto effort keeps the small budget");
  ctx.__dispose();
});

function customReply(content) {
  return { status: 200, text: JSON.stringify({ choices: [{ message: { content }, finish_reason: "stop" }] }) };
}

test("both custom repair calls keep the thinking budget and picked effort", async () => {
  const firstAnswers = [
    "not json",
    JSON.stringify({ facts: [{ entity: "manual", entityType: "service", predicate: "端口", value: "9922", cardinality: "single", confidence: 0.9, quote: "原文里没有的引文" }] }),
  ];
  for (const [index, first] of firstAnswers.entries()) {
    const gateway = await serveReplies([customReply(first), ANSWERED]);
    const { ctx } = boot({ overrides: { llmSource: "custom", llmBaseUrl: gateway.url, llmModel: `repair-thinking-${index}`, llmApiKeyEnv: "", extractReasoningEffort: "low" } });
    try {
      const payload = await postRoute(ctx, "/api/fact-memory/extract", { text: "记住：manual 服务的端口是 9922。" });
      assert.equal(payload.ok, true, JSON.stringify(payload));
      assert.equal(payload.saved, 1, "the repair answer is stored");
      assert.equal(gateway.seen.length, 2, "one extraction call plus one repair");
      for (const sent of gateway.seen) {
        assert.equal(sent.max_tokens, 6144, "repair keeps the thinking budget");
        assert.equal(sent.reasoning_effort, "low");
        assert.equal(sent.enable_thinking, undefined);
      }
    } finally {
      ctx.__dispose();
      gateway.close();
    }
  }
});

test("a picked custom effort sets thinking and its budget; auto and off both disable thinking", async () => {
  const cases = [
    { name: "picked low", overrides: { extractReasoningEffort: "low" }, budget: 6144, effort: "low", off: false },
    { name: "picked off", overrides: { extractReasoningEffort: "off" }, budget: 2048, effort: "none", off: true },
    { name: "auto", overrides: { extractReasoningEffort: "" }, budget: 2048, effort: "none", off: true },
  ];
  for (const [index, item] of cases.entries()) {
    const gateway = await serveReplies([customReply('{"facts":[]}')]);
    const { ctx } = boot({ overrides: { llmSource: "custom", llmBaseUrl: gateway.url, llmModel: `effort-model-${index}`, llmApiKeyEnv: "", ...item.overrides } });
    try {
      const payload = await postRoute(ctx, "/api/fact-memory/extract", { text: "记住：aml 的端口是 7803" });
      assert.equal(payload.ok, true, item.name + " " + JSON.stringify(payload));
      assert.equal(gateway.seen.length, 1, item.name);
      const sent = gateway.seen[0];
      assert.equal(sent.max_tokens, item.budget, item.name + " budget");
      assert.equal(sent.reasoning_effort, item.effort, item.name + " effort");
      if (item.off) assert.equal(sent.enable_thinking, false, item.name + " switches thinking off");
      else assert.equal(sent.enable_thinking, undefined, item.name + " leaves thinking on");
    } finally {
      ctx.__dispose();
      gateway.close();
    }
  }
});

test("the custom merge call keeps the thinking budget and picked effort", async () => {
  const first = JSON.stringify({
    facts: [
      { entity: "alpha", entityType: "project", predicate: "端口", value: "7001", cardinality: "single", confidence: 0.9, quote: "alpha 的端口是 7001" },
      { entity: "beta", entityType: "project", predicate: "端口", value: "7002", cardinality: "single", confidence: 0.9, quote: "beta 的端口是 7002" },
    ],
  });
  const second = JSON.stringify({
    facts: [{ entity: "alpha", entityType: "project", predicate: "端口", value: "7001", cardinality: "single", confidence: 0.9, quote: "alpha 的端口是 7001" }],
  });
  const merged = JSON.stringify({
    facts: [
      { entity: "alpha", predicate: "端口", value: "7001", sources: [0], confidence: 0.9 },
      { entity: "beta", predicate: "端口", value: "7002", sources: [1], confidence: 0.9 },
    ],
  });
  const gateway = await serveReplies([customReply(first), customReply(second), customReply(merged)]);
  const { ctx } = boot({ overrides: { llmSource: "custom", llmBaseUrl: gateway.url, llmModel: "merge-thinking", llmApiKeyEnv: "", extractReasoningEffort: "low", extractMaxChars: 500, extractChunksPerPass: 2, extractMerge: true } });
  try {
    const pad = "说明文字".repeat(160);
    const events = [
      userEvent("m1", `记住：alpha 的端口是 7001，beta 的端口是 7002。${pad}`),
      userEvent("m2", `记住：alpha 的端口是 7001。${pad}`),
    ];
    const session = fakeSession(events);
    ctx.__agent(session.id);
    await ctx.__preStep()[0](
      { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
      async () => ({ kind: "enter", messages: [] }),
    );
    ctx.__sessionEvent(session, turnEnd(2, 2));
    await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");
    assert.equal(gateway.seen.length, 3, "two chunk extractions plus one merge");
    for (const sent of gateway.seen) {
      assert.equal(sent.max_tokens, 6144, "merge keeps the thinking budget");
      assert.equal(sent.reasoning_effort, "low");
    }
    assert.equal((await status(ctx)).extraction.lastRun.modelMerged, true, "the model merge answer was applied");
  } finally {
    ctx.__dispose();
    gateway.close();
  }
});

test("the model picker route lists configured providers and resolves one model", async () => {
  const llm = {
    ...scriptedLlm([JSON.stringify({ facts: [] })]),
    listProviders: async () => [{ id: "alpha", name: "Alpha" }],
    listModels: async (provider) => (provider === "alpha" ? [{ id: "m1", name: "M1" }, { id: "m2", name: "M2" }] : []),
    resolveModelInfo: async () => ({ reasoning: { efforts: [{ id: "low", name: "Low" }, { id: "high", name: "High" }], defaultEffort: "high" } }),
  };
  const { ctx } = boot({ llm });
  const catalog = await postRoute(ctx, "/api/fact-memory/models", {});
  assert.equal(catalog.ok, true);
  assert.deepEqual(catalog.providers, [{ id: "alpha", name: "Alpha", models: [{ id: "m1", name: "M1" }, { id: "m2", name: "M2" }] }]);
  const one = await postRoute(ctx, "/api/fact-memory/models", { provider: "alpha", model: "m1" });
  assert.deepEqual(one.efforts, [{ id: "low", name: "Low" }, { id: "high", name: "High" }]);
  assert.equal(one.defaultEffort, "high");
  // "Follow the session" is fed by the last selection the host reported.
  ctx.__agent("sess-cat");
  await ctx.__preStep()[0](
    { agent: { id: "sess-cat" }, messages: [], step: 1, modelSelection: { provider: "alpha", model: "m1", reasoningEffort: "high" } },
    async () => ({ kind: "enter", messages: [] }),
  );
  const withSession = await postRoute(ctx, "/api/fact-memory/models", {});
  assert.equal(withSession.session.provider, "alpha");
  assert.deepEqual(withSession.session.efforts, [{ id: "low", name: "Low" }, { id: "high", name: "High" }]);
  ctx.__dispose();
});

test("extracted durable facts, states and events land in their own sinks", async () => {
  const llm = scriptedLlm([
    JSON.stringify({
      facts: [
        { entity: "svc", entityType: "service", predicate: "端口", value: "7001", kind: "durable_fact", cardinality: "unknown", confidence: 0.9, quote: "svc 的端口是 7001" },
        { entity: "svc", entityType: "service", predicate: "测试结果", value: "508 项通过", kind: "state", cardinality: "multi", confidence: 0.9, quote: "测试通过 508 项" },
        { entity: "svc", entityType: "service", predicate: "修改内容", value: "修改了抽取逻辑", kind: "event", cardinality: "unknown", confidence: 0.9, quote: "我刚刚修改了抽取逻辑" },
      ],
    }),
    JSON.stringify({
      facts: [
        { entity: "svc", entityType: "service", predicate: "测试结果", value: "499 项通过", kind: "state", cardinality: "unknown", confidence: 0.9, quote: "测试通过 499 项" },
      ],
    }),
  ]);
  const { ctx, dataDir } = boot({ llm });
  try {
    const events = [
      userEvent("m1", "记住：svc 的端口是 7001，测试通过 508 项"),
      assistantEvent("我刚刚修改了抽取逻辑。"),
    ];
    const session = fakeSession(events);
    ctx.__agent(session.id);
    await ctx.__preStep()[0](
      { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
      async () => ({ kind: "enter", messages: [] }),
    );
    ctx.__sessionEvent(session, events[1]);
    ctx.__sessionEvent(session, turnEnd(1, events.length));
    await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");
    const updated = await postRoute(ctx, "/api/fact-memory/extract", { text: "记住：测试通过 499 项" });
    assert.equal(updated.ok, true, JSON.stringify(updated));
    const store = MemoryStore.open({ dataDir });
    try {
      const active = store.db
        .prepare("SELECT predicate, value_text, cardinality FROM facts WHERE status = 'active' ORDER BY predicate")
        .all();
      assert.deepEqual(active.map((row) => [row.predicate, row.value_text, row.cardinality]), [
        ["测试结果", "499 项通过", "single"],
        ["端口", "7001", "unknown"],
      ]);
      const history = store.listFacts({ status: "all", limit: 20 }).filter((row) => row.predicate === "测试结果");
      assert.ok(history.some((row) => row.status === "superseded" && row.value === "508 项通过"), "old state stays in history");
      assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM facts WHERE predicate = '修改内容'").get().n, 0, "events do not enter facts");
      const logged = store.listEvents({ limit: 10 });
      assert.ok(logged.some((row) => row.predicate === "修改内容" && row.value === "修改了抽取逻辑"), "event is in the event log");
      assert.ok(logged.every((row) => row.predicate !== "测试结果"));
    } finally {
      store.close();
    }
  } finally {
    ctx.__dispose();
  }
});

test("an answer with no confidence becomes a proposal with an unknown score", async () => {
  const answer = JSON.stringify({
    facts: [{ entity: "svc", predicate: "端口", value: "9901", cardinality: "single", quote: "svc 的端口可能是 9901" }],
  });
  const { ctx, dataDir } = boot({ llm: scriptedLlm([answer]) });
  try {
    const events = [userEvent("m1", "记住：svc 的端口可能是 9901")];
    const session = fakeSession(events);
    ctx.__agent(session.id);
    await ctx.__preStep()[0](
      { agent: { id: session.id }, messages: [], step: 1, modelSelection: { provider: "fake", model: "fake-model" } },
      async () => ({ kind: "enter", messages: [] }),
    );
    ctx.__sessionEvent(session, turnEnd(1, events.length));
    await until(async () => (await status(ctx)).extraction.lastRun?.status === "ok");
    const store = MemoryStore.open({ dataDir });
    try {
      assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM facts").get().n, 0, "no score means no automatic fact");
      const proposal = store.db.prepare("SELECT model_confidence, confidence, reason FROM proposals WHERE status = 'pending'").get();
      assert.equal(proposal?.model_confidence, null);
      assert.equal(proposal?.confidence, 0.5, "legacy priority still has a numeric default");
      assert.match(String(proposal?.reason), /未给出可解析置信度/);
    } finally {
      store.close();
    }
  } finally {
    ctx.__dispose();
  }
});

test("merging keeps the highest finite model score and ignores missing or malformed ones", () => {
  const base = (value, chunk, extra = {}) => ({
    entity: { name: "svc", type: "service" }, predicate: "端口", value, cardinality: "single", qualifiers: {}, scope: "global",
    sources: [chunk], quote: `svc 端口 ${value}`, ...extra,
  });
  const merged = mergeCandidates([
    base("8080", 0, { modelConfidence: 0.9, confidence: 0.9 }),
    base("8080", 1, { modelConfidence: 0.4, confidence: 0.4 }),
    base("8080", 2, { modelConfidence: null, confidence: 0.5 }),
    base("8080", 3, { modelConfidence: 1.4, confidence: 1.4 }),
  ]);
  assert.equal(merged.candidates.length, 1);
  assert.equal(merged.candidates[0].modelConfidence, 1);
  const unknown = mergeCandidates([
    base("9090", 0, { modelConfidence: null, confidence: 0.5 }),
    base("9090", 1, { modelConfidence: "0.8", confidence: 0.8 }),
  ]);
  assert.equal(unknown.candidates[0].modelConfidence, null);
  assert.equal(unknown.candidates[0].confidence, null);
  const legacy = mergeCandidates([base("7070", 0, { confidence: 0.9 }), base("7070", 1, { confidence: 0.4 })]);
  assert.equal(legacy.candidates[0].modelConfidence, 0.9);
});

test("merge and parse reapply the confidence gate to the final score, in either order", () => {
  const base = (value, chunk, score) => ({
    entity: { name: "svc", type: "service" }, predicate: "端口", value, cardinality: "single", qualifiers: {}, scope: "global",
    sources: [chunk], quote: `svc ${value}`, modelConfidence: score, confidence: score,
    evidenceLevel: score !== null && score >= 0.6 ? "observed" : "unverified", pendingOnly: score === null || score < 0.6,
  });
  for (const scores of [[0.9, 0.4], [0.4, 0.9]]) {
    const merged = mergeCandidates([base("8080", 0, scores[0]), base("8080", 1, scores[1])]);
    assert.equal(merged.candidates[0].modelConfidence, 0.9);
    assert.equal(merged.candidates[0].pendingOnly, false, "highest score decides pendingOnly regardless of order");
    assert.equal(merged.candidates[0].evidenceLevel, "observed");
  }
  const strict = mergeCandidates([base("8080", 0, 0.9), base("8080", 1, 0.4)], { confidenceMin: 0.95 });
  assert.equal(strict.candidates[0].pendingOnly, true, "configured threshold is applied to the merged score");
  assert.equal(strict.candidates[0].evidenceLevel, "unverified");
  const unknown = mergeCandidates([base("8080", 0, null), base("8080", 1, 0.9)], { confidenceMin: 0.95 });
  assert.equal(unknown.candidates[0].pendingOnly, true);
  assert.equal(unknown.candidates[0].evidenceLevel, "unverified");

  const candidate = (score) => ({
    entity: { name: "svc", type: "service" }, predicate: "端口", value: "8080", cardinality: "single", qualifiers: {},
    sources: [0], quotes: [], modelConfidence: score, confidence: score,
    evidenceLevel: score !== null && score >= 0.6 ? "observed" : "unverified", pendingOnly: score === null || score < 0.6,
  });
  const answer = (confidence) => JSON.stringify({ facts: [{ entity: "svc", predicate: "端口", value: "8080", sources: [0], confidence }] });
  const up = parseMerge(answer(0.9), [candidate(0.4)]);
  assert.equal(up.candidates[0].modelConfidence, 0.9);
  assert.equal(up.candidates[0].pendingOnly, false, "merge model raising the score clears pendingOnly");
  assert.equal(up.candidates[0].evidenceLevel, "observed");
  const down = parseMerge(answer(0.4), [candidate(0.9)]);
  assert.equal(down.candidates[0].modelConfidence, 0.4);
  assert.equal(down.candidates[0].pendingOnly, true, "merge model lowering the score sends the claim to review");
  assert.equal(down.candidates[0].evidenceLevel, "unverified");
  const clear = parseMerge(answer(null), [candidate(0.9)]);
  assert.equal(clear.candidates[0].pendingOnly, true, "unknown score can never auto-write");
  assert.equal(clear.candidates[0].evidenceLevel, "unverified");
});

test("parseMerge only trusts a finite numeric confidence from the merge model", () => {
  const candidates = [{
    entity: { name: "svc", type: "service" }, predicate: "端口", value: "8080", cardinality: "single", qualifiers: {},
    modelConfidence: 0.72, confidence: 0.72, sources: [0], quotes: [],
  }];
  const parse = (extra) => parseMerge(JSON.stringify({ facts: [{ entity: "svc", predicate: "端口", value: "8080", sources: [0], ...extra }] }), candidates);
  assert.equal(parse({ confidence: 0.66 }).candidates[0].modelConfidence, 0.66);
  assert.equal(parse({}).candidates[0].modelConfidence, 0.72, "an omitted score keeps the candidate score");
  assert.equal(parse({ confidence: null }).candidates[0].modelConfidence, null, "an explicit unknown score clears it");
  assert.equal(parse({ confidence: "0.9" }).candidates[0].modelConfidence, null);
  assert.equal(parse({ confidence: 1.5 }).candidates[0].modelConfidence, 1);
  assert.equal(parse({ confidence: -0.2 }).candidates[0].modelConfidence, 0);
});
