# dsh-fact-memory 改进计划

- 日期：2026-12-23
- 评估基线：dsh-fact-memory 0.13.8；本地库 C:/Users/Doctor/.dsh/fact-memory/memory.db
- 状态说明：[x] 已完成；[ ] 待办。优先级 P0 先止血，P1 提质量，P2 做扩展与观测。
- 用法：每次只领一项，先写失败测试/验收脚本，再改代码；涉及存量数据清理必须先 dry-run、出报告、备份库，经发哥确认后再执行。

## 0. 现状基线（2026-12-23 只读快照）

| 指标 | 实测 |
|---|---|
| 事实总量 / 活跃 | 5582 / 5175（superseded 336、expired 70、forgotten 1） |
| 证据来源 | assistant_asserted 4501（活跃 4185，占活跃 80.9%）；user_stated 367（活跃 333，6.4%）；confirmed_user 714（活跃 657） |
| 来源角色 | assistant 引文 4871 条 vs user 1069 条 |
| 多值活跃槽位 | 357 个 (实体, 谓词) 槽位有 ≥2 条 active，共 1109 条活跃事实（21.4%） |
| cardinality | unknown 4682（83.9%）、single 873、multi 27；conflict 行 0 |
| 时态字段 | valid_from 仅 7 条、valid_to 366 条 |
| 谓词碎片 | 3096 个不同谓词，其中 2629 个只用过一次 |
| 主体偏斜 | 808 个实体；top20 实体占 48.8% 事实；368 个实体只有 1 条事实；注入目录另有 705 个主体未列出 |
| 库体积 | 68 MB；fact_vectors 44 MB（65%）；事实表 3 MB |
| 向量 | 5158 条、1024 维、Float64；本机整表扫描约 89 ms/次；17 条 active 缺向量 |
| 梦层 | 102 篇 active；命中 308 次、读取 113 次 |
| 去重 | 判过 627 对；148 对判 same（131 次 merge 已采纳）、449 对 distinct、26 对 unsure failed |
| 提案 | 1108 条全部已处理：927 采纳 / 166 拒绝 / 15 stale；其中 739 条 low_confidence 被采纳，729 条变成 confirmed_user |
| 抽取运行 | 保留最近 200 条：ok 110、error 37、skipped 53；error 占发起尝试 37/147 = 25.2%；37 条 error 均被后续 ok 覆盖（保留窗口内） |
| 抽取错误构成 | 端点 502/503 / connect-timeout 12；60s timeout 9；max-tokens 8；write_failed CHECK 约束 6；aborted 2 |
| 待处理 | pending_items 仅 4 条 waiting；rerank calibrations 表为 0（每次查询均未校准） |

现场检索反例（评估时实测，用于回归对照）：

- 问「dsh-fact-memory 当前版本号是多少」→ 返回 0.13.7×2、0.13.6×3、0.13.5；现场实际已是 0.13.8。
- 问「Basalt-Ada 当前运行状态和部署状态」→ 前 6 条全是「部署状态」，且含互相矛盾快照（已完成 / 未更改部署 / 未下载），10 条「运行状态」未进前列。
- 问「dsh-fact-memory 最近一次测试结果」→ 508/508、499、17项中过9项、8/8、454、407 六代成绩并列 active。
- 问「以太网 静态IP备份路径」→ 仅第 1 条精准，后 3 条是无关服务的备份路径。

## 1. 本轮已完成（2026-12-23）

- [x] **移除「让模型先思考」独立开关**：删除 client.js 的 extractThinking 字段/词条/默认值，index.js 配置 schema 与状态字段同步删除；思考统一由「思考档位」select 控制。
- [x] **新增备用抽取模型的思考档位**：配置键 extractFallbackReasoningEffort；client.js 为备用宿主模型加载各自目录 effort 列表，自定义备用显示完整档位阶梯，fallbackSource=none 时置灰；index.js 按 provider.fallback 选择主/备档位并计算 6144/2048 输出预算。
- [x] **更新测试**：移除旧开关断言，新增备用档位生效与预算回归测试；README 双语配置表与 CHANGELOG 同步。
- [x] **本计划文档**：docs/2026-12-23-fact-memory-improvement-plan.md。

## 2. P0 — 数据治理与正确性（先做）

### [x] P0-1 抽取结果按寿命分流：durable_fact / state / event

**证据**：抽取 schema 只有扁平 facts[]；助手回答按设计进入抽取，但过程叙事与状态快照也被写成长期事实。活跃事实中按谓词粗筛有 1632/5175（31.5%）是状态/结果类（运行状态 124、测试结果 129、修改内容 147、验证结果 123、采用状态 105 等）；assistant_asserted 占活跃 80.9%。

**方案**：
- 抽取输出加 kind: "durable_fact" | "state" | "event"，提示词按命题寿命分类：稳定配置/决策/约定 → durable_fact；状态/版本/测试/占用/耗时 → state；修改过程/失败尝试/采用过程 → event。
- 落库分流（applyCandidates 与 store 层）：durable_fact 正常写 facts；state 自动写但强制单值槽（见 P0-2）；event 只进 fact_events / timeline / dream 或提案，不写 active facts。
- 不禁止助手回答进入抽取（用户以提问为主，助手汇报是主要信息源）；只改最终归宿。
- 抽取输入目前只有问/答文本、没有工具输出原文：不要仅凭助手引文升级为 tool_observed；若要 [实测] 证据，需另加工具输出通道/引用。

