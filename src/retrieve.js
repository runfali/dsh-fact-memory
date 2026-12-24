/**
 * Retrieval over the SQLite truth source: an exact identifier channel that BM25
 * is bad at, BM25 over the FTS projection, and — when a provider is configured —
 * vector recall. Ranked lists are fused with RRF, the fused pool is optionally
 * reranked, and every response says which paths actually ran.
 *
 * Nothing here hides a degraded path: a query with no embedding provider reports
 * `vectorUsed:false` and the caller must not claim semantic recall.
 */
import { ftsMatch, parseIdentifiers } from "./util.js";
import { pick } from "./i18n.js";
import { visibleSql } from "./store.js";
import { embedQuery, vectorChannel, rerank, semanticPaths, embeddingText, loadCalibration, rerankFingerprint, embeddingFingerprint } from "./semantic.js";

const RRF_K = 60;
const DEFAULT_LIMIT = 5;
const MAX_CANDIDATES = 60;
/** Candidate pool handed to the reranker; also the plan's default rerank.topN. */
const RERANK_POOL = 20;
/** At most this many exact-identifier matches are protected into the pool. */
const EXACT_PROTECTED = 5;
const QUERY_DEADLINE_MS = 2500;
const QUERY_EMBED_TIMEOUT_MS = 800;

const LIVE_STATUSES = "'active','scheduled','conflict'";
const HISTORY_STATUSES = "'active','scheduled','conflict','superseded','expired'";
const BASE_WHERE = `f.status IN (${LIVE_STATUSES}) AND ${visibleSql({ alias: "f" })}`;
/**
 * `forgotten` never comes back, history or not. `includeSensitive` is the
 * read-time form of the `sensitiveModelVisible` switch: it widens the predicate
 * instead of rewriting rows, and never covers a credential.
 */
function whereFor(includeHistory, includeSensitive = false) {
  const statuses = includeHistory ? HISTORY_STATUSES : LIVE_STATUSES;
  return `f.status IN (${statuses}) AND ${visibleSql({ alias: "f", includeSensitive })}`;
}

function rankList(rows, scoreOf) {
  const seen = new Set();
  const ranked = [];
  for (const row of rows) {
    if (seen.has(row.fact_id)) continue;
    seen.add(row.fact_id);
    ranked.push({ factId: row.fact_id, score: scoreOf(row) });
  }
  return ranked;
}

function ftsChannel(store, query, where = BASE_WHERE) {
  const expression = ftsMatch(query);
  if (expression === "") return [];
  const rows = store.db
    .prepare(
      `SELECT t.fact_id AS fact_id, bm25(facts_fts) AS rank
       FROM facts_fts t
       JOIN facts f ON f.id = t.fact_id
       WHERE facts_fts MATCH ? AND ${where}
       ORDER BY rank
       LIMIT ?`,
    )
    .all(expression, MAX_CANDIDATES);
  return rankList(rows, (row) => -Number(row.rank ?? 0));
}

function identifierChannel(store, query, where = BASE_WHERE) {
  const identifiers = parseIdentifiers(query);
  if (identifiers.length === 0) return [];
  const scored = new Map();
  for (const identifier of identifiers) {
    const like = `%${identifier.norm}%`;
    const rows = store.db
      .prepare(
        `SELECT f.id AS fact_id, f.norm_text AS norm_text, e.norm_name AS entity_norm
         FROM facts f JOIN entities e ON e.id = f.entity_id
         WHERE ${where} AND (f.norm_text LIKE ? OR e.norm_name LIKE ?)
         LIMIT ?`,
      )
      .all(like, like, MAX_CANDIDATES);
    for (const row of rows) {
      const inValue = String(row.norm_text ?? "").includes(identifier.norm);
      const inEntity = String(row.entity_norm ?? "").includes(identifier.norm);
      const bonus = (inValue ? 3 : 0) + (inEntity ? 1.5 : 0) + (identifier.kind === "path" || identifier.kind === "url" ? 0.5 : 0);
      scored.set(row.fact_id, Math.max(scored.get(row.fact_id) ?? 0, bonus));
    }
  }
  const ordered = [...scored.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, MAX_CANDIDATES)
    .map(([factId, score]) => ({ fact_id: factId, score }));
  return rankList(ordered, (row) => Number(row.score));
}

