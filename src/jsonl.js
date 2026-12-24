/**
 * JSONL exchange: the human-editable form of the store.
 *
 * Export is a complete, deterministic dump of the visible facts (entities are
 * re-created by name on import, so 0.1.0 carries no separate entity rows).
 * Import is two-step: preview classifies every record against the live store and
 * returns a token bound to the file bytes; commit re-hashes the file, applies the
 * `new` records only, and never overwrites a local fact. Conflicting rows are
 * reported, not silently merged — the plan's conflict ladder starts with "keep
 * both sides and ask", and there is no proposal UI yet.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { classifyFact } from "./gate.js";
import { claimKeyOf, qualifierKey } from "./store.js";
import { PARSER_VERSION, SCHEMA_VERSION, json, nowIso, privacyHits, secretHits, sha256, uuid } from "./util.js";

export const FORMAT_VERSION = 1;
export const EXPORT_MODE = "complete";
const MAX_BYTES = 256 * 1024 * 1024;
const MAX_RECORDS = 100000;
const MAX_LINE = 2 * 1024 * 1024;

const normEntity = (value) => String(value ?? "").trim().toLowerCase();

// The file is human-editable, so these are checked, not trusted: an unknown value
// is dropped rather than written into a CHECK constraint.
const EVIDENCE_LEVELS = new Set(["explicit_user", "confirmed_user", "observed", "unverified"]);
const EVIDENCE_KINDS = new Set(["user_stated", "tool_observed", "assistant_asserted"]);

/** evidence_miss is quoted back to the model; a file must not smuggle a credential in through it. */
function cleanMiss(text) {
  const source = typeof text === "string" ? text.trim().slice(0, 200) : "";
  if (source === "") return "";
  if (secretHits(source).length > 0 || privacyHits(source).length > 0) return "";
  return source;
}

function factRecord(fact) {
  return {
    kind: "fact",
    id: fact.id,
    base: { store_id: null, generation: null, record_revision: fact.recordRevision },
    data: {
      entity: fact.entity,
      entity_type: fact.entityType ?? "project",
      predicate: fact.predicate,
      value: fact.value,
      cardinality: fact.cardinality,
      scope: fact.scope,
      qualifiers: fact.qualifiers ?? {},
      evidence_level: fact.evidenceLevel,
      evidence_kind: fact.evidenceKind ?? null,
      evidence_miss: fact.evidenceMiss ?? "",
      model_confidence: fact.modelConfidence ?? null,
      approval: fact.approval ?? "",
      privacy_class: fact.privacyClass,
      model_use_allowed: fact.modelUseAllowed,
      observed_at: fact.observedAt,
      valid_from: fact.validFrom,
      valid_to: fact.validTo,
      status: fact.status,
    },
  };
}

function safeSource(value) {
  if (!value) return null;
  try { return JSON.parse(value); } catch { return null; }
}

function eventRecord(row) {
  return {
    kind: "event",
    id: row.id,
    base: { store_id: null, generation: null, record_revision: null },
    data: {
      entity: row.entity_name,
      entity_type: row.entity_type ?? "project",
      predicate: row.predicate,
      value: row.value_text,
      occurred_at: row.occurred_at,
      scope: row.scope,
      evidence_level: row.evidence_level,
      source: safeSource(row.source),
    },
  };
}

function intentRecord(row) {
  return {
    kind: "intent",
    id: row.id,
    base: { store_id: null, generation: null, record_revision: null },
    data: {
      entity: row.entity_name,
      entity_type: row.entity_type ?? "project",
      predicate: row.predicate,
      text: row.text,
      status: row.status,
      scope: row.scope,
      due_at: row.due_at,
      created_at: row.created_at,
      updated_at: row.updated_at,
      closed_at: row.closed_at,
      source: safeSource(row.source),
    },
  };
}

