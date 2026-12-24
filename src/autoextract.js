/**
 * Automatic fact extraction (plan §E.1–E.3).
 *
 * The pipeline is deliberately conservative: a cheap local signal decides whether
 * the model is called at all, the model only sees the new raw text, its answer is
 * parsed and validated locally, and nothing is written as a fact unless the
 * candidate carries a quote that really occurs in the input. Low confidence and
 * inferred content become proposals instead of facts.
 */

import { judgeFact, judgePredicate } from "./quality.js";
import { canonicalEntityKey } from "./dedup.js";
import { englishProsePredicate, hasCjk, languageSample, sourceLanguage } from "./lang.js";
import { claimKeyOf, qualifierKey } from "./store.js";
import { casefold, modelConfidenceOf, normValue } from "./util.js";

/**
 * Signals that a passage is worth the model call. Two tiers, because a false
 * positive costs one refused model answer while a false negative is a fact the
 * user believes was remembered.
 *
 * 1. Durable cues — explicit memory requests, standing decisions/conventions,
 *    and preferences, in Chinese and English. Peer memory systems (Mem0,
 *    LangMem, Zep/Graphiti, Letta) ask the model on every turn or batch and let
 *    the prompt refuse small talk; this tier is the cheap version of that
 *    "worth asking at all" decision.
 * 2. Config binding — a property word bound to a value ("端口是 8080",
 *    "port is 9911"). The binding is required so ordinary dev chatter about
 *    "这个版本" does not buy a model call.
 */
const SIGNAL_DURABLE_ZH = /(记住|请记得|要记得|帮我记住|记一下|记下|记在|别忘了|存一下|保存一下|备注一下|以后都|以后用|下次|此后|今后|从此|往后|每次|约定|默认|总是|永远|永久|长期|一律|统一|固定|锁定|别再|不要再|不要用|不再用|不许|禁止|只能|必须|规定|规范|铁律|我们决定|决定了|决定用|改成|改用|换成|切成|迁移到|部署在|统一到|偏好|我喜欢|我不喜欢|讨厌|倾向于|宁可|习惯)/i;
const SIGNAL_DURABLE_EN = /\b(?:remember|memorize|note that|keep in mind|don'?t forget|make a note|from now on|going forward|in future|henceforth|always|never|every time|by default|defaults? to|permanently|we decided|decided to|agreed|convention|policy|prefer|preference|i like|i don'?t like|i hate|rather than|switch(?:ed)? to|migrat(?:e|ed|ing) to|deploy(?:ed|ing)? (?:on|to|at)|pin(?:ned)? to|no longer|use [\w./-]{1,30} instead)\b/i;
const SIGNAL_CONFIG = /((端口|路径|版本|地址|域名|仓库|分支|目录|密钥|账号|用户名)\s*(?:是|为|设为|改成|换成|改为|[:：=])\s*[^\s，。；！？]{2,80})|((端口|路径|版本|地址|域名|仓库|分支|目录)\s+\d{1,6})|(\b(?:port|path|version|endpoint|base url|url|repo|repository|branch|directory|token|account)\b\s*(?:is|are|was|set to|=|:)\s*[\w./:@-]{2,80})|(\b(?:port|path|version)\b\s+\d{1,6})/i;

const MAX_FACT_TEXT = 500;
const MAX_NAME = 80;
/** Lifetime of a candidate. Only durable facts and states may occupy a fact slot; events are history. */
export const FACT_KINDS = Object.freeze(["durable_fact", "state", "event"]);
const kindOf = (value) => (FACT_KINDS.includes(value) ? value : "durable_fact");

/**
 * Why a pass failed decides whether asking again can help. A deterministic
 * failure (a constraint or schema the same answer will hit again) must not burn
 * the model retry budget; transient ones (timeout, network) get the backoff.
 */
export const EXTRACT_FAILURE = Object.freeze({
  DETERMINISTIC: "deterministic",
  TIMEOUT: "timeout",
  NETWORK: "network",
  MODEL: "model",
});

export function classifyExtractFailure({ status = "", error = "", errorCode = "" } = {}) {
  const text = `${errorCode} ${error}`.toLowerCase();
  if (/check constraint|constraint failed|invalid evidence.?level/.test(text)) {
    return EXTRACT_FAILURE.DETERMINISTIC;
  }
  if (/timeout|timed out|etimedout|abort/.test(text)) return EXTRACT_FAILURE.TIMEOUT;
  if (/econnreset|econnrefused|enotfound|eai_again|socket|network|\b50[234]\b|connect/.test(text)) {
    return EXTRACT_FAILURE.NETWORK;
  }
  return EXTRACT_FAILURE.MODEL;
}

