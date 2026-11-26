import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EVIDENCE_KIND,
  EVIDENCE_RANK,
  evidenceToolClass,
  extractHardTokens,
  gradeByQuote,
  gradeCandidates,
  gradeEvidence,
  isEvidenceTool,
  isNegativeClaim,
  isWeakToken,
  needsConfirmation,
  rankOf,
} from "../src/evidence.js";

test("hard tokens: the four shapes the plan names", () => {
  // 204.6s / 14651 行 / /data/t2i/models are the three tokens; gfx1030 is NOT
  // split into 1030, which is the point of the word-boundary lookaround.
  const tokens = extractHardTokens("204.6s / 14651 行 / /data/t2i/models / gfx1030");
  assert.deepEqual(tokens, ["204.6s", "14651 行", "/data/t2i/models"]);
  assert.ok(!tokens.includes("1030"), "gfx1030 must not be cut down to 1030");
});

test("hard tokens: a hash without a digit is not a token", () => {
  assert.deepEqual(extractHardTokens("defaced"), []);
});

test("hard tokens: a unit is required for a short number", () => {
  assert.deepEqual(extractHardTokens("30-37 秒"), ["37 秒"]);
});

test("hard tokens: an ISO date stays whole", () => {
  assert.deepEqual(extractHardTokens("由 2026-11-26 完成"), ["2026-11-26"]);
});

test("hard tokens: version, IP and path", () => {
  assert.deepEqual(extractHardTokens("v0.2.2-rc.5"), ["0.2.2-rc.5"]);
  assert.deepEqual(extractHardTokens("10.220.0.21 上 580.178.04"), ["10.220.0.21", "580.178.04"]);
});

test("a bare year is weak and cannot decide a grade on its own", () => {
  assert.equal(isWeakToken("2026"), true);
  assert.equal(isWeakToken("2025"), true);
  assert.equal(isWeakToken("2026-11-26"), false);
  // Only weak tokens -> falls back to quote attribution, not tool_observed.
  const graded = gradeEvidence({
    value: "2026 年",
    toolText: "记录于 2026 年",
    userText: "这事记录于 2026 年",
    quote: "记录于 2026",
  });
  assert.equal(graded.kind, EVIDENCE_KIND.USER_STATED);
  assert.deepEqual(graded.tokens, ["2026"], "the year is still reported, just not decisive");
});

test("majority tool hits certify tool_observed", () => {
  const graded = gradeEvidence({
    value: "204.6s 生成 14651 行，输出 /data/t2i/models",
    toolText: "log: 204.6s / 14651 行 / /data/t2i/models",
    quote: "204.6s",
  });
  assert.equal(graded.hits.total, 3);
  assert.equal(graded.hits.tool, 3);
  assert.equal(graded.kind, EVIDENCE_KIND.TOOL_OBSERVED);
});

test("a minority of tool hits is not evidence", () => {
  // 1 of 5 is exactly the over-claiming v1 allowed.
  const graded = gradeEvidence({
    value: "5 个用例，120 行，42 秒，/a/b/c，v1.2.3",
    toolText: "只有 42 秒出现在这里",
    quote: "5 个用例",
  });
  assert.equal(graded.hits.total, 5);
  assert.equal(graded.hits.tool, 1);
  assert.equal(graded.kind, EVIDENCE_KIND.ASSISTANT_ASSERTED);
  assert.match(graded.miss, /120 行/);
});

test("half is not a majority", () => {
  const graded = gradeEvidence({ value: "204.6s 与 14651 行", toolText: "log: 204.6s", quote: "x" });
  assert.equal(graded.hits.total, 2);
  assert.equal(graded.hits.tool, 1);
  assert.equal(graded.kind, EVIDENCE_KIND.ASSISTANT_ASSERTED);
});

test("every token found in the user text is user_stated", () => {
  const graded = gradeEvidence({
    value: "端口 7860，日志 /var/log/sd-server.log",
    userText: "sd-server 监听端口 7860，日志 /var/log/sd-server.log",
    quote: "监听端口 7860",
  });
  assert.equal(graded.kind, EVIDENCE_KIND.USER_STATED);
});