**涉及文件**：src/autoextract.js、index.js（applyCandidates）、src/store.js、src/schema.js、tests/autoextract.test.js
**验收**：同一轮含「测试通过 508 项」→ 不再生成新的 active「测试结果」堆叠；durable_fact 仍正常入库；event 可在 timeline/dream 查到；回归测试通过；dry-run 抽样报告无高价值配置丢失。

**完成证据（2026-12-23）**：src/autoextract.js 抽取提示词/schema 增加 kind（durable_fact/state/event），state 强制 cardinality=single；index.js 的 applyCandidates 将 event 直接写入 fact_events（敏感值仍走 facts 隐私通道），state 走单值槽自动 supersede。新增纯函数测试与端到端测试（durable 入库、state 二次抽取替换旧值并保留 superseded 历史、event 只进事件表）；node --test tests/autoextract.test.js 82 pass / 0 fail。存量库行为由 P0-2 迁移脚本处理。

### [x] P0-2 状态类事实单值化 + 自动 supersede（代码、迁移脚本与生产存量清理已完成）

**证据**：357 个槽位多 active（1109 条）；dsh-fact-memory「版本号」12 条、「测试结果」11 条；Basalt-Ada「运行状态」10 条；store.js:565–690 仅 single 槽走 supersede；audit 明确不做过期猜测。

**方案**：
- 定义最小状态谓词族（运行状态/部署状态/采用状态/提交状态/测试结果/验证结果/校验结果/版本号/显存占用/耗时等）或从 kind=state 驱动：自动抽取强制 cardinality=single。
- 写入规则：同槽新值证据等级不弱于旧值时，旧行置 superseded（写 superseded_by、valid_to），历史可在 include_history 查询；不要物理删除。
- 可选 TTL/复验：state 类可加 revalidate_after 或提示「需复验」，尤其运行状态/显存占用。
- 存量迁移脚本（先 dry-run）：对 357 个多值槽每槽保留最新/最高证据的一条 active，其余标记 superseded；输出变更清单与影响行数；确认后备份再执行。

**涉及文件**：src/store.js、src/autoextract.js、index.js、src/consolidate.js、新增 scripts/ dry-run 脚本、tests/
**验收**：状态类槽位多 active 数降为 0（或白名单多值例外有说明）；「当前版本号」类检索返回最新值、旧版本仍可查历史；清理前后库备份可恢复；单测覆盖 single/supersede/历史读取。

**完成证据（2026-12-23，代码阶段）**：新增 `src/state.js` 最小状态谓词族与「证据优先、同级取最新」的 keeper 选择（第二轮审计已修正原先 newest-first 导致较新猜测压过较旧用户陈述的问题）；`src/store.js` 的 `writeFact` 对状态谓词或 kind=state 强制单值槽，写入前把存量 unknown/multi active 状态行折叠为一条当前 single 行（其余置 superseded、superseded_by、valid_to，保留历史）；`index.js` 把抽取 kind 传给 store。新增 `scripts/migrate-state-slots.mjs`（默认只读 dry-run，`--apply` 先 VACUUM INTO 备份再事务迁移，含报告 JSON/MD；布尔参数 --apply 已修复）。dry-run 报告：`docs/reports/2026-12-23-state-slots-dryrun.{json,md}`，当前 live 库 153 个多值状态槽、353 条旧行待归档（如 dsh-fact-memory 版本号保留最新快照 npm 0.13.7，归档 0.13.6 及更早；非状态 durable 事实不动）。临时库已验证 dry-run 字节不变、apply 后旧行 superseded、新 keeper single、备份可读回迁移前 2 条 active。单测 `tests/state.test.js` 与 store 回归全绿。**生产库已执行 --apply（2026-12-23，发哥确认）：** 备份 `C:/Users/Doctor/.dsh/fact-memory/backups/memory.state-cleanup.2026-12-23T093753986Z.sqlite3`，153 个槽位共 354 条旧 active 行置为 superseded，active 事实 5254→4900；执行后再次 dry-run 显示 multiStateSlots 0、rowsToSupersede 0。报告 `docs/reports/2026-12-23-state-slots-apply.{json,md}`。

### [x] P0-3 证据来源（origin）与采纳状态（approval）拆开（代码、测试与生产存量回填已完成）

**证据**：proposals.js:360 采纳后统一写 confirmed_user、confidence=1、evidence_kind=null，检索渲染 retrieve.js:282–291 显示 [用户]；739 条低置信提案被采纳，729 条变 confirmed_user；有的原置信度 0.6–0.8、原因为「模型推断，待用户确认」。例：「cordis.patch.yml 生效方式: 热生效，无需重启 DSH」原为 0.9 模型推断，现显示 [用户]。当前 active confirmed_user 657 条。

**方案**：
- 采纳提案时保留原始 evidence_kind（assistant_asserted / user_stated / tool_observed）与原始置信度；新增独立 approval 字段或提案关联，区分「用户点过采纳」与「用户亲口陈述/确认内容」。
- 渲染标签：[用户陈述] / [工具实测] / [助手推断] / [推断·已采纳]；目录 trusted 统计只认真实 user_stated/confirmed。
- 从 proposals.evidence_refs / fact_sources 回填被洗过的 657 条 confirmed_user 的真实 origin（脚本幂等、dry-run）。

**涉及文件**：src/proposals.js、src/store.js、src/retrieve.js、src/evidence.js、src/schema.js（迁移）、client.js（展示）、测试
**验收**：采纳一条模型推断提案后，检索仍显示「推断·已采纳」而非用户；原用户陈述不受影响；回填脚本可重复运行且幂等；测试覆盖。

