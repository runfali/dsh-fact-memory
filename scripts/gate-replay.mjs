#!/usr/bin/env node
/**
 * Read-only replay of the write gate over a REAL DSH session file.
 *
 * A session file is framed zstd: every durable append adds a frame, and
 * node:zlib stops after the first one. This walks the frames itself, collects
 * the actual user statements (injected runtime context and notices are
 * skipped), runs the rule extractor over each, and classifies every candidate
 * with the same classifier the write path uses. Nothing is written.
 *
 *   node scripts/gate-replay.mjs <session.v4.jsonl.zstd> [more...]
 *
 * Pass --data <memory.db> to load the active subject names read-only, so the
 * rule extractor sees the same vocabulary a live pass would.
 */
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { zstdCompressSync, zstdDecompressSync } from "node:zlib";
import { extractFacts } from "../src/extract.js";
import { classifyFact } from "../src/gate.js";

const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);

/** Decode every concatenated zstd frame in a session file. */
export function decompressFrames(buf) {
  const starts = [];
  let at = 0;
  while ((at = buf.indexOf(MAGIC, at)) >= 0) {
    starts.push(at);
    at += 4;
  }
  if (starts.length === 0) throw new Error("not a zstd session file");
  starts.push(buf.length);
  const parts = [];
  let i = 0;
  while (i < starts.length - 1) {
    let ok = false;
    for (let end = i + 1; end < starts.length; end += 1) {
      try {
        parts.push(zstdDecompressSync(buf.subarray(starts[i], starts[end])));
        i = end;
        ok = true;
        break;
      } catch {
        /* a magic-looking byte inside a payload: try the next boundary */
      }
    }
    if (!ok) throw new Error(`frame at byte ${starts[i]} has no decodable boundary`);
  }
  return Buffer.concat(parts);
}

const INJECTED = [
  /^Current runtime context\./,
  /^\[Discipline:/,
  /^The user changed the approval policy/,
  /^\u3010\u4e8b\u5b9e\u8bb0\u5fc6\u3011/,
  /^\u3010\u68a6\u5883\u3011/,
  /^A skill is a reusable set/,
  /^Current DeepSeek Harness/,
];

/** Real user statements, not framework-authored messages. */
function userTexts(events, includeAssistant) {
  const out = [];
  for (const event of events) {
    if (event?.type !== "user/message" && !(includeAssistant && event?.type === "assistant/message")) continue;
    const parts = event.data?.content;
    if (!Array.isArray(parts)) continue;
    const text = parts.map((part) => part?.text ?? "").join("").trim();
    if (text === "" || (event.type === "user/message" && INJECTED.some((rx) => rx.test(text)))) continue;
    out.push(text);
  }
  return out;
}

function replay(path, knownEntities, includeAssistant) {
  const args = knownEntities ? { maxFacts: 3, knownEntities } : { maxFacts: 3 };
  const events = decompressFrames(readFileSync(path))
    .toString("utf8")
    .trimEnd()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  const texts = userTexts(events, includeAssistant);
  const counts = { attribute: 0, state: 0, event: 0, intent: 0 };
  const samples = [];
  let candidates = 0;
  for (const text of texts) {
    for (const candidate of extractFacts(text, args)) {
      candidates += 1;
      const decision = classifyFact(candidate.entity, candidate.predicate, candidate.value);
      counts[decision.category] = (counts[decision.category] ?? 0) + 1;
      if (decision.category !== "attribute" && samples.length < 12) {
        samples.push(`${decision.category}/${decision.reason}: ${candidate.entity} · ${candidate.predicate} = ${String(candidate.value).slice(0, 60)}`);
      }
    }
  }
  return { path, texts: texts.length, candidates, counts, samples };
}

if (process.argv[2] === "--self-test") {
  const two = Buffer.concat([zstdCompressSync(Buffer.from("first\n")), zstdCompressSync(Buffer.from("second\n"))]);
  const text = decompressFrames(two).toString("utf8");
  if (!text.includes("first") || !text.includes("second")) throw new Error("frame walker lost a frame");
  console.log("self-test ok");
} else {
  const argv = process.argv.slice(2);
  const dataAt = argv.indexOf("--data");
  const includeAssistant = argv.includes("--with-assistant");
  const known = dataAt >= 0
    ? new DatabaseSync(argv[dataAt + 1], { readOnly: true })
        .prepare("SELECT name FROM entities WHERE status = 'active'")
        .all()
        .map((row) => row.name)
    : null;
  const files = argv.filter((arg, index) => arg !== "--data" && arg !== "--with-assistant" && index !== dataAt + 1);
  for (const path of files) {
    const result = replay(path, known, includeAssistant);
    console.log(JSON.stringify(result, null, 2));
  }
}