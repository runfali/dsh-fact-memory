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
/**
 * True when a line is a pasted log or code dump rather than prose: punctuation
 * and symbols carry as much of it as words do.
 */
function symbolHeavy(text) {
  const chars = [...String(text ?? "")];
  if (chars.length < 24) return false;
  const symbols = chars.filter((ch) => !/[A-Za-z0-9\s\u4e00-\u9fff]/.test(ch)).length;
  return symbols / chars.length >= 0.12;
}

/**
 * A URL or an absolute path names a location, not a language. Measured case:
 * three asks that were mostly one GitHub link scored 0.130 and told a Chinese
 * batch to answer in English, letting eleven English predicates past the drift
 * gate. Links and paths are stripped before the prose is scored.
 */
const LOCATOR = /\b(?:https?:\/\/|www\.)[^\s，。；、）)】]+|(?:\/[\w.@-]+){2,}\/?|[A-Za-z]:\\[^\s，。；、）)】]+/g;

export function languageSample(text) {
  const raw = String(text ?? "");
  const lines = raw.split("\n").filter((line) => line.startsWith("问：")).map((line) => line.slice(2));
  if (lines.length === 0) return raw;
  const asked = lines.join("\n");
  // Score the prose in the ask, not the links and paths inside it.
  const prose = asked.replace(LOCATOR, " ").replace(/\s+/g, " ").trim();
  if (prose !== "" && hasCjk(prose)) return prose;
  // The question is often a pasted log or code dump with no prose language of its
  // own, while the answer around it carries one. Sampling the ask alone then told a
  // Chinese conversation to answer in English, and the shape gate rejected every
  // Chinese predicate as language drift (measured: sd-server log paste, 5/5 lost).
  if ((prose === "" || symbolHeavy(asked)) && sourceLanguage(raw) === "zh") return raw;
  return prose === "" ? asked : prose;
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
