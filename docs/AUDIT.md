# 代码审计：实体守卫与 0.10.2 文案（584b040..f615c32）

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

## 6. 0.10.2 文案与目录预算审计（2026-11-21）

- 范围：`1ed4da2`（0.10.2 文案改动）之后的改动面 + 直接调用链；审计修复提交 `f615c32`。
- 结论：**0 P0 / 0 P1 / 2 P2（均已修复）**。

### A3 — P2（已修复，`f615c32`）

**现象**：`directoryBudget` 调到最小 100 token 且隐藏主体里有 5 个较长的高信号名字时，footer 把正文挤到 200 字符上限，`clampCodepoints` 从尾部截断，**0.10.2 新加的 `DIRECTORY_TAIL` 搜索提示整段消失**。probe 结果：`len=200`、`truncated=true`、`tail=false`。

**根因**：`directoryFooter` 固定 `maxChars=220`，不知道当前剩余预算；`buildDirectory` 先填行再填 footer，最后才统一 `clampCodepoints`，被截断的总是尾部。

**修法**：
- `directoryFooter(hidden, footerNames, hiddenCount, maxChars=220)` 新增预算参数；放不下时逐个减名，仍放不下则整段丢弃 footer。
- `buildDirectory` 在行循环后计算 `footerCap = Math.max(0, budget - used - 1)`，footer 超限时按剩余预算重渲染，优先保 `DIRECTORY_TAIL`。
- 回归：`tight budget keeps the directory tail when the footer is long`。

### A4 — P2（已修复，`f615c32`）

**现象**：`injectDirectory=false` 且 `injectReminder=true` 时，每轮提醒仍说“目录已在动态上下文中，只有索引、不含具体值”，与实际不符；0.10.2 把提示写硬后，这句话从“泛泛而谈”变成明确的错误陈述。

**修法**：新增 `REMINDER_NO_DIRECTORY`；`reminderText({ empty=false, dreams=0, directory=true })` 在 `directory === false` 时改说“目录已关闭，涉及此前会话的事实先 memory_search”；`index.js` 传入 `cfg.injectDirectory !== false`。回归：`directory-off reminder does not claim a directory exists`。

### 剩余风险

- **R4 — 工具限制，非代码缺陷**：`detect_changes` 报 4 个 test gap（`installAgentHooks`、`directoryFooter`、`buildDirectory`、`reminderText`），均为“仅通过 caller 到达”。其中 3 个有直接/显式用例；`installAgentHooks` 仍只经 `apply` 集成路径到达。`tests_for reminderText` 返回 0 是 JS callback 解析限制，不代表无测试。
- 超长实体名 probe：250 字符主体名 + 100 token 预算，结果 197 字符、`tail=true`、`truncated=false`；超长行被 footer 预算循环 pop 掉，无需额外修。

### 验证

- `npm test`：**332/332 全过**（21.9s）
- 目录相关目标测试：45/45
- `node --check`、`git diff --check`、`npm pack --dry-run`（57 files / 1.6MB）通过
- 图：`f615c32`，258 nodes / 5964 edges，`head_matches_build=true`
- `detect_changes`（base `1ed4da2`）：risk 0.49，4 个 caller-only test gap（见 R4）
- 工作区干净；DB 未写；无 schema/存量数据改动

### 未覆盖

- 宿主运行态未重启验证；当前进程仍加载 `8b71461`，`1ed4da2` + `f615c32` 需重启 DSH 后生效。
- 未跑真实模型抽取的端到端验证；本次为代码、单测、全量套件、静态图与预算 probe。
