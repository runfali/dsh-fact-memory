# Changelog

## Unreleased

- Fix facts written after the M-21 gate being expired on the next process start: the one-time legacy gate backfill was guarded only by an in-process `WeakSet`, so every restart reclassified all live facts and archived explicit facts whose predicate merely contained an event keyword (such as 修复) into the event log. The backfill completion is now persisted in `store_meta.gate_backfill` (schema v21): a store that already contains a backfilled sink row or has no facts starts marked done, while a legacy store with facts is swept once and then marked. A migrated live copy stays untouched except for the marker; 549 tests pass.
- Restore expired facts from the panel: the 已过期 list now shows a 恢复 button on every expired row (without opening the detail pane), and the detail pane offers the same action. It calls the existing guarded `fact-restore` route, which still refuses when a newer single-value fact holds the slot. 550 tests pass.

## 0.14.0 — 2026-12-24

- Quality tab in the fact-memory panel: the weekly report is now also computed on demand from the live store (`POST /api/fact-memory/quality`), saved as `<dataDir>/reports/<date>-weekly-report.{json,md}` and rendered as human-readable cards (verdict, value, delta vs the previous snapshot, plain-language hint per metric, failing metrics first). The report builder moved to `src/weekly.js` so the CLI (`scripts/weekly-report.mjs --out`) and the panel share one definition; the CLI now defaults to `<dataDir>/reports` so panel snapshots, previous-week reports and the golden eval result are found in the same place.
- AI recommendations (`POST /api/fact-memory/quality-advice`): the configured extraction model receives the report metrics plus error codes and entity/attribute names (never fact values or raw messages) and returns up to six prioritized suggestions with evidence, next step and an optional command; advice is cached in `<dataDir>/quality/advice.json` keyed by the report signature and UI language and shown as stale when metrics no longer match. Same-language requests share one in-flight call; another language queues behind it. No model and unparseable answers produce readable errors with retry in the panel.
- Audit fixes for the quality tab: a missing prior value (null delta) now reads “no comparable prior value” instead of claiming no change; cached advice no longer leaks across UI languages; the advice prompt describes only the panel’s real actions and drops sorting/bulk/dedup-ledger claims, names the correct scripts for state slots and dedup, and lets only five exact read-only commands through (write flags stay in prose behind dry-run/backup/confirmation); the UI hint and the `acceptedInference` label now match what is sent and counted; unreadable history/eval snapshots are skipped, report writes are atomic, and malformed saved advice is sanitized or ignored. 547 tests pass.

## 0.13.9 — 2026-12-23