**完成证据（2026-12-23，代码阶段）**：schema v17 为 facts 增加 `approval`（'' / proposal_accepted）；`applyProposal` 按提案证据保留 origin（旧 model_inference/low_confidence 视为 assistant_asserted，新增 originKind 可保留 user_stated/tool_observed），保留原置信度，并写 approval=proposal_accepted；手动编辑写 user_stated。`retrieve.js` 标签改为 [用户陈述]/[工具实测]/[助手推断]/[推断·已采纳]（英文同步），目录 trusted 只计真实 user_stated 或未采纳的历史显式用户行；`client.js` 同步词条并展示「提案已采纳」。新增 `scripts/backfill-proposal-origin.mjs`（默认只读 dry-run；--apply 先 VACUUM INTO 备份再事务回填、校验字节不变与 integrity_check）。live 只读 dry-run：确认扫描 718 条（active 660 / expired 33 / superseded 25），全部有已采纳提案链接，回填后 715 条 assistant_asserted + observed、3 条 user_stated + explicit_user，661 条置信度恢复为提案原值；报告 `docs/reports/2026-12-23-proposal-origin-dryrun.{json,md}`。临时库集成测试验证 dry-run 不改字节、--apply 保留备份与来源/置信度、重跑幂等；全量测试 518 pass / 0 fail。**生产库已执行 --apply（2026-12-23，发哥确认）：** 备份 `C:/Users/Doctor/.dsh/fact-memory/backups/memory.proposal-origin.2026-12-23T093846431Z.sqlite3`，回填 719 行（716 observed / 3 explicit_user；705 low_confidence + 14 low_confidence+merge）。生产库当时仍是 schema v16，脚本在备份后按迁移 16 的同一 DDL 补 `approval` 列、但不提升 user_version，因此运行中的旧插件进程继续按 v16 工作（新插件启动时迁移会幂等跳过）。重跑 dry-run 为 toBackfill 0；报告 `docs/reports/2026-12-23-proposal-origin-apply.{json,md}`。

### [x] P0-4 修复 evidence_level CHECK 约束写入失败

**证据**：extract_runs 6 次 write_failed: CHECK constraint failed: evidence_level IN ('explicit_user','confirmed_user','observed','unverified')，最近一次 2026-12-23T07:00Z；src/autoextract.js:349 低置信分支返回 evidenceLevel: "inferred"，但 facts 表约束没有 inferred。这是确定性代码 bug，不是模型抖动。

**方案**：低置信候选一律走 proposal（不进入写 facts 路径）或映射为允许的 unverified；在 gradePass / writeFactRecord 写库前做枚举白名单校验并抛出带字段名的明确错误；补单测覆盖低置信候选。

**涉及文件**：src/autoextract.js、index.js（writeFactRecord）、src/evidence.js、tests/autoextract.test.js
**验收**：新增低置信候选测试不写库、走提案；重跑抽取不再出现该 CHECK 错误；extract_runs 无该类记录。

**完成证据（2026-12-23，代码阶段）**：src/autoextract.js 低置信分支改为 evidenceLevel: "unverified"（仍 pendingOnly，只走提案）；src/evidence.js 导出 STORED_EVIDENCE_LEVELS 白名单；index.js writeFactRecord 写库前校验 evidenceLevel，非法时抛出 `invalid evidenceLevel "x": expected explicit_user | confirmed_user | observed | unverified`（不再落到 SQLite CHECK），applyCandidates 对遗留的 evidenceLevel==="inferred" 也一律走提案。tests/autoextract.test.js 旧断言 inferred→unverified，新增纯函数断言与端到端测试（低置信候选不写 facts、生成 1 条 pending 提案）；全量 519 pass / 0 fail。存量 6 条历史 error run 保留在 extract_runs 供核对，新的抽取不再产生该错误。

### [x] P0-5 抽取失败的分类重试与可诊断性

**证据**：最近 200 次运行中 error 37 次（占发起尝试 25.2%）：
- 端点 502/503/connect-timeout 12（基础设施抖动，可重试，注意退避/熔断）
- 60s timeout / aborted 11（抽取太慢：曾经 thinking high / 12k 字符块 / 本地模型）
- max-tokens 8（输出预算被思考或长输出吃光）
- write_failed CHECK 6（确定性 bug，见 P0-4，不应重试）
- 37/37 后续被 ok 覆盖；pending 仅 4 waiting；错误记录 model 字段全为空，排障无法区分通道。

**方案**：
- 确定性错误（CHECK / schema / 校验失败）不参与 3 次模型重试，直接进 pending 或丢弃并计数。
- 网络错误与超时区分：缩短首次超时/按错误类型退避；熔断后等待恢复探针，避免 60s×3 重试风暴。
- 抽取默认关闭思考（本轮已统一为档位控制）；实测确认自定义端点 reasoning_effort 未发送、耗时下降。
- 错误 run 也记录 model / provider / attempt（现在为空）。
- 清理 4 条 waiting pending：人工重试成功或标注原因；核对最新 extract_runs 的 CHECK 错误是否归零。

**涉及文件**：index.js（runExtraction 重试账本、logRun）、src/store.js（recordExtractRun）、tests/
**验收**：错误 run 带 model；确定性错误不再重试；默认配置下抽取耗时/p95 记录改善；pending waiting 为 0 或每条有原因；保留窗口内 error 率、错误分类报告可复现。