function rrf(lists) {
  const scores = new Map();
  for (const list of lists) {
    list.forEach((entry, index) => {
      scores.set(entry.factId, (scores.get(entry.factId) ?? 0) + 1 / (RRF_K + index + 1));
    });
  }
  return [...scores.entries()].sort((left, right) => right[1] - left[1]);
}

/** Ranked candidate ids with their fact rows, in fused order. */
function factsFor(store, ids) {
  return ids.map((factId) => store.getFact(factId)).filter(Boolean);
}

/**
 * One search. Async because the optional semantic paths are network calls; the
 * whole query is capped at 2500 ms and the embedding leg at 800 ms.
 *
 * @param {object} options
 * @param {string} options.query
 * @param {number} [options.limit]
 * @param {string|null} [options.scope]
 * @param {object|null} [options.vectorProvider]  openai-embeddings adapter or null
 * @param {object|null} [options.rerankProvider]  rerank-json adapter or null
 * @param {AbortSignal} [options.signal]
 */
export async function search(
  store,
  {
    query,
    limit = DEFAULT_LIMIT,
    scope = null,
    sessionId = null,
    includeHistory = false,
    includeSensitive = false,
    vectorProvider = null,
    rerankProvider = null,
    signal,
    deadlineMs = QUERY_DEADLINE_MS,
  } = {},
) {
  const where = whereFor(includeHistory, includeSensitive);
  const text = String(query ?? "").trim();
  const channels = { fts: 0, identifier: 0, vector: 0 };
  const degraded = [];
  const paths = semanticPaths({
    vectorProvider,
    rerankProvider,
    vectorUsed: false,
    rerankUsed: false,
    rerankCalibrated: false,
  });
  if (text === "") return { items: [], channels, degraded, paths, rerank: null };

  const deadline = Date.now() + Math.max(200, Number(deadlineMs) || QUERY_DEADLINE_MS);
  const fts = ftsChannel(store, text, where);
  const identifier = identifierChannel(store, text, where);
  channels.fts = fts.length;
  channels.identifier = identifier.length;

  const lists = [identifier, fts];
  if (vectorProvider) {
    const remaining = Math.min(QUERY_EMBED_TIMEOUT_MS, deadline - Date.now());
    if (remaining > 50) {
      const fingerprint = embeddingFingerprint(vectorProvider);
      const vector = await embedQuery(vectorProvider, text, { timeoutMs: remaining, signal });
      if (vector && fingerprint) {
        // The vector table is a projection: a fact may have been superseded or
        // forgotten since it was indexed, so the same visibility predicate is
        // applied here — a stale vector must never resurrect a hidden fact.
        const recalled = vectorChannel(store, { fingerprint, vector, limit: MAX_CANDIDATES, where });
        channels.vector = recalled.length;
        if (recalled.length > 0) {
          lists.push(recalled);
          paths.vectorUsed = true;
        } else {
          degraded.push("no_vector_match");
        }
      } else {
        degraded.push("embedding_failed");
      }
    } else {
      degraded.push("deadline_before_embedding");
    }
  }

  const fused = rrf(lists);
  const fusedIds = [...new Set(fused.map(([factId]) => factId))];

  // The exact channel's strongest hits keep a slot in the pool even when BM25
  // buries them; without this a path buried at BM25 rank 19 can be dropped.
  const protectedIds = identifier.slice(0, EXACT_PROTECTED).map((entry) => entry.factId);
  const pool = [...new Set([...protectedIds, ...fusedIds])].slice(0, RERANK_POOL);

  let ordered = pool;
  let rerankInfo = null;
  if (rerankProvider && pool.length > 1) {
    const remaining = Math.min(1500, deadline - Date.now());
    if (remaining > 50) {
      const facts = factsFor(store, pool);
      try {
        const outcome = await rerank(rerankProvider, text, facts.map((fact) => embeddingText(fact)), {
          topN: facts.length,
          timeoutMs: remaining,
          signal,
        });
        if (outcome) {
          const calibration = loadCalibration(store, { kind: "rerank", fingerprint: rerankFingerprint(rerankProvider) });
          const scored = facts
            .map((fact, index) => ({ fact, score: outcome.scores[index] }))
            .sort((left, right) => right.score - left.score);
          const accepted = calibration ? scored.filter((entry) => entry.score >= calibration.threshold) : scored;
          ordered = accepted.map((entry) => entry.fact.id);
          paths.rerankUsed = true;
          paths.rerankCalibrated = Boolean(calibration);
          rerankInfo = {
            scoreMode: outcome.scoreMode,
            calibrated: Boolean(calibration),
            threshold: calibration?.threshold ?? null,
            dropped: scored.length - accepted.length,
            // Every scored candidate, best first: offline evaluation and
            // calibration need the scores the ordering was built from. Not
            // part of the tool response.
            scores: scored.map((entry) => ({ factId: entry.fact.id, score: entry.score })),
          };
          if (!calibration) degraded.push("rerank_uncalibrated");
        } else {
          degraded.push("rerank_unavailable");
        }
      } catch {
        // A failed rerank is not a licence to return the fused top 3 blindly:
        // fall back to the strict lexical order below.
        degraded.push("rerank_failed");
      }
    } else {
      degraded.push("deadline_before_rerank");
    }
  } else if (rerankProvider) {
    degraded.push("rerank_no_candidates");
  }

  // A slot with several live values shows its newest first; the rank it earned is
  // kept, so this only reorders inside a slot.
  const sequenced = preferNewestPerSlot(store, ordered);

  const allowedStatus = new Set(includeHistory ? ["active", "scheduled", "conflict", "superseded", "expired"] : ["active", "scheduled", "conflict"]);
  const items = [];
  for (const factId of sequenced) {
    if (items.length >= Math.max(1, limit)) break;
    const fact = store.getFact(factId);
    if (!fact) continue;
    // Belt and braces: a channel that forgot a filter cannot leak a forgotten or
    // credential fact into the model's context through the fused list.
    if (!allowedStatus.has(fact.status)) continue;
    if (!fact.modelUseAllowed && !(includeSensitive && fact.privacyClass === "sensitive" && !store.isSecretFact(fact.id))) continue;
    // M-28: with no explicit scope the default view is global + THIS session;
    // a caller without a session (background job, export, panel) sees global
    // only. The old `if (scope && ...)` short-circuit let every session row
    // through whenever no scope was passed.
    const ownSession = sessionId ? `session:${String(sessionId)}` : null;
    const visible = scope
      ? fact.scope === scope || fact.scope === "global"
      : fact.scope === "global" || (ownSession !== null && fact.scope === ownSession);
    if (!visible) continue;
    items.push(fact);
  }
  if (fts.length === 0 && identifier.length === 0 && channels.vector === 0) degraded.push("no_match");
  return { items, channels, degraded, paths, rerank: rerankInfo };
}

