/**
 * Write router for the fact-memory gate (plan §11.3).
 *
 * One pure function decides which sink a candidate fact goes to:
 *
 *   attribute / state -> facts          (existing write path, unchanged)
 *   event             -> fact_events    (append-only archive)
 *   intent            -> fact_intents   (open -> done / dropped)
 *
 * Why an exact whitelist runs before any regex: several of the most-queried
 * predicates are decided by meaning, not by a keyword. "最新提交内容" contains
 * 提交 (an event keyword) but is the current state; "版本" is a property but a
 * keyword scheme would happily call it state. A regex-first router gets exactly
 * those predicates wrong, so exact names win and the regexes only see the long
 * tail. The order whitelist -> intent -> event -> state -> fallback is part of
 * the contract, not an implementation detail: swapping event and state makes
 * "测试结果" archive-only and memory_search stops returning it.
 *
 * The entity never participates: the same predicate means the same thing for
 * every entity. The value only participates as a weak last resort (see
 * valueEventShape), and only when no rule matched at all.
 */

export const CATEGORY = Object.freeze({
  ATTRIBUTE: "attribute",
  STATE: "state",
  EVENT: "event",
  INTENT: "intent",
});

/**
 * Top predicates seen in the live library (plan §11.3 table), plus the ones the
 * audit proved a keyword router gets wrong. Keys are normalised (whitespace
 * removed) so "CUDA 支持" and "CUDA支持" are the same entry.
 */
const WHITELIST = [
  // attribute: a configuration value, not something that changes per run
  ["版本", CATEGORY.ATTRIBUTE],
  ["服务端版本", CATEGORY.ATTRIBUTE],
  ["文档路径", CATEGORY.ATTRIBUTE],
  ["许可证", CATEGORY.ATTRIBUTE],
  ["CUDA支持", CATEGORY.ATTRIBUTE],
  ["价格", CATEGORY.ATTRIBUTE],
  ["测试通过数", CATEGORY.ATTRIBUTE],
  // Rehearsal 2026-11-26: a keyword router filed these as events because of
  // 发布 / 日志, but both hold values ("v0.2.2-rc.5", "/var/log/sd-server.log").
  ["发布标签", CATEGORY.ATTRIBUTE],
  ["日志路径", CATEGORY.ATTRIBUTE],
  // state: the newest value is the answer; supersede keeps the old rows
  ["当前状态", CATEGORY.STATE],
  ["可用性", CATEGORY.STATE],
  ["最新提交内容", CATEGORY.STATE],
  ["测试结果", CATEGORY.STATE],
  ["验证结果", CATEGORY.STATE],
  ["提交状态", CATEGORY.STATE],
  // Rehearsal 2026-11-26: 「最新提交」lost to the event keyword 提交; the other
  // two carry 状态 but the bare keyword is deliberately not in STATE_RE.
  ["最新提交", CATEGORY.STATE],
  ["工作树状态", CATEGORY.STATE],
  ["安装状态", CATEGORY.STATE],
  // event: only useful when looking backwards
  ["改动内容", CATEGORY.EVENT],
  ["日志", CATEGORY.EVENT],
  // intent: a plan, not a fact about the world
  ["待办", CATEGORY.INTENT],
  ["待确认项", CATEGORY.INTENT],
  ["执行顺序", CATEGORY.INTENT],
  // English entries, measured 2026-12-07: before these, every English predicate
  // fell through to ATTRIBUTE (9/20 on the main set, 8/16 on the edge set).
  // "deploy status" / "latest commit" are STATE even though the event vocabulary
  // also contains commit — the whitelist is consulted first for that reason.
  ["deploy status", CATEGORY.STATE],
  ["deployment status", CATEGORY.STATE],
  ["release status", CATEGORY.STATE],
  ["test result", CATEGORY.STATE],
  ["latest commit", CATEGORY.STATE],
  ["running version", CATEGORY.STATE],
  ["log path", CATEGORY.ATTRIBUTE],
  ["log file", CATEGORY.ATTRIBUTE],
  ["release version", CATEGORY.ATTRIBUTE],
  ["commit message", CATEGORY.ATTRIBUTE],
  ["test command", CATEGORY.ATTRIBUTE],
  ["branch name", CATEGORY.ATTRIBUTE],
  ["listening port", CATEGORY.ATTRIBUTE],
];