/** Export the visible store to one JSONL file; returns its path and counts. */
export function exportFile(store, { dir, now = nowIso() } = {}) {
  const meta = store.meta;
  const targetDir = dir ?? join(store.dataDir, "exports");
  mkdirSync(targetDir, { recursive: true });
  let excludedSecretFacts = 0;
  const facts = store.db
    .prepare("SELECT f.id FROM facts f WHERE f.status != 'forgotten' ORDER BY f.created_at, f.id")
      .all()
      .map((row) => store.getFact(row.id))
      .filter(Boolean)
      // A credential row is never written to a portable file: the export is
      // meant to be shared and edited by hand, so the value stays in the local
      // store only. Counted so the caller can see the export is incomplete.
      .filter((fact) => {
        if (store.isSecretFact(fact.id)) {
          excludedSecretFacts += 1;
          return false;
        }
        return true;
      })
      // A row the gate already moved out of `facts` is history, not a fact:
      // carrying it as one would write it back into the library on import.
      .filter((fact) => !(fact.status === "expired" && ["event", "intent"].includes(classifyFact(fact.entity, fact.predicate, fact.value).category)));
  const events = store.db
    .prepare(`SELECT v.*, e.name AS entity_name, e.type AS entity_type FROM fact_events v JOIN entities e ON e.id = v.entity_id ORDER BY v.occurred_at, v.id`)
    .all();
  const intents = store.db
    .prepare(`SELECT t.*, e.name AS entity_name, e.type AS entity_type FROM fact_intents t JOIN entities e ON e.id = t.entity_id ORDER BY t.created_at, t.id`)
    .all();
  const records = [
    ...facts.map((fact) => ({ ...factRecord(fact), base: { store_id: meta.storeId, generation: meta.generation, record_revision: fact.recordRevision } })),
    ...events.map(eventRecord),
    ...intents.map(intentRecord),
  ];
  const lines = records.map((record) => JSON.stringify(record));
  const recordsHash = sha256(lines.map((line) => `${line}\n`).join(""));
  const manifest = {
    kind: "manifest",
    format_version: FORMAT_VERSION,
    schema_version: SCHEMA_VERSION,
    store_id: meta.storeId,
    base_generation: meta.generation,
    export_mode: EXPORT_MODE,
    record_count: records.length,
    excluded_secret_facts: excludedSecretFacts,
    records_sha256: recordsHash,
    parser_version: PARSER_VERSION,
    exported_at: now,
  };
  const stamp = now.replace(/[:.]/g, "-");
  const path = join(targetDir, `facts-${stamp}.jsonl`);
  const body = [JSON.stringify(manifest), ...lines].join("\n") + "\n";
  writeFileSync(`${path}.tmp`, body, "utf8");
  renameSync(`${path}.tmp`, path);
  const manifestHash = sha256(body);
  return { path, count: records.length, excludedSecretFacts, bytes: Buffer.byteLength(body), manifestHash };
}

function readBuffer(path) {
  const stat = statSync(path);
  if (stat.size > MAX_BYTES) throw Object.assign(new Error("file exceeds 256 MiB"), { code: "TOO_LARGE" });
  return readFileSync(path);
}

