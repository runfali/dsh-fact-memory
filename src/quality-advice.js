/**
 * AI advice for the weekly quality report.
 *
 * Pure prompt/schema/parse helpers plus the small on-disk store the panel uses
 * to keep today's advice between opens. The model only reads a report summary
 * (counts and predicate names, never fact values) and returns JSON; it never
 * touches the database. Anything it proposes that would mutate production data
 * stays a suggestion for the user to run deliberately.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseJsonLoose } from "./util.js";

export const QUALITY_ADVICE_SEVERITIES = ["high", "medium", "low", "info"];
export const QUALITY_ADVICE_MAX_ITEMS = 6;

export const QUALITY_ADVICE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    summary: { type: "string" },
    items: {
      type: "array",
      maxItems: QUALITY_ADVICE_MAX_ITEMS,
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          severity: { type: "string", enum: QUALITY_ADVICE_SEVERITIES },
          title: { type: "string" },
          evidence: { type: "string" },
          advice: { type: "string" },
          command: { type: "string" },
        },
        required: ["severity", "title", "evidence", "advice", "command"],
      },
    },
  },
  required: ["summary", "items"],
};

export const QUALITY_ADVICE_SYSTEM = [
  "你是 dsh-fact-memory（跨会话事实记忆插件）的质量周报顾问。用户给你一份 JSON 周报（status / metrics / detail），请给出本周的处理建议。只输出 JSON，不要输出任何解释或 Markdown 代码块。",
  '输出格式：{"summary":"总体判断","items":[{"severity":"high|medium|low|info","title":"简短标题","evidence":"引用的指标与数字","advice":"具体怎么做","command":""}]}',
  "规则：",
  "1. metrics 每项有 value（值）、pass（true 通过 / false 未通过 / null 仅作参考）、rule（判定口径）、delta（相对上期报告的变化；延迟、错误数、积压量下降是改善）。只依据报告里的数字和字段说话，不编造未出现的指标、事实值或日志。",
  "2. 优先处理 pass=false 的项，按影响从大到小排列；其次关注 delta 明显恶化的参考项和有积压的队列（pendingWaiting、pendingProposals、dedupStuck、抽取错误码）。全部通过时只给 1-2 条保持健康的低成本维护建议；确实没有值得说的，items 可以为空数组。",
  "3. 每条建议必须具体可执行：evidence 引用数字说明为什么，advice 说明做什么、去哪里做（面板的事实 / 提案 / 队列 / 梦 / 时间线 / 质量周报页签，或 scripts/ 下的脚本）。command 只在有确切命令时填写（如 node scripts/weekly-report.mjs 或 node scripts/eval-retrieval.mjs），并保证参数与脚本实际支持的一致；没有就填空字符串。不要发明不存在的脚本或参数。",
  "4. 任何会改动、删除、合并、重签或批量重写生产记忆数据的动作，都必须建议先 dry-run、备份并由用户确认；不要建议直接改数据库，也不要建议放宽阈值让报告变绿。",
  "5. 不要建议修改插件源码或重启 DSH，除非报告明确指向已知缺陷。",
  "6. 最多 6 条建议，按紧急程度排序。summary 用 2-3 句话给出总体判断和本周第一优先事项。用简体中文、直接务实的口吻。",
].join("\n");

export const QUALITY_ADVICE_SYSTEM_EN = [
  "You are the quality report advisor for dsh-fact-memory, a cross-session fact memory plugin. The user gives you a weekly report as JSON (status / metrics / detail); give practical advice for handling what it shows. Output JSON only, with no prose or Markdown fences.",
  'Format: {"summary":"overall judgement","items":[{"severity":"high|medium|low|info","title":"short title","evidence":"metric and numbers","advice":"what to do","command":""}]}',
  "Rules:",
  "1. Each metric has value, pass (true pass / false fail / null informational), rule and delta against the previous report (falling latency, errors and queues are improvements). Ground every statement in the numbers present; never invent metrics, fact values or logs.",
  "2. Handle pass=false items first, ordered by impact. Then flag informational metrics whose delta got clearly worse and any backlog (pendingWaiting, pendingProposals, dedupStuck, extraction error codes). If everything passes, give 1-2 low-cost maintenance tips; an empty items array is fine when nothing deserves a mention.",
  "3. Every item must be actionable: evidence quotes the numbers, advice says what to do and where (the panel's Facts / Proposals / Queue / Dreams / Timeline / Quality tabs, or scripts under scripts/). Put an exact command in command only when you are sure it exists and only with supported arguments; otherwise use an empty string. Never invent scripts or flags.",
  "4. Anything that changes, deletes, merges or bulk rewrites production memory must be suggested only as dry-run + backup + explicit user confirmation first. Never suggest editing the database directly or loosening thresholds to make the report green.",
  "5. Do not suggest changing plugin source or restarting DSH unless the report points to a known defect.",
  "6. At most 6 items, ordered by urgency. Keep summary to 2-3 sentences with the overall judgement and this week's first priority. Write concise, plain English.",
].join("\n");

/** The report as sent to the model: metadata and counts only, no fact values. */
export function briefReport(report) {
  const detail = report?.detail ?? {};
  const { previousReport, ...rest } = detail;
  return {
    generatedAt: report?.generatedAt ?? "",
    status: report?.status ?? "",
    metrics: report?.metrics ?? {},
    detail: { ...rest, previousReport: previousReport ?? null },
  };
}