**完成证据（2026-12-23，代码阶段）**：src/autoextract.js 新增 classifyExtractFailure（deterministic / timeout / network / model）与 EXTRACT_FAILURE；index.js 对写库前的确定性错误（CHECK / constraint / 非法 evidence_level）直接 park 到 pending，不再消耗模型重试；其他错误仍按 1/5/30 分钟退避，写库失败也纳入同一 attempt 预算（此前可无限每 60s 重试），达到上限后 park；所有 error/invalid run 记录 provider、model、attempt、error_code（schema v18 为 extract_runs 增加 provider/attempt/error_code 列），模型调用异常的结果也带 provider/model。抽取的思考仍统一由 reasoning-effort 档位控制。生产库只读核对：pending waiting 现为 0（历史 4 条已全部 resolved），无需清理；extract_runs 中 6 条历史 CHECK 错误保留作证据，部署本版本后不再产生。测试：分类单测 + 确定性写失败 park 的端到端测试；全量 521 pass / 0 fail。网络抖动已有 acp-proxy 熔断，未在本插件重复实现。

## 3. P1 — 检索质量与结构

### [x] P1-1 重排校准与相关性阈值（含固定评测集）

**证据**：calibrations 表 0 行 → 每次 rerank_uncalibrated，只排序不按阈值截断；实测「以太网 静态IP备份路径」仅 1 条精准，后面 3 条无关；「RTX 4060 Ti 显存容量」1 条精准后 5 条弱相关。无 recall@k / current-value 正确率的固定评测。

**方案**：
- 建 50–100 条真实查询黄金集（含当前版本/当前状态/回退历史/偏好/否定/中英混合），标注 expected fact ids 与「当前值正确答案」。
- 脚本跑 memory_search 路径统计 recall@5、precision@5、MRR、current-value 正确率、channels/degraded 占比、延迟。
- 收集 (query, candidate, relevant) 标注对，调用 calibrate/saveCalibration 得到阈值；阈值运行时用于截断 top-k。
- 每次改动（P0-1/2、目录、阈值）前后各跑一次，报告写入 docs/reports/。

**涉及文件**：新增 scripts/eval-retrieval.mjs、docs/reports/、src/retrieve.js（若需阈值截断增强）
**验收**：calibrations >= 1；黄金集指标有基线数字；校准阈值生效且不误删 ≥95% precision 目标内的高相关结果；报告可一键复跑。

**进展（2026-12-23）**：黄金集（52 条，state/durable/user/否定/中英）与 `scripts/eval-retrieval.mjs`（`npm run eval:retrieval`）已完成，报告 `docs/reports/2026-12-23-retrieval-eval.{json,md}`。

- 词面基线（无 embedding/rerank provider）：hit@5 0.826、recall@5 0.786、precision@5 0.296、MRR 0.783、当前值正确率 0.579、否定查询 1.0、平均延迟 8.5ms。
- 接入真实提供方（SiliconFlow bge-m3 + bge-reranker-v2-m3，密钥由发哥提供）：hit@5 0.957、recall@5 0.901、precision@5 0.339、MRR 0.928、当前值正确率 0.684、否定查询 1.0、平均延迟 696ms。语义通道把 MRR 从 0.783 提到 0.928。
- 按语言：中文 36 条 hit 0.972 / MRR 0.944，英文 10 条 hit 0.300 / MRR 0.200（词面）；语义通道下英文查询也进入前列，跨语言差距基本由向量通道补齐。
- **校准未通过（负结果）**：用重排器对整个候选池（52 查询 × 20 候选 = 1040 对，87 条相关）打分后，`calibrate()` 的 95% precision / 80% recall 门槛没有可行阈值——P≥0.95 时最高 recall 只有 0.46（阈值 0.9991，仅接受 42/1040），P≥0.90 时 recall 0.78（阈值 0.9977）。相关对的分数下探到 0.571（p10 0.990），不相关对的上尾到 0.999，分布重叠。因此**没有写入校准记录**，运行时继续保持"只排序不过滤"（`rerank_uncalibrated`）——按 0.999 阈值过滤会让一半以上的正确结果消失，比不校准更差。若要让阈值可用，需要先扩黄金集/改标注口径（当前只把期望谓词算相关，同实体的近似谓词一律算不相关，偏保守），或调整产品门槛，再由发哥决定。
- `search()` 的 `rerank` 结果新增 `scores`（全部候选分数，不进工具响应），供离线评测/校准复用，避免二次调用重排接口。
- **决定（2026-12-23，发哥）**：校准只对历史数据有意义，不再追；只要后续新数据按正确口径写入即可。因此运行时保持「只排序不过滤」（`rerank_uncalibrated`），本项以黄金集 + 基线指标 + 负结果归档收尾，不写 calibrations 记录。

### [x] P1-2 目录注入排序（不新增「核心记忆」层）

**说明**：发哥指出「核心记忆/用户档案」已由 dsh-soul 覆盖——确认：dsh-soul 是用户手写的 persona 卡片（dsh-soul:persona 每轮注入 system prompt，模型只读，只有 persona_read，无写入路由）。因此**不在 fact-memory 里重复造核心记忆层**；fact-memory 只负责世界事实。

**证据**：目录按实体事实条数排序（retrieve.js:449–452）；top20 实体占 48.8%，368 个单条实体永远进不了前 24；注入目录另有 705 个主体未列出；高频工作项目占满预算（目录预算 3000 字/每实体 6 谓词）。

**方案**：
- 目录条目按 user_stated / confirmed_user 优先、最近更新/活跃度、与当前工作区或会话主体相关性排序；同等条件再按条数。
- 限制单个实体的展示条数，避免单个巨星实体占比过高；必要时轮换长尾。
- 类别预算：把目录分为「用户陈述/偏好」「项目高频」「最近更新」三类小配额，仍不存值。
- 不改 dsh-soul 的任何代码/配置；不新增 pinned facts 注入层。

