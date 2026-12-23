/**
 * Evidence grading (2026-11-25 plan §4.2 / §4.4 / §4.5 / §4.6 / §4.7).
 *
 * This module answers one question: where did a fact come from?  The library
 * used to answer it with a default - `evidenceLevel = "explicit_user"` - which
 * is how the assistant's own inference ended up stored as a user statement.
 * Three levels replace that default:
 *
 *   user_stated        the user said it (quote verified against the user text)
 *   tool_observed      a whitelisted tool printed it (hard tokens found there)
 *   assistant_asserted everything else, including "I remember saying it"
 *
 * The verification direction is deliberately reversed. Indexing the evidence
 * pool first produced 14299 unique tokens from a single session; instead we
 * extract the handful of hard tokens from the candidate VALUE and look them up.
 * A value with no hard token falls back to quote attribution.
 *
 * Pure functions only: no DB, no host, no I/O. The caller owns the evidence
 * pool and decides what counts as tool text.
 */
import { casefold, privacyHits, secretHits } from "./util.js";

export const EVIDENCE_KIND = Object.freeze({
  USER_STATED: "user_stated",
  TOOL_OBSERVED: "tool_observed",
  ASSISTANT_ASSERTED: "assistant_asserted",
});

/** The evidence levels the facts / fact_events CHECK constraints accept. */
export const STORED_EVIDENCE_LEVELS = Object.freeze(["explicit_user", "confirmed_user", "observed", "unverified"]);

/** Coverage strength. Higher wins silently; a lower rank never overwrites it. */
export const EVIDENCE_RANK = Object.freeze({
  user_stated: 3,
  tool_observed: 2,
  assistant_asserted: 1,
});

/**
 * Rank of an existing row. Old rows have no kind, so only an explicit user
 * statement is worth 3 - a bare `observed` row is model observation and must
 * stay at 1. Mapping it to 2 was the v1 bug that would collide every new
 * assistant_asserted write with all 1517 legacy observed rows.
 */
export function rankOf(kind, level) {
  if (kind && EVIDENCE_RANK[kind]) return EVIDENCE_RANK[kind];
  return level === "explicit_user" || level === "confirmed_user" ? 3 : 1;
}

/**
 * Original provenance of a proposal. Older proposal evidence only named the
 * review reason (`model_inference` / `low_confidence`), which is the assistant's
 * inference — accepting it never made the user the source. Newer rows may carry
 * `originKind` (or a real kind directly) so a low-confidence user statement is
 * not mislabelled either.
 */
export function proposalOriginKind(evidence) {
  const list = Array.isArray(evidence) ? evidence : [];
  const seen = new Set();
  for (const item of list) {
    const kind = item?.originKind ?? item?.kind ?? "";
    if (EVIDENCE_RANK[kind]) seen.add(kind);
  }
  for (const kind of [EVIDENCE_KIND.USER_STATED, EVIDENCE_KIND.TOOL_OBSERVED, EVIDENCE_KIND.ASSISTANT_ASSERTED]) {
    if (seen.has(kind)) return kind;
  }
  return EVIDENCE_KIND.ASSISTANT_ASSERTED;
}

/**
 * Which tools may supply evidence (plan §4.2).
 *
 * `run_code` is deliberately absent: its stdout is produced by code the
 * assistant wrote, so `console.log("30-37s")` would certify its own claim. The
 * friction is intentional - use ops_bash when the observation must be citable.
 */
const EVIDENCE_TOOLS = new Map([
  ["read", "strong"],
  ["ops_read_files", "strong"],
  ["ops_inspect_local_file", "strong"],
  ["grep", "strong"],
  ["ops_grep", "strong"],
  ["glob", "strong"],
  ["ops_glob", "strong"],
  ["web_fetch", "strong"],
  ["web_search", "strong"],
  ["weknora_search", "strong"],
  ["read_image", "strong"],
  // The command line is written by the assistant, so `echo` can fake a value;
  // still accepted because real evidence mostly arrives this way.
  ["ops_bash", "weak"],
]);

/** "strong" | "weak" | null (null = this tool cannot supply evidence). */
export function evidenceToolClass(name) {
  return EVIDENCE_TOOLS.get(String(name ?? "")) ?? null;
}

export function isEvidenceTool(name) {
  return evidenceToolClass(name) !== null;
}

