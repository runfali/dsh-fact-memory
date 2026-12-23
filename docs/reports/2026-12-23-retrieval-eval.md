# 检索评测报告（2026-12-23）

- 数据库快照：C:\Users\Doctor\.dsh\fact-memory\memory.db
- 黄金集：D:\DSH\dsh-fact-memory\tests\fixtures\golden-retrieval.json（52 条查询）
- 通道：rerank=false，vector=false，top-k=5

## 汇总

| 指标 | 值 |
|---|---:|
| 有期望结果的查询 | 46 |
| hit@5 | 0.826 |
| recall@5 | 0.786 |
| precision@5 | 0.296 |
| MRR | 0.783 |
| 当前值正确率（state） | 0.579 |
| 否定查询通过率 | 1.000 |
| 延迟 avg / p50 / p95 (ms) | 9 / 9.1 / 13.5 |

降级：无

## 逐条

| id | 标签 | 期望 | 命中 | RR | 当前值 | 否定通过 | top1 |
|---|---|---:|---:|---:|---|---|---|
| state-eth-backup | state,real,zh | 1 | 1 | 1.000 | ✓ | - | 以太网 · 静态IP备份路径: C:/ProgramData/NetDiag/eth-static-backup-20261222.reg |
| state-version | state,zh | 1 | 1 | 1.000 | ✓ | - | dsh-fact-memory · 版本号: user_version=16 |
| state-basalt-model | state,zh | 2 | 1 | 0.500 | ✗ | - | 10.220.0.21 · strata: 最新版，同时汇报最新版有什么特性是我们能用的 |
| state-gateway | state,zh | 1 | 1 | 1.000 | ✓ | - | 以太网 · 默认网关: 10.220.1.254 |
| state-seed | state,zh | 1 | 1 | 1.000 | ✓ | - | sd-server · 默认种子值: seed = -1 |
| state-soul-running | state,zh | 1 | 1 | 1.000 | ✓ | - | dsh-soul · 运行状态: 当前行尚未挂载，重启 DSH 后才会恢复 |
| state-qwen-time | state,zh | 1 | 1 | 1.000 | ✓ | - | Qwen · 预计出图耗时: 48s |
| state-gsq-ctx | state,zh | 1 | 1 | 1.000 | ✓ | - | GSQ · 长上下文测试结果: 与 ud-q4_k_xl 均通过 176K needle、60K sum 和 multi-needle 测试 |
| state-ud8-adopted | state,zh | 1 | 1 | 1.000 | ✓ | - | UD-Q8_0 · 采用状态: 试用中 |
| state-amz-deploy | state,zh | 2 | 1 | 1.000 | ✗ | - | dsh-amazon-image-studio · 部署状态: 本轮未重启 DSH |
| state-basalt-verify | state,zh | 1 | 1 | 1.000 | ✓ | - | Basalt-Ada · 验证结果: 发送一次 OK 对话请求，HTTP 200，返回 OK |
| state-sd-verify | state,zh | 1 | 0 | 0.000 | ✗ | - | A+L03 · 验证结果: 不合格 |
| state-soul-verify | state,zh | 1 | 1 | 1.000 | ✓ | - | dsh-soul · 验证结果: 全量测试 130/130 通过 |
| state-basalt-run | state,real,zh | 2 | 2 | 0.500 | ✗ | - | Basalt-Ada · 当前运行包: NVFP4 包 |
| durable-strata-start | durable,zh | 5 | 5 | 1.000 | - | - | strata · 启动命令: strata serve --profile /root/.local/share/strata/install/strata-qwen4-35b-a3b-gsq-rco |
| durable-strata-throughput | durable,zh | 3 | 3 | 1.000 | - | - | strata · 聚合吞吐: parallel=2 加 --batch-mtp 的 1、2、4 路聚合吞吐分别为 56.8、71.0、75.0 tok/s |
| durable-sd-args | durable,user,zh | 1 | 1 | 1.000 | - | - | sd-server · 默认启动参数: Q5_K_M + --offload-to-cpu |
| durable-sd-strategy | durable,zh | 2 | 2 | 1.000 | - | - | sd-server · 启动策略: Restart=no |
| durable-fm-so | durable,zh | 2 | 2 | 1.000 | - | - | dsh-fact-memory · 结构化输出: buildExtractPrompt({maxFacts:12}) 含「最多输出 12 条」 |
| durable-fm-effect | durable,zh | 5 | 5 | 1.000 | - | - | dsh-fact-memory · 生效方式: 刷新页面/重启桌面端后新设置卡才会生效 |
| durable-soul-key | durable,zh | 1 | 1 | 1.000 | - | - | dsh-soul · 配置键规则: ${pkg.name}#${rowId}，其中 pkg.name 使用包全名 |
| durable-soul-scope | durable,zh | 1 | 1 | 1.000 | - | - | dsh-soul · 解析范围: 按会话/工作区解析的 persona 卡片 |
| durable-gsq-quant | durable,zh | 1 | 1 | 1.000 | - | - | GSQ · 量化类型: Q8_0 |
| durable-gsq-prefill | durable,zh | 1 | 1 | 1.000 | - | - | GSQ · 预填充长度: 4096 |
| durable-ud8-gain | durable,user,zh | 2 | 2 | 1.000 | - | - | UD-Q8_0 · 质量增益: 无可测质量增益 |
| durable-ud8-mem | durable,user,zh | 2 | 2 | 1.000 | - | - | UD-Q8_0 · 内存可用量: 少10.5GiB |
| user-sd-rgba | user,zh | 3 | 3 | 1.000 | - | - | sd-server · RGBA 返回特性: 真 RGBA 但背景 alpha≈1 紫残留，真 alpha0 仅 0.36% |
| user-ud8-perf | user,zh | 1 | 1 | 1.000 | - | - | UD-Q8_0 · 长文本性能: 71.5-75.0 |
| user-gsq-check | user,zh | 1 | 1 | 1.000 | - | - | GSQ · 验证内容: 检查下载进度，包括文件大小和日志速率 |
| user-ud8-verify | user,zh | 1 | 1 | 1.000 | - | - | UD-Q8_0 · 验证结果: 与HF一致 |
| mix-fm-version | state,en | 1 | 1 | 1.000 | ✓ | - | dsh-fact-memory · 版本号: user_version=16 |
| mix-strata-start | durable,en | 5 | 0 | 0.000 | - | - | strata-vision · threads: 14 |
| mix-sd-seed | state,en | 1 | 1 | 0.500 | ✗ | - | sd-server · current default model: qwen-image-2.1-turbo-q5_k_m |
| mix-basalt-model | state,en | 2 | 0 | 0.000 | ✗ | - | Basalt-Ada · 引擎文档: docs/model-file.md |
| mix-gsq-quant | durable,en | 1 | 0 | 0.000 | - | - | custom · 关闭参数: thinking: { type: "disabled" } |
| mix-ud8-gain | durable,en | 2 | 2 | 0.500 | - | - | UD-Q8_0 · 后台进程: pid 640827 |
| mix-eth-gateway | state,en | 1 | 0 | 0.000 | ✗ | - | sd-server · current default model: qwen-image-2.1-turbo-q5_k_m |
| mix-soul-key | durable,en | 1 | 0 | 0.000 | - | - | dsh-soul · 仓库地址: runfali/dsh-soul |
| mix-amz-deploy | state,en | 2 | 0 | 0.000 | ✗ | - | dsh-amazon-image-studio · free generation image limit: 9 images |
| mix-fm-so | durable,en | 2 | 0 | 0.000 | - | - | dsh-fact-memory · 失败原因: 开启「让模型先思考」后思考吃光 2048 token 预算，结构化 JSON 未写完被网关判 502 structured_output_failed |
| neg-fm-gpu | negative,zh | 0 | 0 | 0.000 | - | ✓ | Basalt-Ada · 显卡型号: 4060 Ti |
| neg-strata-password | negative,zh | 0 | 0 | 0.000 | - | ✓ | 控制台 · 安全提示: 实例详情接口返回含明文数据库账号密码的 properties |
| neg-sd-cert | negative,zh | 0 | 0 | 0.000 | - | ✓ | sd-server · 运行状态: 新进程 PID 为 2648752，启动时间为 09:41:43。 |
| neg-basalt-disk | negative,zh | 0 | 0 | 0.000 | - | ✓ | Basalt-Ada · 显卡型号: 4060 Ti |
| neg-gsq-cuda | negative,zh | 0 | 0 | 0.000 | - | ✓ | llm-0-21 · CUDA 版本: CUDA 13.5（UMD） |
| neg-eth-wifi | negative,zh | 0 | 0 | 0.000 | - | ✓ | 以太网 · 转储代码: 0x15E，子码 0x30（STUCK_NBL） |
| durable-amz-alpha | durable,zh | 4 | 4 | 1.000 | - | - | dsh-amazon-image-studio · 透明底实现机制: 模型直出白底，由插件 matteWhiteBackground 抠图生成透明像素 |
| durable-amz-keys | durable,zh | 2 | 2 | 1.000 | - | - | dsh-amazon-image-studio · 快捷键: Shift+R 指向抽卡 |
| durable-basalt-bottleneck | durable,zh | 2 | 2 | 1.000 | - | - | Basalt-Ada · 性能瓶颈: PCIe 搬运专家 + CPU 计算，不是权重精度 |
| durable-qwen-err | durable,zh | 2 | 2 | 1.000 | - | - | Qwen · 错误机制: 语义联想压过字形，想写“宽度”就取了表示“宽”的字 |
| durable-strata-size | durable,zh | 4 | 3 | 1.000 | - | - | strata · 文件大小: 103G |
| durable-fm-compat | durable,zh | 12 | 5 | 1.000 | - | - | dsh-fact-memory · 兼容机制: 采纳提案时保留原始 evidence_kind 与原置信度，只记录 approval=proposal_accepted |