export function buildQualityAdvicePrompt(report, { lang = "zh" } = {}) {
  const data = JSON.stringify(briefReport(report), null, 2);
  return lang === "en"
    ? "Here is this week's quality report as JSON:\n" + data + "\n\nReturn the advice JSON described in your instructions."
    : "以下是本周质量周报的 JSON：\n" + data + "\n\n请按要求输出建议 JSON。";
}

const cleanText = (value, max) =>
  String(value ?? "")
    .replace(/\u0000/g, "")
    .trim()
    .slice(0, max);

/** Validate and bound the model answer; throws a readable error on junk. */
export function parseQualityAdvice(raw) {
  let parsed = raw;
  if (typeof raw === "string") {
    parsed = parseJsonLoose(raw.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, ""));
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("建议格式无法解析（需要 JSON 对象）");
  }
  let summary = cleanText(parsed.summary, 1200);
  const seen = new Set();
  const items = [];
  for (const entry of Array.isArray(parsed.items) ? parsed.items : []) {
    if (!entry || typeof entry !== "object") continue;
    const title = cleanText(entry.title, 80).replace(/\s+/g, " ");
    const advice = cleanText(entry.advice, 700);
    if (title === "" || advice === "") continue;
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const severity = String(entry.severity ?? "").trim().toLowerCase();
    const command = cleanText(entry.command, 240).replace(/^[`$>\s]+|[\s`]+$/g, "");
    items.push({
      severity: QUALITY_ADVICE_SEVERITIES.includes(severity) ? severity : "info",
      title,
      evidence: cleanText(entry.evidence, 400).replace(/\s+/g, " "),
      advice,
      command: command.includes("\n") ? "" : command,
    });
    if (items.length >= QUALITY_ADVICE_MAX_ITEMS) break;
  }
  if (summary === "" && items.length === 0) {
    throw new Error("建议内容为空");
  }
  if (summary === "") summary = items.map((item) => item.title).join("；");
  return { summary, items };
}

const adviceFile = (dataDir) => join(dataDir, "quality", "advice.json");

/** The stored advice, or null when absent/unreadable. */
export function readQualityAdvice(dataDir) {
  try {
    const file = adviceFile(dataDir);
    if (!existsSync(file)) return null;
    const value = JSON.parse(readFileSync(file, "utf8"));
    return value && typeof value === "object" && typeof value.reportSignature === "string" ? value : null;
  } catch {
    return null;
  }
}

/** Atomic replace: a crash mid-write keeps yesterday's advice intact. */
export function writeQualityAdvice(dataDir, advice) {
  const file = adviceFile(dataDir);
  mkdirSync(join(dataDir, "quality"), { recursive: true });
  const tmp = file + ".tmp-" + process.pid;
  writeFileSync(tmp, JSON.stringify(advice, null, 2) + "\n", "utf8");
  renameSync(tmp, file);
}
