/** Model-facing language; stored facts always retain their source language. */
export function resolveLanguage(cfg, uiLocale = "zh") {
  const configured = String(cfg?.outputLanguage ?? "auto").trim().toLowerCase();
  if (configured === "en" || configured === "zh") return configured;
  if (configured !== "auto") return "zh";
  return /^en(?:-|$)/i.test(String(uiLocale)) ? "en" : "zh";
}

/** One message in two languages; Chinese is the default everywhere. */
export function pick(lang, zh, en) {
  return lang === "en" ? en : zh;
}
