/**
 * State-slot rules: the newest snapshot wins, the old snapshot stays as history.
 * The predicate family is intentionally small; kind="state" from extraction
 * covers long-tail predicates the list does not know yet.
 */
import { rankOf } from "./evidence.js";

const CJK_STATE_RE = /(?:状态|版本号?|测试结果|验证结果|校验结果|审计结果|运行结果|显存占用|内存占用|耗时|速度)$/;
const EN_STATE_RE = /\b(?:status|state|version|(?:test|verification|validation|audit) results?|(?:memory|vram) usage|elapsed|latency|duration|throughput|speed)\b/i;

export function isStatePredicate(predicate) {
  const text = String(predicate ?? "").trim();
  if (text === "") return false;
  return CJK_STATE_RE.test(text) || EN_STATE_RE.test(text);
}

const field = (row, camel, snake) => row?.[camel] ?? row?.[snake];

function sortValue(row) {
  return {
    rank: rankOf(field(row, "evidenceKind", "evidence_kind") ?? null, field(row, "evidenceLevel", "evidence_level") ?? null),
    observedAt: String(field(row, "observedAt", "observed_at") ?? ""),
    updatedAt: String(field(row, "updatedAt", "updated_at") ?? ""),
    rowid: Number(row?.rowid ?? 0),
  };
}

/**
 * Strongest evidence wins first: a newer guess must never supersede an older
 * statement from the user or a measurement (plan P0-2). Equal strength falls
 * back to the newest snapshot, then updatedAt and rowid for determinism.
 */
export function chooseStateKeeper(rows = []) {
  const list = Array.isArray(rows) ? rows.filter(Boolean) : [];
  if (list.length === 0) return null;
  const keyed = list.map((row) => ({ row, value: sortValue(row) }));
  keyed.sort((left, right) => {
    if (right.value.rank !== left.value.rank) return right.value.rank - left.value.rank;
    const observed = right.value.observedAt.localeCompare(left.value.observedAt);
    if (observed !== 0) return observed;
    const updated = right.value.updatedAt.localeCompare(left.value.updatedAt);
    if (updated !== 0) return updated;
    return right.value.rowid - left.value.rowid;
  });
  return keyed[0].row;
}

export function stateSlotKey(row) {
  return JSON.stringify([
    String(field(row, "entityId", "entity_id") ?? ""),
    String(row?.predicate ?? "").trim().toLowerCase(),
    String(row?.scope ?? "global"),
    String(field(row, "qualifiersKey", "qualifiers_key") ?? "{}"),
  ]);
}

/** Active state rows per slot → the rows that should lose to the keeper. */
export function planStateCleanup(facts = []) {
  const groups = new Map();
  for (const row of Array.isArray(facts) ? facts : []) {
    if (!isStatePredicate(row?.predicate)) continue;
    const key = stateSlotKey(row);
    const bucket = groups.get(key) ?? [];
    bucket.push(row);
    groups.set(key, bucket);
  }
  const plan = [];
  for (const rows of groups.values()) {
    if (rows.length < 2) continue;
    const keep = chooseStateKeeper(rows);
    const drop = rows.filter((row) => row.id !== keep.id);
    const sample = rows[0];
    plan.push({
      key: stateSlotKey(sample),
      entityId: field(sample, "entityId", "entity_id"),
      entity: field(sample, "entity", "entity_name") ?? field(sample, "entityName", "entity_name") ?? "",
      predicate: sample.predicate,
      scope: sample.scope ?? "global",
      keep,
      drop,
    });
  }
  plan.sort((left, right) => right.drop.length - left.drop.length || left.entity.localeCompare(right.entity));
  return plan;
}
