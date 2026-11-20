# 代码审计：实体守卫 584b040..08f1902

- 审计日期：2026-11-20
- 被审仓库：`D:\DSH\dsh-fact-memory`
- 范围：`584b040`（实体拼写守卫）之后的改动面 + 直接调用链；不重审 0.10.0 全量
- 基线：`8b71461`（0.10.1，已由宿主加载）；审计提交：`37fb010`、`6a9d423`、`08f1902`
- 结论：**0 P0 / 1 P1 / 1 P2（均已修复）；另有 1 条设计限制（P2，未修）与 2 条 P3 留档**

## 1. 改动面

| 文件 | 改动 |
|---|---|
| `src/autoextract.js` | `markUnanchoredEntities` 按 `canonicalEntityKey` 解析候选与别名；新增 `allow()` 清理旧 pending 标记 |
| `index.js` | `knownEntityAliases`；`extractCandidates` 可复用调用方算好的 known/alias/subject；`extractFromText` / `runExtraction` 合并后二次守卫 |
| `src/store.js` | `absorbEntity` 把被吸收实体的 name 与 aliases 合并到幸存者 |
| `tests/autoextract.test.js` | 变体守卫、别名守卫、旧 pending 清理、merge→guard 回归 |
| `tests/store.test.js` | absorb 后 name/alias 保留 |

## 2. 发现

### A1 — P1（已修复，`37fb010`）

**现象**：`mergeCandidates` 保留第一个候选的 `pendingOnly`。如果第 1 个 chunk 把某实体标成 pending，第 2 个 chunk 的正文明确点名该实体，合并后仍会带着旧标记进入 `applyCandidates`，事实被错误地送去 proposals，而不是自动写入。

**证据**：修复前直接调用 `markUnanchoredEntities`，对“旧 pending + 正文点名”的候选仍返回 `pendingOnly:true`。这是合并语义与守卫语义的接缝错误。

**修法**：守卫在判定“已锚定”时调用 `allow()`，显式移除 `pendingOnly` / `pendingReason`。新增回归：
- `an anchored candidate drops a stale pending mark from an earlier chunk`
- `merge keeps the first flags, and the full-text guard releases them`

### A2 — P2（已修复，`6a9d423`）

**现象**：`absorbEntity` 只搬事实，不搬被吸收实体的 `name` / `aliases`。幸存者实体从此不知道旧拼写；后续再出现该拼写时，`ensureEntity` 可能新建实体，守卫也看不到这个别名。

**证据**：新增 `absorbing an entity keeps its name and aliases on the survivor`；旧实现下幸存者的 `aliases` 不包含被吸收名与别名。
**修法**：在标记 `merged` 前，把 `from.name` 与 `from.aliases` 去重并入 `into.aliases`。当前库中 `status='merged'` 且 aliases 非空的实体为 0，因此**不需要历史数据迁移**。

## 3. 剩余风险

### R1 — P2，设计限制，未修

守卫依赖 `sessionSubject` 非空。一个**从未写过事实的新会话**没有会话主体，`markUnanchoredEntities` 直接返回候选，不进入守卫；此时仍可能出现“正文没点名、模型选了已知项目”的错挂。这是原修复的已知边界，不是本次回归。要补需先定策略（例如新会话也要求正文点名，或所有未点名候选一律 proposal），会改变误报率，留待单独决策。

### R2 — P3

`knownEntityAliases` 的 DB 查询或 JSON 解析失败时静默返回 `[]`，别名守卫被关闭而没有任何告警；精确名守卫仍在。属于可观察性缺口，不是数据破坏。

### R3 — P3

守卫用 `textFolded.includes(spelling)` 做正文匹配，短实体名可能命中更长单词的子串（如 `asset` 命中 `assets`）。这是保守方向（放行而不是错挂），且是既有行为。

## 4. 验证

- `npm test`：**329/329 全过**（21.9s）
- autoextract 单测：54/54
- `node --check`、`git diff --check`：通过
- `npm pack --dry-run`：57 files，`scripts/` 在包内
- 图：`08f1902`，`head_matches_build=true`
- 工作区干净；DB 未写；历史错挂事实未动
- `detect_changes` 的 2 个 test gap：`allow` 是内部 helper（经 3 条守卫用例到达）；`MemoryStore` 是类级解析告警，`absorbEntity` 有直接用例 `tests/store.test.js:346`

## 5. 未覆盖

- 宿主运行态未重启验证；当前进程仍加载 `8b71461`，以上提交需重启 DSH 后生效。
- 端到端“真实模型抽取 → 写库”未跑；本次用单元 + 全量套件 + 静态图验证。
