/**
 * Language of the material, and the instruction that keeps the extractor's
 * output in that same language.
 *
 * The extractor's system prompt is English: models follow English rules more
 * reliably and it costs fewer tokens. The *output* language is a separate
 * decision — a Chinese user whose library fills with English predicates gets a
 * directory, search results and conflict adjudication they cannot read.
 */

const CJK = /[\u4e00-\u9fff]/;

/**
 * The dominant language of a chunk of conversation text.
 * CJK characters count as one each; ASCII letters are folded to a third of
 * their weight because Chinese prose carries far fewer letters per sentence.
 * A chunk with more than 15% CJK is Chinese; anything else is English.
 */
export function sourceLanguage(text) {
  const s = String(text ?? "");
  let han = 0;
  for (const ch of s) if (CJK.test(ch)) han += 1;
  const letters = (s.match(/[A-Za-z]/g) ?? []).length;
  if (han === 0) return "en";
  return han / (han + letters / 3) >= 0.15 ? "zh" : "en";
}

/**
 * The sample the language decision is made on: user question lines only.
 *
 * Answers routinely carry log dumps, code blocks and command output, whose
 * ASCII mass outvotes the prose that actually carries the fact vocabulary. A
 * measured case: a Chinese question plus eighteen lines of English retry log
 * scored 0.12 and would have been read as English. Falls back to the whole text
 * when the turn markers are absent (single-chunk calls, hand-built prompts).
 */
export function languageSample(text) {
  const lines = String(text ?? "").split("\n").filter((line) => line.startsWith("问：")).map((line) => line.slice(2));
  return lines.length > 0 ? lines.join("\n") : String(text ?? "");
}

/** The instruction prepended to the user message; the system prompt says to follow it. */
export function languageDirective(lang) {
  return lang === "zh"
    ? "Source language: Chinese. Write entity, predicate and value in Chinese."
    : "Source language: English. Write entity, predicate and value in English.";
}

/** True when the text carries any CJK character at all. */
export function hasCjk(text) {
  return CJK.test(String(text ?? ""));
}

/** One token: a technical name, path or identifier rather than prose. */
const TECH_TERM = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,30}$/;

/**
 * T3 guard: an English *phrase* used as the predicate of Chinese material is a
 * language drift, not a name. A single technical token (nginx, systemd,
 * /etc/certd) is how a Chinese sentence normally cites a proper noun and must
 * survive, so the test is the shape of the predicate, never "is it ASCII".
 */
export function englishProsePredicate(predicate) {
  const name = String(predicate ?? "").trim();
  if (name === "" || hasCjk(name)) return false;
  return !TECH_TERM.test(name);
}
