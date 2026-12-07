import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { CATEGORY, classifyFact } from "../src/gate.js";
import { pick, resolveLanguage } from "../src/i18n.js";
import { buildDirectory, reminderText } from "../src/inject.js";
import { englishProsePredicate, languageDirective, languageSample, sourceLanguage } from "../src/lang.js";
import { normalizeCandidates } from "../src/autoextract.js";
import { MemoryStore } from "../src/store.js";

const dirs = [];
function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), "fm-i18n-"));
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

test("the language follows the question line, not a pasted log", () => {
  assert.equal(sourceLanguage("请把证书同步间隔改成 6 小时"), "zh");
  assert.equal(sourceLanguage("Change the certificate sync interval to 6 hours"), "en");
  // A Chinese question plus an English log dump used to score 0.12 and read as English.
  const log = "retry attempt failed with ECONNRESET while reading peer\n".repeat(8);
  // The real prompt shape puts the marker on its own line: 问 is a line prefix.
  assert.equal(sourceLanguage(languageSample("【第1轮】\n问：证书同步多久一次？\n答：" + log)), "zh");
  assert.equal(sourceLanguage(languageSample("【第1轮】\n问：How often does sync run?\n答：每 6 小时。")), "en");
});

test("the directive names the source language", () => {
  assert.match(languageDirective("zh"), /Chinese/);
  assert.match(languageDirective("en"), /English/);
});

test("an English phrase predicate is drift, a technical token is not", () => {
  assert.equal(englishProsePredicate("listen port"), true);
  assert.equal(englishProsePredicate("config path"), true);
  assert.equal(englishProsePredicate("port"), false);
  assert.equal(englishProsePredicate("systemd"), false);
  assert.equal(englishProsePredicate("监听端口"), false);
});

test("English predicates route like their Chinese counterparts", () => {
  const cases = [
    ["deploy status", CATEGORY.STATE],
    ["latest commit", CATEGORY.STATE],
    ["test result", CATEGORY.STATE],
    ["running version", CATEGORY.STATE],
    ["next steps", CATEGORY.INTENT],
    ["fixed login bug", CATEGORY.EVENT],
    ["log path", CATEGORY.ATTRIBUTE],
    ["branch name", CATEGORY.ATTRIBUTE],
    ["listening port", CATEGORY.ATTRIBUTE],
  ];
  for (const [predicate, expected] of cases) {
    assert.equal(classifyFact("svc", predicate, "").category, expected, predicate);
  }
});

test("the directory and the notice render in English on demand", () => {
  const store = MemoryStore.open({ dataDir: tempDir() });
  store.writeFact({
    entity: { name: "api", type: "service" },
    predicate: "port",
    value: "8080",
    cardinality: "single",
    observedAt: "2026-11-01T00:00:00.000Z",
  });
  const en = buildDirectory(store, { tokenBudget: 800, maxPredicates: 4, footerNames: 5, lang: "en" }).text;
  assert.match(en, /\[FACT MEMORY\] Subject index/);
  assert.match(en, /Index only, no values/);
  assert.doesNotMatch(en, /事实记忆/);
  const enNotice = reminderText({ lang: "en" });
  assert.match(enNotice, /\[FACT MEMORY\]/);
  assert.doesNotMatch(enNotice, /【/);
  // The Chinese default must stay byte-identical to what earlier versions shipped.
  assert.match(buildDirectory(store, { tokenBudget: 800, maxPredicates: 4, footerNames: 5 }).text, /【事实记忆目录】/);
  assert.match(reminderText({}), /【事实记忆】/);
});

test("automatic language follows the UI while explicit choices take priority", () => {
  assert.equal(resolveLanguage({}), "zh");
  assert.equal(resolveLanguage({ outputLanguage: "en" }), "en");
  assert.equal(resolveLanguage({ outputLanguage: "EN" }), "en");
  assert.equal(resolveLanguage({ outputLanguage: "auto" }), "zh");
  assert.equal(resolveLanguage({}, "en-US"), "en");
  assert.equal(resolveLanguage({ outputLanguage: "auto" }, "en-US"), "en");
  assert.equal(resolveLanguage({ outputLanguage: "zh" }, "en-US"), "zh");
  assert.equal(resolveLanguage({ outputLanguage: "en" }, "zh-CN"), "en");
  assert.equal(resolveLanguage({ outputLanguage: "unsupported" }, "en-US"), "zh");
  assert.equal(pick("en", "中文", "English"), "English");
  assert.equal(pick("zh", "中文", "English"), "中文");
});

test("an English phrase predicate on Chinese material is dropped as drift", () => {
  const source = "记住：certd 服务的监听端口是 7001。";
  const drifted = normalizeCandidates(
    [{ entity: "certd", predicate: "listen port", value: "7001", quote: "监听端口是 7001", confidence: 0.9 }],
    source,
  );
  assert.equal(drifted.candidates.length, 0);
  assert.deepEqual(drifted.rejected.map((entry) => entry.reason), ["language_drift"]);

  // English material legitimately carries English predicates: no drift there.
  const english = normalizeCandidates(
    [{ entity: "certd", predicate: "listen port", value: "7001", quote: "listening port is 7001", confidence: 0.9 }],
    "Remember: certd's listening port is 7001.",
  );
  assert.equal(english.candidates.length, 1);
});
