# 提案来源与采纳状态回填报告（dry-run）

- 生成时间：2026-12-23T09:38:56.873Z
- 数据库：C:\Users\Doctor\.dsh\fact-memory\memory.db
- 扫描 confirmed_user 且 evidence_kind 为空的行：0
- 待回填：0；无已采纳提案链接而跳过：0
- 置信度调整行数：0
- 说明：Only confirmed_user rows with NULL evidence_kind and an applied proposal link are touched. Origin comes from session source roles or proposal evidence; human acceptance is recorded as approval=proposal_accepted. Run again after apply to confirm toBackfill=0.

## 来源分布

| 原始来源 evidence_kind | 行数 |
|---|---:|

## 提案类型

| 提案类型 | 行数 |
|---|---:|

## 明细（前 100 行）

| 主体 | 谓词 | 值（截断） | 状态 | 原始 | 回填后 | 提案 | 置信度 |
|---|---|---|---|---|---|---|---|