**涉及文件**：src/retrieve.js（directoryEntries/buildDirectory）、src/inject.js、client.js（若展示）、测试
**验收**：黄金集下用户陈述/偏好类在目录预算内可见；单实体的条目占比设上限；目录快照测试覆盖排序与截断。

**进展（2026-12-23）**：`directoryEntries` 现在把主体分成三类并按配额轮转：
- **用户陈述类**：有任何 `user_stated`（或迁移前无 kind 的 explicit/confirmed 用户行）的主体，占 40% 配额。
- **最近活跃类**：7 天内更新过的主体，占 30% 配额。
- **项目高频类**：其余按条数，占剩余配额；三类不足时把配额让给其它类。
排序键：先 trusted 条数、再最近更新时间、再事实条数、最后名称；展示顺序按「用户 → 高频 → 最近」轮转，避免某一类独占前几行。目录预算与 `maxPredicates`（每主体最多 6 个谓词、一行一个主体）仍是单主体占比的上限。
同时把当前会话 id 从 `ctx.systemPrompt.context` 的 assembly 传进 `buildDirectory`，本会话写入的 `session:<id>` 事实终于能出现在目录里（此前只显示 global）。
**不做轮换长尾**：目录在每轮组装时重算，若按轮换改顺序会每轮击穿 prompt cache；已在尾部 footer 列出隐藏主体的高信号名称（优先：冲突/可信主体），配合 `memory_search` 足够发现长尾。
测试：`tests/directory.test.js` 新增「用户陈述/高频/最近各占一席、两席时用户陈述与最近活跃优先、单主体谓词不超上限、用户陈述主体在 800 预算内可见」与会话内事实可见性两例，共 9 条全过；全量 523 条通过。

### [x] P1-3 实体别名与谓词归一（模型提议、人工采纳）

**证据**：谓词 3096 个、2629 个仅一次；实体存在版本/大小写/粒度变体：A+L03 vs A+L03 v5/v6/v7/v9、pt02 vs PT03-06、COS 附件插件 vs Confluence 6.8.5 COS 附件插件；去重已判 627 对、148 same、131 采纳、26 failed。

**方案**：
- 基于 embedding/规则生成实体别名候选（如 PT02↔pt02、版本前缀同族），走现有 proposals（alias/merge）人工采纳，不自动改库。
- 状态/结果类谓词建立同义映射建议（如 测试结果/校验结果/验证结果 按语境不强行合并，仅提示）；一次性描述性谓词不强归一。
- 对 26 对 unsure failed 去重记录安排重试或人工标注；为失败设置上限/告警。

**涉及文件**：src/dedup.js、src/consolidate.js、src/proposals.js、src/audit.js、脚本与测试
**验收**：top 高频变体清单产出提案；采纳后旧名可检索到新实体；不产生未经确认的自动 merge；failed 去重要么重试成功要么可解释关闭。

**进展（2026-12-23）**：
- **实体变体**：live 库只有一例版本族：A+L03 / A+L03 v5 / v6 / v7 / v9（另有「A+L03 v5与A+L03 v6」比较实体）；大小写重复为 0（`norm_name` 写入时已合并）。版本后缀很可能是刻意区分，没有强行提案合并。现有 `audit` 的 entity_fragment（最短 6 字、覆盖 60%）继续自动产出 alias 提案，人工在面板采纳。
- **谓词同义**：`npm run report:audit` 产出 `docs/reports/2026-12-23-predicate-audit.{json,md}`：3055 个谓词、2621 个只用一次、134 组近同义提示、15 个超级实体。只提示、不自动归一。
- **失败去重**：新增 `scripts/dedup-ledger.mjs`（默认只读报告；`--rearm` 列出可重试；`--rearm --apply` 先备份再把卡死对的 attempts 归零）。live 台账 180 行：failed 26（19 对卡在 3 次上限、11 对一侧已不活跃、0 对向量代际不符），其中 15 对两侧仍活跃，已 rearm（备份 `memory.dedup-rearm.2026-12-23T100636889Z.sqlite3`，integrity ok），下一轮自动 consolidate（默认 6 小时）会重试：成功则出提案，再失败则回到 3 次上限。报告 `docs/reports/2026-12-23-dedup-ledger-rearm.{json,md}`。

## 4. P2 — 性能、规模与观测

### [x] P2-1 向量存储格式与扩展性

**证据**：fact_vectors 44 MB 占库 65%；semantic.js:115–122 用 Float64Array 存 1024 维，理论 Float32 可约减半；vectorChannel 全表读出后 JS 暴力余弦，实测 5158 条约 89 ms/查询；17 条 active 缺向量（FTS 缺失均为非活跃状态，属设计内）。

**方案**：
- 新 fingerprint 改用 Float32 存储并迁移（旧代际可删/可并存），或在读出时转换；确认对检索排序影响可忽略。
- 索引补漏定时器覆盖 17 条 active；查询路径保持单次扫描 <100 ms 直到 2 万条；超过阈值再评估 ANN/预加载分块。
- 记录向量扫描耗时与数量到 metrics。

**涉及文件**：src/semantic.js、src/store.js、index.js（索引任务）、测试
**验收**：库体积显著下降（≥40% 向量区）；黄金集 recall 不降；缺向量 active = 0；基准数据入报告。