export const EXTRACT_SYSTEM = [
  "You are a fact extractor. Output JSON only, no explanation.",
  'Output format: {"facts":[{"entity":"","entityType":"person|project|host|service|convention","predicate":"","value":"","kind":"durable_fact|state|event","cardinality":"single|multi|unknown","confidence":0.0,"quote":""}]}',
  "Extract statements worth remembering next session, and classify each by lifetime with kind:",
  "  durable_fact: stable configuration, decisions, conventions, preferences, constraints; it stays true until changed.",
  "  state: a current status, version, test/verification result, deployment/adoption/commit status, memory/VRAM usage or timing; it is the latest snapshot of one slot and replaces the previous snapshot.",
  "  event: a one-off action or process step (changed, attempted, failed then succeeded, adopted this time); it belongs in history, not the active fact library.",
  "Use state, not durable_fact, for test results and status snapshots; use event for process narration even when it mentions a concrete change.",
  'The text may carry both "问：" and "答：" turns. 问 turns are requests, questions or confirmations and do not always carry facts; 答 turns are conclusions after checking or changing something, and facts are more often there. "【第N轮】" marks the turn number.',
  "An explicit report with a concrete value (found / changed / deployed / confirmed) may be a fact. Suggestions, guesses, plans and self-restatements are not; anything hedged with might / suggest / could try / if you want is never extracted.",
  'One-off runtime values (process PID, random port, temp directory, this command\'s output) and observed timings ("about 40 seconds", "took 2 minutes") are not stable facts.',
  "Prefer missing to wrong: when unsure output nothing; an empty array is a valid answer. A padded-out pseudo-fact costs far more than a miss.",
  "entity: a stable subject name (product, project, service, host, package, file, person, or user). One noun phrase, at most 4 words or 20 characters, no punctuation. Never a sentence fragment; never a clause opener (so / then / first / finally / however).",
  "predicate: an attribute name, 2-12 Chinese characters or 1-4 English words; no punctuation, never a whole or half sentence. One fact expresses exactly one attribute.",
  "value: one concrete value — a number, path, version, command, address, or a short conclusion — at most 120 characters. Never a summary, opinion, suggestion, code block, or an instruction to the assistant.",
  'Questions, commands and hypotheticals are not facts: "if we switch to 8080" is not "port is 8080".',
  "Do not extract: greetings, questions, narration or evaluation of the assistant\'s process, the model\'s own inferences and suggestions, temporary steps, in-progress state, file contents.",
  'Negation, hypotheticals, past tense and plans must keep their meaning: "used 8080 before" is not "uses 8080".',
  "At most one fact per (entity, predicate).",
  "quote: a span copied verbatim from the source (at most 80 characters) that proves the fact; with no verbatim span there is no row.",
  "Copy the quote character for character: keep the numbers, punctuation, dashes and percent signs exactly as the source wrote them. When unsure, re-read the source; never rewrite, translate or normalise it.",
  "confidence: how sure you are that this extraction is correct (0 to 1). Give a low score when unsure instead of inventing.",
  "LANGUAGE RULE: write entity, predicate and value in the source language declared in the user message. Never translate. Technical names (nginx, systemd, /etc/certd/config.yml) stay verbatim.",
  'If nothing is worth remembering, output {"facts":[]}.',
].join("\n");

/** Shape handed to endpoints that honour structured output. */
export const EXTRACT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["facts"],
  properties: {
    facts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["entity", "entityType", "predicate", "value", "kind", "confidence", "quote"],
        properties: {
          entity: { type: "string" },
          entityType: { type: "string", enum: ["person", "project", "host", "service", "convention"] },
          predicate: { type: "string" },
          value: { type: "string" },
          kind: { type: "string", enum: ["durable_fact", "state", "event"] },
          cardinality: { type: "string", enum: ["single", "multi", "unknown"] },
          confidence: { type: "number" },
          quote: { type: "string" },
        },
      },
    },
  },
};