/** All facts for the management views; used by the panel and the JSONL export. */
export function listFacts(store, { status = null, limit = 500 } = {}) {
  const rows = status
    ? store.db.prepare("SELECT f.id FROM facts f WHERE f.status = ? ORDER BY f.updated_at DESC LIMIT ?").all(status, limit)
    : store.db
        .prepare("SELECT f.id FROM facts f WHERE f.status != 'forgotten' ORDER BY f.updated_at DESC LIMIT ?")
        .all(limit);
  return rows.map((row) => store.getFact(row.id)).filter(Boolean);
}

/** The observation date, not the value's trailing timestamp — that belongs to the value. */
function observedDay(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ""));
  return match ? `${match[1]}-${match[2]}-${match[3]}` : "";
}

/**
 * The evidence tag shown after a value (plan §4.9/P0-3). Origin comes from
 * evidence_kind; approval is shown on top of it instead of rewriting the origin.
 * Legacy rows without a kind keep the level mapping, and bare `observed` stays
 * untagged by design.
 */
function evidenceTag(fact, lang = "zh") {
  const kind = String(fact?.evidenceKind ?? "");
  const accepted = String(fact?.approval ?? "") === "proposal_accepted";
  if (accepted) {
    if (kind === "user_stated") return pick(lang, "[用户陈述·已采纳]", "[user stated·accepted]");
    if (kind === "tool_observed") return pick(lang, "[工具实测·已采纳]", "[tool observed·accepted]");
    return pick(lang, "[助手陈述·已采纳]", "[assistant stated·accepted]");
  }
  if (kind === "user_stated") return pick(lang, "[用户陈述]", "[user stated]");
  if (kind === "tool_observed") return pick(lang, "[工具实测]", "[tool observed]");
  if (kind === "assistant_asserted") return pick(lang, "[助手陈述]", "[assistant stated]");
  const level = String(fact?.evidenceLevel ?? "");
  if (level === "explicit_user" || level === "confirmed_user") return pick(lang, "[用户陈述]", "[user stated]");
  if (level === "unverified") return pick(lang, "[推断]", "[inferred]");
  return "";
}

