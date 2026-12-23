# 记忆质量周报（2026-12-23）

- 总体：**FAIL**
- 窗口：2026-12-16T10:13:35.185Z 起 7 天（运行类指标）；其余为当前时点
- 上期报告：2026-12-23-weekly-report.json；黄金集：2026-12-23-retrieval-eval.json

| 指标 | 值 | 变化 | 判定 | 口径 |
|---|---:|---:|---|---|
| activeFacts | 4903 | 0 | · | informational |
| supersededFacts | 699 | 0 | · | informational |
| lowConfidenceActive | 2374 | 0 | · | informational |
| acceptedInference | 611 | 0 | · | informational |
| multiValueSlots | 204 | 0 | PASS | <= 400 (distinct predicates legitimately repeat) |
| stateMultiValueSlots | 4 | 0 | FAIL | = 0 (state slots are single-valued since P0-2) |
| pendingWaiting | 0 | 0 | PASS | <= 10 |
| extractErrors7d | 32 | 0 | PASS | <= 30% of runs in 7 days |
| extractRecovered7d | 32 | 0 | · | informational: error runs whose session later succeeded |
| dedupStuck | 4 | 0 | PASS | <= 5 (failed pairs at the attempt cap) |
| pendingProposals | 0 | 0 | · | informational |
| calibrations | 0 | 0 | FAIL | >= 1 (rerank may only filter when calibrated) |
| vectorGenerations | 1 | 0 | PASS | <= 1 (old generations are dead weight) |
| goldenHit5 | 0.9565217391304348 | 0 | PASS | >= 0.8 (latest retrieval eval) |
| goldenMrr | 0.9282608695652175 | 0 | PASS | >= 0.7 (latest retrieval eval) |
| dbBytes | 69451776 | 0 | · | informational |

## 三项队列

| 队列 | 数量 | 处理 |
|---|---:|---|
| 抽取待办 pending | 0 | 无积压 |
| 提案待裁决 | 0 | 无积压 |
| 去重失败卡死 | 4 | scripts/dedup-ledger.mjs --rearm --apply 释放可重试的对 |

梦层承接叙事与试错，事实库承接可检索事实，两者分表（dreams / facts），互不写入。

## 明细

- 来源分布（active）：assistant_asserted 4545、user_stated 358
- 提案：applied 933、rejected 173、stale 15
- 去重台账：failed 26、proposed 154、resolved 455
- 抽取错误码（7 天）：unrecorded 32（共 200 次运行）
- 梦：active 102；命中 319、读取 118
- 向量：4887 条

指标口径见 JSON 的 `definitions`；价值判断以现场为准。
