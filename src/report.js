/**
 * Read-only predicate audit (plan §6).
 *
 * Everything here is a pure function of rows the runner already read. It never
 * opens the database, never writes, and never prints a fact value: the report is
 * an index of names and counts, so it can be shared without leaking what the
 * library knows.
 *
 * The classification is deliberately conservative. A keyword only nominates a
 * candidate; `needs_human` stays on anything the rules cannot prove, because a
 * wrong "this is a duplicate" is more expensive than a missed one.
 */
import { casefold } from "./util.js";
import { judgePredicate } from "./quality.js";

const TIME_VARYING =
  /(版本|提交|发布|测试|结果|状态|最新|最近|当前|部署|构建|运行|验证|回滚|升级|进度|日期|时间|覆盖率|耗时)/i;
const NARRATIVE =
  /(问题|原因|修复|阻断|计划|方案|建议|结论|分析|讨论|思考|风险|影响|备注|教训|发现|判断)/i;
const DURABLE =
  /(路径|配置|端口|地址|上限|大小|范围|命令|账号|依赖|模型|默认|规则|约定|偏好|名称|文件|目录|格式|语言|时区|主机|服务|阈值|门禁|兼容|策略|方式|结构|版本号)/i;

const MODULES = [
  ["dream", /(dream|梦)/i],
  ["panel", /(panel|面板|设置卡)/i],
  ["directory", /(目录|directory)/i],
  ["schema", /(schema|表结构|迁移)/i],
  ["test", /(测试|test|用例|回归)/i],
  ["release", /(发布|提交|版本|commit|release|tag)/i],
  ["image", /(图片|image|主图|附图|a\+)/i],
  ["model", /(模型|model|llm|推理)/i],
  ["graph", /(图谱|graph|节点|边)/i],
  ["vector", /(向量|vector|embedding|重排|rerank)/i],
  ["inject", /(注入|inject|提醒|notice|目录上下文)/i],
  ["extract", /(抽取|extract|谓词|predicate)/i],
  ["import", /(导入|导出|import|export|jsonl)/i],
  ["storage", /(库|存储|sqlite|数据库|db|备份|backup)/i],
  ["conflict", /(冲突|conflict|裁决|提案|proposal)/i],
  ["search", /(检索|search|召回|查询|query)/i],
];

/** Fold a predicate to the key used for "same name, different spacing". */
export function normalizePredicate(predicate) {
  return casefold(predicate)
    .replace(/[\s_]+/g, "")
    .trim();
}

/** A coarse event / property class; ambiguity defaults to a property. */
export function classifyPredicate(predicate) {
  const name = String(predicate ?? "").trim();
  if (name === "") return { kind: "invalid", reason: "predicate_empty" };
  const shape = judgePredicate(name);
  if (!shape.ok) return { kind: "invalid", reason: shape.reason };
  if (TIME_VARYING.test(name)) return { kind: "time_varying", reason: "time_varying_keyword" };
  if (NARRATIVE.test(name)) return { kind: "narrative", reason: "narrative_keyword" };
  if (DURABLE.test(name)) return { kind: "durable_property", reason: "durable_keyword" };
  return { kind: "durable_property", reason: "no_event_keyword" };
}

function modulesOf(predicate) {
  const hits = MODULES.filter(([, re]) => re.test(predicate)).map(([name]) => name);
  return hits.length > 0 ? hits : ["other"];
}

function aggregate(rows) {
  const byEntityPredicate = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const entity = String(row?.entity ?? row?.entity_name ?? "").trim();
    const predicate = String(row?.predicate ?? "").trim();
    if (entity === "" || predicate === "") continue;
    const key = `${entity}\u0000${predicate}`;
    byEntityPredicate.set(key, (byEntityPredicate.get(key) ?? 0) + 1);
  }
  return byEntityPredicate;
}

function normalizedGroups(byEntityPredicate) {
  const groups = new Map();
  for (const [key, facts] of byEntityPredicate) {
    const [entity, predicate] = key.split("\u0000");
    const normalized = normalizePredicate(predicate);
    if (normalized === "") continue;
    let group = groups.get(normalized);
    if (!group) {
      group = { normalized, representative: predicate, members: new Map(), entities: new Set(), facts: 0 };
      groups.set(normalized, group);
    }
    group.members.set(predicate, (group.members.get(predicate) ?? 0) + facts);
    group.entities.add(entity);
    group.facts += facts;
    if ((group.members.get(predicate) ?? 0) > (group.members.get(group.representative) ?? 0)) {
      group.representative = predicate;
    }
  }
  return groups;
}