export function formatFact(fact, { withId = true, withDate = true, withEvidence = true, lang = "zh" } = {}) {
  const flags = [];
  if (fact.status === "conflict") flags.push(pick(lang, "待确认冲突", "unresolved conflict"));
  if (fact.status === "scheduled") flags.push(pick(lang, "未生效", "not yet effective"));
  if (fact.privacyClass === "sensitive") flags.push(pick(lang, "敏感", "sensitive"));
  const qualifiers = Object.keys(fact.qualifiers ?? {}).length > 0 ? ` ${JSON.stringify(fact.qualifiers)}` : "";
  const day = withDate ? observedDay(fact.observedAt) : "";
  const when = day === "" ? "" : ` · ${day}`;
  const folded = Number(fact.foldedCount ?? 0) > 0 ? pick(lang, ` · 共 ${Number(fact.foldedCount) + 1} 次`, ` · ${Number(fact.foldedCount) + 1} occurrences`) : "";
  const tail = withId ? ` 〔${String(fact.id).slice(0, 8)}〕` : "";
  const tag = withEvidence ? evidenceTag(fact, lang) : "";
  return `- ${fact.entity} · ${fact.predicate}: ${fact.value}${qualifiers}${tag === "" ? "" : ` ${tag}`}${when}${folded}${flags.length ? pick(lang, `（${flags.join("，")}）`, ` (${flags.join(", ")})`) : ""}${tail}`;
}

/**
 * Within one slot (entity + predicate + qualifiers) the newest value answers the
 * question; the older ones are history. Nine backup rows all say "OK" and the only
 * thing worth reading is which run came last, so the newest of a slot takes the
 * slot's best rank and its older siblings follow it in place.
 *
 * Order across slots is untouched: this never promotes an unrelated fact, so a
 * fact that is merely old but unique keeps the rank its relevance earned.
 */
export function preferNewestPerSlot(store, ids) {
  if (!Array.isArray(ids) || ids.length < 2) return ids;
  const lookup = store.db.prepare(
    "SELECT entity_id, predicate, qualifiers_key, observed_at FROM facts WHERE id = ?",
  );
  const bySlot = new Map();
  const meta = new Map();
  for (const id of ids) {
    const row = lookup.get(id);
    if (!row) {
      meta.set(id, null);
      continue;
    }
    const key = `${row.entity_id}\u0000${row.predicate}\u0000${row.qualifiers_key}`;
    meta.set(id, { key, observedAt: String(row.observed_at ?? "") });
    const bucket = bySlot.get(key);
    if (bucket) bucket.push(id);
    else bySlot.set(key, [id]);
  }
  const emitted = new Set();
  const out = [];
  for (const id of ids) {
    const info = meta.get(id);
    if (!info) {
      out.push(id);
      continue;
    }
    if (emitted.has(info.key)) continue;
    emitted.add(info.key);
    const members = bySlot.get(info.key) ?? [id];
    const ordered = [...members].sort((left, right) => {
      const a = meta.get(left)?.observedAt ?? "";
      const b = meta.get(right)?.observedAt ?? "";
      if (a === b) return members.indexOf(left) - members.indexOf(right);
      return b.localeCompare(a);
    });
    out.push(...ordered);
  }
  return out;
}