/** Second attempt after an unusable answer: reshape it, never re-invent facts. */
export function buildRepairPrompt({ previous, error, text }) {
  return [
    `Your previous answer was not the agreed JSON object (${error}).`,
    "Previous answer:",
    String(previous ?? "").slice(0, 4000),
    "",
    "Source text (quote must be copied verbatim from here):",
    String(text ?? "").slice(0, 12_000),
    "",
    "Output only an object like this — no array, no explanation, no translated keys:",
    '{"facts":[{"entity":"...","entityType":"project","predicate":"...","value":"...","kind":"durable_fact|state|event","cardinality":"single","confidence":0.8,"quote":"a span that appears verbatim in the source"}]}',
    "Check every row against the source text before answering. If the evidence is there but the quote was not copied exactly, replace the quote with the exact span from the source and keep the row. Drop a row only when the source truly does not support it.",
  ].join("\n");
}

export function buildExtractPrompt({
  text,
  prior = "",
  maxFacts = 8,
  knownEntities = [],
  knownPredicates = [],
  entityPredicates = [],
  sessionSubject = "",
}) {
  const context = String(prior ?? "").trim();
  const subject = String(sessionSubject ?? "").trim().slice(0, MAX_NAME);
  // Naming the subjects that already exist is the cheapest normalization lever we
  // have: the rules path already prefers a known name, and without the same hint
  // the model invents a second spelling for a subject it has seen before.
  //
  // The list is built by relevance, not by table order. A raw 40-name cap used to
  // cut every subject created after the first forty rows, so an ambiguous turn
  // ("M2 also please start") fell back to whichever project happened to be row 1.
  // Names that occur in this text are kept first; the rest follow in the order the
  // caller supplied (it ranks by latest fact). A character budget bounds the
  // prompt instead of an arbitrary count.
  const allKnown = [...new Set((Array.isArray(knownEntities) ? knownEntities : []).map((name) => String(name ?? "").trim()))]
    .filter((name) => name !== "");
  const foldedText = casefold(text);
  const mentioned = allKnown.filter((name) => foldedText.includes(casefold(name)));
  const rest = allKnown.filter((name) => !mentioned.includes(name));
  const known = [];
  let knownChars = 0;
  for (const name of [...mentioned, ...rest]) {
    const extra = (known.length === 0 ? 0 : 1) + name.length;
    if (known.length >= 100 || knownChars + extra > 1200) break;
    known.push(name);
    knownChars += extra;
  }
  // Predicate hints are a nudge, not a closed vocabulary. Loose names are dropped
  // here as well, so a broken name already in the library is never fed back as an
  // example; the caller normally applies the same filter.
  const globalNames = [
    ...new Set(
      (Array.isArray(knownPredicates) ? knownPredicates : [])
        .map((name) => String(name ?? "").trim())
        .filter((name) => name !== "" && judgePredicate(name).ok),
    ),
  ].slice(0, 20);
  const globalFolded = new Set(globalNames.map((name) => casefold(name)));
  const anchors = (Array.isArray(entityPredicates) ? entityPredicates : [])
    .map((item) => ({
      entity: String(item?.entity ?? "").trim(),
      predicates: [
        ...new Set(
          (Array.isArray(item?.predicates) ? item.predicates : [])
            .map((name) => String(name ?? "").trim())
            .filter((name) => name !== "" && judgePredicate(name).ok && !globalFolded.has(casefold(name))),
        ),
      ].slice(0, 2),
    }))
    .filter((item) => item.entity !== "" && item.predicates.length > 0)
    .slice(0, 3);
  const hasHints = globalNames.length > 0 || anchors.length > 0;
  return [
    context === "" ? "" : `【上文，仅供参考，不要从中抽取】\n${context}\n`,
    subject === ""
      ? ""
      : `【本会话此前记录的主体（文本没有明确写出主体时优先用它，不要换成另一个项目）】\n${subject}\n`,
    known.length === 0 ? "" : `【已经记过的主体，能对上就逐字照抄，不要再造一个写法】\n${known.join("、")}\n`,
    globalNames.length === 0
      ? ""
      : `【已经用过的属性名，能对上就逐字复用，不要换同义词】\n${globalNames.join("、").slice(0, 260)}\n`,
    anchors.length === 0
      ? ""
      : `【文里提到的主体已经用过这些属性，仅作命名参考】\n${anchors.map((item) => `${item.entity}：${item.predicates.join("、")}`).join("\n").slice(0, 220)}\n`,
    hasHints ? "【命名规则】如果确实是新属性，用同一语言、同一粒度的短名词（2–12 字），不要为了复用硬套；一条事实只表达一个属性。" : "",
    "【待抽取文本】",
    String(text ?? ""),
    "",
    `最多输出 ${maxFacts} 条；候选超过上限时均匀覆盖全文各段，不要只取开头的几条。每条必须带 kind（durable_fact=长期成立的配置/决策/约定/偏好；state=当前状态、版本、测试/验证/采用/提交状态、占用或耗时快照，同一槽只保留最新值；event=一次性的修改/尝试/部署过程，只进事件历史）。只输出一个 JSON 对象，形如 {"facts":[{"entity":"","entityType":"project","predicate":"","value":"","kind":"durable_fact","confidence":0.0,"quote":"原文逐字片段"}]}；没有就输出 {"facts":[]}。`,
    "\n【拆分要求】同一轮回答里若包含多条彼此独立的事实（不同属性名），必须逐条分别列出，不得为了简洁合并、也不得只保留其中最显眼的一条。",
    "【主语缺失】若同一轮的问句和答句都没有写出主体，entity 写 unknown，不要用 user 或上一轮的实体顶替。",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

/**
 * A model that cannot see the session subject will guess one. When the session
 * already has a subject and the answer names a *different* known subject that
 * the text never mentions, that candidate is not safe to auto-write: queue it as
 * a proposal instead, where a human can see the mismatch.
 *
 * New names are left alone (the model may legitimately be naming a new project),
 * and an explicit name in the text always wins over the session hint.
 */
export function markUnanchoredEntities(candidates, { text = "", knownEntities = [], knownAliases = [], sessionSubject = "" } = {}) {
  const subjectKey = canonicalEntityKey(String(sessionSubject ?? "").trim());
  if (subjectKey === "") return candidates;
  const textFolded = casefold(text);
  // A candidate can enter this function already marked from another chunk.
  // Once the full text proves it is anchored, that stale mark must be removed;
  // otherwise mergeAcrossChunks (which keeps the first candidate's flags) turns
  // a named subject into a proposal.
  const allow = (candidate) => {
    if (candidate.pendingReason === undefined) return candidate;
    const { pendingOnly, pendingReason, ...rest } = candidate;
    // Releasing an anchor must not bypass the confidence gate: a below-bar
    // candidate stays pending even when its entity is named in the text.
    if (pendingReason === "entity_not_named_in_text" && rest.evidenceLevel !== "observed") return { ...rest, pendingOnly: true };
    return rest;
  };
  // The writer resolves names with canonicalEntityKey (case, separators and a
  // trailing role word are folded), so the guard must use the same key. An
  // exact-name check let "dsh-amazon-image-studio插件" pass and then attach to
  // the existing "dsh-amazon-image-studio" row.
  const knownByName = new Map();
  const knownByCanonical = new Map();
  const spellingsByTarget = new Map();
  const addKnown = (name, target = name) => {
    const label = String(name ?? "").trim();
    const targetLabel = String(target ?? label).trim();
    const canonical = canonicalEntityKey(label);
    const targetKey = canonicalEntityKey(targetLabel);
    if (canonical === "" || targetKey === "") return;
    if (!knownByCanonical.has(canonical)) knownByCanonical.set(canonical, targetLabel);
    if (!knownByName.has(casefold(label))) knownByName.set(casefold(label), targetLabel);
    const spellings = spellingsByTarget.get(targetKey) ?? new Set();
    spellings.add(casefold(label));
    spellings.add(casefold(targetLabel));
    spellingsByTarget.set(targetKey, spellings);
  };
  for (const name of Array.isArray(knownEntities) ? knownEntities : []) addKnown(name);
  for (const item of Array.isArray(knownAliases) ? knownAliases : []) {
    if (typeof item === "string") addKnown(item);
    else if (item && typeof item === "object") addKnown(item.alias, item.entity ?? item.name ?? item.alias);
  }
  return (Array.isArray(candidates) ? candidates : []).map((candidate) => {
    if (!candidate || typeof candidate !== "object") return candidate;
    const name = String(candidate.entity?.name ?? "").trim();
    const folded = casefold(name);
    if (folded === "" || folded === "user") return allow(candidate);
    const canonical = canonicalEntityKey(name);
    const target = knownByName.get(folded) ?? knownByCanonical.get(canonical);
    if (!target || canonicalEntityKey(target) === subjectKey) return allow(candidate);
    const spellings = spellingsByTarget.get(canonicalEntityKey(target)) ?? new Set([casefold(target)]);
    spellings.add(folded);
    for (const spelling of spellings) if (textFolded.includes(spelling)) return allow(candidate);
    return { ...candidate, pendingOnly: true, pendingReason: "entity_not_named_in_text" };
  });
}

/** Cheap prefilter: no cue, no model call. The fallback pass covers misses. */
export function shouldExtract(text) {
  const value = String(text ?? "").trim();
  if (value.length < 6) return false;
  return SIGNAL_DURABLE_ZH.test(value) || SIGNAL_DURABLE_EN.test(value) || SIGNAL_CONFIG.test(value);
}

/** Pull the first JSON object out of a model answer (fences tolerated). */
export function parseExtraction(raw) {
  const text = String(raw ?? "");
  const trimmed = text.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  const arrayStart = trimmed.indexOf("[");
  const arrayEnd = trimmed.lastIndexOf("]");
  let slice = "";
  if (trimmed.startsWith("[") && arrayStart >= 0 && arrayEnd > arrayStart) slice = trimmed.slice(arrayStart, arrayEnd + 1);
  else if (start >= 0 && end > start) slice = trimmed.slice(start, end + 1);
  else return { ok: false, error: "model returned no JSON object" };
  let parsed;
  try {
    parsed = JSON.parse(slice);
  } catch (error) {
    return { ok: false, error: `model returned invalid JSON: ${error.message}` };
  }
  if (!parsed || typeof parsed !== "object") return { ok: false, error: "model returned a non-object" };
  // A bare array is still a facts list: accept it instead of spending a repair.
  const facts = Array.isArray(parsed) ? parsed : parsed.facts;
  if (!Array.isArray(facts)) return { ok: false, error: "model output has no facts array" };
  return { ok: true, facts };
}

const collapse = (text) => casefold(text).replace(/\s+/g, " ").trim();

/**
 * Validate candidates against the input. A quote that does not occur verbatim in
 * the source is treated as a fabricated anchor and the candidate is dropped — the
 * plan forbids treating an invalid anchor as a partial success.
 */
export function normalizeCandidates(rawFacts, sourceText, { confidenceMin = 0.6 } = {}) {
  const haystack = collapse(sourceText);
  const sourceLang = sourceLanguage(languageSample(sourceText));
  const accepted = [];
  const rejected = [];
  const seen = new Set();
  for (const [index, item] of (Array.isArray(rawFacts) ? rawFacts : []).entries()) {
    if (!item || typeof item !== "object") {
      rejected.push({ index, reason: "not_an_object" });
      continue;
    }
    const entity = String(item.entity ?? "").trim();
    const predicate = String(item.predicate ?? "").trim();
    const value = String(item.value ?? "").trim();
    const quote = String(item.quote ?? "").trim();
    if (entity === "" || predicate === "" || value === "") {
      rejected.push({ index, reason: "missing_field" });
      continue;
    }
    if (entity.length > MAX_NAME || predicate.length > MAX_NAME || value.length > MAX_FACT_TEXT) {
      rejected.push({ index, reason: "too_long" });
      continue;
    }
    if (quote === "") {
      rejected.push({ index, reason: "no_quote" });
      continue;
    }
    if (!haystack.includes(collapse(quote))) {
      rejected.push({ index, reason: "quote_not_in_source" });
      continue;
    }
    // A verified quote proves the words were said, not that they form a fact. The
    // same shape gate the rule path uses runs here, which is what stops
    // "上面 · 记录格式说明" or "结论先说：核心闭环能 · 使用" from being stored.
    // T3: reject translated predicates in either direction, but preserve names
    // copied verbatim from the source, including multiword technical terms.
    const predicateDrift = sourceLang === "zh" ? englishProsePredicate(predicate) : hasCjk(predicate);
    if (predicateDrift && !String(sourceText ?? "").includes(predicate)) {
      rejected.push({ index, reason: "language_drift" });
      continue;
    }
    const shape = judgeFact({ entity: { name: entity }, predicate, value });
    if (!shape.ok) {
      rejected.push({ index, reason: shape.reason });
      continue;
    }
    const kind = kindOf(item.kind);
    const cardinality = kind === "state"
      ? "single"
      : ["single", "multi", "unknown"].includes(item.cardinality) ? item.cardinality : "unknown";
    const modelConfidence = modelConfidenceOf(item.confidence);
    // Legacy review-priority score mirrors the model score; null stays unknown.
    const confidence = modelConfidence;
    // Must stay within the facts table's CHECK set, or the write fails at SQLite.
    const entityType = ["person", "project", "host", "service", "convention"].includes(item.entityType) ? item.entityType : "project";
    const key = claimKeyOf({ entityName: entity, predicate, value });
    if (seen.has(key)) {
      rejected.push({ index, reason: "duplicate_in_batch" });
      continue;
    }
    seen.add(key);
    accepted.push({
      entity: { name: entity, type: entityType },
      predicate,
      value,
      kind,
      cardinality,
      confidence,
      quote: quote.slice(0, 200),
      // Must stay within the facts table's CHECK set: a below-bar candidate is
      // unverified (and pendingOnly), never the non-existent level "inferred".
      modelConfidence,
      evidenceLevel: modelConfidence !== null && modelConfidence >= confidenceMin ? "observed" : "unverified",
      // Missing or below-bar scores are never auto-stored: they become a proposal.
      pendingOnly: modelConfidence === null || modelConfidence < confidenceMin,
    });
  }
  return { candidates: accepted, rejected };
}

/**
 * Render a transcript as question/answer pairs before packing it. The extractor
 * has to name the subject of every fact; on a flat transcript an answer that
 * drops its subject ("没动，uname -r 还是 5.15") gets bound to whichever noun was
 * mentioned last. Marking asker and answerer keeps each turn a closed context.
 */
export function pairTranscript(items) {
  const list = (Array.isArray(items) ? items : [])
    // `raw` is the message before the extractor's "用户：/助手：" prefix; pairing
    // supplies its own labels, so using `text` here would double them.
    .map((item) => ({ item, text: String(item?.raw || item?.text || "").trim() }))
    .filter((entry) => entry.text !== "");
  const out = [];
  let round = 0;
  let current = null;
  const flush = () => {
    if (current === null) return;
    const lines = [];
    if (current.ask !== "") lines.push(`问：${current.ask}`);
    if (current.answer !== "") lines.push(`答：${current.answer}`);
    if (lines.length > 0) {
      // The round number is what keeps the model from carrying a subject across
      // turns: without it the transcript reads as one stream and an answer that
      // dropped its subject inherits the last noun mentioned.
      // parts keeps who said each half: a merged turn is one item, but a quote
      // still has to resolve to the speaker it came from.
      out.push({ ...current.first, text: `【第${current.round}轮】\n${lines.join("\n")}`, parts: current.parts });
    }
    current = null;
  };
  for (const { item, text } of list) {
    if (item?.role === "user") {
      flush();
      round += 1;
      current = { round, ask: text, answer: "", first: item, parts: [{ role: "user", text }] };
    } else if (item?.role === "assistant") {
      if (current === null) {
        round += 1;
        current = { round, ask: "", answer: text, first: item, parts: [{ role: "assistant", text }] };
      } else {
        current.answer = current.answer === "" ? text : `${current.answer}\n${text}`;
        current.parts.push({ role: "assistant", text });
      }
    } else {
      // No role (pasted text): keep the line as its own block.
      flush();
      round += 1;
      out.push({ ...item, text });
    }
  }
  flush();
  return out;
}

/**
 * Split long text into extraction chunks. Each chunk keeps the whole user message
 * it came from; the caller advances the cursor only past included messages.
 */
export function packChunks(items, { maxChars = 24_000, separator = "\n---\n" } = {}) {
  const chunks = [];
  // A paired transcript reads better as blank-line separated turns than as
  // "---" ruled sections, so the separator is the caller's call.
  const SEP = String(separator ?? "\n---\n");
  // One pasted log must not become one enormous prompt: a single message is cut
  // at the same budget as a whole chunk, with a marker saying so.
  const limit = Number(maxChars) > 0 ? Number(maxChars) : 24_000;
  let current = { text: "", items: [] };
  for (const item of items) {
    let text = String(item.text ?? "").trim();
    if (text === "") continue;
    if (text.length > limit) text = `${text.slice(0, limit - 24)}\n（本条消息过长，已截断）`;
    if (current.text !== "" && current.text.length + text.length + SEP.length > limit) {
      chunks.push(current);
      current = { text: "", items: [] };
    }
    current.text = current.text === "" ? text : `${current.text}${SEP}${text}`;
    current.items.push(item);
    if (current.text.length >= limit) {
      chunks.push(current);
      current = { text: "", items: [] };
    }
  }
  if (current.text !== "") chunks.push(current);
  return chunks;
}

// ── merging chunks ────────────────────────────────────────────────────────

/** One candidate per claim, regardless of which chunk produced it. */
function applyConfidenceGate(candidate, confidenceMin) {
  const min = Number.isFinite(Number(confidenceMin)) ? Number(confidenceMin) : 0.6;
  const score = modelConfidenceOf(candidate.modelConfidence === undefined ? candidate.confidence : candidate.modelConfidence);
  return {
    ...candidate,
    modelConfidence: score,
    confidence: score,
    evidenceLevel: score !== null && score >= min ? "observed" : "unverified",
    pendingOnly: candidate.pendingReason !== undefined || score === null || score < min,
  };
}

export function mergeCandidates(candidates, { confidenceMin = 0.6 } = {}) {
  const byKey = new Map();
  for (const candidate of Array.isArray(candidates) ? candidates : []) {
    // Dedupe on the full claim *including* the value: `claimKeyOf` drops the
    // value for single-cardinality slots, which would silently swallow a real
    // contradiction between two chunks.
    const key = [
      casefold(candidate.entity.name),
      casefold(candidate.predicate),
      qualifierKey(candidate.qualifiers ?? {}),
      normValue(candidate.value),
    ].join("\u0000");
    const existing = byKey.get(key);
    if (existing) {
      existing.sources = [...new Set([...(existing.sources ?? []), ...(candidate.sources ?? [])])];
      const scores = [existing.modelConfidence === undefined ? existing.confidence : existing.modelConfidence, candidate.modelConfidence === undefined ? candidate.confidence : candidate.modelConfidence]
        .map(modelConfidenceOf).filter((value) => value !== null);
      existing.modelConfidence = scores.length > 0 ? Math.max(...scores) : null;
      existing.confidence = existing.modelConfidence;
      if (candidate.quote && !(existing.quotes ?? []).includes(candidate.quote)) {
        existing.quotes = [...(existing.quotes ?? []), candidate.quote].slice(0, 3);
      }
      continue;
    }
    byKey.set(key, {
      ...candidate,
      sources: [...new Set(candidate.sources ?? [])],
      quotes: candidate.quote ? [candidate.quote] : [],
    });
  }
  // Same subject and predicate with different values is a contradiction the
  // caller must surface (conflict or proposal), never something to silently pick.
  const slots = new Map();
  for (const candidate of byKey.values()) {
    const slot = `${casefold(candidate.entity.name)}\u0000${casefold(candidate.predicate)}`;
    const values = slots.get(slot) ?? new Set();
    values.add(normValue(candidate.value));
    slots.set(slot, values);
  }
  const collisions = [...slots.entries()]
    .filter(([, values]) => values.size > 1)
    .map(([slot, values]) => ({ slot, values: [...values] }));
  return {
    candidates: [...byKey.values()].map((candidate) => applyConfidenceGate(candidate, confidenceMin)),
    duplicates: candidates.length - byKey.size,
    collisions,
  };
}

export const MERGE_SYSTEM = [
  "You are a fact-candidate merger. The input is the candidates extracted from one conversation, numbered from 0.",
  "Merge duplicates, normalise different wordings of the same entity+predicate, and drop clearly worthless candidates.",
  "Hard rules:",
  '1. Output JSON only: {"facts":[{"entity":"","predicate":"","value":"","sources":[0,2],"confidence":0.8}]}.',
  "2. Every entity / predicate / value must be copied verbatim from one of the candidates its sources point at. Never rewrite, summarise or invent.",
  "3. Do not resolve conflicting values: keep both, each with its own sources.",
  "4. Keep the language the candidates are written in; never translate.",
  "5. Output JSON only, no explanation.",
].join("\n");

/** Structured-output shape for the merge call: sources are mandatory here. */
export const MERGE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["facts"],
  properties: {
    facts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["entity", "predicate", "value", "sources"],
        properties: {
          entity: { type: "string" },
          predicate: { type: "string" },
          value: { type: "string" },
          sources: { type: "array", items: { type: "integer" } },
          confidence: { type: "number" },
        },
      },
    },
  },
};