function memberList(group) {
  return [...group.members.entries()]
    .map(([predicate, facts]) => ({ predicate, facts }))
    .sort((left, right) => right.facts - left.facts || left.predicate.localeCompare(right.predicate));
}

/** Exactly the same key after folding: a pure formatting difference. */
export function exactSynonymGroups(groups) {
  return [...groups.values()]
    .filter((group) => group.members.size > 1)
    .map((group) => ({
      kind: "exact",
      normalized: group.normalized,
      members: memberList(group),
      factCount: group.facts,
      confidence: "candidate",
    }))
    .sort((left, right) => right.factCount - left.factCount || left.normalized.localeCompare(right.normalized));
}

/**
 * One name is a prefix of another with the same head. This is where "版本 /
 * 版本号 / 版本号策略" lands: plausible, but not provable without a person.
 */
export function prefixSynonymGroups(groups) {
  const entries = [...groups.values()].sort((left, right) => left.normalized.length - right.normalized.length);
  const parent = new Map(entries.map((group) => [group.normalized, group.normalized]));
  const find = (key) => {
    let current = key;
    while (parent.get(current) !== current) current = parent.get(current);
    return current;
  };
  const union = (left, right) => {
    const a = find(left);
    const b = find(right);
    if (a !== b) parent.set(b, a);
  };
  for (let index = 0; index < entries.length; index += 1) {
    const shorter = entries[index].normalized;
    if (shorter.length < 2) continue;
    for (let other = index + 1; other < entries.length; other += 1) {
      const longer = entries[other].normalized;
      if (!longer.startsWith(shorter)) continue;
      if (longer.length - shorter.length > 6) continue;
      union(shorter, longer);
    }
  }
  const clusters = new Map();
  for (const group of entries) {
    const root = find(group.normalized);
    const list = clusters.get(root) ?? [];
    list.push(group);
    clusters.set(root, list);
  }
  return [...clusters.values()]
    .filter((cluster) => cluster.length > 1)
    .map((cluster) => {
      const members = [];
      let factCount = 0;
      for (const group of cluster) {
        members.push(...memberList(group));
        factCount += group.facts;
      }
      members.sort((left, right) => right.facts - left.facts || left.predicate.localeCompare(right.predicate));
      return {
        kind: "prefix",
        normalized: cluster.map((group) => group.normalized).sort((a, b) => a.length - b.length)[0],
        members,
        factCount,
        confidence: "candidate",
      };
    })
    .sort((left, right) => right.factCount - left.factCount || left.normalized.localeCompare(right.normalized));
}

/** >=50 facts is where "one entity carries several modules" starts to hurt. */
export function superEntitySimulation(byEntityPredicate, { minFacts = 50 } = {}) {
  const byEntity = new Map();
  for (const [key, facts] of byEntityPredicate) {
    const [entity, predicate] = key.split("\u0000");
    let entry = byEntity.get(entity);
    if (!entry) {
      entry = { entity, predicates: new Map(), facts: 0 };
      byEntity.set(entity, entry);
    }
    entry.predicates.set(predicate, (entry.predicates.get(predicate) ?? 0) + facts);
    entry.facts += facts;
  }
  return [...byEntity.values()]
    .filter((entry) => entry.facts >= minFacts)
    .map((entry) => {
      const modules = new Map();
      const predicateModules = new Map();
      let crossFacts = 0;
      for (const [predicate, facts] of entry.predicates) {
        const matched = modulesOf(predicate);
        for (const module of matched) {
          const stats = modules.get(module) ?? { name: module, facts: 0, predicates: new Set() };
          stats.facts += facts;
          stats.predicates.add(normalizePredicate(predicate));
          modules.set(module, stats);
        }
        const set = predicateModules.get(normalizePredicate(predicate)) ?? new Set();
        for (const module of matched) set.add(module);
        predicateModules.set(normalizePredicate(predicate), set);
      }
      for (const [predicate, facts] of entry.predicates) {
        const set = predicateModules.get(normalizePredicate(predicate));
        if (set && set.size >= 2 && !set.has("other")) crossFacts += facts;
      }
      const reuseGain = entry.facts > 0 ? crossFacts / entry.facts : 0;
      const oneOff = [...entry.predicates.values()].filter((facts) => facts === 1).length;
      return {
        entity: entry.entity,
        facts: entry.facts,
        predicates: entry.predicates.size,
        modules: [...modules.values()]
          .map((module) => ({ name: module.name, facts: module.facts, predicates: module.predicates.size }))
          .sort((left, right) => right.facts - left.facts || left.name.localeCompare(right.name)),
        oneOffShare: entry.predicates.size > 0 ? oneOff / entry.predicates.size : 0,
        reuseGain,
        recommendation: reuseGain >= 0.1 ? "另立计划" : "不建议拆",
      };
    })
    .sort((left, right) => right.facts - left.facts || left.entity.localeCompare(right.entity));
}