function readLines(path, buffer = null) {
  const bytes = buffer ?? readBuffer(path);
  let text = bytes.toString("utf8");
  if (text.charCodeAt(0) === 0xfeff) throw Object.assign(new Error("file starts with a BOM"), { code: "BAD_ENCODING" });
  text = text.replace(/\r\n/g, "\n");
  if (!text.endsWith("\n")) throw Object.assign(new Error("file does not end with LF"), { code: "TRUNCATED" });
  const raw = text.slice(0, -1).split("\n");
  if (raw.length === 0) throw Object.assign(new Error("file is empty"), { code: "EMPTY" });
  if (raw.length - 1 > MAX_RECORDS) throw Object.assign(new Error("too many records"), { code: "TOO_MANY" });
  const parsed = [];
  for (let index = 0; index < raw.length; index += 1) {
    const line = raw[index];
    if (line.trim() === "") throw Object.assign(new Error(`blank line at ${index + 1}`), { code: "BLANK_LINE" });
    if (Buffer.byteLength(line) > MAX_LINE) throw Object.assign(new Error(`line ${index + 1} too long`), { code: "LINE_TOO_LONG" });
    try {
      parsed.push(JSON.parse(line));
    } catch {
      throw Object.assign(new Error(`invalid JSON at line ${index + 1}`), { code: "BAD_JSON" });
    }
  }
  const [manifest, ...records] = parsed;
  if (!manifest || manifest.kind !== "manifest") throw Object.assign(new Error("missing manifest line"), { code: "NO_MANIFEST" });
  if (manifest.format_version !== FORMAT_VERSION) throw Object.assign(new Error("unsupported format_version"), { code: "BAD_VERSION" });
  // A manifest is a record list, not a schema dump: an older store version
  // describes the same record shape, so an export made before an upgrade must
  // still import after it. Only a newer layout is unsafe to read.
  const manifestSchema = Number(manifest.schema_version ?? 0);
  if (!Number.isInteger(manifestSchema) || manifestSchema < 1 || manifestSchema > SCHEMA_VERSION) {
    throw Object.assign(new Error("unsupported schema_version"), { code: "BAD_VERSION" });
  }
  const recordLines = raw.slice(1);
  return { manifest, records, recordLines, fileHash: sha256(bytes) };
}

function validateFactRecord(record, index) {
  if (record?.kind !== "fact") return { error: `record ${index + 1}: unknown kind ${String(record?.kind)}` };
  const data = record.data;
  if (!data || typeof data !== "object") return { error: `record ${index + 1}: missing data` };
  for (const field of ["entity", "predicate", "value"]) {
    if (typeof data[field] !== "string" || data[field].trim() === "") return { error: `record ${index + 1}: data.${field} required` };
  }
  const cardinality = data.cardinality ?? "multi";
  if (!["single", "multi", "unknown"].includes(cardinality)) return { error: `record ${index + 1}: bad cardinality` };
  if (data.qualifiers !== undefined && (typeof data.qualifiers !== "object" || data.qualifiers === null || Array.isArray(data.qualifiers))) {
    return { error: `record ${index + 1}: bad qualifiers` };
  }
  const status = data.status ?? "active";
  if (!["active", "scheduled", "conflict", "expired", "superseded"].includes(status)) {
    return { error: `record ${index + 1}: bad status` };
  }
  return { ok: true, cardinality, status };
}

/**
 * Validate one record. `<=15` manifests only understand facts: event/intent rows
 * are skipped, not rejected - a 0.10.2 reader must still import the facts out of
 * a newer backup instead of failing the whole file.
 */