**进展（2026-12-23）**：
- 向量编码由 Float64 改为 Float32（`vectorToBlob`/`blobToVector`），schema v19 的迁移在同一事务里把存量向量转换完并升版本；提交后再 VACUUM 一次，把释放的页真正还给磁盘。指纹不变（它哈希的是提供方配置，不是存储宽度），所以旧向量无需重建。
- 在 live 库副本上验证：4887 条向量从 40,034,304 字节降到 20,017,152 字节（**-50.0%**），数据库文件 64,856,064 → 44,838,912 字节（-30.9%）；抽样 40 条与原 Float64 向量做余弦，最差 0.99999997（排序不受影响）。全量 523 条测试通过。
- 缺向量补漏：live 库有 16 条 active 事实没有向量，全部是 `privacy_class='sensitive'`（4 条 model_use_allowed=0、12 条 =1），而 `indexVectors` 按 `visibleSql` 默认不索引敏感行——这是设计，不是漏扫；对可见事实，10 分钟一次的补扫已覆盖。在副本上用真实 embedding 跑 `indexVectors`：reused 4887、indexed 0，符合预期。
- 未做：`paths` 里的向量扫描耗时计数器。检索的整体延迟已在 P1-1 评测报告里按查询记录（语义通道平均 696ms），再加一个字段会改工具响应契约，收益不足。超过 2 万条再评估 ANN 的阈值保持不变。

### [x] P2-2 记忆使用与质量观测

**证据**：dream 命中 308/读取 113 有热度；facts 侧无命中/采用/纠错统计；metrics.js 存在但没有固定人工评测口径。

**方案**：
- 记录 memory_search 的查询数、命中数、rerank/vector/降级占比、返回 fact id（本地聚合/采样即可，注意隐私）；记录事实被检索命中次数与最后命中时间。
- 每周质量报表：active 总量、多值槽位、来源分布、未校准状态、pending/失败去重、抽取错误分类与恢复率、黄金集得分。
- 定义清理节奏：状态槽位每周扫描；低置信采纳比例异常告警。

**涉及文件**：src/metrics.js、index.js、src/retrieve.js、docs/reports/
**验收**：一条命令生成周报（PASS/FAIL + 差值）；指标口径写死在报告；连续两周可比较。

**进展（2026-12-23）**：新增 `scripts/weekly-report.mjs`（`node scripts/weekly-report.mjs`，只读）：
- 一条命令汇总 active/superseded 总量、来源分布、低置信与已采纳推断数、多值槽位、状态槽位多值、抽取 7 天错误率与恢复数、去重卡死、待裁决提案、校准数、向量代际、黄金集 hit@5/MRR（读最近一次评测报告）、库大小；
- 每个指标都有 PASS/FAIL 门槛与口径文字，JSON 里另有 `definitions`；有上一期 `*-weekly-report.json` 时自动给出差值，连续两周可以直接比较；
- 首期报告 `docs/reports/2026-12-23-weekly-report.{json,md}`：总体 FAIL。原因是 `stateMultiValueSlots=4` 与 `calibrations=0`。前者是仍在运行的旧版插件进程在这几周写入的多值状态槽（新代码重启后会单值化，并会被周报继续追踪）；后者是 P1-1 的负结果（没有可行阈值，详见该节）。其余：多值槽位 204、抽取错误 32/7 天且全部有后续成功、去重卡死 4（均为一侧已不活跃的惰性行）、黄金集 0.957/0.928 均 PASS。
- **已完成（2026-12-23）**：每次 `memory_search` 的运行时计数与事实命中次数/最后命中时间。隐私口径定为只存聚合：`search_stats` 按（UTC 日期，计数器）记录调用数、返回条数、零结果、降级、向量/重排是否使用、总延迟；`fact_hits` 每条事实一行（命中次数、最后命中时间）。不存查询原文、事实值或会话 id，且两张表随库一起清空（schema v20）。工具路径埋点失败不影响检索本身；周报新增「检索使用（7 天）」一节与零结果率/降级率/平均延迟指标。

### [x] P2-3 梦层 / 提案 / 去重队列的常态运营

**证据**：梦 102 篇活跃、命中 308、读取 113，确实在用；1108 提案全部处理完但 739 低置信采纳（见 P0-3）；26 对去重 failed；4 条 pending waiting。

**方案**：
- 梦层继续承接叙事/过程/试错（与 P0-1 的 event 分流一致），只做「按主题找回做法」，不写事实。
- 低置信提案不要批量无差别采纳；面板可增加按来源/置信度筛选（可选），默认保留人工逐条判断；P0-3 落地后采纳不再污染来源。
- 去重 failed 与 pending 列入周度清账。

**验收**：周报列出三项队列数量与处理结果；无长期悬挂待办；梦层与事实库边界不混。

**进展（2026-12-23）**：周报新增「三项队列」表（抽取待办 / 提案待裁决 / 去重卡死，各带处理建议），并写明梦层（dreams）与事实库（facts）分表、互不写入。本周数字：pending 0、提案待裁决 0、去重卡死 4（全部一侧已不活跃，不会再成为候选；可重试的 15 对已在 P1-3 rearm）。梦层 102 篇活跃、命中 308、读取 113，继续只承接叙事与试错。低置信提案的批量采纳没有新增自动化：面板仍逐条人工判断，P0-3 之后采纳不再污染来源。面板已可按来源（提案 kind，带条数）与置信度分档（≥80% / 60–80% / <60% / 无）筛选待审提案，并可一键清除；筛选只是视图状态，不改变待裁决数量，也不批量采纳。

## 5. 明确不做 / 暂缓