function recommendationsFor({ groups, exact, prefix, events, superEntities }) {
  const out = [];
  const total = groups.size;
  const oneOff = [...groups.values()].filter((group) => group.facts === 1).length;
  if (total > 0 && oneOff / total >= 0.8) {
    out.push(`one-off 谓词占 ${Math.round((oneOff / total) * 100)}%：多数是唯一属性，先保留，不做批量归并。`);
  }
  if (exact.length > 0) out.push(`有 ${exact.length} 组仅格式差异的谓词，可先修归一化，不改数据。`);
  if (prefix.length > 0) out.push(`有 ${prefix.length} 组前缀近似，交人工确认，不自动合并。`);
  if (events.timeVarying.length > 0) out.push(`${events.timeVarying.length} 个时序状态谓词：留 Fact，后续补 valid_to/supersede，本迭代只统计。`);
  if (events.narrative.length > 0) out.push(`${events.narrative.length} 个叙事谓词：考虑去 Dream 或加抽取门禁，本迭代只统计。`);
  const split = superEntities.filter((item) => item.recommendation !== "不建议拆");
  if (split.length > 0) out.push(`${split.length} 个超级主体模拟收益 ≥10%，另立计划；本迭代不拆实体。`);
  if (out.length === 0) out.push("没有需要立即处理的谓词问题；继续观察。");
  return out;
}

/** The JSON body of `docs/reports/<date>-predicate-audit.json`. */
export function analyzePredicates(rows, { meta = {}, directory = null } = {}) {
  const byEntityPredicate = aggregate(rows);
  const groups = normalizedGroups(byEntityPredicate);
  const exact = exactSynonymGroups(groups);
  const prefix = prefixSynonymGroups(groups);
  const top = [...groups.values()]
    .map((group) => ({
      predicate: group.representative,
      entities: group.entities.size,
      facts: group.facts,
    }))
    .sort((left, right) => right.entities - left.entities || right.facts - left.facts || left.predicate.localeCompare(right.predicate))
    .slice(0, 20);
  const total = groups.size;
  const oneOff = [...groups.values()].filter((group) => group.facts === 1).length;
  const crossEntity = [...groups.values()].filter((group) => group.entities.size >= 2).length;
  const events = { timeVarying: [], narrative: [], durableProperty: [], invalid: [] };
  for (const group of groups.values()) {
    const classification = classifyPredicate(group.representative);
    const item = { predicate: group.representative, facts: group.facts, reason: classification.reason };
    if (classification.kind === "time_varying") events.timeVarying.push(item);
    else if (classification.kind === "narrative") events.narrative.push(item);
    else if (classification.kind === "invalid") events.invalid.push(item);
    else events.durableProperty.push(item);
  }
  for (const list of Object.values(events)) {
    list.sort((left, right) => right.facts - left.facts || left.predicate.localeCompare(right.predicate));
  }
  const superEntities = superEntitySimulation(byEntityPredicate);
  return {
    meta: { at: "", db: "", ...meta, live: [...byEntityPredicate.values()].reduce((sum, facts) => sum + facts, 0) },
    predicates: { total, oneOff, reused: total - oneOff, crossEntity, top },
    synonyms: [...exact, ...prefix],
    events,
    superEntities,
    directory,
    recommendations: recommendationsFor({ groups, exact, prefix, events, superEntities }),
  };
}