/**
 * Hard tokens: values that are expensive to invent and cheap to look up.
 * Numbers with units, bare numbers of 3+ digits on a word boundary, paths,
 * dotted versions, IPs, and hashes that contain a digit (so "defaced" stays out).
 */
const HARD_TOKEN_SOURCE = [
  String.raw`\d+(?:\.\d+)?\s?(?:ms|s|GB|MB|KB|TB|G|W|V|A|°C|%|x|条|次|行|个|张|秒|分钟|小时)`,
  // An ISO date stays whole; the bare-number rule below would cut it to "2026".
  String.raw`\d{4}-\d{2}-\d{2}`,
  String.raw`(?<![\w.])\d{3,}(?:\.\d+)*(?![\w])`,
  String.raw`\/[\w.\/-]{4,}`,
  String.raw`\d+\.\d+\.\d+[\w.-]*`,
  String.raw`\b\d{1,3}(?:\.\d{1,3}){3}\b`,
  String.raw`\b(?=[0-9a-f]*\d)[0-9a-f]{7,40}\b`,
].join("|");

/** A bare year is a weak token: it must not decide a grade on its own. */
export function isWeakToken(token) {
  return /^(?:19|20)\d{2}$/.test(String(token ?? "").trim());
}

/** Deduplicated hard tokens of a value, in first-seen order. */
export function extractHardTokens(text) {
  const source = String(text ?? "");
  if (source === "") return [];
  const seen = new Set();
  // A fresh instance per call: a shared /g regex carries lastIndex between
  // callers, which silently drops matches on the second pass.
  for (const match of source.matchAll(new RegExp(HARD_TOKEN_SOURCE, "g"))) {
    const token = match[0].trim();
    if (token !== "") seen.add(token);
  }
  return [...seen];
}

const collapse = (text) => casefold(text).replace(/\s+/g, " ").trim();

/** Which substring an evidence pool must be collapsed the same way to compare. */
function contains(haystack, needle) {
  if (!needle) return false;
  return collapse(haystack).includes(collapse(needle));
}

function clip(text, limit = 200) {
  const chars = Array.from(String(text ?? ""));
  return chars.length <= limit ? chars.join("") : chars.slice(0, limit).join("");
}

/**
 * No hard token: fall back to who the quote belongs to. A quote found in the
 * user's own words is the strongest signal the library can get; a quote that
 * only the assistant said is an assertion.
 */
export function gradeByQuote({ quote = "", userText = "", assistantText = "" } = {}) {
  const q = collapse(quote);
  if (q === "") {
    return { kind: EVIDENCE_KIND.ASSISTANT_ASSERTED, miss: "no_quote", tokens: [], hits: { tool: 0, user: 0, total: 0 } };
  }
  if (contains(userText, quote)) {
    return { kind: EVIDENCE_KIND.USER_STATED, miss: "", tokens: [], hits: { tool: 0, user: 0, total: 0 } };
  }
  if (contains(assistantText, quote)) {
    return { kind: EVIDENCE_KIND.ASSISTANT_ASSERTED, miss: "assistant_only_quote", tokens: [], hits: { tool: 0, user: 0, total: 0 } };
  }
  return { kind: EVIDENCE_KIND.ASSISTANT_ASSERTED, miss: "quote_not_found", tokens: [], hits: { tool: 0, user: 0, total: 0 } };
}

/**
 * Grade one candidate.
 *
 * Majority rule (v2): more than half of the strong tokens must appear in the
 * tool text. "At least one hit" let a single accidental number certify an
 * entire inference as measured - the same over-claiming this plan exists to stop.
 *
 * @param {{value?: string, quote?: string, toolText?: string, userText?: string,
 *          assistantText?: string, sanitizeMiss?: ((text: string) => string)|null}} input
 */
export function gradeEvidence({
  value = "",
  quote = "",
  toolText = "",
  userText = "",
  assistantText = "",
  sanitizeMiss = null,
} = {}) {
  const tokens = extractHardTokens(value);
  const strong = tokens.filter((token) => !isWeakToken(token));

  if (strong.length === 0) {
    const byQuote = gradeByQuote({ quote, userText, assistantText });
    return { ...byQuote, tokens };
  }

  const toolHits = strong.filter((token) => contains(toolText, token));
  const userHits = strong.filter((token) => contains(userText, token));
  const hits = { tool: toolHits.length, user: userHits.length, total: strong.length };
  const clean = (text) => (typeof sanitizeMiss === "function" ? sanitizeMiss(text) : text);

  if (toolHits.length > strong.length / 2) {
    return { kind: EVIDENCE_KIND.TOOL_OBSERVED, miss: "", tokens, hits };
  }
  if (userHits.length === strong.length && strong.length > 0) {
    return { kind: EVIDENCE_KIND.USER_STATED, miss: "", tokens, hits };
  }

  const missed = strong.filter((token) => !toolHits.includes(token) && !userHits.includes(token));
  const miss = clip(clean(missed.join(", ")));
  return { kind: EVIDENCE_KIND.ASSISTANT_ASSERTED, miss: privacySafe(miss), tokens, hits };
}

