# 提案来源与采纳状态回填报告（已执行）

- 生成时间：2026-12-23T09:38:47.251Z
- 数据库：C:\Users\Doctor\.dsh\fact-memory\memory.db
- 扫描 confirmed_user 且 evidence_kind 为空的行：719
- 待回填：719；无已采纳提案链接而跳过：0
- 置信度调整行数：662
- 说明：Only confirmed_user rows with NULL evidence_kind and an applied proposal link are touched. Origin comes from session source roles or proposal evidence; human acceptance is recorded as approval=proposal_accepted. Run again after apply to confirm toBackfill=0.
- 执行前备份：C:\Users\Doctor\.dsh\fact-memory\backups\memory.proposal-origin.2026-12-23T093846431Z.sqlite3
- 实际回填行数：719

## 来源分布

| 原始来源 evidence_kind | 行数 |
|---|---:|
| assistant_asserted | 716 |
| user_stated | 3 |

## 提案类型

| 提案类型 | 行数 |
|---|---:|
| low_confidence | 705 |
| low_confidence+merge | 14 |

## 明细（前 100 行）

| 主体 | 谓词 | 值（截断） | 状态 | 原始 | 回填后 | 提案 | 置信度 |
|---|---|---|---|---|---|---|---|
| $57.3 定额券 | 券可用性 | 这台机器上没有任何入口，所有周期都带折扣、秒杀又排除券 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.85 |
| $57.3 定额券 | 采用状态 | 被门槛和叠加规则挡掉，在该配置器用不上 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.7 |
| --expert-cache auto | 运行状态 | 已自动用满剩余显存，当前驻留 5280 个专家，约占 10.27GiB | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| --expert-cache-vram-mib 2560 | 采用状态 | 参数不存在，无此配置项 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| --expert-profile-warmup | 采用状态 | 参数不存在 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| --moe-expert-batch-size 8 | 采用状态 | 参数不存在，无法测试 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| --ple-io vram | 失败原因 | PLE 表为 21GB 分片，无法装入 16GB 显存，图示的 1.2～1.5GB 显存占用错误 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| --ram-keep-gib 12 | 作用 | 给系统保留空闲 RAM，不是锁定专家进内存；从 6 调到 12 会压缩专家缓存内存 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| --ram-keep-gib 12 | 测试结果 | 短文 94.2 tok/s，低于基线 95.6 tok/s，无收益 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| 10.200.1.100 | SSH 登录方式 | root@10.200.1.100，主机名 Test-1-100，CentOS 7；用 D:/DSH/.ssh/AW 私钥（复制到临时目录收紧 ACL 后使用）。该机默认解析 canal-admin- | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.9 |
| 10.220.0.21 | 系统与驱动版本 | 2026-12-11 重装为 Ubuntu 26.04.1 LTS（内核 7.0.0-48-generic），apt 安装 nvidia-driver-620-open 620.73.04（open  | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.95 |
| 10.220.0.21 启动参数备份 | 验证结果 | 原包共 34 项，目录约 180K，无权重文件混入 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| 30% 年付券 | 券可用性 | 这台机器上没有任何入口，所有周期都带折扣、秒杀又排除券 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.85 |
| 30% 年付券 | 适用周期 | 只认 1 年周期 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.85 |
| A+L01 | 出图规格 | 970×300 无字底图，未超分 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L01 | 归档路径 | D:/DSH/deliverables/aplus-plan-mxpwfcvy-cxm4/weave-fidelity-v4/A+L01_晨光露台_银色拉头_无字底图_970x300.png | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L01 | 排字状态 | 仍为无字底图，未排字、未超分 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L01 | 文字状态 | 无字、未加字 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L01 | 构图特点 | 盒子与铜盘整体移到右侧，左侧约40%区域没有产品侵占。 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L01 | 构图特点 | 产品在右侧三分之一，左侧整片是干净的陶土墙与桌面，无道具无阴影边界 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence+merge | 1 → 0.99 |
| A+L01 | 水珠状态 | 外皮完全干爽，没有任何水珠或水痕 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L01 | 采用状态 | 与 a+l02、a+l03、a+l04、a+l05 五张无字底图已获认可，完整保留在 selected-five-for-confirmation，未被覆盖 | superseded | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L02 | 展示内容 | 分类收纳、开盖空盒、无字底图 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L02 | 归档文件 | A+L02_分类收纳_空盒七卷六槽_织纹保真_无字底图_970x600.png | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L03 | 五金 | 前右侧是同款银色细长矩形开框拉片，没有金色方扣，也没有多余锁扣 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| A+L03 | 失败原因 | 曾把已认可底图同时当精修底和参考图反复喂，以 strength 0.28、0.40、0.56 三次生成均失败，方法错误，不等于模型做不到 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L03 | 失败原因 | 旧稿滑块悬在缝线前方，没有咬住拉链齿带，属于结构性错误 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L03 | 归档位置 | D:/DSH/deliverables/aplus-plan-mxpwfcvy-cxm4/weave-fidelity-v4/A+L03_外护微距_织纹水珠银拉头_无字底图_970x600.png | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| A+L03 | 排字状态 | 无字 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| A+L03 | 水珠 | 大珠、小珠都有，透明珠子挂在织纹上，能看到高光，不是糊成一片的白点 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| A+L03 | 覆盖情况 | 没有覆盖 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L03 | 认可范围 | 底稿认可的是产品身份，不是旧纹理 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.98 |
| A+L03 v5 | 背景光影 | 背景、光影、水珠、无手无文字均合格 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L03 v6 | 背景光影 | 背景、光影、无手无文字正常 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L03 新版 | 合格项 | 水滴、背景、光影、无手、无文字等仍然合格 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L03 新版 | 失败原因 | 参考图越多，模型越容易把产品细节画松；本次三张参考图虽有拉牌特写，但网格纹理没有被保住 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.98 |
| A+L03针织网格外皮_返工留底与暂停交接.md | 作用 | 记录五张已认可底图的文件名与哈希、三轮精修失败原因、错误参考禁用清单、叫停前最新生成记录及后续审图起点 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L04 | 候选稿状态 | gen-mxqb3mz8-hh7f0l尚未查看、未验收，不是合格稿 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| A+L04 | 失败原因 | 尽管已加入无缝连续内衬及无横向褶皱或条带线的明确描述，横向点状条痕仍未消除 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.98 |
| A+L04 | 开盖形态 | 盖体是厚实、直立、近方形的圆角轮廓，没有上轮那种被压扁或拉宽变形 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| A+L04 | 排字状态 | 无字 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| A+L04 | 文字状态 | 画面无字且未超分 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L04 | 瑕疵原因 | 横向点状条痕由生成过程产生，并非原始产品瑕疵 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L04 | 输出规格 | 970×600 无字底图，未超分 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| A+L04 | 问题判断 | 两版结果均出现横痕，目前无法确定问题源于提示词描述、模型本身，还是图片后端对近景内衬的失真 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.98 |
| A+L05 | 产品核验 | 低矮的圆角方形薄荷水蓝小盒，顶面、圆角与侧面都有细密织物状压纹；银色矩形开框拉片位于前右侧，没有金色方扣 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.98 |
| A+L05 | 出图规格 | 970×600 无字底图，未超分 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L05 | 场景内容 | 床品前景，背景旅行包、无字护照、玳瑁墨镜与珊瑚杏色丝巾齐全 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence+merge | 1 → 0.98 |
| A+L05 | 场景展示 | 晨光斜照的象牙色床品，后方摆放干邑色旅行包、无字深红护照、玳瑁墨镜与杏色丝巾 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.98 |
| A+L05 | 展示内容 | 酒店床品上的出发清晨场景，前景为小盒，背景为虚化旅行包、无字护照、玳瑁墨镜与珊瑚杏色丝巾 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.98 |
| A+L05 | 清空度 | 床品干净，盒面没有水珠 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L05 | 采用状态 | 已认可的无字底图 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| A+L05 | 验证结果 | 颜色明显回到浅嫩薄荷，顶面和侧面花纹清晰，并保留酒店床品、旅行包、无字护照等场景且未复刻主图。 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.98 |
| amazon-ads | 兼容机制 | 删除操作使用对应路径下的 /delete POST 接口，因为删除没有 REST DELETE 写法 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.97 |
| amazon-ads | 失败原因 | DELETE /sp/negativeKeywords 返回 403 missing equal-sign in Authorization header，原因是路由不存在，请求落到 AWS 边缘才报 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| amz-20261211032110-o6b2bd-pt02-final.png | 备份状态 | 排字成品没有覆盖掉，仍保存在 images 目录 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| amz-20261216073125-vwtend-raw2k.png | 用途 | 无字 2K 留档。 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| amz-20261216075037-iq0bje-raw2k.png | 文件用途 | 无字2K留档 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| B0GV7RJNWN | 数据缺口 | 缺全店销售额、自然单、按 ASIN Sessions/订单，TACoS 与 R6 无法计算 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.7 |
| Basalt 运行时 | 外挂 PLE 开关 | 没有外挂 PLE 文件的官方开关 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.9 |
| Basalt-Ada | BF8 支持 | n-gram 表不支持 BF8（E4M3/E5M2） | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.85 |
| Basalt-Ada | KV 格式清单 | Qwen4：fp16、int8、nvfp4、k8v4、k8v5(实验)，无 q4_0 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.85 |
| Basalt-Ada | 官方8-bit包质量 | MXFP8 专家方案，质量不如 Q8_0 专家，不是最高精度组合 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.98 |
| Basalt-Ada | 官方支持范围 | 10 个家族、12 个变体 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| Basalt-Ada | 性能瓶颈 | PCIe 搬运专家 + CPU 计算，不是权重精度 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.7 |
| Basalt-Ada | 报错原因 | Timeline 定时报告摘要请求本身超长被拒，不是 Basalt 缓存问题 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.9 |
| Basalt-Ada | 抽取质量问题 | 未严格忽略 filler，额外收录了 8 条泛化维护或排班内容；同时将 Aurora-9 的覆盖范围拆成一条重复项，导致输出为 29 条而非干净的 20 条。 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| Basalt-Ada | 接口能力 | OpenAPI 只有 chat/messages/responses，没有生图接口 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.85 |
| Basalt-Ada | 推理速度优势 | 本机 NVFP4 历史实测速度约为 Strata 上 UD-Q4_K_XL 的 1.4–1.6 倍，但并非严格同时对照 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.97 |
| Basalt-Ada | 未测试范围 | 本轮未测试拒答率、红队安全或通用智能，作者的低拒答声明不是本次测得结果 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| Basalt-Ada | 模型格式 | `.basalt` 专有格式（上游 jesdga 的 HF 包），不是直接吃 GGUF | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| Basalt-Ada | 测试状态 | 没有可见的自动化测试闸门 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| Basalt-Ada | 溢出处理 | 拒绝而不是静默截断 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.85 |
| Basalt-Ada | 现役模型 | 10.220.0.21 llm-0-21 的 basalt-ada 自2026-12-21 09:49 CST 起运行 Qwen4-35B-A3B-Unbound-NVFP4-PLE-Q8_0.bas | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| Basalt-Ada | 草稿器配置 | 默认DFlash2，spec=8，未启用MTP | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| Basalt-Ada | 表型档位 | 仅 IQ4_NL 与 Q8_0 两档，无中间档 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.7 |
| Basalt-Ada | 转换器缺失 | /data/basalt-ada 只有运行时 bin/、serve/、.venv，无 tools/convert/convert.py | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.85 |
| Basalt-Ada | 运行状态 | 设计内满载，不是内存泄漏 | superseded | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.75 |
| Basalt-Ada | 部署状态 | 2026-12-17 在 10.220.0.21 (/opt/basalt-ada) 部署 Basalt-Ada v0.8.0-ada.1 Linux x64 预编译包及 .venv (Python  | superseded | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.5 |
| Basalt-Ada | 部署状态 | 线上服务没有改动，本轮仅完成只读检查和方案评估 | superseded | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence+merge | 1 → 0.99 |
| Basalt-Ada | 部署状态 | 2026-12-19 起现役模型由 abliterated NVFP4 换成 models/Qwen4-35B-A3B-MXFP8.basalt（alias qwen4-35b-a3b-mxfp8）， | superseded | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.5 |
| Basalt-Ada | 鉴权结果 | 无 key 访问受保护接口均返回 401，带 key 后接口均正常 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.98 |
| Basalt-Ada | 长文事实抽取结果 | 硬事实抽取为 20/20；输出是合法 JSON，共 29 条记录，29/29 条引用均为原文逐字子串，无漏检、无捏造。 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| Basalt-Ada | 长文预读取速度 | 4.3K、16.2K、33.6K 和 63.1K 长度的冷预读取速度分别约为 3502、4285、4243 和 4143 tok/s，长上下文没有明显下降。 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.98 |
| Basalt-Ada | 验证结果 | 最终组合17/17个请求返回HTTP 200，引擎及服务错误日志为空，dmesg无NVIDIA或OOM记录；纯红图请求返回HTTP 200并回复“红色”；无密钥访问/v1/models返回401、带密 | superseded | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| Basalt-Ada | 验证结果 | 4条16GB DDR4-2133已插满四通道且处于单NUMA节点，不是内存通道漏插问题。 | superseded | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| Basalt-Ada | 验证结果 | 短题 19/19；长文硬事实 20/20，合法 JSON，quote 29/29；长文多跳算术 5/5；视觉正确识别红灯；12 个混合长短压力请求均返回 HTTP 200 且无错误 | superseded | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| Bash 环境 | 缺少命令 | 没有 apply_patch 命令 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.8 |
| canal | 默认重试 | 出错时默认无限重试 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.7 |
| canal-monitor | 发送失败处理 | 钉钉发送失败不更新告警时间，下一轮重试 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence+merge | 1 → 0.85 |
| canal-monitor | 失败重试 | 钉钉发送失败则下一轮自动重试 | superseded | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.88 |
| cbcn/minimax-m3.1-flash | 标题成功率 | 38/39（97%） | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.55 |
| certd | 部署痕迹 | 未发现 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 1 |
| CI | 验证结果 | CI 中的 NPM_TOKEN 同样没有删除版本或修改 dist-tag 的权限 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| cleanup-npm-tags.yml | 运行状态 | 临时 workflow 尚未删除，保留也无害，仅在自身文件变动时触发 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| client.js | 兼容性 | 宿主 index.js guard 逻辑两版一致，无需重启 DSH | expired | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.95 |
| code-review-graph.exe | 测试结果 | list_repos_tool 返回 10 个注册仓库 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| code-review-graph.exe | 验证结果 | 直连 MCP 握手成功并暴露 30 个工具 | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
| Confluence 6.8.5 COS 附件插件 | 下载带宽 | 28MB/s | active | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.85 |
| Confluence 6.8.5 COS 附件插件 | 修复状态 | 上传回执报错和弹窗上传问题均已修复，插件包已重建 | expired | confirmed_user/- | observed/assistant_asserted/proposal_accepted | low_confidence | 1 → 0.99 |