function validateRecord(record, index, { allowSinks = true } = {}) {
  const kind = record?.kind;
  if (kind === "event" || kind === "intent") {
    if (!allowSinks) return { ok: false, skipped: true };
    const data = record?.data;
    if (!data || typeof data !== "object") return { error: `record ${index + 1}: missing data` };
    if (typeof data.entity !== "string" || data.entity.trim() === "") return { error: `record ${index + 1}: data.entity required` };
    const value = kind === "event" ? data.value : data.text;
    if (typeof value !== "string" || value.trim() === "") return { error: `record ${index + 1}: data.${kind === "event" ? "value" : "text"} required` };
    if (kind === "event" && (typeof data.predicate !== "string" || data.predicate.trim() === "")) {
      return { error: `record ${index + 1}: data.predicate required` };
    }
    return { ok: true, kind };
  }
  const fact = validateFactRecord(record, index);
  return fact.ok ? { ...fact, kind: "fact" } : fact;
}
function classify(store, data) {
  const entityRow = store.db.prepare("SELECT id FROM entities WHERE norm_name = ? AND scope = ?").get(normEntity(data.entity), data.scope ?? "global");
  if (!entityRow) return { kind: "new" };
  const claimKey = claimKeyOf({ entityName: data.entity, predicate: data.predicate, qualifiers: data.qualifiers ?? {}, value: data.value });
  if (store.isTombstoned({ namespace: "import", claimKey })) return { kind: "tombstoned", claimKey };
  const qualifiersK = qualifierKey(data.qualifiers ?? {});
  const same = store.factByClaimKey(claimKey);
  if (same && same.status === "forgotten") return { kind: "tombstoned", claimKey };
  if (same && same.status === "active") return { kind: "duplicate", claimKey, factId: same.id };
  const slot = store.db
    .prepare(`SELECT id, value_text FROM facts WHERE entity_id = ? AND predicate = ? AND scope = ? AND qualifiers_key = ?
              AND status IN ('active','scheduled') LIMIT 1`)
    .get(entityRow.id, data.predicate, data.scope ?? "global", qualifiersK);
  if (slot) return { kind: "conflict", claimKey, factId: slot.id, localValue: slot.value_text };
  return { kind: "new", claimKey };
}

/** Classify a file without writing. The token binds commit to these bytes. */
export function previewImport(store, path, { buffer = null } = {}) {
  if (!existsSync(path)) return { ok: false, error: "file not found" };
  let parsed;
  try {
    parsed = readLines(path, buffer);
  } catch (err) {
    return { ok: false, error: err.message, code: err.code ?? "BAD_FILE" };
  }
  const allowSinks = Number(parsed.manifest.schema_version ?? 0) >= 16;
  const counts = { total: parsed.records.length, new: 0, duplicate: 0, conflict: 0, tombstoned: 0, invalid: 0, skipped: 0 };
  const examples = [];
  const accepted = [];
  parsed.records.forEach((record, index) => {
    const valid = validateRecord(record, index, { allowSinks });
    if (valid.skipped) {
      counts.skipped += 1;
      return;
    }
    if (!valid.ok) {
      counts.invalid += 1;
      if (examples.length < 5) examples.push(valid.error);
      return;
    }
    // Sinks are append-only with a primary key: the only duplicate question is
    // whether this exact record is already stored, which preview must answer by
    // id too or a re-import reports rows it will silently skip.
    if (valid.kind !== "fact") {
      const table = valid.kind === "event" ? "fact_events" : "fact_intents";
      if (record.id && store.db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).get(String(record.id))) {
        counts.duplicate += 1;
        return;
      }
      // An imported open to-do shares the one-open-row slot with a local one.
      // The local row wins; counting it as new would promise a write that commit
      // deliberately skips.
      if (valid.kind === "intent" && (record.data.status ?? "open") === "open") {
        const entityId = store.entityIdOf(record.data.entity);
        const busy = entityId
          ? store.db.prepare("SELECT 1 FROM fact_intents WHERE entity_id = ? AND predicate = ? AND status = 'open'").get(entityId, String(record.data.predicate ?? "待办"))
          : null;
        if (busy) { counts.skipped += 1; return; }
      }
      counts.new += 1;
      accepted.push(record);
      return;
    }
    const kind = classify(store, record.data);
    counts[kind.kind] = (counts[kind.kind] ?? 0) + 1;
    if (kind.kind === "new") accepted.push(record);
    if (kind.kind === "conflict" && examples.length < 5) examples.push(`${record.data.entity}·${record.data.predicate}: 本地已有「${kind.localValue}」，文件里是「${record.data.value}」`);
  });
  const computed = sha256(parsed.recordLines.map((line) => `${line}\n`).join(""));
  const edited = computed !== parsed.manifest.records_sha256 || parsed.manifest.record_count !== parsed.records.length;
  return {
    ok: counts.invalid === 0,
    path,
    counts,
    edited,
    examples,
    token: sha256(`${parsed.fileHash}:${store.meta.storeId}:${store.meta.generation}`),
    fileHash: parsed.fileHash,
    records: accepted.length,
  };
}