/**
 * evidence_miss is quoted back to the model, so it must never carry a credential
 * or high-sensitivity personal data. Reuses the library's own rules instead of a
 * second regex set that would drift.
 */
function privacySafe(text) {
  const source = String(text ?? "");
  if (source === "") return "";
  if (secretHits(source).length > 0) return "";
  if (privacyHits(source).length > 0) return "";
  return source;
}

/**
 * Grade a pass of candidates with one scan per distinct token.
 *
 * normalizeCandidates runs per chunk and repair runs it again, so grading each
 * candidate on its own would rescan the same 1-2 MB of tool text for the same
 * numbers. The pass-level set keeps the cost flat.
 */
export function gradeCandidates({
  candidates = [],
  toolText = "",
  userText = "",
  assistantText = "",
  sanitizeMiss = null,
} = {}) {
  const list = Array.isArray(candidates) ? candidates : [];
  const perCandidate = list.map((item) => {
    const tokens = extractHardTokens(item?.value ?? "");
    return { tokens, strong: tokens.filter((token) => !isWeakToken(token)) };
  });

  const distinct = new Set();
  for (const entry of perCandidate) for (const token of entry.strong) distinct.add(token);

  // Collapse each pool once. A pass can carry 20 MB of tool output and dozens of
  // tokens; the whitespace-collapse regex was the expensive half of `contains`,
  // so collapsing per token made one pass cost tokens x pool size.
  const pooledTool = collapse(toolText);
  const pooledUser = collapse(userText);
  const toolHitSet = new Set();
  const userHitSet = new Set();
  for (const token of distinct) {
    const needle = collapse(token);
    if (needle !== "" && pooledTool.includes(needle)) toolHitSet.add(token);
    if (needle !== "" && pooledUser.includes(needle)) userHitSet.add(token);
  }

  const results = perCandidate.map((entry, index) => {
    const item = list[index] ?? {};
    const { tokens, strong } = entry;
    if (strong.length === 0) {
      return { ...gradeByQuote({ quote: item.quote, userText, assistantText }), tokens };
    }
    const toolHits = strong.filter((token) => toolHitSet.has(token));
    const userHits = strong.filter((token) => userHitSet.has(token));
    const hits = { tool: toolHits.length, user: userHits.length, total: strong.length };
    if (toolHits.length > strong.length / 2) {
      return { kind: EVIDENCE_KIND.TOOL_OBSERVED, miss: "", tokens, hits };
    }
    if (userHits.length === strong.length) {
      return { kind: EVIDENCE_KIND.USER_STATED, miss: "", tokens, hits };
    }
    const missed = strong.filter((token) => !toolHitSet.has(token) && !userHitSet.has(token));
    const clean = typeof sanitizeMiss === "function" ? sanitizeMiss(missed.join(", ")) : missed.join(", ");
    return { kind: EVIDENCE_KIND.ASSISTANT_ASSERTED, miss: privacySafe(clip(clean)), tokens, hits };
  });

  return { results, stats: { tokens: distinct.size, scans: distinct.size } };
}

/** Plan §4.7: a negative claim is the one shape a guess must not assert alone. */
const NEGATIVE = /(?:没有|无|不存在|不是|并非|未(?:发现|支持|实现|启用)|0\s*(?:次|条|个|行)|不支持|不可用|失败|报错|段错误|crash)/;

export function isNegativeClaim(value) {
  return NEGATIVE.test(String(value ?? ""));
}

/**
 * A negative claim that rests only on the assistant's word goes to the proposal
 * queue instead of the fact table: "it does not support X" is exactly the kind
 * of statement that turned out to be wrong and could not be walked back.
 */
export function needsConfirmation(value, kind) {
  return isNegativeClaim(value) && kind === EVIDENCE_KIND.ASSISTANT_ASSERTED;
}