export function buildMergePrompt({ candidates }) {
  const lines = candidates.map((candidate, index) =>
    `${index}. entity=${candidate.entity.name} | predicate=${candidate.predicate} | value=${candidate.value} | confidence=${candidate.modelConfidence ?? candidate.confidence ?? "unknown"}`,
  );
  return `[CANDIDATES]\n${lines.join("\n")}\n\nOutput the merged JSON.`;
}

/**
 * Validate a merge answer against the candidates it was given. Any invented
 * field, out-of-range source, or empty source list makes the whole answer
 * unusable — the deterministic merge is then kept instead.
 */
export function parseMerge(raw, candidates, { confidenceMin = 0.6 } = {}) {
  const text = String(raw ?? "");
  const trimmed = text.trim();
  const arrayStart = trimmed.indexOf("[");
  const arrayEnd = trimmed.lastIndexOf("]");
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  const slice = trimmed.startsWith("[") && arrayStart >= 0 && arrayEnd > arrayStart
    ? trimmed.slice(arrayStart, arrayEnd + 1)
    : start >= 0 && end > start
      ? trimmed.slice(start, end + 1)
      : "";
  if (slice === "") return { ok: false, error: "no JSON object" };
  let parsed;
  try {
    parsed = JSON.parse(slice);
  } catch {
    return { ok: false, error: "invalid JSON" };
  }
  // Some models answer with the bare array instead of the wrapper object; that
  // is still a facts list, so accept it rather than burning a repair call.
  const facts = Array.isArray(parsed) ? parsed : parsed?.facts;
  if (!Array.isArray(facts)) return { ok: false, error: "missing facts array" };
  const merged = [];
  for (const entry of facts) {
    const sources = Array.isArray(entry?.sources) ? entry.sources : [];
    if (sources.length === 0) return { ok: false, error: "empty sources" };
    if (sources.some((index) => !Number.isInteger(index) || index < 0 || index >= candidates.length)) {
      return { ok: false, error: "source out of range" };
    }
    const referenced = sources.map((index) => candidates[index]);
    const matches = (field, value) => referenced.some((candidate) =>
      (field === "entity" ? casefold(candidate.entity.name) : field === "predicate" ? casefold(candidate.predicate) : normValue(candidate.value)) ===
      (field === "entity" || field === "predicate" ? casefold(String(value ?? "")) : normValue(String(value ?? ""))),
    );
    if (!matches("entity", entry.entity)) return { ok: false, error: "entity not in sources" };
    if (!matches("predicate", entry.predicate)) return { ok: false, error: "predicate not in sources" };
    if (!matches("value", entry.value)) return { ok: false, error: "value not in sources" };
    // The merge answer only carries entity/predicate/value; kind, cardinality
    // and qualifiers belong to the candidate that actually owns this claim.
    // Taking them from sources[0] turns a state claim into a durable fact when
    // the model cites a durable candidate first. Prefer the exact triple, then
    // the predicate+value owner, before falling back to the first source.
    const exact = referenced.find((candidate) =>
      casefold(candidate.entity.name) === casefold(String(entry.entity ?? "")) &&
      casefold(candidate.predicate) === casefold(String(entry.predicate ?? "")) &&
      normValue(candidate.value) === normValue(String(entry.value ?? "")),
    );
    const claimOwner = exact ?? referenced.find((candidate) =>
      casefold(candidate.predicate) === casefold(String(entry.predicate ?? "")) &&
      normValue(candidate.value) === normValue(String(entry.value ?? "")),
    ) ?? referenced.find((candidate) => casefold(candidate.predicate) === casefold(String(entry.predicate ?? ""))) ?? referenced[0];
    const base = claimOwner;
    const score = modelConfidenceOf(entry.confidence !== undefined ? entry.confidence : (base.modelConfidence !== undefined ? base.modelConfidence : base.confidence));
    merged.push({
      ...base,
      entity: { ...base.entity, name: String(entry.entity) },
      predicate: String(entry.predicate),
      value: String(entry.value),
      modelConfidence: score,
      confidence: score,
      sources: [...new Set(sources.flatMap((index) => candidates[index].sources ?? []))],
      quotes: [...new Set(sources.flatMap((index) => candidates[index].quotes ?? []))].slice(0, 3),
    });
  }
  if (merged.length === 0) return { ok: false, error: "empty result" };
  return { ok: true, candidates: merged.map((candidate) => applyConfidenceGate(candidate, confidenceMin)) };
}

/** Split one long text at paragraph boundaries, never above the budget. */
export function splitText(text, maxChars = 24_000) {
  const source = String(text ?? "");
  const limit = Number(maxChars) > 0 ? Number(maxChars) : 24_000;
  if (source.length <= limit) return [source];
  const parts = [];
  let rest = source;
  while (rest.length > limit) {
    const window = rest.slice(0, limit);
    // A paired transcript must not be cut between 问 and 答: the answer then loses
    // the question that gave it its subject. Prefer a round boundary when the
    // window holds one; fall back to the old newline/period rule.
    const roundCut = window.lastIndexOf("\n\n【第");
    const plainCut = Math.max(window.lastIndexOf("\n\n"), window.lastIndexOf("\n"), window.lastIndexOf("。"));
    const cut = roundCut > limit * 0.4 ? roundCut + 2 : plainCut > limit * 0.4 ? plainCut + 1 : limit;
    const at = cut;
    parts.push(rest.slice(0, at));
    rest = rest.slice(at);
  }
  if (rest !== "") parts.push(rest);
  return parts;
}
