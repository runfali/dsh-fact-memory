# Changelog

## 0.13.1 — 2026-12-08

- Add an optional fallback extraction model: attempts 4-6 go to it after three consecutive primary failures, attempts 7-9 return to the primary, and only then is the range parked for a manual retry.
- Keep the previous four-call budget when no fallback model is picked, so existing installs behave exactly as before.

## 0.12.0 — Unreleased

- Follow the UI language for directory text, reminders, tool receipts and dates, with explicit Chinese / English overrides and a Chinese fallback before a UI connects.
- Use English extraction, merge, repair and dream control prompts while preserving the source language of facts and notes.
- Strip transcript role markers before language detection; reject predicate translation drift in both directions and preserve technical names copied from the source.
- Route English intents and events with the same precedence as Chinese, including errands passed to the explicit write tool.
- Localize search evidence, directory counts and dream cues; keep lookup and historical-evidence boundaries intact at the minimum directory and default reminder budgets.
- Render repeated writes in the current language without repeating the storage operation. Existing facts and receipts require no migration.
- Re-render a legacy receipt from the sink its own message recorded, so a replay never claims a table the original write never reached.
- Cap English predicate names by words rather than characters, so a three-word label such as "staging deployment status" is no longer refused; Chinese keeps the 24-character cap.