/** Predicate -> category, keyed by the whitespace-free form. */
const WHITELIST_BY_KEY = new Map(WHITELIST.map(([name, category]) => [normalizeKey(name), category]));

const INTENT_RE = /待办|计划|下一步|打算|TODO|待确认|未完成|进行中/i;
// 测试结果 / 验证结果 are deliberately absent: they are state, and a long-tail
// predicate containing them ("e2e 测试结果") must reach the state branch.
const EVENT_RE = /改动|修复|重构|回归|日志|发布|提交/;
const STATE_RE = /当前状态|最新|最近|目前|运行版本|部署状态|可用性|测试结果|验证结果/;

const VALUE_ACTION_RE = /(完成|改|修复|重构|提交|发布|删除|新增|回滚|升级|切换|合并|部署|迁移|接入|替换|调整)/;
const VALUE_TIME_RE = /\d{4}-\d{2}-\d{2}|\d{1,2}月\d{1,2}日|今天|昨天|今晚|刚刚|本周|上周/;

// English vocabulary, matched only after every Chinese rule has missed, so a
// Chinese predicate can never change category because of an English keyword.
// A bare verb is deliberately absent (deploy is not EVENT, only "deploy log" is)
// and a bare "log" is too (log path / log file belong to ATTRIBUTE).
const INTENT_RE_EN = /\b(?:todo|to-?do|next steps?|plans?|planned|planning|pending|in progress|not done|backlog|follow[- ]?ups?|open items?|remaining)\b/i;
const EVENT_RE_EN = /\b(?:changes?|changed|fix(?:ed|es|ing)?|fail(?:ed|ing|s)?|refactor(?:ed|ing)?|regression|changelog|release notes|commit(?:ted|s)?|deploy log|migrat(?:ed|ion)|rollback|upgrad(?:e|ed)|switched|incident|outage|error log)\b/i;
const STATE_RE_EN = /\b(?:status|state|health|availability|uptime|current|latest|recent|running version|test results?|branch)\b/i;
const VALUE_ACTION_RE_EN = /\b(?:fixed|changed|refactored|committed|released|deleted|added|rolled back|upgraded|switched|merged|deployed|migrated|moved|replaced|adjusted|updated)\b/i;
const VALUE_TIME_RE_EN = /(?:^|\s)\d{4}-\d{2}-\d{2}(?:\s|$)|\b(?:today|yesterday|tonight|just now|this week|last week|earlier)\b/i;

/** Fold a predicate for whitelist lookup: trim plus whitespace removal. */
function normalizeKey(predicate) {
  // Folded as well as despaced: the English whitelist entries are lowercase, and
  // no Chinese entry contains a letter whose case matters.
  return String(predicate ?? "")
    .trim()
    .replace(/\s+/g, "")
    .toLowerCase();
}

/**
 * A value that reads like a log line: it carries both an action and a date.
 * Returns a "time|action" marker or null. Kept intentionally narrow - a bare
 * number or a date alone must not turn a property into an archive row.
 */
function valueEventShape(value) {
  const text = String(value ?? "").trim();
  if (text === "") return null;
  const time = text.match(VALUE_TIME_RE) ?? text.match(VALUE_TIME_RE_EN);
  if (!time) return null;
  const action = text.match(VALUE_ACTION_RE) ?? text.match(VALUE_ACTION_RE_EN);
  if (!action) return null;
  return `${time[0]}|${action[0]}`;
}

/**
 * M-27: a value that reads like a work report ("该页面已修复", "报告位于 docs 目录").
 *
 * `valueEventShape` needs a date AND an action; most reports have neither, and
 * the predicate was generated freely by the model ("审计报告路径" reads like a
 * property, only the value tells the story). Three shapes, all deliberately
 * narrow: a bare path, version or number must never qualify.
 */
