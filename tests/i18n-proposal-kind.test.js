/**
 * Proposal kind labels.
 *
 * The card prints the kind through t("page.proposalKind." + kind) and t() hands
 * the key back when it has no entry, so a kind the host can file but the
 * dictionary never learned shows up as page.proposalKind.merge on screen —
 * exactly the reported symptom. Nothing else catches it: the kind is a plain
 * string in the store, the pill renders happily, and no controller test looks
 * at the text.
 *
 * The emitted kinds are read from the source instead of being listed here, so
 * adding a kind without its label fails this test rather than reaching a user.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, root), "utf8");

const client = read("client.js");

/** Every kind passed to createProposal(): the three sites are formatted the same way. */
function emittedKinds() {
  const kinds = new Set();
  for (const file of ["index.js", "src/audit.js", "src/consolidate.js"]) {
    const text = read(file);
    for (const match of text.matchAll(/createProposal\(store, \{/g)) {
      const window = text.slice(match.index, match.index + 800);
      const kind = /\bkind:\s*"([a-z_]+)"/.exec(window);
      assert.ok(kind, file + " files a proposal with a kind within the first fields");
      kinds.add(kind[1]);
    }
  }
  return kinds;
}

/** The four dictionaries the card registers: base + page, each in two languages. */
function dictionaries() {
  const regions = {
    "zh base": ["const zh = {", "const en = {"],
    "en base": ["const en = {", "const DEFAULTS = {"],
    "zh page": ["const zhPage = {", "const enPage = {"],
    "en page": ["const enPage = {", "const init = {"],
  };
  const out = {};
  for (const [name, [open, close]] of Object.entries(regions)) {
    const start = client.indexOf(open);
    assert.ok(start > 0, name + " dictionary exists");
    const end = client.indexOf(close, start + open.length);
    assert.ok(end > start, name + " dictionary has an end");
    const entries = new Map();
    for (const match of client.slice(start, end).matchAll(/"page\.proposalKind\.([a-z_]+)"\s*:\s*"([^"]*)"/g)) {
      entries.set(match[1], match[2]);
    }
    out[name] = entries;
  }
  return out;
}

test("every proposal kind the host files has a label in both languages", () => {
  const dicts = dictionaries();
  const kinds = emittedKinds();
  assert.ok(kinds.size >= 3, "the source still files proposals");

  // The card registers { ...base, ...page } per language, so coverage is judged
  // on the merged table: an entry may live in either half.
  for (const language of ["zh", "en"]) {
    const merged = new Map([...dicts[language + " base"], ...dicts[language + " page"]]);
    for (const kind of kinds) {
      const found = merged.get(kind);
      assert.ok(found, language + " is missing page.proposalKind." + kind + " (the card would print the raw key)");
      assert.notEqual(found.trim(), "", language + " has an empty label for " + kind);
      assert.ok(!found.includes("page.proposalKind"), language + " label for " + kind + " is the key itself");
    }
  }
});

test("every near-duplicate and health-check outcome has a label in both languages", () => {
  const regions = {
    "zh base": ["const zh = {", "const en = {"],
    "en base": ["const en = {", "const DEFAULTS = {"],
  };
  const dicts = {};
  for (const [name, [open, close]] of Object.entries(regions)) {
    const start = client.indexOf(open);
    assert.ok(start > 0, name + " dictionary exists");
    const end = client.indexOf(close, start + open.length);
    assert.ok(end > start, name + " dictionary has an end");
    const entries = new Map();
    for (const match of client.slice(start, end).matchAll(/"op\.(dedupReason|auditReason)\.([a-z_]+)"\s*:\s*"([^"]*)"/g)) {
      entries.set(match[1] + "." + match[2], match[3]);
    }
    dicts[name] = entries;
  }
  // Every reason the sweeps can return, read from the producers:
  // auditNow disposed/disabled/no_store/not_due/busy (index.js),
  // runConsolidation skipped-no_candidate_pairs/no_vector_generation and
  // deferred-no_model (src/consolidate.js), plus unknown as the client fallback.
  const reasons = {
    auditReason: ["disabled", "not_due", "busy", "no_store", "disposed", "unknown"],
    dedupReason: ["no_candidate_pairs", "no_vector_generation", "no_model", "not_due", "disabled", "disposed", "unknown"],
  };
  for (const lang of ["zh", "en"]) {
    for (const [family, ids] of Object.entries(reasons)) {
      for (const id of ids) {
        const key = family + "." + id;
        const found = dicts[lang + " base"].get(key);
        assert.ok(found, lang + " is missing op." + key + " (the card would print the raw key)");
        assert.notEqual(found.trim(), "", lang + " has an empty label for " + key);
      }
    }
  }
});

test("the two languages carry the same proposal kinds", () => {
  const dicts = dictionaries();
  const zhKinds = new Set([...dicts["zh base"].keys(), ...dicts["zh page"].keys()]);
  const enKinds = new Set([...dicts["en base"].keys(), ...dicts["en page"].keys()]);
  assert.deepEqual([...zhKinds].sort(), [...enKinds].sort(), "a kind translated in one language only is a hole in the other");
});

test("the labels stay distinct, so two kinds cannot look identical on a card", () => {
  const dicts = dictionaries();
  for (const name of ["zh base", "en base", "zh page", "en page"]) {
    const labels = [...dicts[name].values()].filter((value) => value.trim() !== "");
    assert.equal(new Set(labels).size, labels.length, name + " repeats a label");
  }
});