- **不禁止助手回答进入抽取**——已确认这是设计前提（用户主要在提问），改为按命题寿命分流。
- **不在 fact-memory 新增核心记忆/用户档案注入层**——与 dsh-soul 重叠；目录只优化排序。
- **不自动合并实体/谓词**——只生成提案，人工采纳。
- **暂不引入图数据库/ANN**——当前 5582 条规模 SQLite + 现有混合检索够用；先清质量债再谈规模。
- **不物理删除历史**——状态快照走 superseded / valid_to，保留可审计历史。

## 6. 更新与维护

- 本计划每次完成一项即在标题勾选 [x] 并追加一行「完成证据」（测试/命令/报告路径）；不要只改状态不写证据。
- 每次涉及 schema 或 config key 的改动，同步更新 README.md、README.zh-CN.md、CHANGELOG.md 与 docs 测试。

## 7. 代码审计与查漏补缺（2026-12-23 归档）

对 P0–P2 全部改动做了一轮审计（迁移阶梯、遗留标识、调试残留、删除路径、新代码边界），结论与修复：

- **修复 `searchUsage` 入参无防护**：`days`/`at`/`hitLimit` 传入非数字或坏日期时 `Math.max(1, NaN)` 与 `Date.parse` 会抛错，观测读不该让面板失败；现在回退到 7 天 / 当前时间 / 10 条。
- **修复忘记事实后命中计数残留**：`fact_hits` 记录某条事实被检索命中多少次，`forget()` 只改状态和墓碑，计数会随内容一起留在库里；现在 `forget()` 在同一事务内删除该事实的使用行（只删计数，不动 `search_stats` 的匿名聚合）。
- **修复提案筛选栏的边界**：选中的来源在最后一张卡被采纳后会从下拉里消失（select 显示一个不存在的值），现在保留为 0 条选项；翻译缺失时不再渲染 `undefined`；筛选栏加稳定 key。手动点击工具栏「刷新」时重置筛选，避免看不到新提案（后台自动刷新保留已选筛选；第二轮审计已补上并加回归测试，原先只在清空记忆后重置）。
- **核对无问题**：迁移阶梯 1..19 连续，每一步把 `user_version` 与 `store_meta.schema_version` 升到自己的目标（源码里 14/13 的书写顺序与编号无关）；全仓无 `extractThinking`、`evidenceLevel: "inferred"` 残留；分支 diff 无调试输出；`DROP` 只用于 `wipe()` 和 schema 辅助，`forget()` 是状态更新 + 墓碑而不是物理删除；状态槽位折叠只在 `kind="state"` 或状态谓词族触发，旧历史保留为 superseded。
- **临时目录**：`.gitignore` 的 `.tmp-report*/` 泛化为 `.tmp-*/`，现有 `.tmp-report/`、`.tmp-report2/` 都已被忽略，不再可能误提交。
- **验证**：`npm test` 526 通过 / 0 失败（含新增的「忘记后计数清零 + 坏窗口回退」与翻译缺失断言）。

### 第二轮复核（2026-12-23，逐项回看第一轮修复）

第一轮归档后按计划验收口径重跑探针并回读改动，发现 7 处实现缺口，均已修复并补回归测试（测试基线 526 → **533 通过 / 0 失败**）：

1. **P1 隐私：实体遗忘漏掉历史行**（`src/store.js` `forget`）。原查询只选 `active/scheduled/conflict`；被同名新值取代的 `superseded` 和 `expired` 行既没被置为 `forgotten`，也没清该行的 `fact_hits`。探针复现：对 svc 写入 1.0-secret 再写入 2.0，旧行 superseded 后 `forget({entityId})`，旧行仍为 superseded，`search({query:'1.0-secret',includeHistory:true})` 仍返回旧值、usage 仍列旧行命中。现在按 `entity_id = ? AND status != 'forgotten'` 覆盖该实体全部历史并清理命中计数。回归：`tests/sinks.test.js`「forgetting a subject also forgets its superseded history and hit ledger」。
2. **P1/P2 状态槽选主次序违背写入规则**（`src/state.js` `chooseStateKeeper`）。原按 `observedAt` 优先，较新的 `assistant_asserted` 猜测可归档更早的 `user_stated` 陈述，与 P0-2「新值证据不弱于旧值才替换」相反（计划原写「最新/最高证据」有歧义）。现在先比 `rankOf`（用户陈述 > 工具实测 > 助手推断），同级再比 observedAt、updatedAt、rowid；同时修正原先把「较新猜测胜旧陈述」当预期的 `tests/state.test.js` 用例，并新增 planStateCleanup 与 writeFact 存量多行折叠两条回归。
3. **P2 数据质量：多来源合并跟随错的寿命 kind**（`src/autoextract.js` `parseMerge`）。原 `base = referenced[0]`，如果参考答案把一条 durable_fact 候选与一条 state 候选合并，新事实沿用第 0 个候选的 `kind/cardinality`，状态值被当作可多值长期事实写入。现在按「实体+谓词+值」精确归属到被引用候选，依次退化为「谓词+值」「谓词」，都不中才回退首个引用；`kind/cardinality/qualifiers` 跟着归属候选。回归：`tests/autoextract.test.js` 新增用例。
4. **P2 数据治理：已在线值的提案采纳后没有采纳标记**（`src/store.js` `writeFact`）。`applyProposal` 会传 `approval:'proposal_accepted'` 和原来源，但同值 duplicate / 折叠路径只升级证据、刷新 observed_at，不写 approval；界面说提案已采纳，事实仍显示未采纳的 `[助手推断]`。现在三条折叠/同值路径在行内 approval 为空时记录 `proposal_accepted`，不改 origin/confidence，也不覆盖已有标记。回归：`tests/proposals.test.js` 新增「值已在库中时采纳仍记 approval 且保持推断来源与 0.6 置信度」。
5. **P2 调度：park 后残留更早的定时器**（`index.js` `parkRange`）。确定性写失败或达到上限时，`extractRetries` 被清但更早失败留在 `retryTimers` 的 timeout 没取消；游标已越过重试范围，定时器到点仍会醒来空跑一次并写一条 no_user_text 记录。现在 `parkRange` 统一 clearTimeout 并删 `retryTimers/extractRetries`；新增 `tests/autoextract.test.js`「parking a range clears the retry timer an earlier attempt armed」：首轮不可验证答案武装 60s 重试，次轮确定性 CHECK 失败 park，断言先前定时器被 clearTimeout。
6. **P2 观测：周报三处口径偏差**（`scripts/weekly-report.mjs`）。① 上一期从全部 `*-weekly-report.json` 里取倒数第二个，但当天新写的报告也在目录里，同日重跑会拿自己当上期；现在只认文件名严格为 `YYYY-MM-DD-weekly-report.json` 且日期早于当期。② `calibrations` 仍要求 `>=1` 判 PASS，与 P1-1 已决定「不校准、只排序不过滤」矛盾，导致周报永远 FAIL；改为说明性指标 `pass:null`。③ 多值状态槽用 SQL `LIKE` 匹配状态词且分组区分大小写，漏掉 `显存占用/内存占用/status/version` 等 `isStatePredicate` 家族；改为 JS 内直接调用 `isStatePredicate`，按 entity + lowercase(predicate) + scope + qualifiers_key 分组（与 store 的 NOCASE 槽一致）。新增 `tests/weekly-report.test.js` 两例，真实 spawn 脚本验证同日重跑、跨日基线、状态槽与校准口径。
7. **P2 UI：手动刷新仍看不到新提案**（`client.js`）。计划第 7 节声称「刷新事实列表时重置筛选」，代码实际只在 `afterWipe` 重置；采纳最后一张卡后筛选项仍停留在旧来源，刷新也看不到新提案。现在工具栏刷新按钮调用 `refreshAll({ resetProposalFilter: true })` 重置筛选，后台自动刷新保留审阅者已选筛选；`tests/client.test.js` 增加两条断言（带选项重置 / 不带选项保留）。