/** Render search hits within a character budget; never split a fact in half. */
export function renderHits(items, { maxChars = 1200, lang = "zh" } = {}) {
  const lines = [];
  let used = 0;
  for (const fact of items) {
    const line = formatFact(fact, { lang });
    if (used + line.length > maxChars && lines.length > 0) {
      lines.push(pick(lang, `… 另有 ${items.length - lines.length} 条未列出`, `… ${items.length - lines.length} more fact(s) not listed`));
      break;
    }
    lines.push(line);
    used += line.length;
  }
  return lines.join("\n");
}

/** Rows touched within this window count as "recent work" for the directory. */
const DIRECTORY_RECENT_MS = 7 * 24 * 60 * 60 * 1000;
/** Share of the directory each class may take before the others get a turn. */
const DIRECTORY_QUOTA = { user: 0.4, recent: 0.3 };

/**
 * The resident directory: what memory knows, grouped by entity, with predicate
 * names only. Deliberately value-free (I.1) — the frame says "there is
 * something", a real question goes through memory_search for the body, source
 * and date. Conflicting slots surface as "有待裁决" instead of a one-sided value.
 */
export function directoryEntries(store, { maxEntities = 24, maxPredicates = 8, includeSensitive = false, sessionId = null } = {}) {
  const rows = store.db
    .prepare(
      `SELECT e.id AS entity_id, e.name AS entity_name, e.scope AS entity_scope,
              f.id AS fact_id, f.predicate, f.status, f.evidence_level, f.evidence_kind, f.approval, f.updated_at,
              f.scope AS fact_scope, f.privacy_class, f.model_use_allowed
         FROM facts f JOIN entities e ON e.id = f.entity_id
        WHERE f.status IN ('active','scheduled','conflict') AND ${visibleSql({ alias: "f", includeSensitive })}
        ORDER BY e.name COLLATE NOCASE, f.updated_at DESC`,
    )
    .all();
  const byEntity = new Map();
  const globalEntities = new Map();
  // The directory has no session context, so it shows global rows only; an
  // explicit sessionId (tests, future per-session assembly) adds that session.
  const ownSession = sessionId ? `session:${String(sessionId)}` : null;
  for (const row of rows) {
    if (row.fact_scope !== "global" && row.fact_scope !== ownSession) continue;
    const key = row.entity_id;
    let group = byEntity.get(key);
    if (!group) {
      group = {
        entityId: row.entity_id,
        entity: row.entity_name,
        scope: row.entity_scope,
        predicateStats: new Map(),
        facts: 0,
        scheduled: 0,
        conflicts: 0,
        trusted: 0,
        lastUpdated: "",
      };
      byEntity.set(key, group);
    }
    const seenAt = String(row.updated_at ?? "");
    if (seenAt > group.lastUpdated) group.lastUpdated = seenAt;
    if (row.status === "conflict") {
      group.conflicts += 1;
      continue;
    }
    group.facts += 1;
    if (row.status === "scheduled") group.scheduled += 1;
    const originKind = row.evidence_kind ?? null;
    const accepted = row.approval === "proposal_accepted";
    const legacyConfirmed = originKind === null && !accepted && (row.evidence_level === "explicit_user" || row.evidence_level === "confirmed_user");
    if (originKind === "user_stated" || legacyConfirmed) group.trusted += 1;
    const predicate = String(row.predicate ?? "");
    if (predicate === "") continue;
    const stats = group.predicateStats.get(predicate) ?? { local: 0, lastUpdated: "" };
    stats.local += 1;
    const updatedAt = String(row.updated_at ?? "");
    if (updatedAt > stats.lastUpdated) stats.lastUpdated = updatedAt;
    group.predicateStats.set(predicate, stats);
    const entities = globalEntities.get(predicate) ?? new Set();
    entities.add(row.entity_id);
    globalEntities.set(predicate, entities);
  }
  for (const group of byEntity.values()) {
    group.predicates = [...group.predicateStats.entries()]
      .map(([predicate, stats]) => ({
        predicate,
        local: stats.local,
        global: globalEntities.get(predicate)?.size ?? 0,
        lastUpdated: stats.lastUpdated,
      }))
      .sort(
        (left, right) =>
          right.local - left.local ||
          right.global - left.global ||
          String(right.lastUpdated).localeCompare(String(left.lastUpdated)) ||
          left.predicate.localeCompare(right.predicate),
      )
      .slice(0, Math.max(0, Number(maxPredicates) || 0))
      .map((item) => item.predicate);
    delete group.predicateStats;
  }
  const limit = Math.max(0, Number(maxEntities) || 0);
  if (limit === 0) return [];
  // Rank by what the directory is for: a subject the user spoke about comes
  // first, then the one touched most recently, then the one with the most to say.
  const ranked = [...byEntity.values()]
    .filter((group) => group.facts > 0 || group.conflicts > 0)
    .sort(
      (a, b) =>
        b.trusted - a.trusted ||
        String(b.lastUpdated).localeCompare(String(a.lastUpdated)) ||
        b.facts - a.facts ||
        a.entity.localeCompare(b.entity),
    );
  const now = Date.now();
  const classOf = (group) =>
    group.trusted > 0 ? "user" : now - Date.parse(group.lastUpdated || 0) <= DIRECTORY_RECENT_MS ? "recent" : "hot";
  const buckets = { user: [], hot: [], recent: [] };
  for (const group of ranked) buckets[classOf(group)].push(group);
  // Quotas keep one class from eating the whole directory (a busy project or a
  // flood of fresh rows would otherwise hide everything else); unused quota is
  // handed back to the remaining classes below.
  const quota = { user: Math.ceil(limit * DIRECTORY_QUOTA.user), hot: limit, recent: Math.ceil(limit * DIRECTORY_QUOTA.recent) };
  const picked = new Set();
  const taken = { user: 0, hot: 0, recent: 0 };
  for (const key of ["user", "recent", "hot"]) {
    for (const group of buckets[key]) {
      if (picked.size >= limit || taken[key] >= quota[key]) break;
      picked.add(group);
      taken[key] += 1;
    }
  }
  for (const group of ranked) {
    if (picked.size >= limit) break;
    picked.add(group);
  }
  const queues = { user: [], hot: [], recent: [] };
  for (const group of ranked) if (picked.has(group)) queues[classOf(group)].push(group);
  // Round-robin so each class gets a turn near the top instead of one class
  // owning the first lines.
  const ordered = [];
  while (ordered.length < limit && (queues.user.length > 0 || queues.hot.length > 0 || queues.recent.length > 0)) {
    for (const key of ["user", "hot", "recent"]) {
      if (ordered.length >= limit) break;
      if (queues[key].length > 0) ordered.push(queues[key].shift());
    }
  }
  return ordered;
}

