import assert from "node:assert/strict";
import { test } from "node:test";
import { buildExtractPrompt, normalizeCandidates, packChunks, pairTranscript, shouldExtract } from "../src/autoextract.js";
import { classifyFact } from "../src/gate.js";
import { englishProsePredicate, languageDirective, languageSample, sourceLanguage } from "../src/lang.js";

function pairedInput(ask, answer) {
  const [chunk] = packChunks(pairTranscript([
    { role: "user", raw: ask },
    { role: "assistant", raw: answer },
  ]), { maxChars: 12_000, separator: "\n\n" });
  const lang = sourceLanguage(languageSample(chunk.text));
  return {
    text: chunk.text,
    lang,
    prompt: languageDirective(lang) + "\n\n" + buildExtractPrompt({ text: chunk.text, maxFacts: 12 }),
  };
}

test("paired short English questions keep an English extraction directive", () => {
  const input = pairedInput("Which port?", "certd listening port is 7001.");
  assert.equal(languageSample(input.text), "Which port?");
  assert.equal(input.lang, "en");
  assert.match(input.prompt, /^Source language: English/);
  assert.ok(input.prompt.includes(input.text));
  assert.equal(shouldExtract(input.text), true);
  const result = normalizeCandidates([{
    entity: "certd", predicate: "listening port", value: "7001",
    quote: "certd listening port is 7001.", confidence: 0.9,
  }], input.text);
  assert.equal(result.candidates.length, 1);
  assert.deepEqual(result.rejected, []);
});

test("English intent and event keywords precede generic state keywords", () => {
  for (const [predicate, expected] of [
    ["current plan", "intent"], ["planned branch", "intent"], ["recent changes", "event"],
    ["当前计划", "intent"], ["待办分支", "intent"], ["最近改动", "event"],
    ["latest commit", "state"], ["deploy status", "state"], ["test result", "state"],
    ["最新提交", "state"], ["部署状态", "state"], ["测试结果", "state"],
  ]) {
    assert.equal(classifyFact("svc", predicate, "").category, expected, predicate);
  }
});

test("verbatim multiword technical predicates survive Chinese material", () => {
  for (const [predicate, value] of [["Content Security Policy", "default-src https:"], ["TCP keepalive", "60"]]) {
    const quote = "portal 的 " + predicate + " 是 " + value;
    const source = "记住：" + quote + "。";
    const result = normalizeCandidates([{
      entity: "portal", predicate, value, quote, confidence: 0.9,
    }], source);
    assert.equal(result.candidates.length, 1, predicate);
    assert.deepEqual(result.rejected, []);
    assert.equal(result.candidates[0].predicate, predicate);
  }
});

test("translated Chinese predicates on English material are rejected as drift", () => {
  const input = pairedInput("Which listening port does certd use?", "certd listening port is 7001.");
  assert.equal(input.lang, "en");
  const result = normalizeCandidates([{
    entity: "certd", predicate: "监听端口", value: "7001",
    quote: "certd listening port is 7001.", confidence: 0.9,
  }], input.text);
  assert.equal(result.candidates.length, 0);
  assert.deepEqual(result.rejected.map((entry) => entry.reason), ["language_drift"]);
});

test("a link-only ask reads the answer's language, not the link's alphabet", () => {
  // Measured: three asks that were mostly one GitHub link scored 0.130 and told
  // a Chinese batch to answer in English; eleven English predicates got past
  // the drift gate. Locators name a place, not a language (AUDIT §11 F4).
  const input = pairedInput(
    "https://github.com/Zagitta/gpu-unlock\n请继续",
    "答：这个项目对现有量化负载增益只有 0~3%，不安装。",
  );
  assert.equal(input.lang, "zh");
  assert.match(input.prompt, /^Source language: Chinese/);
});

test("a pasted log as the question reads the answer's language", () => {
  // The question is machine output; the answer around it is Chinese prose. Reading
  // the ask alone told the model to answer in English, and every Chinese predicate
  // was then rejected as language drift (measured: sd-server log paste, 5 of 5).
  const input = pairedInput(
    "[I] loading tensors completed, taking 1.00s (read: 0.74s, memcpy: 0.00s, convert: 0.13s) --- model_loader.cpp:1471",
    "答：这个 Q4_K_M 模型能用，但不建议当默认；显存占用 12 GiB。",
  );
  assert.equal(input.lang, "zh");
  assert.match(input.prompt, /^Source language: Chinese/);
  const result = normalizeCandidates([{
    entity: "qwen-image-2.1-omni", predicate: "显存占用", value: "12 GiB",
    quote: "[I] loading tensors completed", confidence: 0.9,
  }], input.text);
  assert.deepEqual(result.rejected, []);
  assert.equal(result.candidates.length, 1);
});

test("question language survives opposite-language answer logs", () => {
  for (const [ask, answer, expected] of [
    ["证书同步多久一次？", "retry attempt failed with ECONNRESET while reading peer\n".repeat(18), "zh"],
    ["How often does the certificate sync run?", "证书同步每六小时运行一次。\n".repeat(18), "en"],
  ]) {
    const input = pairedInput(ask, answer);
    assert.equal(input.lang, expected);
    assert.match(input.prompt, expected === "zh" ? /^Source language: Chinese/ : /^Source language: English/);
  }
  assert.equal(sourceLanguage(languageSample("请把证书同步间隔改成 6 小时")), "zh");
  assert.equal(sourceLanguage(languageSample("Change the certificate sync interval to 6 hours")), "en");
});

test("drift rejection preserves literal names and the single-token contract", () => {
  assert.equal(englishProsePredicate("listen port"), true);
  assert.equal(englishProsePredicate("port"), false);
  assert.equal(englishProsePredicate("systemd"), false);
  const drift = normalizeCandidates([{
    entity: "certd", predicate: "listen port", value: "7001",
    quote: "监听端口是 7001", confidence: 0.9,
  }], "记住：certd 服务的监听端口是 7001。");
  assert.deepEqual(drift.rejected.map((entry) => entry.reason), ["language_drift"]);
  const input = pairedInput("Which listening port does certd use?", "certd 的监听端口 is 7001.");
  const literal = normalizeCandidates([{
    entity: "certd", predicate: "监听端口", value: "7001",
    quote: "certd 的监听端口 is 7001.", confidence: 0.9,
  }], input.text);
  assert.equal(literal.candidates.length, 1);
  assert.deepEqual(literal.rejected, []);
});