**已复核无问题**：迁移 16–19 各自在事务内更新版本、可重入/幂等（v19 的 VACUUM 在提交后且失败不影响已迁移数据）；`searchUsage` 坏入参回退、v19 Float32 写入/读回、`recordSearch` 仅存聚合与已存在 fact 的命中计数；`wipe` 清 `search_stats` 与 `fact_hits`；手动刷新与自动刷新边界；提取失败分类与 provider/model/attempt 日志字段。

**遗留 P3（第三轮已修 ②③，①留档）**：① 低置信 `event` 候选进提案后，采纳时 `applyProposal` 按普通事实写库——提案表未携带寿命 kind，要修需加列/迁移，而低置信事件未进入 active facts 直到人工采纳，风险低，**暂不修**；② 一轮抽取里事件先写入、后一个候选写失败触发整轮重试时，事件没有幂等键——**已修，见第三轮**；③ `settleSlotConflicts` 的对抗行查询按谓词原样匹配而未 NOCASE——**已修，见第三轮**。

**验证**：`npm test`（`node --test tests/*.test.js`）**533 通过 / 0 失败**；新增/修改回归覆盖上述 1–7 项。未改 schema/config（README 无需同步）；未执行任何生产库写操作，未提交 Git。
遗留：生产库仍是 schema v16，重启 DSH 后新插件启动时会迁移到 v20 并开始记录检索计数。

### 第三轮复核（2026-12-23，按用户授权修复 P3 ②③）

① 因需要给提案表加寿命列/迁移且风险低，按约定只留档不修。②③ 已修复并补回归测试（测试基线 533 → **536 通过 / 0 失败**）：

1. **P3 ② 抽取重试时事件重复**（`index.js` `applyCandidates` + `src/store.js` `insertEvent`）。原先同一轮候选里事件先 `insertEvent` 成功、后面的候选写失败会触发整轮重试，事件没有幂等键会再写一条。现在会话抽取的事件用确定性操作键 `xe-<sha256>`（包含 sessionId、命中的轮次 anchor seq/messageId/role、证据哈希、实体、谓词、值、scope），`insertEvent` 收到已存在的显式 id 时返回已有回执（`duplicate: true`），不覆盖原值、不重复 `bumpGeneration`；`applyCandidates` 只在非重放时增加 `events` 计数。手动粘贴没有轮次 anchor，保持原来的追加式 id 语义。回归：`tests/sinks.test.js`「an explicit event id makes a retried write idempotent」；`tests/autoextract.test.js`「a retried extraction reuses the event it already wrote instead of duplicating it」（事件先写、后续事实首次写失败、触发重试后成功，断言事实入账且时间线仍只有一条事件）。
2. **P3 ③ 冲突收尾谓词大小写**（`src/store.js` `settleSlotConflicts`）。对抗行查询的 `predicate = ?` 补上 `COLLATE NOCASE`，与 `findActiveBySlot` / 状态槽写路径一致；`Status` 与 `status` 这类仅大小写不同的槽，用户陈述落定后，另一侧的 conflict 行也会被置为 superseded 并关闭冲突组。回归：`tests/store.test.js`「settling a conflict matches the predicate without regard to ASCII case」。

**验证**：`npm test`（`node --test tests/*.test.js`）**536 通过 / 0 失败**；未改 schema/config（README 无需同步）；未执行任何生产库写操作，未提交 Git。改动已同步至实装副本并核对。
