# Changelog

## 0.13.6 — 2026-12-14

- Declare the 0.3.x host line: widen `engines.dsh` / `compatibility.dsh` from `<0.3.0-0` to `<0.4.0-0` and lift the schemastery test fixture to the host's 3.20.0 (range stays `^3.18.4`). Verified against the 0.3.0-rc.1 host: the plugin's five host surfaces (`tools.register`, `agent/pre-step`, `systemPrompt.context`, `connection.fetch.register`, client slots) are unchanged, and the host gate (`evaluatePluginCompatibility`) accepts the widened manifest. No runtime behaviour change.

## 0.13.5 — 2026-12-11

- Name the near-duplicate merge proposal kind: the host files `merge` proposals and the card prints the kind pill through a dynamic key, so a missing dictionary entry showed the raw key `page.proposalKind.merge` instead of a word.
- Never report a sweep as a clean result when it did not run: a health check that finds the auditor busy and a duplicate sweep deferred for lack of a model now render the skipped line with their reason, instead of "health check passed" and "0 pairs judged".
- Label the shutdown reason: a health check or duplicate sweep cancelled because the plugin is unloading now says so, in both dictionaries.
- Fence the vector rebuild and settle it before the guard commits: `guardFor` committed the build's Promise as the receipt, so the caller received only `generation`/`operationId` (with `ok` undefined) and a build that threw still advanced the store generation. The guard now waits for the build (it can be async — the rebuild waits on the embedding provider) and commits or aborts on the settled result. `index-vectors` was the one page-driven write route missing the fence; it now carries it like every other mutation.
- Guard the new coverage with tests: sweep-reason rendering (busy / deferred), the async rebuild receipt and a stale page's rebuild refusal, plus a dictionary scan that fails when a proposal kind or sweep reason has no label in either language.

## 0.13.4 — 2026-12-10

- Keep the write fence on the proposal panel current: every mutating action (accept, reject, prune, resolve, edit, restore, expire, index, close a to-do, retry extraction) re-reads status, proposals, facts and conflicts afterwards, so the next click is fenced with the generation the store actually has. Rejecting was the visible offender — it advanced the store generation but refreshed only the list, so the following click was refused as stale.
- Heal an out-of-date panel instead of sending the user to another page: a guarded write refused with `stale` refreshes and repeats once with a fresh operation id. The refused attempt writes nothing, so the retry is exactly "refresh, then click again" without losing the panel.
- Refresh the page when the tab or window becomes visible again, so a panel left open while other sessions or background sweeps wrote no longer starts from a stale generation.

## 0.13.3 — 2026-12-09

- Teach the repair pass to keep rows it can re-anchor: a row whose quote was paraphrased is repaired by replacing the quote with the exact source span instead of dropping the row; drop only rows the source truly does not support.
- Add a quote-discipline line to the extraction system prompt: copy quotes character for character (numbers, punctuation, dashes, percent signs); never rewrite, translate or normalise them.
- Record the provider and model on every non-ok extraction run (invalid, skipped, parse-fail, oversized answers), and keep the first pass's rejection reasons on the final verdict so rejected_json is never empty; merge rejection rows from both passes so counts read ×N per reason.
- Strip URLs and absolute paths out of the language-sample scoring, so a link-only or path-heavy ask no longer flips a Chinese batch to English predicates; widen the whole-text rescue.
- Document scheduled-row scope lifting in store.js and cover it with a regression test.
- Fix the queue panel: the invalid state now renders its own translated label, reason line, danger tone and retry row instead of a bare i18n key.

## 0.13.2 — Unreleased

- Make the fallback extraction model a provider of its own (`extractFallbackSource`): a host model or a custom endpoint with its own base URL, model and key, so a spare may use a different address and credential from the primary. Primary and spare may be different kinds; the 3-3-3 budget and the park-for-retry ending are unchanged.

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