/** Apply the `new` records of a previewed file. Never overwrites a local fact. */
export function commitImport(store, { path, token, applyConflicts = true }) {
  if (!existsSync(path)) return { ok: false, error: "file not found" };
  // Read once: the token, the preview and the rows applied all describe the
  // same bytes, so replacing the file after preview cannot swap in unseen data.
  const buffer = readBuffer(path);
  const preview = previewImport(store, path, { buffer });
  if (!preview.ok && preview.counts?.invalid > 0) return { ok: false, error: "file has invalid records", preview };
  if (token !== preview.token) return { ok: false, error: "file or store changed since preview; re-import to preview again", preview };
  const parsed = readLines(path, buffer);
  const applied = [];
  const conflicts = [];
  // Restore history before the values that replaced it: a superseded row must
  // hold the slot first, otherwise the live value would be written, the old one
  // would look like a contradiction, and the backup would come back as a
  // conflict instead of its original state.
  const allowSinks = Number(parsed.manifest.schema_version ?? 0) >= 16;
  const records = [];
  parsed.records.forEach((record, index) => {
    const valid = validateRecord(record, 0, { allowSinks });
    if (valid.ok) records.push({ record, index, status: valid.status, kind: valid.kind });
  });
  const phase = (status) => (status === "expired" || status === "superseded" ? 0 : status === "conflict" ? 2 : 1);
  records.sort((a, b) => phase(a.status) - phase(b.status) || a.index - b.index);
  store.tx(() => {
    for (const { record, status: wanted, kind: recordKind } of records) {
      if (recordKind === "event") {
        if (store.db.prepare("SELECT 1 FROM fact_events WHERE id = ?").get(record.id)) continue;
        const level = EVIDENCE_LEVELS.has(record.data.evidence_level) ? record.data.evidence_level : "observed";
        const moved = store.insertEvent({
          id: record.id,
          entity: { name: record.data.entity, type: record.data.entity_type ?? "project" },
          predicate: record.data.predicate,
          value: record.data.value,
          occurredAt: record.data.occurred_at ?? nowIso(),
          evidenceLevel: level,
          scope: record.data.scope ?? "global",
          source: { sourceType: "import", namespace: "import", factId: record.id },
        });
        applied.push(moved.fact.id);
        continue;
      }
      if (recordKind === "intent") {
        const id = record.id ? String(record.id) : uuid();
        if (store.db.prepare("SELECT 1 FROM fact_intents WHERE id = ?").get(id)) continue;
        const wantedStatus = ["open", "done", "dropped"].includes(record.data.status) ? record.data.status : "open";
        const entityId = store.ensureEntity({ name: record.data.entity, type: record.data.entity_type ?? "project" }).id;
        // A restored open to-do must not overwrite a newer local one in the same
        // slot. insertIntent would ON CONFLICT-update it, so bypass it and skip.
        if (wantedStatus === "open") {
          const busy = store.db
            .prepare("SELECT 1 FROM fact_intents WHERE entity_id = ? AND predicate = ? AND status = 'open'")
            .get(entityId, String(record.data.predicate ?? "待办"));
          if (busy) continue;
        }
        // Insert directly: insertIntent is a live writer that always starts open
        // and overwrites the local slot; an import must keep the file's id,
        // status and timestamps instead.
        const createdAt = record.data.created_at ?? record.data.observed_at ?? nowIso();
        const updatedAt = record.data.updated_at ?? createdAt;
        const closedAt = wantedStatus === "open" ? null : (record.data.closed_at ?? updatedAt);
        const inserted = store.db
          .prepare(
            `INSERT INTO fact_intents
               (id, entity_id, text, predicate, status, scope, due_at, source, created_at, updated_at, closed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT DO NOTHING`,
          )
          .run(
            id,
            entityId,
            String(record.data.text),
            String(record.data.predicate ?? "待办"),
            wantedStatus,
            record.data.scope ?? "global",
            record.data.due_at ?? null,
            json({ sourceType: "import", namespace: "import", factId: id }),
            createdAt,
            updatedAt,
            closedAt,
          );
        if (Number(inserted.changes) === 0) continue;
        applied.push(id);
        continue;
      }
      const kind = classify(store, record.data).kind;
      // A conflicting record is applied as an observed fact instead of being
      // dropped: the two values then sit in one conflict group and show up in the
      // panel's resolution queue, which is where the plan wants them.
      if (kind !== "new" && !(applyConflicts && kind === "conflict")) continue;
      // The file is human-editable, so its own privacy flags cannot be trusted:
      // a personal value is re-classified from the text, and an import never
      // grants model visibility to one (credentials are forced by writeFact).
      const personal = privacyHits(String(record.data.value ?? "")).length > 0;
      const sensitive = personal || record.data.privacy_class === "sensitive";
      const result = store.writeFact({
        entity: { name: record.data.entity, type: record.data.entity_type ?? "project" },
        predicate: record.data.predicate,
        value: record.data.value,
        cardinality: record.data.cardinality ?? "multi",
        scope: record.data.scope ?? "global",
        qualifiers: record.data.qualifiers ?? {},
        // The level travels with the record: a backup of the user's own statement
        // must not come back demoted to a model observation. Missing or unknown
        // values fall back to `observed`, which is what every import used before v16.
        // An import is additive: a live record never silently replaces a local
        // value, whatever its grade (a restored backup must not overwrite the
        // library it is merged into - the rival belongs in the conflict queue).
        // History rows keep the supersede path so the chain rebuilds in order.
        supersede: wanted === "expired" || wanted === "superseded",
        evidenceLevel: EVIDENCE_LEVELS.has(record.data.evidence_level) ? record.data.evidence_level : "observed",
        evidenceKind: EVIDENCE_KINDS.has(record.data.evidence_kind) ? record.data.evidence_kind : null,
        evidenceMiss: cleanMiss(record.data.evidence_miss),
        modelConfidence: record.data.model_confidence ?? null,
        // Human approval is a decision, never inferred from an imported grade.
        approval: record.data.approval === "proposal_accepted" ? "proposal_accepted" : "",
        privacyClass: sensitive ? "sensitive" : "standard",
        modelUseAllowed: !sensitive && record.data.model_use_allowed !== false,
        observedAt: record.data.observed_at ?? nowIso(),
        validFrom: record.data.valid_from ?? null,
        validTo: record.data.valid_to ?? null,
        source: {
          sourceType: "import",
          namespace: "import",
          sessionId: null,
          seq: null,
          messageId: record.id,
          role: null,
          textRange: null,
          evidenceHash: sha256(json(record.data)),
          quote: `${record.data.entity}·${record.data.predicate}`,
        },
      });
      applied.push(result.fact.id);
      if (result.status !== "duplicate" && (wanted === "expired" || wanted === "superseded")) {
        store.db
          .prepare("UPDATE facts SET status = ?, valid_from = ?, valid_to = ?, updated_at = ? WHERE id = ?")
          .run(wanted, record.data.valid_from ?? null, record.data.valid_to ?? null, nowIso(), result.fact.id);
      }
      if (result.status === "conflict" && result.conflictGroupId) conflicts.push(result.conflictGroupId);
    }
    // A no-op import (everything already present) must not invalidate every
    // reader cache for nothing: only a real write bumps the generation.
    if (applied.length > 0) store.bumpGeneration();
  });
  return {
    ok: true,
    applied: applied.length,
    appliedConflicts: conflicts.length,
    conflictGroupIds: [...new Set(conflicts)],
    counts: preview.counts,
    generation: store.meta.generation,
  };
}