test("a mixed source stays assistant_asserted and records the miss", () => {
  // 1 of 3 tokens is in the tool text: not a majority, so the whole fact is
  // an assertion and the two unseen tokens become the miss list.
  const graded = gradeEvidence({
    value: "204.6s 输出到 /data/t2i/out，共 14651 行",
    toolText: "log line: 204.6s",
    userText: "",
    quote: "204.6s",
  });
  assert.equal(graded.hits.total, 3);
  assert.equal(graded.hits.tool, 1);
  assert.equal(graded.kind, EVIDENCE_KIND.ASSISTANT_ASSERTED);
  assert.equal(graded.miss, "/data/t2i/out, 14651 行");
});

test("no hard token falls back to quote attribution", () => {
  assert.equal(
    gradeByQuote({ quote: "用 3060", userText: "就用 3060 吧", assistantText: "" }).kind,
    EVIDENCE_KIND.USER_STATED,
  );
  assert.equal(
    gradeByQuote({ quote: "推荐 3060", userText: "", assistantText: "我推荐 3060" }).kind,
    EVIDENCE_KIND.ASSISTANT_ASSERTED,
  );
  assert.equal(gradeByQuote({ quote: "", userText: "a", assistantText: "b" }).miss, "no_quote");
});

test("run_code can never supply evidence; ops_bash is weak but allowed", () => {
  assert.equal(evidenceToolClass("run_code"), null);
  assert.equal(isEvidenceTool("run_code"), false);
  assert.equal(evidenceToolClass("ops_bash"), "weak");
  assert.equal(evidenceToolClass("read"), "strong");
  assert.equal(evidenceToolClass("memory_write"), null);
  assert.equal(evidenceToolClass("subagent"), null);
});

test("rank: an old observed row is 1, not 2", () => {
  // Mapping legacy observed to 2 is what made every new inference collide.
  assert.equal(rankOf(null, "observed"), 1);
  assert.equal(rankOf(null, "unverified"), 1);
  assert.equal(rankOf(null, "explicit_user"), 3);
  assert.equal(rankOf(null, "confirmed_user"), 3);
  assert.equal(rankOf(EVIDENCE_KIND.USER_STATED, null), 3);
  assert.equal(rankOf(EVIDENCE_KIND.TOOL_OBSERVED, null), 2);
  assert.equal(rankOf(EVIDENCE_KIND.ASSISTANT_ASSERTED, "explicit_user"), 1);
  assert.equal(EVIDENCE_RANK.tool_observed > EVIDENCE_RANK.assistant_asserted, true);
});

test("a pass grades each distinct token once", () => {
  const candidates = [
    { value: "204.6s 与 14651 行", quote: "q1" },
    { value: "204.6s 与 /data/t2i/models", quote: "q2" },
    { value: "204.6s 与 14651 行", quote: "q3" },
  ];
  const { results, stats } = gradeCandidates({
    candidates,
    toolText: "204.6s / 14651 行 / /data/t2i/models",
  });
  // 204.6s | 14651 行 | /data/t2i/models -> three distinct tokens, three scans.
  assert.equal(stats.scans, 3);
  assert.equal(stats.tokens, 3);
  assert.equal(results[0].kind, EVIDENCE_KIND.TOOL_OBSERVED);
  assert.equal(results[1].kind, EVIDENCE_KIND.TOOL_OBSERVED);
});

test("a negative claim from the assistant needs confirmation", () => {
  assert.equal(isNegativeClaim("不支持 BF16"), true);
  assert.equal(isNegativeClaim("不是 AI 生成的"), true);
  assert.equal(isNegativeClaim("0 次崩溃"), true);
  assert.equal(isNegativeClaim("支持 BF16"), false);
  assert.equal(needsConfirmation("不支持 BF16", EVIDENCE_KIND.ASSISTANT_ASSERTED), true);
  assert.equal(needsConfirmation("不支持 BF16", EVIDENCE_KIND.USER_STATED), false);
  assert.equal(needsConfirmation("不支持 BF16", EVIDENCE_KIND.TOOL_OBSERVED), false);
});

test("a secret-looking miss is dropped instead of quoted back", () => {
  // A phone number in the miss list must not be quoted back to the model.
  const graded = gradeEvidence({
    value: "13800138000 与 42 秒",
    toolText: "",
    quote: "x",
  });
  assert.equal(graded.kind, EVIDENCE_KIND.ASSISTANT_ASSERTED);
  assert.equal(graded.miss, "");
});