- P3 follow-up (536 tests pass): a transient write failure that retries a whole extraction pass no longer duplicates an event already appended in that pass — session-extracted events now carry a deterministic operation key built from the turn anchor, evidence hash and claim, and `insertEvent` returns the existing receipt for a reused explicit id without writing or bumping the generation. Also settle conflict rivals case-insensitively in `settleSlotConflicts`, matching the slot lookup, so a `Status` vs `status` spelling cannot leave an open conflict row. Low-confidence event proposals still write as normal facts (documented, needs a proposal schema migration).
- Search usage counters (schema v20): every `memory_search` records aggregate counters per UTC day (calls, results, empty results, degraded runs, vector/rerank used, total latency) and one row per returned fact with its hit count and last hit time. No query text, values or session ids are stored, and the counters are wiped with the library. The weekly report gains a 7-day usage section with empty-result, degraded and average-latency metrics.
- The proposals tab filters the pending queue by source (proposal kind, with counts) and confidence bucket (≥80%, 60–80%, <60%, none), with a clear-filters button; it is view state only and changes neither the pending count nor the accept behaviour.
- Audit fixes on the above: `searchUsage` falls back to the documented 7-day window instead of throwing on a bad `days`/`at`/`hitLimit`, `forget()` clears the fact's hit counter so the usage ledger cannot outlive the content, the filter select keeps a selected source that has no cards left, a missing translation no longer renders `undefined`, and `.tmp-*/` replaces `.tmp-report*/` in `.gitignore`.
- Second audit round of the 2026-12-23 plan (533 tests pass): forgetting a subject now also marks its superseded/expired history as forgotten and clears those hit counters (it was still reachable through `include_history`); state-slot keepers prefer stronger evidence before recency, so a newer guess can no longer retire an older user statement; accepting a proposal whose value is already active records `approval=proposal_accepted` without rewriting origin or confidence; multi-source extraction merges keep the cited claim owner's lifetime kind/cardinality; parking a range cancels any retry timer armed by an earlier attempt; the weekly report compares against the previous earlier day-only report, treats calibration as informational (P1-1 retired it), and counts the whole state predicate family case-insensitively like the store; the toolbar refresh clears the proposal filter while automatic refreshes keep the reviewer's choice.
- Weekly quality report: `scripts/weekly-report.mjs` renders one read-only PASS/FAIL table (facts, slots, origins, extraction errors and recovery, dedup backlog, proposals, calibrations, vector generations, golden-set scores, database size) with the delta against the previous report and every metric's definition fixed in the JSON; it also lists the three operational queues (pending extraction, open proposals, stuck dedup pairs) and the dream/fact boundary.
- Store vectors as Float32 (schema v19): the migration converts the existing blobs in one transaction and vacuums afterwards, halving the vector area (40.0 MB → 20.0 MB) and shrinking the live file by 31% with a worst-case cosine of 0.99999997 against the old values. The fingerprint does not change, so nothing is re-embedded.
- Near-duplicate ledger maintenance: `scripts/dedup-ledger.mjs` reports the judgement ledger and, with `--rearm --apply` (backup first), resets the attempt budget of pairs a transient failure left stuck at the 3-attempt cap while both facts stay live; 15 such pairs were released in the live store. The predicate audit report was regenerated (3055 predicates, 134 near-synonym hints, 15 super-entities) - hints only, nothing merged automatically.
- Directory ordering: entries are now classed as user-stated (40% of the slots), recently active (30%) or busy projects (the rest), ranked by trust, recency and fact count, and round-robined in that display order so one class cannot own the first lines; the current session's own `session:<id>` facts are included too. No long-tail rotation, because the directory is part of the prompt prefix and rotating it would break the cache every turn - the footer already names the hidden high-signal subjects.
- Retrieval evaluation: a 52-query golden set (`tests/fixtures/golden-retrieval.json`) and `scripts/eval-retrieval.mjs` (`npm run eval:retrieval`) replay it against a snapshot of the real library and report hit/recall/precision/MRR, current-value accuracy, negative pass rate and latency. Baseline: hit@5 0.826, MRR 0.783, current-value 0.579, negatives 1.0, ~8.5 ms average; Chinese queries hit 0.972 while English ones only 0.300, the gap the vector channel has to close.
- Retrieval evaluation: with the real SiliconFlow embedding + rerank providers configured, hit@5 rises to 0.957 and MRR to 0.928 (from 0.826 / 0.783 lexical). The reranker cannot be calibrated to the documented 95% precision / 80% recall bar on 1040 scored pairs (P≥0.95 caps recall at 0.46), so no calibration record is written and reranking keeps ordering-only.