/** One directory line: entity, scope, predicate names, counts, locator id. */
export function formatDirectoryEntry(group, { lang = "zh" } = {}) {
  const scope = group.scope && group.scope !== "global" ? pick(lang, `（${group.scope}）`, ` (${group.scope})`) : "";
  const names = group.predicates.join(pick(lang, "、", ", "));
  const more = group.facts > group.predicates.length ? pick(lang, ` 等 ${group.facts} 条`, ` (${group.facts} facts)`) : "";
  const flags = [];
  if (group.conflicts > 0) flags.push(pick(lang, `${group.conflicts} 处待裁决`, `${group.conflicts} unresolved`));
  if (group.scheduled > 0) flags.push(pick(lang, `${group.scheduled} 条未生效`, `${group.scheduled} not yet effective`));
  const tail = `〔#${String(group.entityId).slice(0, 6)}${flags.length ? ` · ${flags.join(" · ")}` : ""}〕`;
  return `- ${group.entity}${scope}${pick(lang, "：", ": ")}${names}${more} ${tail}`;
}

/** Back-compat shim for callers that still ask for a flat fact list. */
export function directoryLines(store, { maxItems = 40 } = {}) {
  const rows = store.db
    .prepare(
      `SELECT f.id FROM facts f JOIN entities e ON e.id = f.entity_id
        WHERE f.status IN ('active','scheduled') AND f.model_use_allowed = 1
        ORDER BY f.updated_at DESC LIMIT ?`,
    )
    .all(maxItems);
  return rows.map((row) => store.getFact(row.id)).filter(Boolean);
}
