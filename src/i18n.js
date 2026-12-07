/**
 * Language of every surface the *model* reads: the resident directory, the
 * turn reminder, tool receipts and errors.
 *
 * There is no locale service on the host side — the only injectable services are
 * systemPrompt, settings and tools — so the language is a config value the user
 * picks (`outputLanguage`: "zh" | "en"), not something auto-detected. Extracted
 * facts are unaffected: they follow the source text.
 */

/** Configuration value: "zh" | "en"; anything else falls back to Chinese. */
export function resolveLanguage(cfg) {
  const configured = String(cfg?.outputLanguage ?? "zh").trim().toLowerCase();
  return configured === "en" ? "en" : "zh";
}

/** One message in two languages; Chinese is the default everywhere. */
export function pick(lang, zh, en) {
  return lang === "en" ? en : zh;
}