- Remove the standalone `extractThinking` switch: thinking is controlled only by the reasoning-effort select (`extractReasoningEffort`). An explicit `off`/`none` disables thinking, any other effort enables it with the 6144 budget, and an empty effort means auto: a host model tries thinking-off ids first while a custom endpoint answers without thinking.
- Add `extractFallbackReasoningEffort`: the fallback extraction model now has its own reasoning-effort select (the host spare's own effort list, or the full ladder for a custom spare; inert when the fallback source is none), and its calls use that effort with the 6144/2048 output budget.
- Add the 2026-12-23 improvement plan in `docs/2026-12-23-fact-memory-improvement-plan.md` (evaluation findings, prioritized fixes, acceptance criteria).
- Classify auto-extracted candidates by lifetime (durable_fact / state / event): durable facts still write normally, states are forced into single-valued slots and supersede older snapshots, and events are appended to `fact_events` instead of piling up as active facts.
- Collapse multi-active state slots: state predicates and extraction `kind=state` now write single-valued snapshots, superseding older active rows (including legacy `unknown`/`multi` ones) with `superseded_by`/`valid_to` history; add `scripts/migrate-state-slots.mjs` (read-only dry-run by default, `--apply` backs up first) plus state unit tests and the 2026-12-23 dry-run report. The production cleanup has been applied (backup taken first: 153 slots, 354 rows superseded).
- Separate evidence origin from human approval (schema v17): accepting a proposal keeps the original `evidence_kind` and confidence and records `approval=proposal_accepted` instead of rewriting it to `confirmed_user`; recall tags now read `[用户陈述]/[工具实测]/[助手推断]/[推断·已采纳]` (English: `[user stated]/[tool observed]/[assistant inferred]/[inferred·accepted]`), and the directory's `trusted` count only counts real user-stated facts. Add `scripts/backfill-proposal-origin.mjs` (dry-run by default, `--apply` backs up first, idempotent) and the 2026-12-23 dry-run report; the production backfill has been applied (backup taken first: 719 rows; a v16 store gets the approval column without a version bump so the running plugin keeps working).
- Classify extraction failures: a deterministic error (constraint / invalid evidence level) is parked as a pending item instead of burning model retries, write failures share the same bounded attempt budget, and every failed run records its provider, model, attempt and error code (schema v18 adds those columns to `extract_runs`).
- Fix the `evidence_level` CHECK write failures: a below-threshold candidate is now `unverified` (it only becomes a proposal) instead of the non-existent level `inferred`, legacy `inferred` candidates are proposed too, and `writeFactRecord` rejects an unknown level with a field-naming error before SQLite does.

## 0.13.8 — 2026-12-15

- Honor the picked thinking effort on both extraction sources: an explicit `off`/`none` disables thinking, while any other effort enables it even when the custom `extractThinking` switch is off; an empty host effort still tries to disable thinking. Custom requests now carry `reasoning_effort`, and the resolved effort is shown in status.
- Give every extraction call the thinking budget, not only the first pass: when thinking is allowed, the first pass, both repair calls and the cross-segment merge all start at 6144 output tokens (2048 otherwise). Host runs no longer inherit the custom switch's budget.
- Keep a budget-truncated structured reply recoverable: a gateway 502 reporting `structured_output_failed` with `finish_reason=length` retries once with a doubled output budget, capped at 8192. The thinking-off shape accepted by an endpoint is now remembered for every explicit off/none request.
- If an endpoint rejects `reasoning_effort`, drop only that field and retry: the response format and schema downgrade remain independent, thinking is not silently switched off, and the refusal is remembered for that endpoint.
- Make the settings card source-aware: custom endpoints show the full localized effort ladder (`off`, `none`, `minimal`, `low`, `medium`, `high`, `max`) regardless of a stale host model ref or cached host effort list; `extractReasoningEffort` is editable in both sources and the current choice is never duplicated.
- Update both READMEs and add seven regression tests for custom repair/merge budgets, explicit effort versus the switch, disabled-thinking shape caching, rejected `reasoning_effort`, and source-aware effort choices (508 tests pass).

## 0.13.7 — 2026-12-14

Code audit follow-up (33 findings: 1 P0, 2 P1, 18 P2, 9 P3 — full report in `docs/reports/2026-12-14-code-audit.md`).

- Never hand back an interrupted write as done: an operation row that was recorded but never committed (`committed_generation = 0`, empty receipt) is now resumed by its replay instead of being replayed as an empty receipt — before this, a crash between "begin" and "commit" made the retry believe the work had landed and write nothing at all.
- Put the fence and the write in one transaction: the revision/status check for `updateFact`, `expireFact`, the four dream actions, `mergeFacts` and `absorbEntity` now runs inside the same `BEGIN IMMEDIATE` as its UPDATE, and the UPDATE carries the predicate that was checked. A concurrent writer can no longer slip in between "read the revision" and "write".
- Unwind the transaction depth safely: a failed nested transaction left the depth above zero, so the next outer `tx()` skipped its COMMIT.
- Keep the search index honest: a fact that leaves the live set (expire, conflict-resolution drop, supersede) now deletes its `facts_fts` row instead of leaning on the reader's status join.
- Name a pre-migration snapshot uniquely and let backup rotation remove only its own files: two starts in the same millisecond no longer make the loser refuse to boot, and a user's own `memory-*.sqlite3` in that directory is no longer caught by the prefix sweep.
- Clamp `limit` at every store entry: a NaN from a caller now means "default" rather than `LIMIT NULL` and the whole table, and `entityDetail` reads aliases through `safeParseArray` so one corrupt row cannot take the detail page down.
- Decide "scheduled" by parsed timestamps in both places (the gate compared a date string), and stop stamping `timePrecision = "day"` on a row whose `validFrom` is not a plain date.
- Match the scope-lifting predicate case-insensitively, so a predicate stored with different capitalisation cannot be lifted twice.
- Keep credentials out of an export: a fact the store marks secret is skipped, counted in the manifest and returned to the caller, so the file stays safe to keep and edit by hand.
- Refuse an oversized request body with 413 before parsing — on both the declared `Content-Length` and the bytes actually read (2 MiB); the settings card only ever sends small JSON.
- Keep server detail out of a 500: the response carries a fixed "internal error" while the log keeps the sentence with its absolute paths.
- Say what failed on the three list pages and the detail pane: facts, proposals and conflicts rendered their empty state ("nothing here yet") when the fetch failed; they now show a translated failure line with a retry, and a failed detail load no longer leaves the right column blank.
- Give the dream settings card the words it was missing (`dreamInjectMode` cue/off) and the ranges the host enforces (archive days, backfill sessions/chars), so a cleared number field no longer reads "enter a number between – and –".
- Label a busy sweep: the audit, consolidate and dream routes carry `reason: "busy"`, and both dictionaries have the line — no more "unknown reason", and no Chinese error string on an English page.
- Let a server enum grow: an unlabelled `status` / `evidence` / `evidenceKind` value renders as the raw enum instead of a bare translation key.
- Mark stale counts: a failed `status` refresh keeps the last numbers on screen but flags them `ok:false` with the error, instead of a header that looks current forever.
- Drop a late response: the five page loaders carry a request ticket, so a slow reply cannot overwrite a newer one; `dispose` clears the controller's own timers (query, queue, toast, detail placement, per-turn) and invalidates in-flight reads, instead of only unregistering the surfaces.
- Show the count, not the path: the export toast reads "exported N records" instead of the absolute file path.
- Guard the dream mutations with the write fence (`dream-apply`, `-reject`, `-edit`, `-restore`), like every other write route.
- Keep one failed capture from starving the rest of the turn: a dream-feed failure and the manual-capture check are isolated, so extraction still runs.
- Apply `dreamInjectMode = "off"` to the cue, and stop letting `injectReminder` / `reminderBudgetTokens` swallow it: the switch and the budget govern the library reminder only.
- Look a subject up the way it is stored: `memory_forget` folded with `toLowerCase` and missed non-ASCII spellings; it uses `casefold` now.
- Cap a value written through the fact-update route at the same length the tool path enforces.
- Log what used to vanish: the silent `catch {}` blocks around known entities, aliases and the session subject now warn with the reason; a missing store no longer prints its absolute path into the model-visible directory; and `ctx.get` is wrapped, so a host build that throws for an unregistered service can no longer break every capability probe.
- Cover the sweep with 19 regression tests (499 pass, up from 480): the uncommitted-replay gate, the store fences and FTS deletion, the 2 MiB refusal, the export secret exclusion, the import-preview contract, and the panel's error / enum / label paths.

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