const VALUE_REFERENT_RE = /^(?:该|此|它|其|本次|最终|目前)/;
// 安装/启用 are deliberately absent: "已安装 0.11.0" is a state, not a report.
const VALUE_COMPLETION_RE = /(?:已|已经)(?:修复|合并|完成|接入|部署|删除|替换|升级)/;
// Bare 位于 was measured to catch path descriptions ("文档位于 D:/DSH/docs"),
// which are attributes. Requiring the place word keeps the report shape
// ("报告位于 wiki_doc/_work 目录") and drops the doc path.
// 尚未 / 未进行 / 改为 were dropped on 2026-12-04 after sampling the first run:
// they caught 39 live rows of pending states and suggestions ("尚未修改项目代码",
// "门槛改为可选", "ExecStart 改为 …") for 3 real reports. The one target sample
// that used 未进行 ("该页面与另一条未进行合并") still matches through the referent
// rule on 该, so the narrowing costs no acceptance case.
const VALUE_PROCESS_RE = /位于[^。；，]{0,24}(?:目录|路径|文件夹)|接入|新增了|跑完/;

/**
 * A "time|action"-style marker when the value reads like a report, else null.
 */
function valueNarrativeShape(value) {
  const text = String(value ?? "").trim();
  if (text === "") return null;
  const referent = text.match(VALUE_REFERENT_RE);
  if (referent) {
    const action = text.match(VALUE_ACTION_RE);
    if (action) return `${referent[0]}|${action[0]}`;
  }
  const completion = text.match(VALUE_COMPLETION_RE);
  if (completion) return completion[0];
  const process = text.match(VALUE_PROCESS_RE);
  if (process) return process[0];
  return null;
}

/**
 * Classify one candidate fact.
 *
 * @param {string} entity   accepted for call-site symmetry; never used
 * @param {string} predicate the deciding input
 * @param {unknown} value   only consulted when every rule missed
 * @returns {{category: string, reason: string, matched: string|null}}
 */
export function classifyFact(entity, predicate, value) {
  void entity;

  const name = String(predicate ?? "").trim();
  if (name === "") {
    return { category: CATEGORY.ATTRIBUTE, reason: "predicate_empty", matched: null };
  }

  const exact = WHITELIST_BY_KEY.get(normalizeKey(name));
  if (exact) return { category: exact, reason: "whitelist", matched: name };

  const intent = name.match(INTENT_RE);
  if (intent) return { category: CATEGORY.INTENT, reason: "intent_keyword", matched: intent[0] };

  const event = name.match(EVENT_RE);
  if (event) return { category: CATEGORY.EVENT, reason: "event_keyword", matched: event[0] };

  const state = name.match(STATE_RE);
  if (state) return { category: CATEGORY.STATE, reason: "state_keyword", matched: state[0] };

  // English rules, only after every Chinese rule missed. Order differs on
  // purpose: "deploy status" / "latest commit" are STATE, and the English event
  // vocabulary also carries deploy and commit.
  const stateEn = name.match(STATE_RE_EN);
  if (stateEn) return { category: CATEGORY.STATE, reason: "state_keyword_en", matched: stateEn[0] };

  const intentEn = name.match(INTENT_RE_EN);
  if (intentEn) return { category: CATEGORY.INTENT, reason: "intent_keyword_en", matched: intentEn[0] };

  const eventEn = name.match(EVENT_RE_EN);
  if (eventEn) return { category: CATEGORY.EVENT, reason: "event_keyword_en", matched: eventEn[0] };

  const shaped = valueEventShape(value);
  if (shaped) return { category: CATEGORY.EVENT, reason: "value_event", matched: shaped };

  // After valueEventShape on purpose: "date + action" is the stronger signal and
  // must keep its own `reason`, or the rehearsal report and the panel grouping
  // drift between two counts (plan §12.2).
  const narrative = valueNarrativeShape(value);
  if (narrative) return { category: CATEGORY.EVENT, reason: "value_narrative", matched: narrative };

  return { category: CATEGORY.ATTRIBUTE, reason: "fallback", matched: null };
}

/** True when the candidate belongs in the append-only event table. */
export function isEvent(entity, predicate, value) {
  return classifyFact(entity, predicate, value).category === CATEGORY.EVENT;
}

/** True when the candidate belongs in the open/done intent table. */
export function isIntent(entity, predicate, value) {
  return classifyFact(entity, predicate, value).category === CATEGORY.INTENT;
}

/** Exposed for the rehearsal report and for the whitelist self-check test. */
export function whitelistEntries() {
  return WHITELIST.map(([predicate, category]) => ({ predicate, category }));
}