const cell = (value) => String(value ?? "").replace(/\|/g, "\\|");

/** One-page Markdown. Names and counts only; no fact values. */
export function renderPredicateMarkdown(report) {
  const lines = [];
  const meta = report.meta ?? {};
  lines.push("# 谓词体检报告", "");
  lines.push(`- 时间：${cell(meta.at)}`);
  lines.push(`- 数据库：${cell(meta.db)}`);
  lines.push(`- 库哈希（前）：${cell(meta.dbSha256Before)}`);
  lines.push(`- 库哈希（后）：${cell(meta.dbSha256After)}`);
  lines.push(`- 活跃主体：${cell(meta.entities)} · 活跃事实：${cell(meta.live)}`, "");
  lines.push("## 一页结论", "");
  for (const item of report.recommendations ?? []) lines.push(`- ${item}`);
  lines.push("", "## 谓词概况", "");
  lines.push("| 指标 | 数值 |", "| --- | ---: |");
  lines.push(`| 谓词总数（归一化） | ${cell(report.predicates?.total)} |`);
  lines.push(`| one-off（只出现 1 次） | ${cell(report.predicates?.oneOff)} |`);
  lines.push(`| 复用（≥2 次） | ${cell(report.predicates?.reused)} |`);
  lines.push(`| 跨主体复用（≥2 主体） | ${cell(report.predicates?.crossEntity)} |`, "");
  lines.push("## Top 20", "");
  lines.push("| 谓词 | 主体数 | 事实数 |", "| --- | ---: | ---: |");
  for (const item of report.predicates?.top ?? []) {
    lines.push(`| ${cell(item.predicate)} | ${cell(item.entities)} | ${cell(item.facts)} |`);
  }
  lines.push("", "## 近义候选", "");
  if ((report.synonyms ?? []).length === 0) lines.push("无。", "");
  else {
    lines.push("| 类型 | 归一键 | 成员 | 事实数 |", "| --- | --- | --- | ---: |");
    for (const group of report.synonyms) {
      const members = group.members.map((member) => `${member.predicate}(${member.facts})`).join("、");
      lines.push(`| ${cell(group.kind)} | ${cell(group.normalized)} | ${cell(members)} | ${cell(group.factCount)} |`);
    }
    lines.push("");
  }
  lines.push("## 事件 / 属性分类", "");
  for (const [title, key] of [
    ["时序状态", "timeVarying"],
    ["叙事", "narrative"],
    ["持久属性", "durableProperty"],
    ["形状不合格", "invalid"],
  ]) {
    const list = report.events?.[key] ?? [];
    lines.push(`### ${title}（${list.length}）`, "");
    if (list.length === 0) lines.push("无。", "");
    else {
      lines.push("| 谓词 | 事实数 | 判据 |", "| --- | ---: | --- |");
      for (const item of list) lines.push(`| ${cell(item.predicate)} | ${cell(item.facts)} | ${cell(item.reason)} |`);
      lines.push("");
    }
  }
  lines.push("## 超级主体假拆分", "");
  if ((report.superEntities ?? []).length === 0) lines.push("无 ≥50 条事实的超级主体。", "");
  else {
    lines.push("| 主体 | 事实 | 谓词 | 模块 | one-off | 复用收益 | 建议 |", "| --- | ---: | ---: | --- | ---: | ---: | --- |");
    for (const item of report.superEntities) {
      const modules = item.modules.map((module) => `${module.name}(${module.facts})`).join("、");
      lines.push(
        `| ${cell(item.entity)} | ${cell(item.facts)} | ${cell(item.predicates)} | ${cell(modules)} | ${Math.round(item.oneOffShare * 100)}% | ${Math.round(item.reuseGain * 1000) / 10}% | ${cell(item.recommendation)} |`,
      );
    }
    lines.push("");
  }
  const directory = report.directory;
  lines.push("## 常驻目录", "");
  if (!directory) lines.push("未采集。", "");
  else {
    lines.push(`- 可见主体：${cell(directory.shown)} / ${cell(directory.active)}`);
    lines.push(`- 目录字符数：${cell(directory.chars)}`);
    lines.push(`- Footer：${cell(directory.footer)}`, "");
  }
  return `${lines.join("\n")}\n`;
}
