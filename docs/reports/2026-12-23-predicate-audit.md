# 谓词体检报告

- 时间：2026-12-23T10:06:47.691Z
- 数据库：C:\Users\Doctor\.dsh\fact-memory\memory.db
- 库哈希（前）：132239ea42430172b8287b14d126954b12489f79f01c5bc507b904c1c35012b3
- 库哈希（后）：132239ea42430172b8287b14d126954b12489f79f01c5bc507b904c1c35012b3
- 活跃主体：748 · 活跃事实：4903

## 一页结论

- one-off 谓词占 86%：多数是唯一属性，先保留，不做批量归并。
- 有 13 组仅格式差异的谓词，可先修归一化，不改数据。
- 有 121 组前缀近似，交人工确认，不自动合并。
- 490 个时序状态谓词：留 Fact，后续补 valid_to/supersede，本迭代只统计。
- 155 个叙事谓词：考虑去 Dream 或加抽取门禁，本迭代只统计。

## 谓词概况

| 指标 | 数值 |
| --- | ---: |
| 谓词总数（归一化） | 3055 |
| one-off（只出现 1 次） | 2621 |
| 复用（≥2 次） | 434 |
| 跨主体复用（≥2 主体） | 372 |

## Top 20

| 谓词 | 主体数 | 事实数 |
| --- | ---: | ---: |
| 运行状态 | 84 | 87 |
| 修改内容 | 83 | 154 |
| 采用状态 | 77 | 79 |
| 验证结果 | 69 | 74 |
| 测试结果 | 65 | 67 |
| 失败原因 | 57 | 93 |
| 文件大小 | 53 | 62 |
| 校验结果 | 47 | 47 |
| 作用 | 46 | 50 |
| 版本号 | 40 | 42 |
| 部署状态 | 38 | 42 |
| 兼容机制 | 36 | 79 |
| 生效方式 | 32 | 49 |
| 文件路径 | 23 | 25 |
| 显存占用 | 21 | 21 |
| 策划要点 | 16 | 24 |
| 画面尺寸 | 16 | 17 |
| 审计结果 | 15 | 15 |
| 提交状态 | 14 | 16 |
| 全链路耗时 | 12 | 12 |

## 近义候选

| 类型 | 归一键 | 成员 | 事实数 |
| --- | --- | --- | ---: |
| exact | kv精度 | KV 精度(4)、KV精度(1) | 5 |
| exact | 记录id | 记录 ID(2)、记录 id(1)、记录ID(1) | 4 |
| exact | kld均值 | KLD 均值(2)、KLD均值(1) | 3 |
| exact | top-1一致率 | top-1 一致率(1)、Top-1 一致率(1)、Top-1一致率(1) | 3 |
| exact | 保本acos | 保本 ACOS(1)、保本ACOS(1) | 2 |
| exact | 文档id | 文档 id(1)、文档ID(1) | 2 |
| exact | gpu | gpu(1)、GPU(1) | 2 |
| exact | ip地址 | IP 地址(1)、IP地址(1) | 2 |
| exact | ip类型 | IP 类型(1)、IP类型(1) | 2 |
| exact | lora加载限制 | LoRA 加载限制(1)、LoRA加载限制(1) | 2 |
| exact | maxtokens | max_tokens(1)、maxTokens(1) | 2 |
| exact | npm包名 | npm 包名(1)、npm包名(1) | 2 |
| exact | recallresult | recall result(1)、Recall result(1) | 2 |
| prefix | 文件 | 文件大小(62)、文件路径(25)、文件(8)、文件用途(4)、文件数量(3)、文件格式(2)、文件规格(2)、文件处理(1)、文件读取目录(1)、文件类型(1)、文件名编码(1)、文件名链接行为(1)、文件命名机制(1)、文件内容(1)、文件权限(1)、文件同步结果(1)、文件校验值(1)、文件占用(1) | 117 |
| prefix | 版本 | 版本号(42)、版本(6)、版本要求(4)、版本策略(1)、版本触发(1)、版本机制(1)、版本兼容(1)、版本列表(1)、版本内容(1)、版本评价(1)、版本区间(1)、版本状态(1) | 61 |
| prefix | 配置 | 配置(9)、配置差异(6)、配置建议(3)、配置文件(3)、配置项(3)、配置生效方式(2)、配置限制(2)、配置写入方式(2)、配置备份路径(1)、配置采用状态(1)、配置残留(1)、配置错误处理(1)、配置丢失原因(1)、配置范围(1)、配置分片大小(1)、配置分片哈希(1)、配置分片文件名(1)、配置监听地址(1)、配置键规则(1)、配置接口状态(1)、配置热重载(1)、配置生成方式(1)、配置条目(1)、配置文件路径(1)、配置校验值(1)、配置修改方式(1)、配置要求(1)、配置页链接(1)、配置影响(1)、配置与更换意向(1)、配置约束(1)、配置值(1)、配置状态(1)、配置字段(1)、配置组成(1) | 57 |
| prefix | 作用 | 作用(50)、作用范围(2)、作用域包名状态(1)、作用域路径状态(1) | 54 |
| prefix | 参考图 | 参考图来源(5)、参考图数量(5)、参考图(3)、参考图处理(1)、参考图错误(1)、参考图核验(1)、参考图核验行为(1)、参考图接口(1)、参考图模式(1)、参考图删除检查(1)、参考图上限(1)、参考图使用约束(1)、参考图数量限制(1)、参考图问题(1)、参考图用法(1)、参考图支持(1)、参考图主导权(1)、参考图准备状态(1) | 28 |
| prefix | 成品 | 成品文件(14)、成品路径(2)、成品(1)、成品尺寸(1)、成品内容(1)、成品状态(1) | 20 |
| prefix | 构图 | 构图特点(13)、构图(2)、构图约束(2)、构图方式(1)、构图描述(1)、构图问题(1) | 20 |
| prefix | 上下文 | 上下文长度(6)、上下文窗口(3)、上下文参数(2)、上下文配置(2)、上下文(1)、上下文方案(1)、上下文来源(1)、上下文上限(1)、上下文位置(1)、上下文限制(1) | 19 |
| prefix | 透明底 | 透明底实现机制(13)、透明底(1)、透明底改写(1)、透明底归零阈值(1)、透明底判定标准(1)、透明底识别机制(1) | 18 |
| prefix | 推理 | 推理档位(6)、推理强度顺序(3)、推理强度(2)、推理(1)、推理档位归并(1)、推理档位选择(1)、推理模式参数(1)、推理强度来源(1)、推理速度优势(1) | 17 |
| prefix | 内存 | 内存容量(3)、内存可用量(2)、内存上限(2)、内存占用(2)、内存(1)、内存保留线(1)、内存查表性能(1)、内存可用差值(1)、内存限制(1)、内存映射参数(1)、内存总量(1) | 16 |
| prefix | 提示词 | 提示词策略(2)、提示词结构(2)、提示词长度(2)、提示词(1)、提示词保存(1)、提示词编辑(1)、提示词编写约定(1)、提示词缓存参数(1)、提示词纪律(1)、提示词开头(1)、提示词语言方案(1)、提示词准备状态(1)、提示词字数(1) | 16 |
| prefix | 标题 | 标题成功率(4)、标题(2)、标题来源(1)、标题路由模型(1)、标题请求服务(1)、标题失效原因(1)、标题事件类型(1)、标题长度(1)、标题长度要求(1)、标题字色(1) | 14 |
| prefix | 文案 | 文案调整(2)、文案语言(2)、文案(1)、文案定稿(1)、文案管理(1)、文案命名(1)、文案内容(1)、文案区(1)、文案写法(1)、文案颜色(1)、文案载体(1)、文案支持(1) | 14 |
| prefix | 主标题 | 主标题(6)、主标题方案(2)、主标题字号(2)、主标题位置(1)、主标题颜色(1)、主标题样式(1) | 13 |
| prefix | 监听 | 监听地址(4)、监听端口(4)、监听(1)、监听范围(1) | 10 |
| prefix | 任务 | 任务均值(4)、任务(3)、任务策略(1)、任务树状态(1)、任务正确率(1) | 10 |
| prefix | 解码速度 | 解码速度(6)、解码速度口径(2)、解码速度对比(1) | 9 |
| prefix | 主图 | 主图07文案(2)、主图(1)、主图03文案(1)、主图03证书区(1)、主图规格(1)、主图合规标准(1)、主图模板(1)、主图生成脚本(1) | 9 |
| prefix | 使用 | 使用方式(2)、使用(1)、使用对象(1)、使用门槛(1)、使用明细(1)、使用条件(1)、使用限制(1) | 8 |
| prefix | ple表 | PLE 表大小(2)、PLE 表类型(2)、PLE 表(1)、PLE 表精度(1)、PLE 表量化精度(1)、PLE表精度收益(1) | 8 |
| prefix | 健康检查 | 健康检查(4)、健康检查返回(1)、健康检查结果(1)、健康检查字段(1) | 7 |
| prefix | 纹理 | 纹理(2)、纹理表现(2)、纹理特征(2)、纹理对比(1) | 7 |
| prefix | 状态 | 状态页地址(2)、状态(1)、状态灯轮询间隔(1)、状态接口鉴权(1)、状态确认(1)、状态识别(1) | 7 |
| prefix | kv精度 | KV 精度(4)、KV 精度对拍(2)、KV精度(1) | 7 |
| prefix | spec | spec12输出速度(2)、spec4输出速度(2)、spec(1)、spec 配置(1)、spec数量(1) | 7 |
| prefix | 包名 | 包名(3)、包名用途(1)、包名占用状态(1)、包名状态(1) | 6 |
| prefix | 背景 | 背景光影(2)、背景(1)、背景表现(1)、背景颜色残留(1)、背景要求(1) | 6 |
| prefix | 负向词 | 负向词效果(3)、负向词(1)、负向词机制(1)、负向词压制力(1) | 6 |
| prefix | 副文案 | 副文案(4)、副文案方案(1)、副文案排版(1) | 6 |
| prefix | 来源 | 来源记录(3)、来源(1)、来源仓库(1)、来源确认结果(1) | 6 |
| prefix | 五金 | 五金(2)、五金调整(1)、五金还原(1)、五金特征(1)、五金细节(1) | 6 |
| prefix | gpu | gpu(1)、GPU(1)、GPU 空闲超时(1)、GPU 控制面地址(1)、GPU 切换验证命令(1)、GPU 型号(1) | 6 |
| prefix | kld | KLD 均值(2)、KLD mean(2)、KLD(1)、KLD均值(1) | 6 |
| prefix | 尺寸 | 尺寸(1)、尺寸规格(1)、尺寸实测结果(1)、尺寸要求(1)、尺寸预算(1) | 5 |
| prefix | 构建产物 | 构建产物(4)、构建产物路径(1) | 5 |
| prefix | 拒绝原因 | 拒绝原因(4)、拒绝原因记录(1) | 5 |
| prefix | 启动参数 | 启动参数(4)、启动参数显存配置(1) | 5 |
| prefix | 驱动 | 驱动(1)、驱动层状态(1)、驱动文件(1)、驱动要求(1)、驱动状态(1) | 5 |
| prefix | 权限 | 权限要求(2)、权限(1)、权限范围(1)、权限校验(1) | 5 |
| prefix | 生图 | 生图(1)、生图方式(1)、生图分辨率策略(1)、生图后端(1)、生图流程(1) | 5 |
| prefix | 输出上限 | 输出上限(4)、输出上限配置(1) | 5 |
| prefix | 影响 | 影响范围(3)、影响(1)、影响面(1) | 5 |
| prefix | 主机 | 主机(1)、主机副本(1)、主机硬件(1)、主机状态(1)、主机IP(1) | 5 |
| prefix | 超龄库存附加费 | 超龄库存附加费(2)、超龄库存附加费计算(1)、超龄库存附加费起征点(1) | 4 |
| prefix | 底图 | 底图文件(2)、底图(1)、底图状态(1) | 4 |
| prefix | 端口 | 端口(1)、端口监听状态(1)、端口鉴权(1)、端口占用(1) | 4 |
| prefix | 会话缓存 | 会话缓存大小(2)、会话缓存(1)、会话缓存槽数(1) | 4 |
| prefix | 检索能力 | 检索能力(3)、检索能力语言(1) | 4 |
| prefix | 免责声明 | 免责声明(1)、免责声明颜色(1)、免责声明样式(1)、免责声明字号(1) | 4 |
| prefix | 设计 | 设计(1)、设计内容(1)、设计行为(1)、设计要点(1) | 4 |
| prefix | 思考模式 | 思考模式(3)、思考模式档位(1) | 4 |
| prefix | 现役模型 | 现役模型(3)、现役模型目录(1) | 4 |
| prefix | 验证命令 | 验证命令(3)、验证命令退出码(1) | 4 |
| prefix | 用途 | 用途(3)、用途与IP要求(1) | 4 |
| prefix | top-1 | Top-1(1)、top-1 一致率(1)、Top-1 一致率(1)、Top-1一致率(1) | 4 |
| prefix | 场景 | 场景(1)、场景内容(1)、场景展示(1) | 3 |
| prefix | 超分耗时 | 超分耗时(2)、超分耗时占比(1) | 3 |
| prefix | 调优参数 | 调优参数(2)、调优参数来源(1) | 3 |
| prefix | 分类规则 | 分类规则(2)、分类规则测试(1) | 3 |
| prefix | 界面语言 | 界面语言(1)、界面语言上报方式(1)、界面语言影响范围(1) | 3 |
| prefix | 冷读prefill | 冷读prefill速度(2)、冷读prefill(1) | 3 |
| prefix | 历史记录 | 历史记录(1)、历史记录兼容(1)、历史记录状态(1) | 3 |
| prefix | 路径 | 路径(2)、路径状态(1) | 3 |
| prefix | 冒烟测试 | 冒烟测试(2)、冒烟测试数据(1) | 3 |
| prefix | 匹配目标 | 匹配目标(2)、匹配目标字段(1) | 3 |
| prefix | 生成速度 | 生成速度(2)、生成速度对比(1) | 3 |
| prefix | 数量 | 数量(1)、数量上限(1)、数量约束(1) | 3 |
| prefix | 网卡 | 网卡(1)、网卡判据(1)、网卡型号(1) | 3 |
| prefix | 显存预留 | 显存预留(2)、显存预留量(1) | 3 |
| prefix | 显存预算 | 显存预算(2)、显存预算参数(1) | 3 |
| prefix | 显卡 | 显卡(1)、显卡配置(1)、显卡型号(1) | 3 |
| prefix | 站点 | 站点(2)、站点运行状态(1) | 3 |
| prefix | 织纹 | 织纹(1)、织纹处理(1)、织纹可见度(1) | 3 |
| prefix | 最大上下文 | 最大上下文(2)、最大上下文长度(1) | 3 |
| prefix | kv格式 | KV 格式清单(2)、KV格式(1) | 3 |
| prefix | maxtokens | max_tokens(1)、maxTokens(1)、maxTokens 当前值(1) | 3 |
| prefix | npm包 | npm 包(1)、npm 包名(1)、npm包名(1) | 3 |
| prefix | 材质 | 材质(1)、材质与功效表述(1) | 2 |
| prefix | 槽位数 | 槽位数(1)、槽位数量(1) | 2 |
| prefix | 草稿层 | 草稿层(1)、草稿层位置(1) | 2 |
| prefix | 测试配置 | 测试配置(1)、测试配置备份路径(1) | 2 |
| prefix | 抽取输入 | 抽取输入(1)、抽取输入格式(1) | 2 |
| prefix | 抽取提示词 | 抽取提示词(1)、抽取提示词语言(1) | 2 |
| prefix | 当前模型 | 当前模型(1)、当前模型组合(1) | 2 |
| prefix | 短题测试 | 短题测试(1)、短题测试结果(1) | 2 |
| prefix | 分块数量 | 分块数量(1)、分块数量上限(1) | 2 |
| prefix | 否词线 | 否词线(1)、否词线冲突(1) | 2 |
| prefix | 根因 | 根因(1)、根因定案(1) | 2 |
| prefix | 官方帮助页 | 官方帮助页(1)、官方帮助页性质(1) | 2 |
| prefix | 合并计时器 | 合并计时器(1)、合并计时器优化(1) | 2 |
| prefix | 缓存命中 | 缓存命中(1)、缓存命中速度(1) | 2 |
| prefix | 基座 | 基座(1)、基座模型(1) | 2 |
| prefix | 架构 | 架构(1)、架构支持(1) | 2 |
| prefix | 解码性能 | 解码性能(1)、解码性能上限(1) | 2 |
| prefix | 静态ip | 静态 IP(1)、静态IP备份路径(1) | 2 |
| prefix | 留档文档 | 留档文档(1)、留档文档行数(1) | 2 |
| prefix | 模型别名 | 模型别名(1)、模型别名约定(1) | 2 |
| prefix | 模型文件 | 模型文件(1)、模型文件校验命令(1) | 2 |
| prefix | 模型选择 | 模型选择(1)、模型选择方式(1) | 2 |
| prefix | 内核 | 内核(1)、内核补丁(1) | 2 |
| prefix | 配色 | 配色(1)、配色描述方式(1) | 2 |
| prefix | 商品描述 | 商品描述(1)、商品描述长度(1) | 2 |
| prefix | 实体归属问题 | 实体归属问题(1)、实体归属问题成因(1) | 2 |
| prefix | 水珠 | 水珠(1)、水珠状态(1) | 2 |
| prefix | 思考档位 | 思考档位(1)、思考档位命名(1) | 2 |
| prefix | 思考开关 | 思考开关(1)、思考开关处理(1) | 2 |
| prefix | 无参考图拦截 | 无参考图拦截(1)、无参考图拦截行为(1) | 2 |
| prefix | 验收清单 | 验收清单(1)、验收清单路径(1) | 2 |
| prefix | 引擎版本 | 引擎版本(1)、引擎版本要求(1) | 2 |
| prefix | 语言存储 | 语言存储(1)、语言存储级别(1) | 2 |
| prefix | 预算上限 | 预算上限(1)、预算上限调整(1) | 2 |
| prefix | 运行版本 | 运行版本(1)、运行版本补丁状态(1) | 2 |
| prefix | 运行配置 | 运行配置(1)、运行配置快照(1) | 2 |
| prefix | 质量测试 | 质量测试(1)、质量测试结果(1) | 2 |
| prefix | 逐字校验 | 逐字校验(1)、逐字校验机制(1) | 2 |
| prefix | 自带草稿器 | 自带草稿器(1)、自带草稿器速度(1) | 2 |
| prefix | cpu | CPU(1)、CPU 指令集(1) | 2 |
| prefix | dns | DNS(1)、DNS 配置(1) | 2 |
| prefix | ple-io | ple-io(1)、ple-io 参数(1) | 2 |
| prefix | strata | strata(1)、strata 代码引用数(1) | 2 |

## 事件 / 属性分类

### 时序状态（490）

| 谓词 | 事实数 | 判据 |
| --- | ---: | --- |
| 运行状态 | 87 | time_varying_keyword |
| 采用状态 | 79 | time_varying_keyword |
| 验证结果 | 74 | time_varying_keyword |
| 测试结果 | 67 | time_varying_keyword |
| 校验结果 | 47 | time_varying_keyword |
| 版本号 | 42 | time_varying_keyword |
| 部署状态 | 42 | time_varying_keyword |
| 提交状态 | 16 | time_varying_keyword |
| 审计结果 | 15 | time_varying_keyword |
| 当前值 | 14 | time_varying_keyword |
| 全链路耗时 | 12 | time_varying_keyword |
| 审核结果 | 11 | time_varying_keyword |
| 预计出图耗时 | 11 | time_varying_keyword |
| 版本 | 6 | time_varying_keyword |
| 验证方式 | 6 | time_varying_keyword |
| 最新提交 | 5 | time_varying_keyword |
| 版本要求 | 4 | time_varying_keyword |
| 测试状态 | 4 | time_varying_keyword |
| 构建产物 | 4 | time_varying_keyword |
| 恢复版本 | 4 | time_varying_keyword |
| 回滚方式 | 4 | time_varying_keyword |
| 排字状态 | 4 | time_varying_keyword |
| 生成状态 | 4 | time_varying_keyword |
| 安装状态 | 3 | time_varying_keyword |
| 部署方式 | 3 | time_varying_keyword |
| 部署路径 | 3 | time_varying_keyword |
| 测试覆盖 | 3 | time_varying_keyword |
| 出图耗时 | 3 | time_varying_keyword |
| 当前设备 | 3 | time_varying_keyword |
| 广告状态 | 3 | time_varying_keyword |
| 回滚备份 | 3 | time_varying_keyword |
| 加载状态 | 3 | time_varying_keyword |
| 检索结果 | 3 | time_varying_keyword |
| 迁移状态 | 3 | time_varying_keyword |
| 生成耗时 | 3 | time_varying_keyword |
| 适配状态 | 3 | time_varying_keyword |
| 同步状态 | 3 | time_varying_keyword |
| 验证范围 | 3 | time_varying_keyword |
| 验证命令 | 3 | time_varying_keyword |
| 依赖版本 | 3 | time_varying_keyword |
| 最新版本 | 3 | time_varying_keyword |
| 保留状态 | 2 | time_varying_keyword |
| 备份状态 | 2 | time_varying_keyword |
| 部署痕迹 | 2 | time_varying_keyword |
| 采用版本 | 2 | time_varying_keyword |
| 超分耗时 | 2 | time_varying_keyword |
| 超分状态 | 2 | time_varying_keyword |
| 打包结果 | 2 | time_varying_keyword |
| 当前版本 | 2 | time_varying_keyword |
| 对照结果 | 2 | time_varying_keyword |
| 工作区状态 | 2 | time_varying_keyword |
| 冷跑耗时 | 2 | time_varying_keyword |
| 离线加载耗时 | 2 | time_varying_keyword |
| 连接状态 | 2 | time_varying_keyword |
| 冒烟测试 | 2 | time_varying_keyword |
| 入库状态 | 2 | time_varying_keyword |
| 审查结果 | 2 | time_varying_keyword |
| 实际协商状态 | 2 | time_varying_keyword |
| 推送状态 | 2 | time_varying_keyword |
| 文档状态 | 2 | time_varying_keyword |
| 文字状态 | 2 | time_varying_keyword |
| 下载进度 | 2 | time_varying_keyword |
| 下载状态 | 2 | time_varying_keyword |
| 校准状态 | 2 | time_varying_keyword |
| 业务文件状态 | 2 | time_varying_keyword |
| 硬测试总分 | 2 | time_varying_keyword |
| 预计剩余时间 | 2 | time_varying_keyword |
| 预检结果 | 2 | time_varying_keyword |
| 运行方式 | 2 | time_varying_keyword |
| 状态页地址 | 2 | time_varying_keyword |
| 自启状态 | 2 | time_varying_keyword |
| 总响应时间 | 2 | time_varying_keyword |
| npm 版本 | 2 | time_varying_keyword |
| 768草稿功能状态 | 1 | time_varying_keyword |
| 768草稿状态 | 1 | time_varying_keyword |
| 安装版本 | 1 | time_varying_keyword |
| 安装副本状态 | 1 | time_varying_keyword |
| 安装文档状态 | 1 | time_varying_keyword |
| 摆放状态 | 1 | time_varying_keyword |
| 版本策略 | 1 | time_varying_keyword |
| 版本触发 | 1 | time_varying_keyword |
| 版本机制 | 1 | time_varying_keyword |
| 版本兼容 | 1 | time_varying_keyword |
| 版本列表 | 1 | time_varying_keyword |
| 版本内容 | 1 | time_varying_keyword |
| 版本评价 | 1 | time_varying_keyword |
| 版本区间 | 1 | time_varying_keyword |
| 版本状态 | 1 | time_varying_keyword |
| 半选框测试 | 1 | time_varying_keyword |
| 绑定状态 | 1 | time_varying_keyword |
| 包名占用状态 | 1 | time_varying_keyword |
| 包名状态 | 1 | time_varying_keyword |
| 本机测试结论 | 1 | time_varying_keyword |
| 编码耗时 | 1 | time_varying_keyword |
| 编译版本 | 1 | time_varying_keyword |
| 编译结果 | 1 | time_varying_keyword |
| 变异验证 | 1 | time_varying_keyword |
| 标签状态 | 1 | time_varying_keyword |
| 不可删除版本 | 1 | time_varying_keyword |
| 部署安排 | 1 | time_varying_keyword |
| 部署调研结论 | 1 | time_varying_keyword |
| 部署结论 | 1 | time_varying_keyword |
| 部署卡数 | 1 | time_varying_keyword |
| 部署留档 | 1 | time_varying_keyword |
| 部署配方 | 1 | time_varying_keyword |
| 部署位置 | 1 | time_varying_keyword |
| 部署形式 | 1 | time_varying_keyword |
| 部署职责 | 1 | time_varying_keyword |
| 采样耗时 | 1 | time_varying_keyword |
| 参考图准备状态 | 1 | time_varying_keyword |
| 参数核对结果 | 1 | time_varying_keyword |
| 残留状态 | 1 | time_varying_keyword |
| 藏针测试结果 | 1 | time_varying_keyword |
| 测试版启动脚本路径 | 1 | time_varying_keyword |
| 测试参数 | 1 | time_varying_keyword |
| 测试断言修改 | 1 | time_varying_keyword |
| 测试范围 | 1 | time_varying_keyword |
| 测试方案 | 1 | time_varying_keyword |
| 测试后运行模式 | 1 | time_varying_keyword |
| 测试环境 | 1 | time_varying_keyword |
| 测试机制 | 1 | time_varying_keyword |
| 测试记录特征 | 1 | time_varying_keyword |
| 测试角度 | 1 | time_varying_keyword |
| 测试模型地址 | 1 | time_varying_keyword |
| 测试目标 | 1 | time_varying_keyword |
| 测试配置 | 1 | time_varying_keyword |
| 测试配置备份路径 | 1 | time_varying_keyword |
| 测试请求数量 | 1 | time_varying_keyword |
| 测试缺口 | 1 | time_varying_keyword |
| 测试任务 | 1 | time_varying_keyword |
| 测试思考模式 | 1 | time_varying_keyword |
| 测试通过条件 | 1 | time_varying_keyword |
| 测试用例 | 1 | time_varying_keyword |
| 测试API地址 | 1 | time_varying_keyword |
| 插件版本 | 1 | time_varying_keyword |
| 插件认证状态 | 1 | time_varying_keyword |
| 产品条码状态 | 1 | time_varying_keyword |
| 超分2K部署与验收 | 1 | time_varying_keyword |
| 超分耗时占比 | 1 | time_varying_keyword |
| 超分结果 | 1 | time_varying_keyword |
| 超分优化后耗时 | 1 | time_varying_keyword |
| 超时时间 | 1 | time_varying_keyword |
| 成立时间 | 1 | time_varying_keyword |
| 成品状态 | 1 | time_varying_keyword |
| 尺寸实测结果 | 1 | time_varying_keyword |
| 初始化状态 | 1 | time_varying_keyword |
| 处理状态 | 1 | time_varying_keyword |
| 触发结果 | 1 | time_varying_keyword |
| 磁盘状态 | 1 | time_varying_keyword |
| 存放状态 | 1 | time_varying_keyword |
| 达标状态 | 1 | time_varying_keyword |
| 代码测试结果 | 1 | time_varying_keyword |
| 代码审计结果 | 1 | time_varying_keyword |
| 代码图谱状态 | 1 | time_varying_keyword |
| 单参考图耗时增量 | 1 | time_varying_keyword |
| 单测结果 | 1 | time_varying_keyword |
| 单次耗时 | 1 | time_varying_keyword |
| 单元测试通过数 | 1 | time_varying_keyword |
| 当前测试结果 | 1 | time_varying_keyword |
| 当前词表精度 | 1 | time_varying_keyword |
| 当前存储状态 | 1 | time_varying_keyword |
| 当前服务模型 | 1 | time_varying_keyword |
| 当前服务配置 | 1 | time_varying_keyword |
| 当前缓存占用 | 1 | time_varying_keyword |
| 当前模型 | 1 | time_varying_keyword |
| 当前模型组合 | 1 | time_varying_keyword |
| 当前配置 | 1 | time_varying_keyword |
| 当前驱动版本 | 1 | time_varying_keyword |
| 当前生图路由 | 1 | time_varying_keyword |
| 当前适用性 | 1 | time_varying_keyword |
| 当前问题 | 1 | time_varying_keyword |
| 当前限制 | 1 | time_varying_keyword |
| 当前修补限制 | 1 | time_varying_keyword |
| 当前运行包 | 1 | time_varying_keyword |
| 到 COS 握手耗时 | 1 | time_varying_keyword |
| 底稿校验结果 | 1 | time_varying_keyword |
| 底图状态 | 1 | time_varying_keyword |
| 调整状态 | 1 | time_varying_keyword |
| 独立测试结果 | 1 | time_varying_keyword |
| 端口监听状态 | 1 | time_varying_keyword |
| 短题测试 | 1 | time_varying_keyword |
| 短题测试结果 | 1 | time_varying_keyword |
| 队列状态 | 1 | time_varying_keyword |
| 对比调研结果 | 1 | time_varying_keyword |
| 对比结果 | 1 | time_varying_keyword |
| 对照测试 | 1 | time_varying_keyword |
| 多节点状态 | 1 | time_varying_keyword |
| 多语言测试 | 1 | time_varying_keyword |
| 发布结果 | 1 | time_varying_keyword |
| 发布状态 | 1 | time_varying_keyword |
| 访问状态 | 1 | time_varying_keyword |
| 飞书网关配置状态 | 1 | time_varying_keyword |
| 分类规则测试 | 1 | time_varying_keyword |
| 分片版本状态 | 1 | time_varying_keyword |
| 分支状态 | 1 | time_varying_keyword |
| 服务状态 | 1 | time_varying_keyword |
| 负向提示词实测结果 | 1 | time_varying_keyword |
| 复测状态 | 1 | time_varying_keyword |
| 副本版本 | 1 | time_varying_keyword |
| 副本一致性验证方式 | 1 | time_varying_keyword |
| 跟卖状态 | 1 | time_varying_keyword |
| 跟踪状态 | 1 | time_varying_keyword |
| 工作区同步状态 | 1 | time_varying_keyword |
| 工作树状态 | 1 | time_varying_keyword |
| 功能状态 | 1 | time_varying_keyword |
| 供应链校验结果 | 1 | time_varying_keyword |
| 构建步骤 | 1 | time_varying_keyword |
| 构建产物路径 | 1 | time_varying_keyword |
| 构建结论 | 1 | time_varying_keyword |
| 构建验证 | 1 | time_varying_keyword |
| 构建状态 | 1 | time_varying_keyword |
| 挂载状态 | 1 | time_varying_keyword |
| 关闭思考算术结果 | 1 | time_varying_keyword |
| 官方测试结果 | 1 | time_varying_keyword |
| 官方校验结果 | 1 | time_varying_keyword |
| 管理状态 | 1 | time_varying_keyword |
| 归档结果 | 1 | time_varying_keyword |
| 规则状态 | 1 | time_varying_keyword |
| 国际化状态 | 1 | time_varying_keyword |
| 还原状态 | 1 | time_varying_keyword |
| 后端测试结果 | 1 | time_varying_keyword |
| 后台词校验结果 | 1 | time_varying_keyword |
| 候选稿状态 | 1 | time_varying_keyword |
| 滑块连接状态 | 1 | time_varying_keyword |
| 缓存测试结果 | 1 | time_varying_keyword |
| 恢复验证 | 1 | time_varying_keyword |
| 恢复状态 | 1 | time_varying_keyword |
| 回滚后果 | 1 | time_varying_keyword |
| 回滚阶梯是 | 1 | time_varying_keyword |
| 回滚配置 | 1 | time_varying_keyword |
| 回滚日期 | 1 | time_varying_keyword |
| 回滚状态 | 1 | time_varying_keyword |
| 回切耗时 | 1 | time_varying_keyword |
| 回填结果 | 1 | time_varying_keyword |
| 混合状态主体数 | 1 | time_varying_keyword |
| 活动截止时间 | 1 | time_varying_keyword |
| 基底版本 | 1 | time_varying_keyword |
| 基线测试结果 | 1 | time_varying_keyword |
| 集成验证结果 | 1 | time_varying_keyword |
| 计数传导结果 | 1 | time_varying_keyword |
| 计数验证方式 | 1 | time_varying_keyword |
| 记忆提案状态 | 1 | time_varying_keyword |
| 加载耗时 | 1 | time_varying_keyword |
| 加字状态 | 1 | time_varying_keyword |
| 兼容结果 | 1 | time_varying_keyword |
| 检查结果 | 1 | time_varying_keyword |
| 检索验证 | 1 | time_varying_keyword |
| 建设状态 | 1 | time_varying_keyword |
| 健康检查结果 | 1 | time_varying_keyword |
| 健康状态 | 1 | time_varying_keyword |
| 鉴权结果 | 1 | time_varying_keyword |
| 结果明细 | 1 | time_varying_keyword |
| 结果文件路径 | 1 | time_varying_keyword |
| 截断引入版本 | 1 | time_varying_keyword |
| 截断引入时间 | 1 | time_varying_keyword |
| 解码耗时 | 1 | time_varying_keyword |
| 界面测试结果 | 1 | time_varying_keyword |
| 紧凑规则结果 | 1 | time_varying_keyword |
| 静态资源版本 | 1 | time_varying_keyword |
| 旧版错误状态 | 1 | time_varying_keyword |
| 旧标签状态 | 1 | time_varying_keyword |
| 旧稿状态 | 1 | time_varying_keyword |
| 旧规则状态 | 1 | time_varying_keyword |
| 旧驱动版本 | 1 | time_varying_keyword |
| 可选版本 | 1 | time_varying_keyword |
| 库存状态 | 1 | time_varying_keyword |
| 拉片连接状态 | 1 | time_varying_keyword |
| 拉头状态 | 1 | time_varying_keyword |
| 来源确认结果 | 1 | time_varying_keyword |
| 冷预读取耗时 | 1 | time_varying_keyword |
| 历史记录状态 | 1 | time_varying_keyword |
| 连接测试 | 1 | time_varying_keyword |
| 量化工具状态 | 1 | time_varying_keyword |
| 留档状态 | 1 | time_varying_keyword |
| 路径状态 | 1 | time_varying_keyword |
| 落盘状态 | 1 | time_varying_keyword |
| 冒烟测试数据 | 1 | time_varying_keyword |
| 梦境测试 | 1 | time_varying_keyword |
| 面板测试通过数 | 1 | time_varying_keyword |
| 模型列表调用结果 | 1 | time_varying_keyword |
| 模型下载状态 | 1 | time_varying_keyword |
| 模型源文件状态 | 1 | time_varying_keyword |
| 默认思考算术结果 | 1 | time_varying_keyword |
| 默认思考状态 | 1 | time_varying_keyword |
| 墓碑记录状态 | 1 | time_varying_keyword |
| 判定结果 | 1 | time_varying_keyword |
| 配置采用状态 | 1 | time_varying_keyword |
| 配置接口状态 | 1 | time_varying_keyword |
| 配置状态 | 1 | time_varying_keyword |
| 批量出图耗时 | 1 | time_varying_keyword |
| 启用结果 | 1 | time_varying_keyword |
| 启用状态 | 1 | time_varying_keyword |
| 弃用状态 | 1 | time_varying_keyword |
| 契约测试 | 1 | time_varying_keyword |
| 迁移结果 | 1 | time_varying_keyword |
| 前端部署方式 | 1 | time_varying_keyword |
| 前台验收时间 | 1 | time_varying_keyword |
| 墙钟耗时倍数 | 1 | time_varying_keyword |
| 清理状态 | 1 | time_varying_keyword |
| 驱动层状态 | 1 | time_varying_keyword |
| 驱动状态 | 1 | time_varying_keyword |
| 全局认证状态 | 1 | time_varying_keyword |
| 全量测试结果 | 1 | time_varying_keyword |
| 热专家文件状态 | 1 | time_varying_keyword |
| 任务树状态 | 1 | time_varying_keyword |
| 日本站上线日期 | 1 | time_varying_keyword |
| 日期格式化问题 | 1 | time_varying_keyword |
| 日期格式硬编码 | 1 | time_varying_keyword |
| 扫描结果 | 1 | time_varying_keyword |
| 审计文档状态 | 1 | time_varying_keyword |
| 升级日期 | 1 | time_varying_keyword |
| 升级验证结果 | 1 | time_varying_keyword |
| 生产库状态 | 1 | time_varying_keyword |
| 生成侧验证内容 | 1 | time_varying_keyword |
| 生成结果 | 1 | time_varying_keyword |
| 时间筛选 | 1 | time_varying_keyword |
| 实测耗时 | 1 | time_varying_keyword |
| 实测状态 | 1 | time_varying_keyword |
| 实例状态 | 1 | time_varying_keyword |
| 实验变体状态 | 1 | time_varying_keyword |
| 事实提取测试 | 1 | time_varying_keyword |
| 视觉测试结果 | 1 | time_varying_keyword |
| 试稿状态 | 1 | time_varying_keyword |
| 试验采用状态 | 1 | time_varying_keyword |
| 试运行命令 | 1 | time_varying_keyword |
| 适配结果 | 1 | time_varying_keyword |
| 收录状态 | 1 | time_varying_keyword |
| 首版修正稿版本号 | 1 | time_varying_keyword |
| 首版修正稿状态 | 1 | time_varying_keyword |
| 首次部署方式 | 1 | time_varying_keyword |
| 首轮测试结果 | 1 | time_varying_keyword |
| 首周广告结果 | 1 | time_varying_keyword |
| 输出状态 | 1 | time_varying_keyword |
| 数据层P0状态 | 1 | time_varying_keyword |
| 刷新结果 | 1 | time_varying_keyword |
| 双源核对结果 | 1 | time_varying_keyword |
| 水珠状态 | 1 | time_varying_keyword |
| 宿主版本要求 | 1 | time_varying_keyword |
| 宿主运行时 | 1 | time_varying_keyword |
| 算术题结果 | 1 | time_varying_keyword |
| 提案队列状态 | 1 | time_varying_keyword |
| 提示词准备状态 | 1 | time_varying_keyword |
| 条痕改善结果 | 1 | time_varying_keyword |
| 同名上传版本化缺陷 | 1 | time_varying_keyword |
| 图片描述结果 | 1 | time_varying_keyword |
| 完成进度 | 1 | time_varying_keyword |
| 完成状态 | 1 | time_varying_keyword |
| 完整规则结果 | 1 | time_varying_keyword |
| 网页状态功能 | 1 | time_varying_keyword |
| 危险 API 扫描结果 | 1 | time_varying_keyword |
| 未测试范围 | 1 | time_varying_keyword |
| 温缓存预读取耗时 | 1 | time_varying_keyword |
| 文档测试 | 1 | time_varying_keyword |
| 文件同步结果 | 1 | time_varying_keyword |
| 无密钥调用结果 | 1 | time_varying_keyword |
| 无作用域包名状态 | 1 | time_varying_keyword |
| 误回滚版本 | 1 | time_varying_keyword |
| 系统与驱动版本 | 1 | time_varying_keyword |
| 下载时间 | 1 | time_varying_keyword |
| 显存状态 | 1 | time_varying_keyword |
| 现役状态 | 1 | time_varying_keyword |
| 现有验证结果 | 1 | time_varying_keyword |
| 线上标记获取结果 | 1 | time_varying_keyword |
| 线上状态 | 1 | time_varying_keyword |
| 陷阱识别结果 | 1 | time_varying_keyword |
| 向量覆盖率 | 1 | time_varying_keyword |
| 小样本测试结果 | 1 | time_varying_keyword |
| 行为测试 | 1 | time_varying_keyword |
| 修改状态 | 1 | time_varying_keyword |
| 修饰状态 | 1 | time_varying_keyword |
| 研读状态 | 1 | time_varying_keyword |
| 验收结果 | 1 | time_varying_keyword |
| 验收状态 | 1 | time_varying_keyword |
| 验证档案 | 1 | time_varying_keyword |
| 验证方法 | 1 | time_varying_keyword |
| 验证口径 | 1 | time_varying_keyword |
| 验证命令退出码 | 1 | time_varying_keyword |
| 验证内容 | 1 | time_varying_keyword |
| 验证平台 | 1 | time_varying_keyword |
| 验证期限 | 1 | time_varying_keyword |
| 验证器要求 | 1 | time_varying_keyword |
| 验证入口 | 1 | time_varying_keyword |
| 验证限制 | 1 | time_varying_keyword |
| 样本运行地址 | 1 | time_varying_keyword |
| 样本运行模型 | 1 | time_varying_keyword |
| 样张状态 | 1 | time_varying_keyword |
| 依赖检查结果 | 1 | time_varying_keyword |
| 移除结果 | 1 | time_varying_keyword |
| 以太网当前排查状态 | 1 | time_varying_keyword |
| 引擎版本 | 1 | time_varying_keyword |
| 引擎版本要求 | 1 | time_varying_keyword |
| 引擎冷启耗时 | 1 | time_varying_keyword |
| 引文核对结果 | 1 | time_varying_keyword |
| 引用状态 | 1 | time_varying_keyword |
| 硬测试题数 | 1 | time_varying_keyword |
| 优惠码状态 | 1 | time_varying_keyword |
| 语言判定结果 | 1 | time_varying_keyword |
| 预计耗时 | 1 | time_varying_keyword |
| 预计下载耗时 | 1 | time_varying_keyword |
| 预览状态 | 1 | time_varying_keyword |
| 预算状态 | 1 | time_varying_keyword |
| 元数据状态 | 1 | time_varying_keyword |
| 原版本号 | 1 | time_varying_keyword |
| 原始结果 | 1 | time_varying_keyword |
| 运行版本 | 1 | time_varying_keyword |
| 运行版本补丁状态 | 1 | time_varying_keyword |
| 运行参数 | 1 | time_varying_keyword |
| 运行副本来源 | 1 | time_varying_keyword |
| 运行副本路径 | 1 | time_varying_keyword |
| 运行兼容性 | 1 | time_varying_keyword |
| 运行进程 | 1 | time_varying_keyword |
| 运行模式 | 1 | time_varying_keyword |
| 运行配置 | 1 | time_varying_keyword |
| 运行配置快照 | 1 | time_varying_keyword |
| 运行时间 | 1 | time_varying_keyword |
| 运行时目录注入 | 1 | time_varying_keyword |
| 运行时值过滤 | 1 | time_varying_keyword |
| 运行显存 | 1 | time_varying_keyword |
| 运行账户 | 1 | time_varying_keyword |
| 站点运行状态 | 1 | time_varying_keyword |
| 长抽取测试 | 1 | time_varying_keyword |
| 长上下文测试规模 | 1 | time_varying_keyword |
| 长上下文测试结果 | 1 | time_varying_keyword |
| 长上下文验证结果 | 1 | time_varying_keyword |
| 长文本事实提取测试 | 1 | time_varying_keyword |
| 长文事实抽取结果 | 1 | time_varying_keyword |
| 长QA测试 | 1 | time_varying_keyword |
| 真机验证结果 | 1 | time_varying_keyword |
| 正常路径验证结果 | 1 | time_varying_keyword |
| 正确回滚范围 | 1 | time_varying_keyword |
| 直传验证方法 | 1 | time_varying_keyword |
| 直连返回状态 | 1 | time_varying_keyword |
| 直连状态 | 1 | time_varying_keyword |
| 质量测试 | 1 | time_varying_keyword |
| 质量测试结果 | 1 | time_varying_keyword |
| 质量验证结果 | 1 | time_varying_keyword |
| 中文抽取结果 | 1 | time_varying_keyword |
| 重绘耗时 | 1 | time_varying_keyword |
| 重试机制版本 | 1 | time_varying_keyword |
| 重试机制时间 | 1 | time_varying_keyword |
| 主机状态 | 1 | time_varying_keyword |
| 主线版本 | 1 | time_varying_keyword |
| 抓取状态 | 1 | time_varying_keyword |
| 状态 | 1 | time_varying_keyword |
| 状态灯轮询间隔 | 1 | time_varying_keyword |
| 状态接口鉴权 | 1 | time_varying_keyword |
| 状态确认 | 1 | time_varying_keyword |
| 状态识别 | 1 | time_varying_keyword |
| 自动恢复状态 | 1 | time_varying_keyword |
| 综合采用状态 | 1 | time_varying_keyword |
| 组件验证 | 1 | time_varying_keyword |
| 最后修改时间 | 1 | time_varying_keyword |
| 作用域包名状态 | 1 | time_varying_keyword |
| 作用域路径状态 | 1 | time_varying_keyword |
| API 测试通过数 | 1 | time_varying_keyword |
| API测试结果 | 1 | time_varying_keyword |
| bot 身份状态 | 1 | time_varying_keyword |
| chunk=8192 测试结果 | 1 | time_varying_keyword |
| CI 状态 | 1 | time_varying_keyword |
| cordis版本 | 1 | time_varying_keyword |
| CUDA 版本 | 1 | time_varying_keyword |
| dry-run结果 | 1 | time_varying_keyword |
| Engine版本 | 1 | time_varying_keyword |
| ExecStart 版本 | 1 | time_varying_keyword |
| gcc 版本 | 1 | time_varying_keyword |
| git 版本 | 1 | time_varying_keyword |
| GPU 切换验证命令 | 1 | time_varying_keyword |
| invalid 状态翻译缺失根因 | 1 | time_varying_keyword |
| IP 配置状态 | 1 | time_varying_keyword |
| kv q8v4 采用状态 | 1 | time_varying_keyword |
| maxTokens 当前值 | 1 | time_varying_keyword |
| MTP --spec 2 测试结果 | 1 | time_varying_keyword |
| MTP 采用状态 | 1 | time_varying_keyword |
| MTP 历史测试 | 1 | time_varying_keyword |
| MTP 运行时生成工具 | 1 | time_varying_keyword |
| NetDiag 存档与运行目录 | 1 | time_varying_keyword |
| Node版本兼容 | 1 | time_varying_keyword |
| Node版本门槛 | 1 | time_varying_keyword |
| Omni Q4_K_M 测试结果 | 1 | time_varying_keyword |
| prefill 扫描结果 2026-12-17 | 1 | time_varying_keyword |
| profile 配置状态 | 1 | time_varying_keyword |
| Python 版本 | 1 | time_varying_keyword |
| Python 运行环境 | 1 | time_varying_keyword |
| schema版本 | 1 | time_varying_keyword |
| schemastery版本 | 1 | time_varying_keyword |
| session隔离结果 | 1 | time_varying_keyword |
| SQL 检查结果 | 1 | time_varying_keyword |
| UD-Q4_K_XL 实测结果 | 1 | time_varying_keyword |
| user 身份状态 | 1 | time_varying_keyword |
| Vision 挂载状态 | 1 | time_varying_keyword |

### 叙事（155）

| 谓词 | 事实数 | 判据 |
| --- | ---: | --- |
| 失败原因 | 93 | narrative_keyword |
| 方案定位 | 5 | narrative_keyword |
| 诊断结论 | 5 | narrative_keyword |
| 拒绝原因 | 4 | narrative_keyword |
| 必改问题 | 3 | narrative_keyword |
| 配置建议 | 3 | narrative_keyword |
| 思考模式 | 3 | narrative_keyword |
| 遗留问题 | 3 | narrative_keyword |
| 影响范围 | 3 | narrative_keyword |
| 报错原因 | 2 | narrative_keyword |
| 采用方案 | 2 | narrative_keyword |
| 故障原因 | 2 | narrative_keyword |
| 盒体问题 | 2 | narrative_keyword |
| 兼容问题 | 2 | narrative_keyword |
| 警告判断 | 2 | narrative_keyword |
| 留档问题 | 2 | narrative_keyword |
| 思考配置 | 2 | narrative_keyword |
| 推荐方案 | 2 | narrative_keyword |
| 问题判断 | 2 | narrative_keyword |
| 主标题方案 | 2 | narrative_keyword |
| 绑定失败原因 | 1 | narrative_keyword |
| 备用思考档位配置键 | 1 | narrative_keyword |
| 标题失效原因 | 1 | narrative_keyword |
| 标注方案效果 | 1 | narrative_keyword |
| 补丁生效判断 | 1 | narrative_keyword |
| 采用建议 | 1 | narrative_keyword |
| 参考图问题 | 1 | narrative_keyword |
| 参数建议 | 1 | narrative_keyword |
| 参数顺序影响 | 1 | narrative_keyword |
| 残留原因 | 1 | narrative_keyword |
| 槽位竞争影响 | 1 | narrative_keyword |
| 查重结论 | 1 | narrative_keyword |
| 抽取思考配置 | 1 | narrative_keyword |
| 抽取质量问题 | 1 | narrative_keyword |
| 处理建议 | 1 | narrative_keyword |
| 代理剥离 Range 头问题 | 1 | narrative_keyword |
| 待处理问题 | 1 | narrative_keyword |
| 低档位思考量 | 1 | narrative_keyword |
| 短对话场景影响 | 1 | narrative_keyword |
| 对 .21 的适用性判断 | 1 | narrative_keyword |
| 对照结论 | 1 | narrative_keyword |
| 访问风险 | 1 | narrative_keyword |
| 分专家层缓存建议 | 1 | narrative_keyword |
| 风格建议 | 1 | narrative_keyword |
| 风险等级 | 1 | narrative_keyword |
| 附件影响 | 1 | narrative_keyword |
| 复审发现 | 1 | narrative_keyword |
| 副文案方案 | 1 | narrative_keyword |
| 盖子形态问题 | 1 | narrative_keyword |
| 构图问题 | 1 | narrative_keyword |
| 孤儿原因 | 1 | narrative_keyword |
| 故障结论 | 1 | narrative_keyword |
| 关闭思考配置 | 1 | narrative_keyword |
| 关闭思考写法 | 1 | narrative_keyword |
| 关闭影响 | 1 | narrative_keyword |
| 规则建议 | 1 | narrative_keyword |
| 规则影响 | 1 | narrative_keyword |
| 后台计数器建议 | 1 | narrative_keyword |
| 缓存容量建议 | 1 | narrative_keyword |
| 加价建议 | 1 | narrative_keyword |
| 建议出价 | 1 | narrative_keyword |
| 界面语言影响范围 | 1 | narrative_keyword |
| 金属光线建议 | 1 | narrative_keyword |
| 精度结论 | 1 | narrative_keyword |
| 拒绝原因记录 | 1 | narrative_keyword |
| 默认思考档位 | 1 | narrative_keyword |
| 默认思考模式 | 1 | narrative_keyword |
| 判断结论 | 1 | narrative_keyword |
| 配置丢失原因 | 1 | narrative_keyword |
| 配置影响 | 1 | narrative_keyword |
| 批处理结论 | 1 | narrative_keyword |
| 弃用原因 | 1 | narrative_keyword |
| 潜在影响 | 1 | narrative_keyword |
| 切换风险 | 1 | narrative_keyword |
| 切卡影响 | 1 | narrative_keyword |
| 清理原因 | 1 | narrative_keyword |
| 权重衰减影响 | 1 | narrative_keyword |
| 热度风险 | 1 | narrative_keyword |
| 入口名问题 | 1 | narrative_keyword |
| 上下文方案 | 1 | narrative_keyword |
| 上一版偏差原因 | 1 | narrative_keyword |
| 审计结论章节 | 1 | narrative_keyword |
| 生产风险 | 1 | narrative_keyword |
| 剩余风险 | 1 | narrative_keyword |
| 失联原因 | 1 | narrative_keyword |
| 实体归属问题 | 1 | narrative_keyword |
| 实体归属问题成因 | 1 | narrative_keyword |
| 实验方案 | 1 | narrative_keyword |
| 适配结论 | 1 | narrative_keyword |
| 手工重排方案 | 1 | narrative_keyword |
| 输出质量影响 | 1 | narrative_keyword |
| 输入优化方案 | 1 | narrative_keyword |
| 思考档位 | 1 | narrative_keyword |
| 思考档位命名 | 1 | narrative_keyword |
| 思考降档策略 | 1 | narrative_keyword |
| 思考开关 | 1 | narrative_keyword |
| 思考开关处理 | 1 | narrative_keyword |
| 思考控制机制 | 1 | narrative_keyword |
| 思考模式档位 | 1 | narrative_keyword |
| 思考题速度 | 1 | narrative_keyword |
| 思考抑制机制 | 1 | narrative_keyword |
| 思考预算 | 1 | narrative_keyword |
| 淘汰影响 | 1 | narrative_keyword |
| 特写介绍图结论 | 1 | narrative_keyword |
| 提示词语言方案 | 1 | narrative_keyword |
| 头条实测对齐结论 | 1 | narrative_keyword |
| 投放策略判断 | 1 | narrative_keyword |
| 图谱影响面 | 1 | narrative_keyword |
| 推荐改进方案 | 1 | narrative_keyword |
| 外层纹理问题 | 1 | narrative_keyword |
| 文字衬底方案 | 1 | narrative_keyword |
| 问题等级分布 | 1 | narrative_keyword |
| 问题定位 | 1 | narrative_keyword |
| 问题根因 | 1 | narrative_keyword |
| 瑕疵原因 | 1 | narrative_keyword |
| 下载方案 | 1 | narrative_keyword |
| 显存风险 | 1 | narrative_keyword |
| 相关文章结论 | 1 | narrative_keyword |
| 消失原因 | 1 | narrative_keyword |
| 小词表速度影响 | 1 | narrative_keyword |
| 卸载建议 | 1 | narrative_keyword |
| 卸载影响 | 1 | narrative_keyword |
| 新后台词方案 | 1 | narrative_keyword |
| 性能差异原因 | 1 | narrative_keyword |
| 性能结论 | 1 | narrative_keyword |
| 修改原因 | 1 | narrative_keyword |
| 已知问题 | 1 | narrative_keyword |
| 异步启用判断 | 1 | narrative_keyword |
| 异常风险 | 1 | narrative_keyword |
| 英文显示原因 | 1 | narrative_keyword |
| 影响 | 1 | narrative_keyword |
| 影响面 | 1 | narrative_keyword |
| 预取参数建议 | 1 | narrative_keyword |
| 预算建议 | 1 | narrative_keyword |
| 预填上限原因 | 1 | narrative_keyword |
| 原方案问题 | 1 | narrative_keyword |
| 原问题 | 1 | narrative_keyword |
| 长对话场景影响 | 1 | narrative_keyword |
| 证据分级改进结论 | 1 | narrative_keyword |
| 执行建议 | 1 | narrative_keyword |
| 直传方案 | 1 | narrative_keyword |
| 质量结论 | 1 | narrative_keyword |
| 中文提示词风险 | 1 | narrative_keyword |
| 重复行问题 | 1 | narrative_keyword |
| 注入位置风险 | 1 | narrative_keyword |
| 自指降噪结论 | 1 | narrative_keyword |
| 最终建议 | 1 | narrative_keyword |
| COS 对象 Content-Type 问题 | 1 | narrative_keyword |
| decode 调优结论 | 1 | narrative_keyword |
| decode 速度结论 | 1 | narrative_keyword |
| list 响应 XML 解析安全问题 | 1 | narrative_keyword |
| max-context 建议 | 1 | narrative_keyword |
| MTP 结论 | 1 | narrative_keyword |
| MTP spec 深度结论 | 1 | narrative_keyword |
| Prefix Cache影响 | 1 | narrative_keyword |

### 持久属性（2408）

| 谓词 | 事实数 | 判据 |
| --- | ---: | --- |
| 修改内容 | 154 | no_event_keyword |
| 兼容机制 | 79 | durable_keyword |
| 文件大小 | 62 | durable_keyword |
| 作用 | 50 | no_event_keyword |
| 生效方式 | 49 | durable_keyword |
| 文件路径 | 25 | durable_keyword |
| 策划要点 | 24 | no_event_keyword |
| 显存占用 | 21 | no_event_keyword |
| 展示内容 | 21 | no_event_keyword |
| 画面尺寸 | 17 | no_event_keyword |
| 成品文件 | 14 | durable_keyword |
| 存放位置 | 13 | no_event_keyword |
| 构图特点 | 13 | no_event_keyword |
| 透明底实现机制 | 13 | no_event_keyword |
| 模型定位 | 12 | durable_keyword |
| 备份文件 | 9 | durable_keyword |
| 配置 | 9 | durable_keyword |
| 生成记录 | 9 | no_event_keyword |
| 本机评估 | 8 | no_event_keyword |
| 排字处理 | 8 | no_event_keyword |
| 文件 | 8 | durable_keyword |
| 保留内容 | 7 | no_event_keyword |
| 备份路径 | 7 | durable_keyword |
| 存放路径 | 7 | durable_keyword |
| 整体风格 | 7 | no_event_keyword |
| 解码速度 | 6 | no_event_keyword |
| 配置差异 | 6 | durable_keyword |
| 启动命令 | 6 | durable_keyword |
| 上下文长度 | 6 | no_event_keyword |
| 生成方式 | 6 | durable_keyword |
| 随机种子 | 6 | no_event_keyword |
| 推理档位 | 6 | no_event_keyword |
| 位置 | 6 | no_event_keyword |
| 主标题 | 6 | no_event_keyword |
| 参考图来源 | 5 | no_event_keyword |
| 参考图数量 | 5 | no_event_keyword |
| 稠密层精度 | 5 | no_event_keyword |
| 磁盘占用 | 5 | no_event_keyword |
| 覆盖范围 | 5 | durable_keyword |
| 后期排字 | 5 | no_event_keyword |
| 画面位置 | 5 | no_event_keyword |
| 价格 | 5 | no_event_keyword |
| 启动策略 | 5 | durable_keyword |
| 上传方式 | 5 | durable_keyword |
| 审计范围 | 5 | durable_keyword |
| 输出文件 | 5 | durable_keyword |
| 修改范围 | 5 | durable_keyword |
| 预填充速度 | 5 | no_event_keyword |
| KV 精度 | 5 | no_event_keyword |
| SHA-256 | 5 | no_event_keyword |
| 安装方式 | 4 | durable_keyword |
| 报告路径 | 4 | durable_keyword |
| 备份位置 | 4 | no_event_keyword |
| 标题成功率 | 4 | no_event_keyword |
| 服务端口 | 4 | durable_keyword |
| 副文案 | 4 | no_event_keyword |
| 恢复方式 | 4 | durable_keyword |
| 记录 ID | 4 | no_event_keyword |
| 监听地址 | 4 | durable_keyword |
| 监听端口 | 4 | durable_keyword |
| 健康检查 | 4 | no_event_keyword |
| 模型路径 | 4 | durable_keyword |
| 启动参数 | 4 | no_event_keyword |
| 任务均值 | 4 | no_event_keyword |
| 日志路径 | 4 | durable_keyword |
| 入库配置费 | 4 | durable_keyword |
| 生成种子 | 4 | no_event_keyword |
| 输出上限 | 4 | durable_keyword |
| 输出头精度 | 4 | no_event_keyword |
| 搜索关键字 | 4 | no_event_keyword |
| 透明占比 | 4 | no_event_keyword |
| 文档数量 | 4 | no_event_keyword |
| 文件用途 | 4 | durable_keyword |
| 整体解码速度 | 4 | no_event_keyword |
| 安装路径 | 3 | durable_keyword |
| 包大小 | 3 | durable_keyword |
| 包名 | 3 | no_event_keyword |
| 参考图 | 3 | no_event_keyword |
| 出图规格 | 3 | no_event_keyword |
| 触发条件 | 3 | no_event_keyword |
| 单向理论带宽 | 3 | no_event_keyword |
| 到期 | 3 | no_event_keyword |
| 负向词效果 | 3 | no_event_keyword |
| 覆盖情况 | 3 | no_event_keyword |
| 挂绳摆法 | 3 | no_event_keyword |
| 规格 | 3 | no_event_keyword |
| 记录位置 | 3 | no_event_keyword |
| 检索能力 | 3 | no_event_keyword |
| 精度实测 | 3 | no_event_keyword |
| 精度收益 | 3 | no_event_keyword |
| 聚合吞吐 | 3 | no_event_keyword |
| 来源记录 | 3 | no_event_keyword |
| 力度 | 3 | no_event_keyword |
| 内存容量 | 3 | no_event_keyword |
| 配置文件 | 3 | durable_keyword |
| 配置项 | 3 | durable_keyword |
| 任务 | 3 | no_event_keyword |
| 商品亮点 | 3 | no_event_keyword |
| 上下文窗口 | 3 | no_event_keyword |
| 生成数量 | 3 | no_event_keyword |
| 生效条件 | 3 | no_event_keyword |
| 淘汰策略 | 3 | durable_keyword |
| 图片尺寸 | 3 | no_event_keyword |
| 图片数量 | 3 | no_event_keyword |
| 推荐显存 | 3 | no_event_keyword |
| 推理强度顺序 | 3 | no_event_keyword |
| 文件数量 | 3 | durable_keyword |
| 下载速度 | 3 | no_event_keyword |
| 显存容量 | 3 | no_event_keyword |
| 现役模型 | 3 | durable_keyword |
| 写入位置 | 3 | no_event_keyword |
| 用途 | 3 | no_event_keyword |
| 主体占宽 | 3 | no_event_keyword |
| 注入链路径 | 3 | durable_keyword |
| 字体 | 3 | no_event_keyword |
| DiT 规格 | 3 | no_event_keyword |
| KLD 均值 | 3 | no_event_keyword |
| PCIe 规格 | 3 | no_event_keyword |
| PPL ratio | 3 | no_event_keyword |
| RGBA 返回特性 | 3 | no_event_keyword |
| SSH 登录方式 | 3 | durable_keyword |
| Top-1 一致率 | 3 | no_event_keyword |
| 保本ACOS | 2 | no_event_keyword |
| 保留规则 | 2 | durable_keyword |
| 保留数量 | 2 | no_event_keyword |
| 备份目录 | 2 | durable_keyword |
| 备份内容 | 2 | no_event_keyword |
| 背景光影 | 2 | no_event_keyword |
| 本周花费 | 2 | no_event_keyword |
| 标题 | 2 | no_event_keyword |
| 别名 | 2 | no_event_keyword |
| 并发机制 | 2 | no_event_keyword |
| 参考文档 | 2 | no_event_keyword |
| 仓库地址 | 2 | durable_keyword |
| 草稿接受率 | 2 | no_event_keyword |
| 草稿模式 | 2 | no_event_keyword |
| 产品尺寸 | 2 | no_event_keyword |
| 产品最大边占比 | 2 | no_event_keyword |
| 超分接口 | 2 | no_event_keyword |
| 超连接精度 | 2 | no_event_keyword |
| 超龄库存附加费 | 2 | no_event_keyword |
| 成品路径 | 2 | durable_keyword |
| 尺度 | 2 | no_event_keyword |
| 抽取正文上限 | 2 | durable_keyword |
| 出价 | 2 | no_event_keyword |
| 处理范围 | 2 | durable_keyword |
| 存储内容 | 2 | no_event_keyword |
| 错误机制 | 2 | no_event_keyword |
| 打包方式 | 2 | durable_keyword |
| 代码变更 | 2 | no_event_keyword |
| 代码实跑成绩 | 2 | no_event_keyword |
| 代码输出速度 | 2 | no_event_keyword |
| 导出格式 | 2 | durable_keyword |
| 底图文件 | 2 | durable_keyword |
| 调优参数 | 2 | no_event_keyword |
| 动效偏好 | 2 | durable_keyword |
| 兜底机制 | 2 | no_event_keyword |
| 读取方式 | 2 | durable_keyword |
| 短文本解码速度 | 2 | no_event_keyword |
| 短文本速度 | 2 | no_event_keyword |
| 短文本提升 | 2 | no_event_keyword |
| 短文速度 | 2 | no_event_keyword |
| 多步推理成绩 | 2 | no_event_keyword |
| 多模态配置 | 2 | durable_keyword |
| 多跳推理成绩 | 2 | no_event_keyword |
| 访问地址 | 2 | durable_keyword |
| 分类规则 | 2 | durable_keyword |
| 分项成绩 | 2 | no_event_keyword |
| 覆盖策略 | 2 | durable_keyword |
| 构图 | 2 | no_event_keyword |
| 构图约束 | 2 | no_event_keyword |
| 关闭参数 | 2 | no_event_keyword |
| 管理方式 | 2 | durable_keyword |
| 广告调整负责方 | 2 | no_event_keyword |
| 含义 | 2 | no_event_keyword |
| 画面细节 | 2 | no_event_keyword |
| 画面占比 | 2 | no_event_keyword |
| 缓存策略 | 2 | durable_keyword |
| 缓存机制 | 2 | no_event_keyword |
| 换表命令 | 2 | durable_keyword |
| 恢复能力 | 2 | no_event_keyword |
| 回退标题规则 | 2 | durable_keyword |
| 会话缓存大小 | 2 | durable_keyword |
| 记录信息 | 2 | no_event_keyword |
| 交互方式 | 2 | durable_keyword |
| 接入地址 | 2 | durable_keyword |
| 结构化输出 | 2 | durable_keyword |
| 解决方式 | 2 | durable_keyword |
| 解码速度口径 | 2 | no_event_keyword |
| 禁用词 | 2 | no_event_keyword |
| 禁止动作 | 2 | no_event_keyword |
| 可用空间 | 2 | no_event_keyword |
| 可用文字区 | 2 | no_event_keyword |
| 空闲回收 | 2 | no_event_keyword |
| 快捷键 | 2 | no_event_keyword |
| 拉牌表现 | 2 | no_event_keyword |
| 拉片位置 | 2 | no_event_keyword |
| 拦截范围 | 2 | durable_keyword |
| 冷读prefill速度 | 2 | no_event_keyword |
| 冷预填充速度 | 2 | no_event_keyword |
| 连通性 | 2 | no_event_keyword |
| 量化包 | 2 | no_event_keyword |
| 量化方式 | 2 | durable_keyword |
| 流量额度 | 2 | no_event_keyword |
| 路径 | 2 | durable_keyword |
| 路由挂载点 | 2 | no_event_keyword |
| 路由专家精度 | 2 | no_event_keyword |
| 轮换逻辑 | 2 | no_event_keyword |
| 模型配置 | 2 | durable_keyword |
| 默认语言 | 2 | durable_keyword |
| 母版尺寸 | 2 | no_event_keyword |
| 目标硬件 | 2 | no_event_keyword |
| 内部材质 | 2 | no_event_keyword |
| 内部结构 | 2 | durable_keyword |
| 内存可用量 | 2 | no_event_keyword |
| 内存上限 | 2 | durable_keyword |
| 内存占用 | 2 | no_event_keyword |
| 年付价格 | 2 | no_event_keyword |
| 排查方式 | 2 | durable_keyword |
| 配送费调整 | 2 | no_event_keyword |
| 配置生效方式 | 2 | durable_keyword |
| 配置限制 | 2 | durable_keyword |
| 配置写入方式 | 2 | durable_keyword |
| 匹配目标 | 2 | no_event_keyword |
| 评测口径 | 2 | no_event_keyword |
| 评测总分 | 2 | no_event_keyword |
| 启动方式 | 2 | durable_keyword |
| 启动入口 | 2 | no_event_keyword |
| 切换策略 | 2 | durable_keyword |
| 去重判定 | 2 | no_event_keyword |
| 权限要求 | 2 | no_event_keyword |
| 权重大小 | 2 | durable_keyword |
| 券可用性 | 2 | no_event_keyword |
| 认可范围 | 2 | durable_keyword |
| 认证方式 | 2 | durable_keyword |
| 容量上限 | 2 | durable_keyword |
| 入口路径 | 2 | durable_keyword |
| 上下文参数 | 2 | no_event_keyword |
| 上下文配置 | 2 | durable_keyword |
| 审计脚本路径 | 2 | durable_keyword |
| 生成 token 数 | 2 | no_event_keyword |
| 生成任务 | 2 | no_event_keyword |
| 生成速度 | 2 | no_event_keyword |
| 时候 | 2 | no_event_keyword |
| 实施顺序 | 2 | no_event_keyword |
| 使用方式 | 2 | durable_keyword |
| 事实提取召回 | 2 | no_event_keyword |
| 适用场景 | 2 | no_event_keyword |
| 收录要求 | 2 | no_event_keyword |
| 数据缺口 | 2 | no_event_keyword |
| 算术推理成绩 | 2 | no_event_keyword |
| 所在节点 | 2 | no_event_keyword |
| 淘汰次数 | 2 | no_event_keyword |
| 套装组成 | 2 | no_event_keyword |
| 提示词策略 | 2 | durable_keyword |
| 提示词结构 | 2 | durable_keyword |
| 提示词长度 | 2 | no_event_keyword |
| 图谱规模 | 2 | no_event_keyword |
| 图像能力 | 2 | no_event_keyword |
| 推理强度 | 2 | no_event_keyword |
| 退款政策 | 2 | no_event_keyword |
| 吞吐 | 2 | no_event_keyword |
| 网关地址 | 2 | durable_keyword |
| 违规后果 | 2 | no_event_keyword |
| 位点路径 | 2 | durable_keyword |
| 位宽 | 2 | no_event_keyword |
| 文案调整 | 2 | no_event_keyword |
| 文案语言 | 2 | durable_keyword |
| 文档 id | 2 | no_event_keyword |
| 文档更新 | 2 | no_event_keyword |
| 文档性质 | 2 | no_event_keyword |
| 文件格式 | 2 | durable_keyword |
| 文件规格 | 2 | durable_keyword |
| 文章数量 | 2 | no_event_keyword |
| 纹理 | 2 | no_event_keyword |
| 纹理表现 | 2 | no_event_keyword |
| 纹理特征 | 2 | no_event_keyword |
| 五金 | 2 | no_event_keyword |
| 物理规格 | 2 | no_event_keyword |
| 下载方式 | 2 | durable_keyword |
| 下载路径 | 2 | durable_keyword |
| 下载源 | 2 | no_event_keyword |
| 显存预留 | 2 | no_event_keyword |
| 显存预算 | 2 | no_event_keyword |
| 现役配置 | 2 | durable_keyword |
| 线路特点 | 2 | no_event_keyword |
| 相对原模型 | 2 | durable_keyword |
| 写入规则 | 2 | durable_keyword |
| 性能瓶颈 | 2 | no_event_keyword |
| 许可证 | 2 | no_event_keyword |
| 渲染方式 | 2 | durable_keyword |
| 引用行为特性 | 2 | no_event_keyword |
| 引用逐字命中率 | 2 | no_event_keyword |
| 硬事实命中条目 | 2 | no_event_keyword |
| 语言策略 | 2 | durable_keyword |
| 预读取速度 | 2 | no_event_keyword |
| 预填充长度 | 2 | no_event_keyword |
| 预填增益 | 2 | no_event_keyword |
| 站点 | 2 | no_event_keyword |
| 张量格式 | 2 | durable_keyword |
| 长文本解码速度 | 2 | no_event_keyword |
| 诊断根因 | 2 | no_event_keyword |
| 支持语言 | 2 | durable_keyword |
| 质量增益 | 2 | no_event_keyword |
| 重启要求 | 2 | no_event_keyword |
| 主标题字号 | 2 | no_event_keyword |
| 主图07文案 | 2 | no_event_keyword |
| 注册信息保存位置 | 2 | no_event_keyword |
| 驻留方式 | 2 | durable_keyword |
| 专家体积 | 2 | no_event_keyword |
| 准确率 | 2 | no_event_keyword |
| 字号 | 2 | no_event_keyword |
| 组合 | 2 | no_event_keyword |
| 最大上下文 | 2 | no_event_keyword |
| 最低起运量 | 2 | no_event_keyword |
| 最低消费 | 2 | no_event_keyword |
| 作用范围 | 2 | durable_keyword |
| CORS来源 | 2 | no_event_keyword |
| drafter 配置 | 2 | durable_keyword |
| extractModelRef | 2 | no_event_keyword |
| file path | 2 | no_event_keyword |
| GPU | 2 | no_event_keyword |
| IP 地址 | 2 | durable_keyword |
| IP类型 | 2 | no_event_keyword |
| KLD mean | 2 | no_event_keyword |
| KV 格式清单 | 2 | durable_keyword |
| KV 精度对拍 | 2 | no_event_keyword |
| KV缓存精度 | 2 | no_event_keyword |
| llmSource | 2 | no_event_keyword |
| LoRA加载限制 | 2 | no_event_keyword |
| max_tokens | 2 | no_event_keyword |
| npm包名 | 2 | no_event_keyword |
| performance gain | 2 | no_event_keyword |
| PLE 表大小 | 2 | durable_keyword |
| PLE 表类型 | 2 | no_event_keyword |
| PLE 精度 | 2 | no_event_keyword |
| Recall result | 2 | no_event_keyword |
| schemastery 声明 | 2 | no_event_keyword |
| seed | 2 | no_event_keyword |
| spec12输出速度 | 2 | no_event_keyword |
| spec4输出速度 | 2 | no_event_keyword |
| 1500日元日预算口径 | 1 | no_event_keyword |
| 1c1g年付价 | 1 | no_event_keyword |
| 2026条码新规 | 1 | no_event_keyword |
| 21天累计ACOS | 1 | no_event_keyword |
| 24K 提示速度 | 1 | no_event_keyword |
| 256K实测数据 | 1 | no_event_keyword |
| 271至300天费率 | 1 | no_event_keyword |
| 2FA 绑定方式 | 1 | durable_keyword |
| 301至330天费率 | 1 | no_event_keyword |
| 331至365天费率 | 1 | no_event_keyword |
| 33K解码速度 | 1 | no_event_keyword |
| 366天以上费率 | 1 | no_event_keyword |
| 366天以上计费方式 | 1 | durable_keyword |
| 4 参考图显存峰值 | 1 | no_event_keyword |
| 96K 提示速度 | 1 | no_event_keyword |
| 安全参考图上限 | 1 | durable_keyword |
| 安全代价 | 1 | no_event_keyword |
| 安全内容 | 1 | no_event_keyword |
| 安全提示 | 1 | no_event_keyword |
| 安全提醒 | 1 | no_event_keyword |
| 安装产物 | 1 | no_event_keyword |
| 安装范围 | 1 | durable_keyword |
| 安装副本同步 | 1 | no_event_keyword |
| 安装副本形态 | 1 | no_event_keyword |
| 安装进程 | 1 | no_event_keyword |
| 安装来源 | 1 | no_event_keyword |
| 安装位置 | 1 | no_event_keyword |
| 安装指向 | 1 | no_event_keyword |
| 按件保底调整 | 1 | no_event_keyword |
| 按选中重绘按钮行为 | 1 | no_event_keyword |
| 案例数量 | 1 | no_event_keyword |
| 白底改写前置处理 | 1 | no_event_keyword |
| 白名单行为 | 1 | no_event_keyword |
| 摆放方式 | 1 | durable_keyword |
| 摆放要求 | 1 | no_event_keyword |
| 半透明羽化边占比 | 1 | no_event_keyword |
| 伴随文件检查 | 1 | durable_keyword |
| 包名用途 | 1 | no_event_keyword |
| 包内配置 | 1 | durable_keyword |
| 包体大小 | 1 | durable_keyword |
| 包体积 | 1 | no_event_keyword |
| 包装留白 | 1 | no_event_keyword |
| 包装展示 | 1 | no_event_keyword |
| 保存服务 | 1 | durable_keyword |
| 保存后跳转 | 1 | no_event_keyword |
| 保存失败处理 | 1 | no_event_keyword |
| 保存位置 | 1 | no_event_keyword |
| 保留文件大小 | 1 | durable_keyword |
| 报错根因 | 1 | no_event_keyword |
| 报错关联 | 1 | no_event_keyword |
| 报错现象 | 1 | no_event_keyword |
| 报告层级 | 1 | no_event_keyword |
| 报告间隔 | 1 | no_event_keyword |
| 报告留档路径 | 1 | durable_keyword |
| 报关费用 | 1 | no_event_keyword |
| 备份大小 | 1 | durable_keyword |
| 备份核验 | 1 | no_event_keyword |
| 备份命名 | 1 | no_event_keyword |
| 备份缺口 | 1 | no_event_keyword |
| 备份校验值 | 1 | no_event_keyword |
| 备选标签 | 1 | no_event_keyword |
| 备选方向 | 1 | no_event_keyword |
| 备用抽取模型 | 1 | durable_keyword |
| 备用端点配置 | 1 | durable_keyword |
| 备用来源 | 1 | no_event_keyword |
| 备用模型定位 | 1 | durable_keyword |
| 备用模型设置 | 1 | durable_keyword |
| 备用失败回退机制 | 1 | no_event_keyword |
| 背景 | 1 | no_event_keyword |
| 背景表现 | 1 | no_event_keyword |
| 背景不透明像素占比 | 1 | no_event_keyword |
| 背景颜色残留 | 1 | no_event_keyword |
| 背景要求 | 1 | no_event_keyword |
| 本地存量 | 1 | no_event_keyword |
| 本地打包目录 | 1 | durable_keyword |
| 本地落盘判据 | 1 | no_event_keyword |
| 本地目录边界 | 1 | durable_keyword |
| 本地配置 | 1 | durable_keyword |
| 本机文档 | 1 | no_event_keyword |
| 本周广告销售成本比 | 1 | no_event_keyword |
| 崩溃表现 | 1 | no_event_keyword |
| 比例处理 | 1 | no_event_keyword |
| 比例约定 | 1 | durable_keyword |
| 笔画情况 | 1 | no_event_keyword |
| 必需参数 | 1 | no_event_keyword |
| 必需文件 | 1 | durable_keyword |
| 编排模块 | 1 | no_event_keyword |
| 编译并行度 | 1 | no_event_keyword |
| 变更流程 | 1 | no_event_keyword |
| 变体 profile 路径 | 1 | durable_keyword |
| 变体 profile md5 | 1 | no_event_keyword |
| 变体生成方式 | 1 | durable_keyword |
| 标签机制 | 1 | no_event_keyword |
| 标签删除 | 1 | no_event_keyword |
| 标题来源 | 1 | no_event_keyword |
| 标题路由模型 | 1 | durable_keyword |
| 标题请求服务 | 1 | durable_keyword |
| 标题事件类型 | 1 | no_event_keyword |
| 标题长度 | 1 | no_event_keyword |
| 标题长度要求 | 1 | no_event_keyword |
| 标题字色 | 1 | no_event_keyword |
| 标注表现 | 1 | no_event_keyword |
| 标注格式 | 1 | durable_keyword |
| 标注稳定机制 | 1 | no_event_keyword |
| 标注校验 | 1 | no_event_keyword |
| 表存放位置 | 1 | no_event_keyword |
| 表达习惯 | 1 | no_event_keyword |
| 表精度 | 1 | no_event_keyword |
| 表型档位 | 1 | no_event_keyword |
| 并发缺陷 | 1 | no_event_keyword |
| 并发上限 | 1 | durable_keyword |
| 并发收益 | 1 | no_event_keyword |
| 并入统一保管费 | 1 | no_event_keyword |
| 补丁内容 | 1 | no_event_keyword |
| 补救操作 | 1 | no_event_keyword |
| 不变参数 | 1 | no_event_keyword |
| 材质 | 1 | no_event_keyword |
| 材质与功效表述 | 1 | no_event_keyword |
| 采集频率 | 1 | no_event_keyword |
| 采用决定 | 1 | no_event_keyword |
| 踩踏转速 | 1 | no_event_keyword |
| 参考图处理 | 1 | no_event_keyword |
| 参考图错误 | 1 | no_event_keyword |
| 参考图核验 | 1 | no_event_keyword |
| 参考图核验行为 | 1 | no_event_keyword |
| 参考图接口 | 1 | no_event_keyword |
| 参考图模式 | 1 | no_event_keyword |
| 参考图删除检查 | 1 | no_event_keyword |
| 参考图上限 | 1 | durable_keyword |
| 参考图使用约束 | 1 | no_event_keyword |
| 参考图数量限制 | 1 | no_event_keyword |
| 参考图用法 | 1 | no_event_keyword |
| 参考图支持 | 1 | no_event_keyword |
| 参考图主导权 | 1 | no_event_keyword |
| 参考要求 | 1 | no_event_keyword |
| 参数-r含义 | 1 | no_event_keyword |
| 参数兼容性 | 1 | durable_keyword |
| 参数说明 | 1 | no_event_keyword |
| 参数透传 | 1 | no_event_keyword |
| 参数移植范围 | 1 | durable_keyword |
| 参数注入方式 | 1 | durable_keyword |
| 参数追加机制 | 1 | no_event_keyword |
| 参照插件 | 1 | no_event_keyword |
| 残留软链接 | 1 | no_event_keyword |
| 仓储费 | 1 | no_event_keyword |
| 仓储利用率附加费 | 1 | no_event_keyword |
| 仓库路径 | 1 | durable_keyword |
| 仓库位置 | 1 | no_event_keyword |
| 仓库性质 | 1 | no_event_keyword |
| 仓库修订号 | 1 | no_event_keyword |
| 操作范围 | 1 | durable_keyword |
| 操作方式 | 1 | durable_keyword |
| 操作流程 | 1 | no_event_keyword |
| 操作路径 | 1 | durable_keyword |
| 操作系统 | 1 | no_event_keyword |
| 槽位标记 | 1 | no_event_keyword |
| 槽位结构 | 1 | durable_keyword |
| 槽位清单 | 1 | no_event_keyword |
| 槽位设计 | 1 | no_event_keyword |
| 槽位数 | 1 | no_event_keyword |
| 槽位数量 | 1 | no_event_keyword |
| 槽位预算 | 1 | no_event_keyword |
| 草稿保存 | 1 | no_event_keyword |
| 草稿层 | 1 | no_event_keyword |
| 草稿层位置 | 1 | no_event_keyword |
| 草稿窗口 | 1 | no_event_keyword |
| 草稿解码参数 | 1 | no_event_keyword |
| 草稿模型路径 | 1 | durable_keyword |
| 草稿器配置 | 1 | durable_keyword |
| 草稿置信度 | 1 | no_event_keyword |
| 侧后方 | 1 | no_event_keyword |
| 策划后动作 | 1 | no_event_keyword |
| 策划类型 | 1 | no_event_keyword |
| 策划校验机制 | 1 | no_event_keyword |
| 层级依赖 | 1 | durable_keyword |
| 插件标识 | 1 | no_event_keyword |
| 插件二进制路径 | 1 | durable_keyword |
| 插件链接路径 | 1 | durable_keyword |
| 插图处理 | 1 | no_event_keyword |
| 查看模型命令 | 1 | durable_keyword |
| 查看下载体积命令 | 1 | durable_keyword |
| 查找窗大小 | 1 | durable_keyword |
| 产品定位 | 1 | no_event_keyword |
| 产品构图 | 1 | no_event_keyword |
| 产品规格 | 1 | no_event_keyword |
| 产品核验 | 1 | no_event_keyword |
| 产品类目 | 1 | no_event_keyword |
| 产品锚定语句 | 1 | no_event_keyword |
| 产品描述原则 | 1 | no_event_keyword |
| 产品占比 | 1 | no_event_keyword |
| 产品真实性 | 1 | no_event_keyword |
| 常驻模型 | 1 | durable_keyword |
| 场景 | 1 | no_event_keyword |
| 场景内容 | 1 | no_event_keyword |
| 场景展示 | 1 | no_event_keyword |
| 超分成品 | 1 | no_event_keyword |
| 超分方式 | 1 | durable_keyword |
| 超分覆盖 | 1 | no_event_keyword |
| 超分过滤 | 1 | no_event_keyword |
| 超分后尺寸 | 1 | no_event_keyword |
| 超分入口位置 | 1 | no_event_keyword |
| 超分要求 | 1 | no_event_keyword |
| 超分执行方式 | 1 | durable_keyword |
| 超分tile最优值 | 1 | no_event_keyword |
| 超龄保底调整 | 1 | no_event_keyword |
| 超龄库存附加费计算 | 1 | no_event_keyword |
| 超龄库存附加费起征点 | 1 | no_event_keyword |
| 超限报错 | 1 | no_event_keyword |
| 超限处理 | 1 | no_event_keyword |
| 车轮传动比 | 1 | no_event_keyword |
| 成品 | 1 | no_event_keyword |
| 成品尺寸 | 1 | no_event_keyword |
| 成品内容 | 1 | no_event_keyword |
| 成为途径 | 1 | no_event_keyword |
| 池化条件 | 1 | no_event_keyword |
| 持久化模式 | 1 | no_event_keyword |
| 尺寸 | 1 | no_event_keyword |
| 尺寸规格 | 1 | no_event_keyword |
| 尺寸要求 | 1 | no_event_keyword |
| 尺寸预算 | 1 | no_event_keyword |
| 冲泡水温 | 1 | no_event_keyword |
| 冲突检测机制 | 1 | no_event_keyword |
| 冲突检查 | 1 | no_event_keyword |
| 冲煮方式 | 1 | durable_keyword |
| 抽卡按钮行为 | 1 | no_event_keyword |
| 抽卡参考图策略 | 1 | durable_keyword |
| 抽卡行为 | 1 | no_event_keyword |
| 抽卡张数 | 1 | no_event_keyword |
| 抽卡重绘种子 | 1 | no_event_keyword |
| 抽取超时 | 1 | no_event_keyword |
| 抽取错误率 | 1 | no_event_keyword |
| 抽取错误统计 | 1 | no_event_keyword |
| 抽取输入 | 1 | no_event_keyword |
| 抽取输入格式 | 1 | durable_keyword |
| 抽取提示词 | 1 | no_event_keyword |
| 抽取提示词语言 | 1 | durable_keyword |
| 抽取条数上限 | 1 | durable_keyword |
| 抽取系统提示词语言 | 1 | durable_keyword |
| 抽取行为 | 1 | no_event_keyword |
| 抽取延迟 | 1 | no_event_keyword |
| 抽取样本数 | 1 | no_event_keyword |
| 抽取语言指令依据 | 1 | durable_keyword |
| 抽取schema | 1 | no_event_keyword |
| 出错行为 | 1 | no_event_keyword |
| 出口 | 1 | no_event_keyword |
| 出图步数 | 1 | no_event_keyword |
| 出图接口 | 1 | no_event_keyword |
| 出网 | 1 | no_event_keyword |
| 初始化错误码 | 1 | no_event_keyword |
| 初始截断用途 | 1 | no_event_keyword |
| 处理方式 | 1 | durable_keyword |
| 处理协议 | 1 | no_event_keyword |
| 处置方式 | 1 | durable_keyword |
| 触发点 | 1 | no_event_keyword |
| 触发方式 | 1 | durable_keyword |
| 窗口对齐差异 | 1 | no_event_keyword |
| 窗口上限 | 1 | durable_keyword |
| 创建方式限制 | 1 | durable_keyword |
| 纯 55G 配置 | 1 | durable_keyword |
| 纯白占比 | 1 | no_event_keyword |
| 纯透明像素占比 | 1 | no_event_keyword |
| 词嵌入精度 | 1 | no_event_keyword |
| 词条缺失 | 1 | no_event_keyword |
| 磁盘空间 | 1 | no_event_keyword |
| 磁盘容量 | 1 | no_event_keyword |
| 磁盘余量 | 1 | no_event_keyword |
| 次图与A+安排 | 1 | no_event_keyword |
| 促销价 | 1 | no_event_keyword |
| 存储边界 | 1 | no_event_keyword |
| 存储关系 | 1 | no_event_keyword |
| 存储机制 | 1 | no_event_keyword |
| 存储目录 | 1 | durable_keyword |
| 存储配置 | 1 | durable_keyword |
| 存储切换 | 1 | no_event_keyword |
| 存储替换 | 1 | no_event_keyword |
| 存储桶 | 1 | no_event_keyword |
| 存储透传机制 | 1 | no_event_keyword |
| 存档内容 | 1 | no_event_keyword |
| 存档文件 | 1 | durable_keyword |
| 错误处理 | 1 | no_event_keyword |
| 错误记录字段 | 1 | no_event_keyword |
| 错误提示 | 1 | no_event_keyword |
| 错误文案 | 1 | no_event_keyword |
| 错字 | 1 | no_event_keyword |
| 打包步骤 | 1 | no_event_keyword |
| 打包磁盘占用 | 1 | no_event_keyword |
| 打包情况 | 1 | no_event_keyword |
| 打包信息 | 1 | no_event_keyword |
| 打标校验机制 | 1 | no_event_keyword |
| 大词表参数规模 | 1 | no_event_keyword |
| 大词表升精成本 | 1 | no_event_keyword |
| 大词表性能收益 | 1 | no_event_keyword |
| 大词表资源余量 | 1 | no_event_keyword |
| 大卡对照数据 | 1 | no_event_keyword |
| 大小写敏感匹配 | 1 | durable_keyword |
| 代价 | 1 | no_event_keyword |
| 代理绕过 | 1 | no_event_keyword |
| 代码基准输出变化 | 1 | no_event_keyword |
| 代码解码速度 | 1 | no_event_keyword |
| 代码路径 | 1 | durable_keyword |
| 代码配置位置 | 1 | durable_keyword |
| 代码图谱豁免 | 1 | no_event_keyword |
| 代码吞吐 | 1 | no_event_keyword |
| 代码与工程能力 | 1 | no_event_keyword |
| 待补功能 | 1 | no_event_keyword |
| 待处理图片 | 1 | no_event_keyword |
| 待定事项 | 1 | no_event_keyword |
| 待核对项 | 1 | no_event_keyword |
| 待修隐患 | 1 | no_event_keyword |
| 待优化主图 | 1 | no_event_keyword |
| 单参考图显存增量 | 1 | no_event_keyword |
| 单次抽取上限 | 1 | durable_keyword |
| 单点入仓配置费 | 1 | durable_keyword |
| 单块字符约束 | 1 | no_event_keyword |
| 单轮抽取上限 | 1 | durable_keyword |
| 单请求吞吐 | 1 | no_event_keyword |
| 单条消息处理 | 1 | no_event_keyword |
| 单箱重量上限 | 1 | durable_keyword |
| 单行标注效果 | 1 | no_event_keyword |
| 单张生成路径种子 | 1 | durable_keyword |
| 档案编号 | 1 | no_event_keyword |
| 档位表处理 | 1 | no_event_keyword |
| 档位表来源 | 1 | no_event_keyword |
| 档位菜单 | 1 | no_event_keyword |
| 档位获取 | 1 | no_event_keyword |
| 档位解析 | 1 | no_event_keyword |
| 档位显示 | 1 | no_event_keyword |
| 档位选择 | 1 | no_event_keyword |
| 档位语义 | 1 | no_event_keyword |
| 导出兼容性 | 1 | durable_keyword |
| 导出逻辑 | 1 | no_event_keyword |
| 导出缺陷 | 1 | no_event_keyword |
| 导出上限 | 1 | durable_keyword |
| 道具安排 | 1 | no_event_keyword |
| 道具调整 | 1 | no_event_keyword |
| 道具约束 | 1 | no_event_keyword |
| 地址 | 1 | durable_keyword |
| 登录接口 | 1 | no_event_keyword |
| 登录凭据 | 1 | no_event_keyword |
| 登录用户名 | 1 | no_event_keyword |
| 登录账号 | 1 | durable_keyword |
| 低价配送费门槛 | 1 | no_event_keyword |
| 低库存费豁免 | 1 | no_event_keyword |
| 低库存费实施 | 1 | no_event_keyword |
| 低库存水平费 | 1 | no_event_keyword |
| 底部带 | 1 | no_event_keyword |
| 底部留白 | 1 | no_event_keyword |
| 底模 | 1 | no_event_keyword |
| 底图 | 1 | no_event_keyword |
| 底座隔间数 | 1 | no_event_keyword |
| 第三方评测 | 1 | no_event_keyword |
| 第三方退款口径 | 1 | no_event_keyword |
| 第一篇主题 | 1 | no_event_keyword |
| 点击行为 | 1 | no_event_keyword |
| 吊环形态 | 1 | no_event_keyword |
| 调研报告路径 | 1 | durable_keyword |
| 调用方式 | 1 | durable_keyword |
| 调用密钥 | 1 | no_event_keyword |
| 调用位置 | 1 | no_event_keyword |
| 调优参数来源 | 1 | no_event_keyword |
| 调优方向 | 1 | no_event_keyword |
| 调优环境 | 1 | no_event_keyword |
| 调优记录文档 | 1 | no_event_keyword |
| 调优开关适用范围 | 1 | durable_keyword |
| 调优配置路径 | 1 | durable_keyword |
| 迭代约定 | 1 | durable_keyword |
| 叠加后速度 | 1 | no_event_keyword |
| 顶替机制 | 1 | no_event_keyword |
| 丢失事件 | 1 | no_event_keyword |
| 兜底轮换策略 | 1 | durable_keyword |
| 兜底配置 | 1 | durable_keyword |
| 兜底搜索词 | 1 | no_event_keyword |
| 兜底搜索关键字 | 1 | no_event_keyword |
| 豆种产地选择 | 1 | no_event_keyword |
| 读取策略 | 1 | durable_keyword |
| 读取机制 | 1 | no_event_keyword |
| 端到端速度 | 1 | no_event_keyword |
| 端点配置 | 1 | durable_keyword |
| 端点约束 | 1 | no_event_keyword |
| 端口 | 1 | durable_keyword |
| 端口鉴权 | 1 | durable_keyword |
| 端口占用 | 1 | durable_keyword |
| 短板 | 1 | no_event_keyword |
| 短对话处理 | 1 | no_event_keyword |
| 短上下文 decode 速度 | 1 | no_event_keyword |
| 短上下文解码增益 | 1 | no_event_keyword |
| 短提示性能降幅 | 1 | no_event_keyword |
| 短题输出速度 | 1 | no_event_keyword |
| 短文本性能 | 1 | no_event_keyword |
| 短文解码速度 | 1 | no_event_keyword |
| 断网兜底 | 1 | no_event_keyword |
| 断言调整 | 1 | no_event_keyword |
| 队列白名单 | 1 | no_event_keyword |
| 队列策略 | 1 | durable_keyword |
| 队列快照约定 | 1 | durable_keyword |
| 对比度 | 1 | no_event_keyword |
| 对比规则 | 1 | durable_keyword |
| 对话缓存配置 | 1 | durable_keyword |
| 对话缓存上限 | 1 | durable_keyword |
| 对齐笔记路径 | 1 | durable_keyword |
| 对象保留 | 1 | no_event_keyword |
| 对象键格式 | 1 | durable_keyword |
| 对照配置 | 1 | durable_keyword |
| 对照条件 | 1 | no_event_keyword |
| 多点入仓配置费 | 1 | durable_keyword |
| 多值槽位 | 1 | no_event_keyword |
| 惰性提升成本 | 1 | no_event_keyword |
| 惰性提升规则 | 1 | durable_keyword |
| 额外请求体支持 | 1 | no_event_keyword |
| 二进制解析 | 1 | no_event_keyword |
| 发货方式 | 1 | durable_keyword |
| 发货预约 | 1 | no_event_keyword |
| 发送失败处理 | 1 | no_event_keyword |
| 反馈收集写法 | 1 | no_event_keyword |
| 返回链接目标 | 1 | no_event_keyword |
| 防护模式效果 | 1 | no_event_keyword |
| 放大方式 | 1 | durable_keyword |
| 飞书协作能力 | 1 | no_event_keyword |
| 非纯白背景处理策略 | 1 | durable_keyword |
| 非法参数响应 | 1 | no_event_keyword |
| 非法值行为 | 1 | no_event_keyword |
| 废弃试验 | 1 | no_event_keyword |
| 费用构成 | 1 | no_event_keyword |
| 费用结构 | 1 | durable_keyword |
| 费用实施与废止 | 1 | no_event_keyword |
| 费用总览页 | 1 | no_event_keyword |
| 分辨率 | 1 | no_event_keyword |
| 分布保真度 | 1 | no_event_keyword |
| 分层原则 | 1 | no_event_keyword |
| 分词策略 | 1 | durable_keyword |
| 分段字符数 | 1 | no_event_keyword |
| 分工原则 | 1 | no_event_keyword |
| 分块尺寸 | 1 | no_event_keyword |
| 分块接缝检查 | 1 | no_event_keyword |
| 分块数量 | 1 | no_event_keyword |
| 分块数量上限 | 1 | durable_keyword |
| 分类正则 | 1 | no_event_keyword |
| 分片大小 | 1 | durable_keyword |
| 分片回退机制 | 1 | no_event_keyword |
| 分片结构 | 1 | durable_keyword |
| 分片上传阈值 | 1 | durable_keyword |
| 分数size的处理 | 1 | no_event_keyword |
| 氛围 | 1 | no_event_keyword |
| 风格板 | 1 | no_event_keyword |
| 风格同步 | 1 | no_event_keyword |
| 风味选择 | 1 | no_event_keyword |
| 峰值显存 | 1 | no_event_keyword |
| 否词处理 | 1 | no_event_keyword |
| 否词线 | 1 | no_event_keyword |
| 否词线冲突 | 1 | no_event_keyword |
| 否定处理 | 1 | no_event_keyword |
| 服务单元路径 | 1 | durable_keyword |
| 服务地址 | 1 | durable_keyword |
| 服务方式 | 1 | durable_keyword |
| 服务健康 | 1 | durable_keyword |
| 服务路径正确性 | 1 | durable_keyword |
| 负面词框标题 | 1 | no_event_keyword |
| 负面提示效果 | 1 | no_event_keyword |
| 负向词 | 1 | no_event_keyword |
| 负向词机制 | 1 | no_event_keyword |
| 负向词压制力 | 1 | no_event_keyword |
| 负向定向 | 1 | no_event_keyword |
| 负向商品定向 | 1 | no_event_keyword |
| 负向提示词处理策略 | 1 | durable_keyword |
| 负向提示词支持 | 1 | no_event_keyword |
| 负一处理机制 | 1 | no_event_keyword |
| 附加费规则 | 1 | durable_keyword |
| 附件恢复 | 1 | no_event_keyword |
| 附图模板 | 1 | no_event_keyword |
| 复核方式 | 1 | durable_keyword |
| 复盘任务范围 | 1 | durable_keyword |
| 复现参数 | 1 | no_event_keyword |
| 复现读取约定 | 1 | durable_keyword |
| 复杂标注策略 | 1 | durable_keyword |
| 副本类型 | 1 | no_event_keyword |
| 副文案排版 | 1 | no_event_keyword |
| 副作用 | 1 | no_event_keyword |
| 覆盖内容 | 1 | no_event_keyword |
| 覆盖缺陷 | 1 | no_event_keyword |
| 覆盖限制 | 1 | no_event_keyword |
| 覆盖语义 | 1 | no_event_keyword |
| 改法可靠性 | 1 | no_event_keyword |
| 盖内挂钩数 | 1 | no_event_keyword |
| 盖体形态 | 1 | no_event_keyword |
| 概念页数量 | 1 | no_event_keyword |
| 干跑校验 | 1 | no_event_keyword |
| 格式支持 | 1 | durable_keyword |
| 根因 | 1 | no_event_keyword |
| 根因定案 | 1 | no_event_keyword |
| 更换方式 | 1 | durable_keyword |
| 更长提示增益 | 1 | no_event_keyword |
| 工具参数 | 1 | no_event_keyword |
| 工具返回文案语言 | 1 | durable_keyword |
| 工具描述开销 | 1 | no_event_keyword |
| 工具入口 | 1 | no_event_keyword |
| 工具数量 | 1 | no_event_keyword |
| 工具验收 | 1 | no_event_keyword |
| 工具Schema语言 | 1 | durable_keyword |
| 工作方式 | 1 | durable_keyword |
| 工作目录 | 1 | durable_keyword |
| 工作区显存 | 1 | no_event_keyword |
| 功耗上限 | 1 | durable_keyword |
| 共享组件缺货 | 1 | no_event_keyword |
| 构图方式 | 1 | durable_keyword |
| 构图描述 | 1 | no_event_keyword |
| 固定体检栏 | 1 | no_event_keyword |
| 故障关联 | 1 | no_event_keyword |
| 故障转移无线网卡 | 1 | no_event_keyword |
| 挂耳咖啡价格偏好 | 1 | durable_keyword |
| 挂起证据 | 1 | no_event_keyword |
| 挂饰道具 | 1 | no_event_keyword |
| 挂载记录 | 1 | no_event_keyword |
| 关闭代价 | 1 | no_event_keyword |
| 关闭档支持 | 1 | no_event_keyword |
| 关闭后行为 | 1 | no_event_keyword |
| 关闭机制 | 1 | no_event_keyword |
| 关税税率 | 1 | no_event_keyword |
| 关停规则 | 1 | durable_keyword |
| 关系 | 1 | no_event_keyword |
| 观测页标题 | 1 | no_event_keyword |
| 观测页地址 | 1 | durable_keyword |
| 观测页鉴权 | 1 | no_event_keyword |
| 观测页面 | 1 | no_event_keyword |
| 官方8-bit包质量 | 1 | no_event_keyword |
| 官方帮助页 | 1 | no_event_keyword |
| 官方帮助页性质 | 1 | no_event_keyword |
| 官方补丁范围 | 1 | durable_keyword |
| 官方规格查看 | 1 | no_event_keyword |
| 官方基准接收长度 | 1 | no_event_keyword |
| 官方基准速度 | 1 | no_event_keyword |
| 官方模型来源 | 1 | durable_keyword |
| 官方模型清单来源 | 1 | durable_keyword |
| 官方默认上下文 | 1 | durable_keyword |
| 官方默认性能 | 1 | durable_keyword |
| 官方下载能力 | 1 | no_event_keyword |
| 官方新增文件 | 1 | durable_keyword |
| 官方页编号 | 1 | no_event_keyword |
| 官方支持范围 | 1 | durable_keyword |
| 管理对象 | 1 | no_event_keyword |
| 管理页地址 | 1 | durable_keyword |
| 管理页功能 | 1 | no_event_keyword |
| 光线词 | 1 | no_event_keyword |
| 广告表现 | 1 | no_event_keyword |
| 广告操作授权 | 1 | no_event_keyword |
| 广告清除 | 1 | no_event_keyword |
| 归档路径 | 1 | durable_keyword |
| 归档位置 | 1 | no_event_keyword |
| 归档文件 | 1 | durable_keyword |
| 归属标记 | 1 | no_event_keyword |
| 归属要求 | 1 | no_event_keyword |
| 归组依据 | 1 | no_event_keyword |
| 规避词规则 | 1 | durable_keyword |
| 规则编号 | 1 | durable_keyword |
| 规则标题 | 1 | durable_keyword |
| 规则表规模 | 1 | durable_keyword |
| 规则冲突 | 1 | durable_keyword |
| 规则适用 | 1 | durable_keyword |
| 国内仓位置 | 1 | no_event_keyword |
| 还原方式 | 1 | durable_keyword |
| 合并计时器 | 1 | no_event_keyword |
| 合并计时器优化 | 1 | no_event_keyword |
| 合并扫描周期 | 1 | no_event_keyword |
| 合格项 | 1 | no_event_keyword |
| 合规渠道 | 1 | no_event_keyword |
| 核查对象 | 1 | no_event_keyword |
| 核对值 | 1 | no_event_keyword |
| 核心价值 | 1 | no_event_keyword |
| 核心任务 | 1 | no_event_keyword |
| 核心原则 | 1 | no_event_keyword |
| 核验命令 | 1 | durable_keyword |
| 盒体尺寸 | 1 | no_event_keyword |
| 盒体厚度 | 1 | no_event_keyword |
| 盒体细节 | 1 | no_event_keyword |
| 烘焙度选择 | 1 | no_event_keyword |
| 红线内容 | 1 | no_event_keyword |
| 后端硬限 | 1 | no_event_keyword |
| 后期拼版 | 1 | no_event_keyword |
| 后台词验收方式 | 1 | durable_keyword |
| 后台词字节占用 | 1 | no_event_keyword |
| 后台进程 | 1 | no_event_keyword |
| 后台搜索词 | 1 | no_event_keyword |
| 后台搜索关键字 | 1 | no_event_keyword |
| 后续参考来源 | 1 | no_event_keyword |
| 后续处理 | 1 | no_event_keyword |
| 后续流程 | 1 | no_event_keyword |
| 后续排查方式 | 1 | durable_keyword |
| 后续排字方式 | 1 | durable_keyword |
| 后续切换方式 | 1 | durable_keyword |
| 后续选择 | 1 | no_event_keyword |
| 后续自主决策边界 | 1 | no_event_keyword |
| 候选数量 | 1 | no_event_keyword |
| 候选文件 | 1 | durable_keyword |
| 互斥机制 | 1 | no_event_keyword |
| 护栏 | 1 | no_event_keyword |
| 画面保留 | 1 | no_event_keyword |
| 画面内容 | 1 | no_event_keyword |
| 画面评价 | 1 | no_event_keyword |
| 画面物品 | 1 | no_event_keyword |
| 画面元素 | 1 | no_event_keyword |
| 画面主体 | 1 | no_event_keyword |
| 坏链检查 | 1 | no_event_keyword |
| 坏链情况 | 1 | no_event_keyword |
| 坏链数 | 1 | no_event_keyword |
| 环境差异 | 1 | no_event_keyword |
| 环境动效实现 | 1 | no_event_keyword |
| 环境故障 | 1 | no_event_keyword |
| 缓冲材禁用 | 1 | no_event_keyword |
| 缓存槽位数 | 1 | no_event_keyword |
| 缓存复用率 | 1 | no_event_keyword |
| 缓存复用效果 | 1 | no_event_keyword |
| 缓存加速效果 | 1 | no_event_keyword |
| 缓存检查点默认数 | 1 | durable_keyword |
| 缓存键 | 1 | no_event_keyword |
| 缓存命中 | 1 | no_event_keyword |
| 缓存命中速度 | 1 | no_event_keyword |
| 缓存淘汰策略 | 1 | durable_keyword |
| 缓存预热参数 | 1 | no_event_keyword |
| 缓存预算 | 1 | no_event_keyword |
| 缓存准入阈值 | 1 | durable_keyword |
| 换商家目标机型 | 1 | no_event_keyword |
| 恢复入口 | 1 | no_event_keyword |
| 恢复条件 | 1 | no_event_keyword |
| 恢复统计 | 1 | no_event_keyword |
| 恢复行为 | 1 | no_event_keyword |
| 回读方式 | 1 | durable_keyword |
| 回改场景效果 | 1 | no_event_keyword |
| 回取机制 | 1 | no_event_keyword |
| 回退 1 | 1 | no_event_keyword |
| 回退 2 | 1 | no_event_keyword |
| 回退命令 | 1 | durable_keyword |
| 回退顺序 | 1 | no_event_keyword |
| 回执重渲染时机 | 1 | no_event_keyword |
| 汇总显示 | 1 | no_event_keyword |
| 会话缓存 | 1 | no_event_keyword |
| 会话缓存槽数 | 1 | no_event_keyword |
| 会话级事实根因 | 1 | no_event_keyword |
| 会话级事实占比 | 1 | no_event_keyword |
| 会话停泊槽数 | 1 | no_event_keyword |
| 会话作用域占比 | 1 | no_event_keyword |
| 活动页链接 | 1 | no_event_keyword |
| 货代计费方式 | 1 | durable_keyword |
| 货代最低消费 | 1 | no_event_keyword |
| 机房位置 | 1 | no_event_keyword |
| 机械联动实现 | 1 | no_event_keyword |
| 基座 | 1 | no_event_keyword |
| 基座模型 | 1 | durable_keyword |
| 激活精度 | 1 | no_event_keyword |
| 激活判据 | 1 | no_event_keyword |
| 极端待处理上限 | 1 | durable_keyword |
| 极端中文体积 | 1 | no_event_keyword |
| 几何指令依从 | 1 | no_event_keyword |
| 计费方式 | 1 | durable_keyword |
| 计费起点 | 1 | no_event_keyword |
| 计时起点 | 1 | no_event_keyword |
| 计算公式 | 1 | no_event_keyword |
| 计算模式 | 1 | no_event_keyword |
| 记录编号 | 1 | no_event_keyword |
| 记录继承 | 1 | no_event_keyword |
| 记录内容 | 1 | no_event_keyword |
| 记忆内容语言 | 1 | durable_keyword |
| 技术栈 | 1 | no_event_keyword |
| 既有隐患 | 1 | no_event_keyword |
| 加预算条件 | 1 | no_event_keyword |
| 加载路径 | 1 | durable_keyword |
| 加载时机 | 1 | no_event_keyword |
| 加载要求 | 1 | no_event_keyword |
| 架构 | 1 | no_event_keyword |
| 架构支持 | 1 | no_event_keyword |
| 兼容 API | 1 | durable_keyword |
| 兼容接口 | 1 | durable_keyword |
| 兼容失败表现 | 1 | durable_keyword |
| 监控方式 | 1 | durable_keyword |
| 监控数据端点 | 1 | no_event_keyword |
| 监视页路由 | 1 | no_event_keyword |
| 监听 | 1 | no_event_keyword |
| 监听范围 | 1 | durable_keyword |
| 检测方式 | 1 | durable_keyword |
| 检测局限 | 1 | no_event_keyword |
| 检查点数量 | 1 | no_event_keyword |
| 检查点位置 | 1 | no_event_keyword |
| 检查失误 | 1 | no_event_keyword |
| 检索标签 | 1 | no_event_keyword |
| 检索范围 | 1 | durable_keyword |
| 检索回执 | 1 | no_event_keyword |
| 检索能力语言 | 1 | durable_keyword |
| 检索配置 | 1 | durable_keyword |
| 检索提示 | 1 | no_event_keyword |
| 建包方式 | 1 | durable_keyword |
| 健康检查返回 | 1 | no_event_keyword |
| 健康检查字段 | 1 | no_event_keyword |
| 健康接口 | 1 | no_event_keyword |
| 鉴权参数 | 1 | no_event_keyword |
| 鉴权方式 | 1 | durable_keyword |
| 键值 | 1 | no_event_keyword |
| 降本口径 | 1 | no_event_keyword |
| 降级机制 | 1 | no_event_keyword |
| 降级顺序 | 1 | no_event_keyword |
| 降bid规则 | 1 | durable_keyword |
| 交付尺寸 | 1 | no_event_keyword |
| 交付档位口径 | 1 | no_event_keyword |
| 交付方式 | 1 | durable_keyword |
| 交付口径 | 1 | no_event_keyword |
| 交付物 | 1 | no_event_keyword |
| 脚本备份 | 1 | no_event_keyword |
| 阶梯起点 | 1 | no_event_keyword |
| 接管范围 | 1 | durable_keyword |
| 接口兼容 | 1 | durable_keyword |
| 接口路径 | 1 | durable_keyword |
| 接口能力 | 1 | no_event_keyword |
| 接口前缀 | 1 | no_event_keyword |
| 接口清晰度 | 1 | no_event_keyword |
| 接口行为 | 1 | no_event_keyword |
| 接口跃点 | 1 | no_event_keyword |
| 接受 locale 前缀 | 1 | no_event_keyword |
| 接受格式 | 1 | durable_keyword |
| 节点 | 1 | no_event_keyword |
| 截断标记 | 1 | no_event_keyword |
| 截断上限 | 1 | durable_keyword |
| 截断性质 | 1 | no_event_keyword |
| 截断长度 | 1 | no_event_keyword |
| 解码加速比 | 1 | no_event_keyword |
| 解码速度对比 | 1 | no_event_keyword |
| 解码性能 | 1 | no_event_keyword |
| 解码性能上限 | 1 | durable_keyword |
| 解码一致性 | 1 | no_event_keyword |
| 解锁能力 | 1 | no_event_keyword |
| 解锁情况 | 1 | no_event_keyword |
| 解析范围 | 1 | durable_keyword |
| 戒指收纳位 | 1 | no_event_keyword |
| 戒指位数 | 1 | no_event_keyword |
| 界面切换 | 1 | no_event_keyword |
| 界面双语 | 1 | no_event_keyword |
| 界面语言 | 1 | durable_keyword |
| 界面语言上报方式 | 1 | durable_keyword |
| 仅会话级主体数 | 1 | no_event_keyword |
| 近7天花费 | 1 | no_event_keyword |
| 进程编号 | 1 | no_event_keyword |
| 进程命令 | 1 | durable_keyword |
| 进口商要求 | 1 | no_event_keyword |
| 进口消费税率 | 1 | no_event_keyword |
| 禁用配送方式 | 1 | durable_keyword |
| 经验收录位置 | 1 | no_event_keyword |
| 精度对比 | 1 | no_event_keyword |
| 精度文档路径 | 1 | durable_keyword |
| 精修父记录 | 1 | no_event_keyword |
| 精修改名范围 | 1 | durable_keyword |
| 精修模式 | 1 | no_event_keyword |
| 精修通道机制 | 1 | no_event_keyword |
| 精修限制 | 1 | no_event_keyword |
| 警告触发条件 | 1 | no_event_keyword |
| 警告条过期根因 | 1 | no_event_keyword |
| 警告文案位置 | 1 | no_event_keyword |
| 静默跳过 | 1 | no_event_keyword |
| 静态 IP | 1 | no_event_keyword |
| 静态文件读取方式 | 1 | durable_keyword |
| 静态文件解析确认 | 1 | durable_keyword |
| 静态IP备份路径 | 1 | durable_keyword |
| 镜头参数 | 1 | no_event_keyword |
| 镜像数量 | 1 | no_event_keyword |
| 旧版 npm scope | 1 | no_event_keyword |
| 旧版备份路径 | 1 | durable_keyword |
| 旧参考图处理策略 | 1 | durable_keyword |
| 旧草稿处理 | 1 | no_event_keyword |
| 旧草稿兼容 | 1 | durable_keyword |
| 旧稿处理 | 1 | no_event_keyword |
| 旧候选位置 | 1 | no_event_keyword |
| 旧记录复现 | 1 | no_event_keyword |
| 旧模型败因 | 1 | durable_keyword |
| 旧配置兼容 | 1 | durable_keyword |
| 旧文件处理 | 1 | durable_keyword |
| 旧箱复用 | 1 | no_event_keyword |
| 局域网绑定要求 | 1 | no_event_keyword |
| 局域网首字延迟 | 1 | no_event_keyword |
| 句尾覆盖指令效果 | 1 | no_event_keyword |
| 拒答命中率 | 1 | no_event_keyword |
| 拒绝规则 | 1 | durable_keyword |
| 拒绝计数 | 1 | no_event_keyword |
| 拒收处理 | 1 | no_event_keyword |
| 拒因保留机制 | 1 | no_event_keyword |
| 拒因词条缺失 | 1 | no_event_keyword |
| 拒因记录 | 1 | no_event_keyword |
| 决策依据 | 1 | no_event_keyword |
| 绝对路径处理口径 | 1 | durable_keyword |
| 咖啡口味偏好 | 1 | durable_keyword |
| 咖啡浓度偏好 | 1 | durable_keyword |
| 开放写作速度 | 1 | no_event_keyword |
| 开放写作吞吐 | 1 | no_event_keyword |
| 开盖形态 | 1 | no_event_keyword |
| 开关属性 | 1 | no_event_keyword |
| 开户门槛 | 1 | no_event_keyword |
| 开通前置条件 | 1 | no_event_keyword |
| 看守机制 | 1 | no_event_keyword |
| 看图能力 | 1 | no_event_keyword |
| 可调项 | 1 | no_event_keyword |
| 可访问性 | 1 | no_event_keyword |
| 可复现性 | 1 | no_event_keyword |
| 可靠出图策略 | 1 | durable_keyword |
| 可释放空间 | 1 | no_event_keyword |
| 可用内存 | 1 | no_event_keyword |
| 可用性SLA | 1 | no_event_keyword |
| 可执行动作 | 1 | no_event_keyword |
| 客服范围 | 1 | durable_keyword |
| 空槽位补全策略 | 1 | durable_keyword |
| 空盒改写 | 1 | no_event_keyword |
| 空盒强化机制 | 1 | no_event_keyword |
| 空间释放情况 | 1 | no_event_keyword |
| 空数组语义 | 1 | no_event_keyword |
| 空闲秒数配置 | 1 | durable_keyword |
| 空值行为 | 1 | no_event_keyword |
| 控制接口 | 1 | no_event_keyword |
| 控制面地址 | 1 | durable_keyword |
| 抠图机制 | 1 | no_event_keyword |
| 口径差异 | 1 | no_event_keyword |
| 口径分歧 | 1 | no_event_keyword |
| 口径说明 | 1 | no_event_keyword |
| 口味偏好 | 1 | durable_keyword |
| 库存保管利用率附加费 | 1 | no_event_keyword |
| 库存池规则 | 1 | durable_keyword |
| 库存机制 | 1 | no_event_keyword |
| 库体积 | 1 | no_event_keyword |
| 跨会话检索限制 | 1 | no_event_keyword |
| 跨页面同名匹配 | 1 | no_event_keyword |
| 快照分片大小 | 1 | durable_keyword |
| 快照来源 | 1 | no_event_keyword |
| 快照内容 | 1 | no_event_keyword |
| 宽带情况 | 1 | no_event_keyword |
| 捆绑附加费 | 1 | no_event_keyword |
| 捆绑商品名称 | 1 | durable_keyword |
| 捆绑详情页 | 1 | no_event_keyword |
| 扩散模型显存 | 1 | durable_keyword |
| 扩展内容 | 1 | no_event_keyword |
| 拉链结构 | 1 | durable_keyword |
| 拉链头要求 | 1 | no_event_keyword |
| 拉链效果 | 1 | no_event_keyword |
| 拉链与皮面 | 1 | no_event_keyword |
| 拉片比例 | 1 | no_event_keyword |
| 拉片尺寸 | 1 | no_event_keyword |
| 拉片高度 | 1 | no_event_keyword |
| 拉片特征 | 1 | no_event_keyword |
| 拉片效果 | 1 | no_event_keyword |
| 拉片形态 | 1 | no_event_keyword |
| 拉头形态 | 1 | no_event_keyword |
| 来源 | 1 | no_event_keyword |
| 来源仓库 | 1 | no_event_keyword |
| 蓝屏代码 | 1 | no_event_keyword |
| 类型含义 | 1 | no_event_keyword |
| 累计广告销售成本比 | 1 | no_event_keyword |
| 累计口径 | 1 | no_event_keyword |
| 冷冻食品费 | 1 | no_event_keyword |
| 冷读速度 | 1 | no_event_keyword |
| 冷读长度 | 1 | no_event_keyword |
| 冷读prefill | 1 | no_event_keyword |
| 冷输出速度 | 1 | no_event_keyword |
| 里料色调 | 1 | no_event_keyword |
| 理论精度 | 1 | no_event_keyword |
| 历史 OOM | 1 | no_event_keyword |
| 历史存储方式 | 1 | durable_keyword |
| 历史记录 | 1 | no_event_keyword |
| 历史记录兼容 | 1 | durable_keyword |
| 历史写入 | 1 | no_event_keyword |
| 利润公式 | 1 | no_event_keyword |
| 连出数量 | 1 | no_event_keyword |
| 连接 SSID | 1 | no_event_keyword |
| 连接方式 | 1 | durable_keyword |
| 连接复用 | 1 | no_event_keyword |
| 连续生成显存稳定性 | 1 | no_event_keyword |
| 两周总广告销售成本比 | 1 | no_event_keyword |
| 量化格式 | 1 | durable_keyword |
| 量化工具支持 | 1 | no_event_keyword |
| 量化类型 | 1 | no_event_keyword |
| 聊天页地址 | 1 | durable_keyword |
| 列表默认 scope | 1 | durable_keyword |
| 列出模型子命令 | 1 | durable_keyword |
| 列数不匹配文案 | 1 | no_event_keyword |
| 临时处理 | 1 | no_event_keyword |
| 临时副本路径 | 1 | durable_keyword |
| 临时目录残留 | 1 | durable_keyword |
| 领取成功提示 | 1 | no_event_keyword |
| 领券入口 | 1 | no_event_keyword |
| 令牌计数范围 | 1 | durable_keyword |
| 令牌类型 | 1 | no_event_keyword |
| 流量需求 | 1 | no_event_keyword |
| 留存决定 | 1 | no_event_keyword |
| 留档文档 | 1 | no_event_keyword |
| 留档文档行数 | 1 | no_event_keyword |
| 留空行为 | 1 | no_event_keyword |
| 漏贴标罚金 | 1 | no_event_keyword |
| 路由守卫缺失 | 1 | no_event_keyword |
| 路由验收 | 1 | no_event_keyword |
| 路由专家格式 | 1 | durable_keyword |
| 滤袋处理 | 1 | no_event_keyword |
| 轮换机制 | 1 | no_event_keyword |
| 轮换预算策略 | 1 | durable_keyword |
| 轮换阈值 | 1 | durable_keyword |
| 轮询取消 | 1 | no_event_keyword |
| 落地流程 | 1 | no_event_keyword |
| 落盘机制 | 1 | no_event_keyword |
| 落盘可靠性 | 1 | no_event_keyword |
| 慢速根因 | 1 | no_event_keyword |
| 矛盾根因 | 1 | no_event_keyword |
| 贸易术语 | 1 | no_event_keyword |
| 每 token 占用 | 1 | no_event_keyword |
| 梦层使用情况 | 1 | no_event_keyword |
| 梦境质量 | 1 | no_event_keyword |
| 密钥保存方式 | 1 | durable_keyword |
| 密钥保护 | 1 | no_event_keyword |
| 密钥获取方式 | 1 | durable_keyword |
| 密钥可用性 | 1 | no_event_keyword |
| 密钥来源优先级 | 1 | no_event_keyword |
| 密钥路径 | 1 | durable_keyword |
| 密钥披露范围 | 1 | durable_keyword |
| 密钥权限 | 1 | no_event_keyword |
| 免仓储费活动 | 1 | no_event_keyword |
| 免仓租期 | 1 | no_event_keyword |
| 免费分仓条件 | 1 | no_event_keyword |
| 免责声明 | 1 | no_event_keyword |
| 免责声明颜色 | 1 | no_event_keyword |
| 免责声明样式 | 1 | no_event_keyword |
| 免责声明字号 | 1 | no_event_keyword |
| 免征额度 | 1 | no_event_keyword |
| 面板地址 | 1 | durable_keyword |
| 面板调节范围 | 1 | durable_keyword |
| 面板断言等待机制 | 1 | no_event_keyword |
| 面板入口 | 1 | no_event_keyword |
| 面板生效方式 | 1 | durable_keyword |
| 面包屑 | 1 | no_event_keyword |
| 描述符约束 | 1 | no_event_keyword |
| 名称对齐 | 1 | durable_keyword |
| 命名机制 | 1 | no_event_keyword |
| 命名空间 | 1 | no_event_keyword |
| 命中计数 | 1 | no_event_keyword |
| 模板守卫 | 1 | no_event_keyword |
| 模板文案 | 1 | no_event_keyword |
| 模块挂载规则 | 1 | durable_keyword |
| 模块规格 | 1 | no_event_keyword |
| 模块类型 | 1 | no_event_keyword |
| 模型 API KEY | 1 | durable_keyword |
| 模型绑定方式 | 1 | durable_keyword |
| 模型包路径 | 1 | durable_keyword |
| 模型标识 | 1 | durable_keyword |
| 模型别名 | 1 | durable_keyword |
| 模型别名约定 | 1 | durable_keyword |
| 模型仓库 | 1 | durable_keyword |
| 模型侧文案 | 1 | durable_keyword |
| 模型格式 | 1 | durable_keyword |
| 模型记录机制 | 1 | durable_keyword |
| 模型卡声明 | 1 | durable_keyword |
| 模型列表缓存 | 1 | durable_keyword |
| 模型列表口径 | 1 | durable_keyword |
| 模型列表名称 | 1 | durable_keyword |
| 模型列表命令 | 1 | durable_keyword |
| 模型列表限制 | 1 | durable_keyword |
| 模型路由 | 1 | durable_keyword |
| 模型目录缓存 | 1 | durable_keyword |
| 模型目录接口 | 1 | durable_keyword |
| 模型启动命令 | 1 | durable_keyword |
| 模型切换策略 | 1 | durable_keyword |
| 模型切换方式 | 1 | durable_keyword |
| 模型切换规则 | 1 | durable_keyword |
| 模型文件 | 1 | durable_keyword |
| 模型文件校验命令 | 1 | durable_keyword |
| 模型选择 | 1 | durable_keyword |
| 模型选择方式 | 1 | durable_keyword |
| 模型驻留 | 1 | durable_keyword |
| 模型字段记录 | 1 | durable_keyword |
| 默认抽取来源 | 1 | durable_keyword |
| 默认存储安全性 | 1 | durable_keyword |
| 默认大小 | 1 | durable_keyword |
| 默认规则 | 1 | durable_keyword |
| 默认环境变量名 | 1 | durable_keyword |
| 默认间隔 | 1 | durable_keyword |
| 默认模式 | 1 | durable_keyword |
| 默认启动参数 | 1 | durable_keyword |
| 默认设置 | 1 | durable_keyword |
| 默认网关 | 1 | durable_keyword |
| 默认域名限制 | 1 | durable_keyword |
| 默认值 | 1 | durable_keyword |
| 默认种子值 | 1 | durable_keyword |
| 默认重试 | 1 | durable_keyword |
| 母版文件 | 1 | durable_keyword |
| 目标链路 | 1 | no_event_keyword |
| 目标站点 | 1 | no_event_keyword |
| 目录规模 | 1 | durable_keyword |
| 目录聚合方式 | 1 | durable_keyword |
| 目录排序规则 | 1 | durable_keyword |
| 目录注入语言 | 1 | durable_keyword |
| 内部分隔 | 1 | no_event_keyword |
| 内部格数 | 1 | no_event_keyword |
| 内衬描述 | 1 | no_event_keyword |
| 内衬细节 | 1 | no_event_keyword |
| 内存 | 1 | no_event_keyword |
| 内存保留线 | 1 | no_event_keyword |
| 内存查表性能 | 1 | no_event_keyword |
| 内存可用差值 | 1 | no_event_keyword |
| 内存限制 | 1 | no_event_keyword |
| 内存映射参数 | 1 | no_event_keyword |
| 内存总量 | 1 | no_event_keyword |
| 内核 | 1 | no_event_keyword |
| 内核补丁 | 1 | no_event_keyword |
| 内里结构 | 1 | durable_keyword |
| 内容范围 | 1 | durable_keyword |
| 内容情况 | 1 | no_event_keyword |
| 内置 MTP 更新 | 1 | no_event_keyword |
| 年付券名称 | 1 | durable_keyword |
| 欧盟英国要求 | 1 | no_event_keyword |
| 排版方式 | 1 | durable_keyword |
| 排版字体 | 1 | no_event_keyword |
| 排布形态 | 1 | no_event_keyword |
| 排查项 | 1 | no_event_keyword |
| 排期安排 | 1 | no_event_keyword |
| 排字参数 | 1 | no_event_keyword |
| 排字规范 | 1 | no_event_keyword |
| 排字空间 | 1 | no_event_keyword |
| 排字要求 | 1 | no_event_keyword |
| 派发路径 | 1 | durable_keyword |
| 判定档位 | 1 | no_event_keyword |
| 判定闸位置 | 1 | no_event_keyword |
| 判分档位 | 1 | no_event_keyword |
| 配色 | 1 | no_event_keyword |
| 配色描述方式 | 1 | durable_keyword |
| 配送费份数 | 1 | no_event_keyword |
| 配置备份路径 | 1 | durable_keyword |
| 配置残留 | 1 | durable_keyword |
| 配置错误处理 | 1 | durable_keyword |
| 配置范围 | 1 | durable_keyword |
| 配置分片大小 | 1 | durable_keyword |
| 配置分片哈希 | 1 | durable_keyword |
| 配置分片文件名 | 1 | durable_keyword |
| 配置监听地址 | 1 | durable_keyword |
| 配置键规则 | 1 | durable_keyword |
| 配置热重载 | 1 | durable_keyword |
| 配置生成方式 | 1 | durable_keyword |
| 配置条目 | 1 | durable_keyword |
| 配置文件路径 | 1 | durable_keyword |
| 配置校验值 | 1 | durable_keyword |
| 配置修改方式 | 1 | durable_keyword |
| 配置要求 | 1 | durable_keyword |
| 配置页链接 | 1 | durable_keyword |
| 配置与更换意向 | 1 | durable_keyword |
| 配置约束 | 1 | durable_keyword |
| 配置值 | 1 | durable_keyword |
| 配置字段 | 1 | durable_keyword |
| 配置组成 | 1 | durable_keyword |
| 批量超分上限 | 1 | durable_keyword |
| 批量能力 | 1 | no_event_keyword |
| 批量下载 | 1 | no_event_keyword |
| 匹配词调整 | 1 | no_event_keyword |
| 匹配目标字段 | 1 | no_event_keyword |
| 匹配内容 | 1 | no_event_keyword |
| 偏离类型 | 1 | no_event_keyword |
| 篇数 | 1 | no_event_keyword |
| 片假名生成 | 1 | no_event_keyword |
| 漂移保障 | 1 | no_event_keyword |
| 漂移守卫 | 1 | no_event_keyword |
| 漂移校验 | 1 | no_event_keyword |
| 品类词检查 | 1 | no_event_keyword |
| 品类假设 | 1 | no_event_keyword |
| 品类约束 | 1 | no_event_keyword |
| 平均评论率 | 1 | no_event_keyword |
| 评测口碑 | 1 | no_event_keyword |
| 评估要求 | 1 | no_event_keyword |
| 凭据接口 | 1 | no_event_keyword |
| 凭据要求 | 1 | no_event_keyword |
| 凭据用途 | 1 | no_event_keyword |
| 普通年付退款 | 1 | no_event_keyword |
| 普通年付折扣 | 1 | no_event_keyword |
| 其他错误文案 | 1 | no_event_keyword |
| 启动参数显存配置 | 1 | durable_keyword |
| 启动错误代码 | 1 | no_event_keyword |
| 启动脚本路径 | 1 | durable_keyword |
| 启动配置 | 1 | durable_keyword |
| 启动前校验 | 1 | no_event_keyword |
| 启动向导 | 1 | no_event_keyword |
| 启用额度 | 1 | no_event_keyword |
| 起草参数 | 1 | no_event_keyword |
| 前台表现 | 1 | no_event_keyword |
| 前置配置 | 1 | durable_keyword |
| 前置条件 | 1 | no_event_keyword |
| 嵌入机制 | 1 | no_event_keyword |
| 切分策略 | 1 | durable_keyword |
| 切换方式 | 1 | durable_keyword |
| 切换机制 | 1 | no_event_keyword |
| 切换判定 | 1 | no_event_keyword |
| 清单存放位置 | 1 | no_event_keyword |
| 清单外文件数 | 1 | durable_keyword |
| 清关资格要件 | 1 | no_event_keyword |
| 清空度 | 1 | no_event_keyword |
| 请求报错条件 | 1 | no_event_keyword |
| 请求计数 | 1 | no_event_keyword |
| 请求接口 | 1 | no_event_keyword |
| 请求密钥 | 1 | no_event_keyword |
| 请求明细保留策略 | 1 | durable_keyword |
| 请求明细鉴权 | 1 | no_event_keyword |
| 请求明细接口 | 1 | no_event_keyword |
| 请求时机 | 1 | no_event_keyword |
| 请求体上限 | 1 | durable_keyword |
| 请求通道 | 1 | no_event_keyword |
| 驱动 | 1 | no_event_keyword |
| 驱动文件 | 1 | durable_keyword |
| 驱动要求 | 1 | no_event_keyword |
| 取值范围 | 1 | durable_keyword |
| 去审查方式 | 1 | durable_keyword |
| 去重策略 | 1 | durable_keyword |
| 全称 | 1 | no_event_keyword |
| 全文存档路径 | 1 | durable_keyword |
| 权限 | 1 | no_event_keyword |
| 权限范围 | 1 | durable_keyword |
| 权限校验 | 1 | no_event_keyword |
| 权重关系 | 1 | no_event_keyword |
| 权重精度 | 1 | no_event_keyword |
| 权重占用 | 1 | no_event_keyword |
| 券包内容 | 1 | no_event_keyword |
| 券包数量 | 1 | no_event_keyword |
| 券生效方式 | 1 | durable_keyword |
| 券折扣规则 | 1 | durable_keyword |
| 缺货表现 | 1 | no_event_keyword |
| 缺少命令 | 1 | durable_keyword |
| 缺省种子策略 | 1 | durable_keyword |
| 缺失 scope | 1 | no_event_keyword |
| 确认流程 | 1 | no_event_keyword |
| 确认目录 | 1 | durable_keyword |
| 热更新次数 | 1 | no_event_keyword |
| 认证范围 | 1 | durable_keyword |
| 任务策略 | 1 | durable_keyword |
| 任务正确率 | 1 | no_event_keyword |
| 日本站后台入口 | 1 | no_event_keyword |
| 日常服务适用性 | 1 | durable_keyword |
| 日常任务能力 | 1 | no_event_keyword |
| 日预算 | 1 | no_event_keyword |
| 容器数量 | 1 | no_event_keyword |
| 入口位置 | 1 | no_event_keyword |
| 入库不备作业费 | 1 | no_event_keyword |
| 入站消息能力 | 1 | no_event_keyword |
| 软性提示 | 1 | no_event_keyword |
| 三行标签 | 1 | no_event_keyword |
| 色彩表现 | 1 | no_event_keyword |
| 色调 | 1 | no_event_keyword |
| 色偏表现 | 1 | no_event_keyword |
| 商品描述 | 1 | no_event_keyword |
| 商品描述长度 | 1 | no_event_keyword |
| 商品所含抽屉数 | 1 | no_event_keyword |
| 商品贴标 | 1 | no_event_keyword |
| 商品外观基准 | 1 | no_event_keyword |
| 商品资格 | 1 | no_event_keyword |
| 商汤逻辑 | 1 | no_event_keyword |
| 商汤通道限制 | 1 | no_event_keyword |
| 上传框宽度 | 1 | no_event_keyword |
| 上传历史保留范围 | 1 | durable_keyword |
| 上传链路 | 1 | no_event_keyword |
| 上传路径 | 1 | durable_keyword |
| 上传限速 | 1 | no_event_keyword |
| 上传要求 | 1 | no_event_keyword |
| 上架确认方式 | 1 | durable_keyword |
| 上下文 | 1 | no_event_keyword |
| 上下文来源 | 1 | no_event_keyword |
| 上下文上限 | 1 | durable_keyword |
| 上下文位置 | 1 | no_event_keyword |
| 上下文限制 | 1 | no_event_keyword |
| 上游分支 | 1 | no_event_keyword |
| 上游来源 | 1 | no_event_keyword |
| 少箱费 | 1 | no_event_keyword |
| 舍入差异 | 1 | no_event_keyword |
| 设备路径 | 1 | durable_keyword |
| 设备实例路径 | 1 | durable_keyword |
| 设计 | 1 | no_event_keyword |
| 设计内容 | 1 | no_event_keyword |
| 设计行为 | 1 | no_event_keyword |
| 设计要点 | 1 | no_event_keyword |
| 设置卡位置 | 1 | no_event_keyword |
| 设置项 | 1 | no_event_keyword |
| 申报额要求 | 1 | no_event_keyword |
| 深圳首仓投运 | 1 | no_event_keyword |
| 审计报告路径 | 1 | durable_keyword |
| 审计报告位置 | 1 | no_event_keyword |
| 审计基线 | 1 | no_event_keyword |
| 审计记录 | 1 | no_event_keyword |
| 审计输出路径 | 1 | durable_keyword |
| 审计台账 | 1 | no_event_keyword |
| 审计章节 | 1 | no_event_keyword |
| 审计账本路径 | 1 | durable_keyword |
| 生产配置量化等级 | 1 | durable_keyword |
| 生产温度 | 1 | no_event_keyword |
| 生成1K行为 | 1 | no_event_keyword |
| 生成编号 | 1 | no_event_keyword |
| 生成策略 | 1 | durable_keyword |
| 生成次数 | 1 | no_event_keyword |
| 生成错误 | 1 | no_event_keyword |
| 生成路径参与情况 | 1 | durable_keyword |
| 生成时校验 | 1 | no_event_keyword |
| 生成速度对比 | 1 | no_event_keyword |
| 生成字形 | 1 | no_event_keyword |
| 生图 | 1 | no_event_keyword |
| 生图方式 | 1 | durable_keyword |
| 生图分辨率策略 | 1 | durable_keyword |
| 生图后端 | 1 | no_event_keyword |
| 生图流程 | 1 | no_event_keyword |
| 剩余空间 | 1 | no_event_keyword |
| 失败表现 | 1 | no_event_keyword |
| 失败记录 | 1 | no_event_keyword |
| 失败率 | 1 | no_event_keyword |
| 失败形态 | 1 | no_event_keyword |
| 识别缺陷 | 1 | no_event_keyword |
| 识别顺序 | 1 | no_event_keyword |
| 实测抽出条数 | 1 | no_event_keyword |
| 实测带宽 | 1 | no_event_keyword |
| 实际倍率 | 1 | no_event_keyword |
| 实际分片大小 | 1 | durable_keyword |
| 实际分片哈希 | 1 | no_event_keyword |
| 实际分片文件名 | 1 | durable_keyword |
| 实际身份 | 1 | no_event_keyword |
| 实际使用类型 | 1 | no_event_keyword |
| 实际显存预算 | 1 | no_event_keyword |
| 实际重叠 | 1 | no_event_keyword |
| 实际字符数 | 1 | no_event_keyword |
| 实例列表接口 | 1 | no_event_keyword |
| 实例数量 | 1 | no_event_keyword |
| 实拍结构 | 1 | durable_keyword |
| 实拍匹配 | 1 | no_event_keyword |
| 实拍颜色 | 1 | no_event_keyword |
| 实体页数量 | 1 | no_event_keyword |
| 实心区占比 | 1 | no_event_keyword |
| 实验实施流程 | 1 | no_event_keyword |
| 实验温度 | 1 | no_event_keyword |
| 使用 | 1 | no_event_keyword |
| 使用对象 | 1 | no_event_keyword |
| 使用门槛 | 1 | no_event_keyword |
| 使用明细 | 1 | no_event_keyword |
| 使用条件 | 1 | no_event_keyword |
| 使用限制 | 1 | no_event_keyword |
| 事件动作 | 1 | no_event_keyword |
| 事件识别 | 1 | no_event_keyword |
| 事实抽取模型 | 1 | durable_keyword |
| 事实范围 | 1 | durable_keyword |
| 事实库规模 | 1 | no_event_keyword |
| 事实目录更新方式 | 1 | durable_keyword |
| 事实提取质量 | 1 | no_event_keyword |
| 事实语言规则 | 1 | durable_keyword |
| 视觉能力 | 1 | no_event_keyword |
| 视觉配置 | 1 | durable_keyword |
| 视觉签名 | 1 | no_event_keyword |
| 视觉塔精度 | 1 | no_event_keyword |
| 视觉语言 | 1 | durable_keyword |
| 试用入口 | 1 | no_event_keyword |
| 适配边界约束 | 1 | no_event_keyword |
| 适配目标 | 1 | no_event_keyword |
| 适配评级 | 1 | no_event_keyword |
| 适配位置 | 1 | no_event_keyword |
| 适配约束 | 1 | no_event_keyword |
| 适用范围 | 1 | durable_keyword |
| 适用规则 | 1 | durable_keyword |
| 适用硬件 | 1 | no_event_keyword |
| 适用周期 | 1 | no_event_keyword |
| 收藏存储 | 1 | no_event_keyword |
| 收费方式 | 1 | durable_keyword |
| 收录平台 | 1 | no_event_keyword |
| 收纳结构 | 1 | durable_keyword |
| 收尾约束 | 1 | no_event_keyword |
| 手动重命名行为 | 1 | no_event_keyword |
| 手动重试策略 | 1 | durable_keyword |
| 首版修正稿种子 | 1 | no_event_keyword |
| 首抽预算 | 1 | no_event_keyword |
| 首字等待对比 | 1 | no_event_keyword |
| 售价 | 1 | no_event_keyword |
| 输出格式 | 1 | durable_keyword |
| 输出规格 | 1 | no_event_keyword |
| 输出契约 | 1 | no_event_keyword |
| 输出上限配置 | 1 | durable_keyword |
| 输出速度 | 1 | no_event_keyword |
| 输出稳定性 | 1 | no_event_keyword |
| 输出余量 | 1 | no_event_keyword |
| 输出语言规则 | 1 | durable_keyword |
| 输出预算 | 1 | no_event_keyword |
| 输入尺寸上限 | 1 | durable_keyword |
| 输入峰值 | 1 | no_event_keyword |
| 输入类型 | 1 | no_event_keyword |
| 输入文本来源 | 1 | no_event_keyword |
| 数据表内容 | 1 | no_event_keyword |
| 数据存放位置 | 1 | no_event_keyword |
| 数据库路径 | 1 | durable_keyword |
| 数据目录 | 1 | durable_keyword |
| 数据盘 | 1 | no_event_keyword |
| 数据中心 | 1 | no_event_keyword |
| 数量 | 1 | no_event_keyword |
| 数量上限 | 1 | durable_keyword |
| 数量约束 | 1 | no_event_keyword |
| 刷新续跑 | 1 | no_event_keyword |
| 双卡通道分配 | 1 | no_event_keyword |
| 双语改造缺口 | 1 | no_event_keyword |
| 双isp年付价 | 1 | no_event_keyword |
| 水珠 | 1 | no_event_keyword |
| 说话人归属 | 1 | no_event_keyword |
| 死代码清理 | 1 | no_event_keyword |
| 死链处理决定 | 1 | no_event_keyword |
| 四词出价 | 1 | no_event_keyword |
| 四角 alpha 范围 | 1 | durable_keyword |
| 搜索词长度 | 1 | no_event_keyword |
| 搜索范围 | 1 | durable_keyword |
| 速度代价 | 1 | no_event_keyword |
| 速度对比 | 1 | no_event_keyword |
| 宿主侧生效方式 | 1 | durable_keyword |
| 宿主模式可编辑性 | 1 | no_event_keyword |
| 随机性 | 1 | no_event_keyword |
| 缩放机制 | 1 | no_event_keyword |
| 缩略图 | 1 | no_event_keyword |
| 缩小比例 | 1 | no_event_keyword |
| 所属公司 | 1 | no_event_keyword |
| 索评限制 | 1 | no_event_keyword |
| 索引更新 | 1 | no_event_keyword |
| 锁扣细节 | 1 | no_event_keyword |
| 锁扣样式 | 1 | no_event_keyword |
| 锁头尺寸 | 1 | no_event_keyword |
| 锁头造型 | 1 | no_event_keyword |
| 探针调价 | 1 | no_event_keyword |
| 淘汰顺序 | 1 | no_event_keyword |
| 套餐规格 | 1 | no_event_keyword |
| 套餐配置 | 1 | durable_keyword |
| 套装广告授权与在售确认 | 1 | no_event_keyword |
| 提案采纳来源 | 1 | no_event_keyword |
| 提取触发策略 | 1 | durable_keyword |
| 提取条数 | 1 | no_event_keyword |
| 提取延迟 | 1 | no_event_keyword |
| 提示词 | 1 | no_event_keyword |
| 提示词保存 | 1 | no_event_keyword |
| 提示词编辑 | 1 | no_event_keyword |
| 提示词编写约定 | 1 | durable_keyword |
| 提示词缓存参数 | 1 | no_event_keyword |
| 提示词纪律 | 1 | no_event_keyword |
| 提示词开头 | 1 | no_event_keyword |
| 提示词字数 | 1 | no_event_keyword |
| 提示缓存长度 | 1 | no_event_keyword |
| 提速路线 | 1 | no_event_keyword |
| 提速效果 | 1 | no_event_keyword |
| 体积上限 | 1 | durable_keyword |
| 体积重换算 | 1 | no_event_keyword |
| 停服命令 | 1 | durable_keyword |
| 停服注意事项 | 1 | no_event_keyword |
| 停泊机制 | 1 | no_event_keyword |
| 停泊预算 | 1 | no_event_keyword |
| 停用行为 | 1 | no_event_keyword |
| 通用规则 | 1 | durable_keyword |
| 同步目标 | 1 | no_event_keyword |
| 统一仓储费 | 1 | no_event_keyword |
| 头程运输方式 | 1 | durable_keyword |
| 透明底 | 1 | no_event_keyword |
| 透明底改写 | 1 | no_event_keyword |
| 透明底归零阈值 | 1 | durable_keyword |
| 透明底判定标准 | 1 | no_event_keyword |
| 透明底识别机制 | 1 | no_event_keyword |
| 透明方式 | 1 | durable_keyword |
| 透明区占比 | 1 | no_event_keyword |
| 透明提示改写机制 | 1 | no_event_keyword |
| 透明通道来源 | 1 | no_event_keyword |
| 图片处理 | 1 | no_event_keyword |
| 图片类型 | 1 | no_event_keyword |
| 推荐 KV 格式 | 1 | durable_keyword |
| 推荐标签 | 1 | no_event_keyword |
| 推荐参数 | 1 | no_event_keyword |
| 推荐方向 | 1 | no_event_keyword |
| 推荐交付档位 | 1 | no_event_keyword |
| 推荐精度 | 1 | no_event_keyword |
| 推荐理由 | 1 | no_event_keyword |
| 推理 | 1 | no_event_keyword |
| 推理档位归并 | 1 | no_event_keyword |
| 推理档位选择 | 1 | no_event_keyword |
| 推理模式参数 | 1 | no_event_keyword |
| 推理强度来源 | 1 | no_event_keyword |
| 推理速度优势 | 1 | no_event_keyword |
| 推送分支 | 1 | no_event_keyword |
| 腿部动画 | 1 | no_event_keyword |
| 退款规则 | 1 | durable_keyword |
| 退款细则文档 | 1 | no_event_keyword |
| 外部材质 | 1 | no_event_keyword |
| 外部依赖 | 1 | durable_keyword |
| 外挂 PLE 开关 | 1 | no_event_keyword |
| 外观颜色 | 1 | no_event_keyword |
| 外壳颜色 | 1 | no_event_keyword |
| 外皮纹理 | 1 | no_event_keyword |
| 外皮织纹 | 1 | no_event_keyword |
| 外圈织纹 | 1 | no_event_keyword |
| 外箱尺寸上限 | 1 | durable_keyword |
| 外箱尺寸下限 | 1 | no_event_keyword |
| 外箱合规 | 1 | no_event_keyword |
| 弯曲参数 | 1 | no_event_keyword |
| 弯曲方向 | 1 | no_event_keyword |
| 完整性 | 1 | no_event_keyword |
| 网关跃点 | 1 | no_event_keyword |
| 网卡 | 1 | no_event_keyword |
| 网卡判据 | 1 | no_event_keyword |
| 网卡型号 | 1 | no_event_keyword |
| 网络方式 | 1 | durable_keyword |
| 网页参数范围 | 1 | durable_keyword |
| 网页模型切换 | 1 | durable_keyword |
| 网页职责 | 1 | no_event_keyword |
| 围栏缺陷 | 1 | no_event_keyword |
| 未保存页面ID | 1 | no_event_keyword |
| 未保存页提示 | 1 | no_event_keyword |
| 未变更参数 | 1 | no_event_keyword |
| 未测边界 | 1 | no_event_keyword |
| 未触发根因 | 1 | no_event_keyword |
| 未定因素 | 1 | no_event_keyword |
| 未覆盖范围 | 1 | durable_keyword |
| 未加载组件 | 1 | no_event_keyword |
| 未开通站点 | 1 | no_event_keyword |
| 未列出包 | 1 | no_event_keyword |
| 谓词词数约定 | 1 | durable_keyword |
| 谓词缺陷 | 1 | no_event_keyword |
| 谓词数量 | 1 | no_event_keyword |
| 谓词闸门规则 | 1 | durable_keyword |
| 谓词长度限制 | 1 | no_event_keyword |
| 文案 | 1 | no_event_keyword |
| 文案定稿 | 1 | no_event_keyword |
| 文案管理 | 1 | no_event_keyword |
| 文案命名 | 1 | no_event_keyword |
| 文案内容 | 1 | no_event_keyword |
| 文案区 | 1 | no_event_keyword |
| 文案写法 | 1 | no_event_keyword |
| 文案颜色 | 1 | no_event_keyword |
| 文案载体 | 1 | no_event_keyword |
| 文案支持 | 1 | no_event_keyword |
| 文本编码器显存 | 1 | no_event_keyword |
| 文本存储 | 1 | no_event_keyword |
| 文档编号 | 1 | no_event_keyword |
| 文档差异 | 1 | no_event_keyword |
| 文档地址 | 1 | durable_keyword |
| 文档工具数 | 1 | no_event_keyword |
| 文档口径 | 1 | no_event_keyword |
| 文档流程 | 1 | no_event_keyword |
| 文档路径 | 1 | durable_keyword |
| 文档同步 | 1 | no_event_keyword |
| 文档优化项 | 1 | no_event_keyword |
| 文件处理 | 1 | durable_keyword |
| 文件读取目录 | 1 | durable_keyword |
| 文件类型 | 1 | durable_keyword |
| 文件名编码 | 1 | durable_keyword |
| 文件名链接行为 | 1 | durable_keyword |
| 文件命名机制 | 1 | durable_keyword |
| 文件内容 | 1 | durable_keyword |
| 文件权限 | 1 | durable_keyword |
| 文件校验值 | 1 | durable_keyword |
| 文件占用 | 1 | durable_keyword |
| 文字避让 | 1 | no_event_keyword |
| 文字边距 | 1 | no_event_keyword |
| 文字策略 | 1 | durable_keyword |
| 文字错误 | 1 | no_event_keyword |
| 文字排版 | 1 | no_event_keyword |
| 文字区亮度 | 1 | no_event_keyword |
| 文字位置 | 1 | no_event_keyword |
| 文字渲染方式 | 1 | durable_keyword |
| 文字颜色 | 1 | no_event_keyword |
| 文字预算 | 1 | no_event_keyword |
| 纹理对比 | 1 | no_event_keyword |
| 无参考图拦截 | 1 | no_event_keyword |
| 无参考图拦截行为 | 1 | no_event_keyword |
| 无前端上报回落语言 | 1 | durable_keyword |
| 无损机制 | 1 | no_event_keyword |
| 无效后端处理 | 1 | no_event_keyword |
| 无写入类型 | 1 | no_event_keyword |
| 无字底图 | 1 | no_event_keyword |
| 无字留档 | 1 | no_event_keyword |
| 五点描述长度 | 1 | no_event_keyword |
| 五金调整 | 1 | no_event_keyword |
| 五金还原 | 1 | no_event_keyword |
| 五金特征 | 1 | no_event_keyword |
| 五金细节 | 1 | no_event_keyword |
| 误报模块 | 1 | no_event_keyword |
| 系统命令入口 | 1 | durable_keyword |
| 系统内存占用 | 1 | no_event_keyword |
| 系统盘 | 1 | no_event_keyword |
| 系统提示词设计 | 1 | no_event_keyword |
| 系统运维能力 | 1 | no_event_keyword |
| 下架方式 | 1 | durable_keyword |
| 下载代价 | 1 | no_event_keyword |
| 下载代理 | 1 | no_event_keyword |
| 下载带宽 | 1 | no_event_keyword |
| 下载机制 | 1 | no_event_keyword |
| 下载进程检查方式 | 1 | durable_keyword |
| 下载来源 | 1 | no_event_keyword |
| 下载链接行为 | 1 | no_event_keyword |
| 下载量 | 1 | no_event_keyword |
| 下载死亡开关 | 1 | no_event_keyword |
| 下载预签名有效期 | 1 | no_event_keyword |
| 闲置文件迁移位置 | 1 | durable_keyword |
| 显存下限 | 1 | no_event_keyword |
| 显存卸载机制 | 1 | no_event_keyword |
| 显存需求 | 1 | no_event_keyword |
| 显存要求 | 1 | no_event_keyword |
| 显存优化参数 | 1 | no_event_keyword |
| 显存余量 | 1 | no_event_keyword |
| 显存预留量 | 1 | no_event_keyword |
| 显存预算参数 | 1 | no_event_keyword |
| 显卡 | 1 | no_event_keyword |
| 显卡配置 | 1 | durable_keyword |
| 显卡型号 | 1 | no_event_keyword |
| 显式种子处理 | 1 | no_event_keyword |
| 现役 profile md5 | 1 | no_event_keyword |
| 现役别名 | 1 | no_event_keyword |
| 现役参数 | 1 | no_event_keyword |
| 现役模型目录 | 1 | durable_keyword |
| 现役启动配置 | 1 | durable_keyword |
| 现有超分通路 | 1 | no_event_keyword |
| 现有冲突 | 1 | no_event_keyword |
| 线路排序 | 1 | no_event_keyword |
| 线路提供方 | 1 | no_event_keyword |
| 限制 | 1 | no_event_keyword |
| 箱标要求 | 1 | no_event_keyword |
| 箱数门槛 | 1 | no_event_keyword |
| 箱体材质要求 | 1 | no_event_keyword |
| 响应降级 | 1 | no_event_keyword |
| 向量存储格式 | 1 | durable_keyword |
| 项链表现 | 1 | no_event_keyword |
| 项目定位 | 1 | no_event_keyword |
| 项目路径 | 1 | durable_keyword |
| 销售佣金调整 | 1 | no_event_keyword |
| 小词表显存余量 | 1 | no_event_keyword |
| 小词表质量收益 | 1 | no_event_keyword |
| 小型标准0至180天费率 | 1 | no_event_keyword |
| 小型标准181至210天费率 | 1 | no_event_keyword |
| 小字改法 | 1 | no_event_keyword |
| 校验策略 | 1 | durable_keyword |
| 校验方式 | 1 | durable_keyword |
| 校验和 | 1 | no_event_keyword |
| 校验机制 | 1 | no_event_keyword |
| 校验来源 | 1 | no_event_keyword |
| 校验值 | 1 | no_event_keyword |
| 校准 KLD 均值 | 1 | no_event_keyword |
| 校准 Top-1 一致率 | 1 | no_event_keyword |
| 校准依据 | 1 | no_event_keyword |
| 写入保留空间 | 1 | no_event_keyword |
| 写入策略 | 1 | durable_keyword |
| 写入口 | 1 | no_event_keyword |
| 写入阈值 | 1 | durable_keyword |
| 写死内容 | 1 | no_event_keyword |
| 写作输出速度 | 1 | no_event_keyword |
| 写作完成度 | 1 | no_event_keyword |
| 写作稳定性 | 1 | no_event_keyword |
| 卸载生效 | 1 | no_event_keyword |
| 新包大小 | 1 | durable_keyword |
| 新包体积 | 1 | no_event_keyword |
| 新规生效日 | 1 | no_event_keyword |
| 新驱动表现 | 1 | no_event_keyword |
| 行数 | 1 | no_event_keyword |
| 修改文件数 | 1 | durable_keyword |
| 修饰词数量 | 1 | no_event_keyword |
| 修图方式 | 1 | durable_keyword |
| 修正记录 | 1 | no_event_keyword |
| 修正数量 | 1 | no_event_keyword |
| 叙事来源 | 1 | no_event_keyword |
| 续传能力 | 1 | no_event_keyword |
| 选购要点 | 1 | no_event_keyword |
| 选品方向 | 1 | no_event_keyword |
| 选项标签 | 1 | no_event_keyword |
| 询价流程 | 1 | no_event_keyword |
| 压缩预算 | 1 | no_event_keyword |
| 亚马逊运营能力 | 1 | no_event_keyword |
| 严重缺陷 | 1 | no_event_keyword |
| 验收报告路径 | 1 | durable_keyword |
| 验收标准 | 1 | no_event_keyword |
| 验收清单 | 1 | no_event_keyword |
| 验收清单路径 | 1 | durable_keyword |
| 页面错误态 | 1 | no_event_keyword |
| 页面性质 | 1 | no_event_keyword |
| 页面总数 | 1 | no_event_keyword |
| 一键领取按钮 | 1 | no_event_keyword |
| 依赖情况 | 1 | durable_keyword |
| 移动网络实测 | 1 | no_event_keyword |
| 已安装并被系统识别 | 1 | no_event_keyword |
| 已测无效配置 | 1 | durable_keyword |
| 已加载模块 | 1 | no_event_keyword |
| 已开启通道 | 1 | no_event_keyword |
| 已支持站点 | 1 | no_event_keyword |
| 已知参数坑 | 1 | no_event_keyword |
| 已知缺陷 | 1 | no_event_keyword |
| 已知限制 | 1 | no_event_keyword |
| 已装磁盘驱动 | 1 | no_event_keyword |
| 已装模型 | 1 | durable_keyword |
| 已装用户级插件数 | 1 | no_event_keyword |
| 异步搬运收益 | 1 | no_event_keyword |
| 异步接口 | 1 | no_event_keyword |
| 异常现象 | 1 | no_event_keyword |
| 抑制效果 | 1 | no_event_keyword |
| 意图识别 | 1 | no_event_keyword |
| 溢出处理 | 1 | no_event_keyword |
| 引擎参数范围 | 1 | durable_keyword |
| 引擎路径 | 1 | durable_keyword |
| 引擎文档 | 1 | no_event_keyword |
| 引用保护 | 1 | no_event_keyword |
| 引用定位边界 | 1 | no_event_keyword |
| 引用规则 | 1 | durable_keyword |
| 引用要求 | 1 | no_event_keyword |
| 应用ID | 1 | no_event_keyword |
| 英文输出 | 1 | no_event_keyword |
| 英文谓词处理 | 1 | no_event_keyword |
| 英文文案 | 1 | no_event_keyword |
| 硬件差异 | 1 | no_event_keyword |
| 硬件错误证据 | 1 | no_event_keyword |
| 硬件限制 | 1 | no_event_keyword |
| 硬件支持声明 | 1 | no_event_keyword |
| 用户陈述占比 | 1 | no_event_keyword |
| 用户陈述证据数 | 1 | no_event_keyword |
| 用户配置 | 1 | durable_keyword |
| 用途与IP要求 | 1 | no_event_keyword |
| 用语说明 | 1 | no_event_keyword |
| 优惠券叠加 | 1 | no_event_keyword |
| 优先调优项 | 1 | no_event_keyword |
| 优先改进项 | 1 | no_event_keyword |
| 优先级 | 1 | no_event_keyword |
| 邮箱占位符 | 1 | no_event_keyword |
| 语言处理 | 1 | durable_keyword |
| 语言存储 | 1 | durable_keyword |
| 语言存储级别 | 1 | durable_keyword |
| 语言分工 | 1 | durable_keyword |
| 语言规则效果 | 1 | durable_keyword |
| 语言判定样本 | 1 | durable_keyword |
| 语言识别 | 1 | durable_keyword |
| 语言校验 | 1 | durable_keyword |
| 语言选择顺序 | 1 | durable_keyword |
| 语言一致性 | 1 | durable_keyword |
| 语言注入方式 | 1 | durable_keyword |
| 语种采样逻辑 | 1 | no_event_keyword |
| 语种识别 | 1 | no_event_keyword |
| 预测速度 | 1 | no_event_keyword |
| 预处理速度 | 1 | no_event_keyword |
| 预读取加速 | 1 | no_event_keyword |
| 预读取收益来源 | 1 | no_event_keyword |
| 预计节省 | 1 | no_event_keyword |
| 预计解码速度 | 1 | no_event_keyword |
| 预览布局 | 1 | no_event_keyword |
| 预览长度 | 1 | no_event_keyword |
| 预设风格板挂载策略 | 1 | durable_keyword |
| 预算上限 | 1 | durable_keyword |
| 预算上限调整 | 1 | durable_keyword |
| 原监听地址 | 1 | durable_keyword |
| 原句改写效果 | 1 | no_event_keyword |
| 原始启动方式 | 1 | durable_keyword |
| 原始数据目录 | 1 | durable_keyword |
| 原文件备份路径 | 1 | durable_keyword |
| 源码加载路径 | 1 | durable_keyword |
| 源权重 | 1 | no_event_keyword |
| 源文件路径 | 1 | durable_keyword |
| 远程认证方式 | 1 | durable_keyword |
| 远端 SSH 登录探测流程 | 1 | no_event_keyword |
| 远端地址 | 1 | durable_keyword |
| 约束优先级 | 1 | no_event_keyword |
| 允许格式 | 1 | durable_keyword |
| 运费结算方式 | 1 | durable_keyword |
| 运维坑 | 1 | no_event_keyword |
| 再加工脚本 | 1 | no_event_keyword |
| 在 10.220.0.21 上的协商带宽 | 1 | no_event_keyword |
| 在服模型查询 | 1 | durable_keyword |
| 在线配置 | 1 | durable_keyword |
| 暂不合格类目 | 1 | no_event_keyword |
| 脏文件处理 | 1 | durable_keyword |
| 摘要请求根因 | 1 | no_event_keyword |
| 占比约束 | 1 | no_event_keyword |
| 长度上限 | 1 | durable_keyword |
| 长上下文 decode 速度 | 1 | no_event_keyword |
| 长上下文检索 | 1 | no_event_keyword |
| 长题输出速度 | 1 | no_event_keyword |
| 长文本切片长度 | 1 | no_event_keyword |
| 长文本速度 | 1 | no_event_keyword |
| 长文本提升 | 1 | no_event_keyword |
| 长文本性能 | 1 | no_event_keyword |
| 长文冷预读中位 | 1 | no_event_keyword |
| 长文速度 | 1 | no_event_keyword |
| 长文预读取速度 | 1 | no_event_keyword |
| 账户级报警规则 | 1 | durable_keyword |
| 针尖输出 | 1 | no_event_keyword |
| 真实端点 | 1 | no_event_keyword |
| 真实请求效果 | 1 | no_event_keyword |
| 真实转化率 | 1 | no_event_keyword |
| 整体色调 | 1 | no_event_keyword |
| 正文规模 | 1 | no_event_keyword |
| 正文长度 | 1 | no_event_keyword |
| 证据边界 | 1 | no_event_keyword |
| 证据等级 | 1 | no_event_keyword |
| 证据分级分布 | 1 | no_event_keyword |
| 证据显示优先级 | 1 | no_event_keyword |
| 证书配置 | 1 | durable_keyword |
| 支持边界 | 1 | no_event_keyword |
| 支持架构 | 1 | no_event_keyword |
| 支持通道 | 1 | no_event_keyword |
| 知识库门禁 | 1 | durable_keyword |
| 知识内容 | 1 | no_event_keyword |
| 知识与记忆能力 | 1 | no_event_keyword |
| 织纹 | 1 | no_event_keyword |
| 织纹处理 | 1 | no_event_keyword |
| 织纹可见度 | 1 | no_event_keyword |
| 执行步骤 | 1 | no_event_keyword |
| 执行方式 | 1 | durable_keyword |
| 执行频率 | 1 | no_event_keyword |
| 执行前置条件 | 1 | no_event_keyword |
| 执行要求 | 1 | no_event_keyword |
| 直传处理机制 | 1 | no_event_keyword |
| 直连访问限制 | 1 | no_event_keyword |
| 职责边界 | 1 | no_event_keyword |
| 止损范围 | 1 | durable_keyword |
| 止损规则 | 1 | durable_keyword |
| 止损条件 | 1 | no_event_keyword |
| 指标可比性 | 1 | no_event_keyword |
| 指令权重规律 | 1 | no_event_keyword |
| 指令遵循表现 | 1 | no_event_keyword |
| 制作流程 | 1 | no_event_keyword |
| 质感特点 | 1 | no_event_keyword |
| 质量保持率 | 1 | no_event_keyword |
| 质量兼容机制 | 1 | durable_keyword |
| 质量排名 | 1 | no_event_keyword |
| 质量证据 | 1 | no_event_keyword |
| 智力基准 | 1 | no_event_keyword |
| 中文断言数量 | 1 | no_event_keyword |
| 中文回执行数 | 1 | no_event_keyword |
| 中文事实数量 | 1 | no_event_keyword |
| 中文提示词效果 | 1 | no_event_keyword |
| 中转识别 | 1 | no_event_keyword |
| 种子传递 | 1 | no_event_keyword |
| 种子逻辑 | 1 | no_event_keyword |
| 种子去重 | 1 | no_event_keyword |
| 重采样机制 | 1 | no_event_keyword |
| 重抽范围 | 1 | durable_keyword |
| 重出要求 | 1 | no_event_keyword |
| 重传附件验收 | 1 | no_event_keyword |
| 重叠参数 | 1 | no_event_keyword |
| 重定向条件 | 1 | no_event_keyword |
| 重读速度 | 1 | no_event_keyword |
| 重分类策略 | 1 | durable_keyword |
| 重复告警周期 | 1 | no_event_keyword |
| 重绘×3实现逻辑 | 1 | no_event_keyword |
| 重绘策略 | 1 | durable_keyword |
| 重绘缺陷 | 1 | no_event_keyword |
| 重绘行为 | 1 | no_event_keyword |
| 重绘选中出图数量 | 1 | no_event_keyword |
| 重绘选中seed策略 | 1 | durable_keyword |
| 重量物标签 | 1 | no_event_keyword |
| 重启后等待时长 | 1 | no_event_keyword |
| 重启后行为 | 1 | no_event_keyword |
| 重启情况 | 1 | no_event_keyword |
| 重入机制 | 1 | no_event_keyword |
| 重试策略 | 1 | durable_keyword |
| 重试模型 | 1 | durable_keyword |
| 重试一致性 | 1 | no_event_keyword |
| 重试预算 | 1 | no_event_keyword |
| 重型标签门槛 | 1 | no_event_keyword |
| 周期折扣角标 | 1 | no_event_keyword |
| 周一自动任务范围与新品套装授权 | 1 | durable_keyword |
| 珠耳环表现 | 1 | no_event_keyword |
| 逐词分布 KL | 1 | no_event_keyword |
| 逐字校验 | 1 | no_event_keyword |
| 逐字校验机制 | 1 | no_event_keyword |
| 主标题位置 | 1 | no_event_keyword |
| 主标题颜色 | 1 | no_event_keyword |
| 主标题样式 | 1 | no_event_keyword |
| 主抽取配置 | 1 | durable_keyword |
| 主干模型 | 1 | durable_keyword |
| 主干文件大小 | 1 | durable_keyword |
| 主机 | 1 | durable_keyword |
| 主机副本 | 1 | durable_keyword |
| 主机硬件 | 1 | durable_keyword |
| 主机IP | 1 | durable_keyword |
| 主库地址 | 1 | durable_keyword |
| 主体缺失规则 | 1 | durable_keyword |
| 主图 | 1 | no_event_keyword |
| 主图03文案 | 1 | no_event_keyword |
| 主图03证书区 | 1 | no_event_keyword |
| 主图规格 | 1 | no_event_keyword |
| 主图合规标准 | 1 | no_event_keyword |
| 主图模板 | 1 | no_event_keyword |
| 主图生成脚本 | 1 | no_event_keyword |
| 主要约束 | 1 | no_event_keyword |
| 主要作用 | 1 | no_event_keyword |
| 注册方式 | 1 | durable_keyword |
| 注入方式 | 1 | durable_keyword |
| 注入逻辑 | 1 | no_event_keyword |
| 注水方式 | 1 | durable_keyword |
| 注意力重点 | 1 | no_event_keyword |
| 驻留专家数量 | 1 | no_event_keyword |
| 抓包驱动 | 1 | no_event_keyword |
| 抓取方式 | 1 | durable_keyword |
| 抓取失败处理 | 1 | no_event_keyword |
| 专家槽位命中率 | 1 | no_event_keyword |
| 专家存放方式 | 1 | durable_keyword |
| 专家档案文件 | 1 | durable_keyword |
| 专家画像 | 1 | no_event_keyword |
| 专家缓存参数 | 1 | no_event_keyword |
| 专家缓存指标 | 1 | no_event_keyword |
| 专家量化 | 1 | no_event_keyword |
| 专家平均位宽 | 1 | no_event_keyword |
| 专家权重内存副本 | 1 | no_event_keyword |
| 专家数量 | 1 | no_event_keyword |
| 专家驻留比例 | 1 | no_event_keyword |
| 专家驻留数量 | 1 | no_event_keyword |
| 转储代码 | 1 | no_event_keyword |
| 转换来源 | 1 | no_event_keyword |
| 转换器缺失 | 1 | no_event_keyword |
| 转换支持 | 1 | no_event_keyword |
| 装饰文字遗漏 | 1 | no_event_keyword |
| 装箱惯例 | 1 | no_event_keyword |
| 资格判据 | 1 | no_event_keyword |
| 资源互斥 | 1 | no_event_keyword |
| 字典支持 | 1 | no_event_keyword |
| 字符上限 | 1 | durable_keyword |
| 字色 | 1 | no_event_keyword |
| 自带草稿器 | 1 | no_event_keyword |
| 自带草稿器速度 | 1 | no_event_keyword |
| 自定义端点能力 | 1 | no_event_keyword |
| 自定义域名配置键 | 1 | durable_keyword |
| 自动抽取方式 | 1 | durable_keyword |
| 自动复用图片数量 | 1 | no_event_keyword |
| 自动化任务范围 | 1 | durable_keyword |
| 自动激活机制 | 1 | no_event_keyword |
| 自动探针定位纠偏 | 1 | no_event_keyword |
| 自动预填行为 | 1 | no_event_keyword |
| 自动执行授权 | 1 | no_event_keyword |
| 自动止损 | 1 | no_event_keyword |
| 自动追加参数 | 1 | no_event_keyword |
| 自然语言写法局限 | 1 | durable_keyword |
| 自由生图参考图上限 | 1 | durable_keyword |
| 自由生图行为 | 1 | no_event_keyword |
| 自愈机制 | 1 | no_event_keyword |
| 自指事实占比 | 1 | no_event_keyword |
| 总事实数 | 1 | no_event_keyword |
| 总体结构 | 1 | durable_keyword |
| 组策略限制 | 1 | durable_keyword |
| 组成 | 1 | no_event_keyword |
| 组件被删处理 | 1 | no_event_keyword |
| 组件履约要求 | 1 | no_event_keyword |
| 组装机制 | 1 | no_event_keyword |
| 最大上下文长度 | 1 | no_event_keyword |
| 最低发货量 | 1 | no_event_keyword |
| 最低显存 | 1 | no_event_keyword |
| 最优预填块 | 1 | no_event_keyword |
| 最终采用与交付 | 1 | no_event_keyword |
| 最终根因 | 1 | no_event_keyword |
| 最终路线 | 1 | no_event_keyword |
| 左侧结构 | 1 | durable_keyword |
| 作者报告精度 | 1 | no_event_keyword |
| 作者自曝局限 | 1 | no_event_keyword |
| adapt-async 参数 | 1 | no_event_keyword |
| agent 钩子计数 | 1 | no_event_keyword |
| AI策划参考图传递机制 | 1 | no_event_keyword |
| amz_plan兜底策略 | 1 | durable_keyword |
| amz_upscale工具与实时加载 | 1 | no_event_keyword |
| API 兼容机制 | 1 | durable_keyword |
| API key | 1 | no_event_keyword |
| App ID | 1 | no_event_keyword |
| batch_count | 1 | no_event_keyword |
| benchmark result | 1 | no_event_keyword |
| BF8 支持 | 1 | no_event_keyword |
| binlog 缺失文案 | 1 | no_event_keyword |
| Buy Box | 1 | no_event_keyword |
| C侧隔离试验条件性授权 | 1 | no_event_keyword |
| canal-admin 连接方式 | 1 | durable_keyword |
| CI 流程 | 1 | no_event_keyword |
| Cold decode speed | 1 | no_event_keyword |
| Cold end-to-end latency | 1 | no_event_keyword |
| Cold wall time | 1 | no_event_keyword |
| completion tokens | 1 | no_event_keyword |
| confluence.home | 1 | no_event_keyword |
| conversation-cache-slots | 1 | no_event_keyword |
| CORS 允许来源 | 1 | no_event_keyword |
| CORS要求 | 1 | no_event_keyword |
| CORS预检 | 1 | no_event_keyword |
| COS 目录结构 | 1 | durable_keyword |
| COS 桶 | 1 | no_event_keyword |
| CPU | 1 | no_event_keyword |
| CPU 指令集 | 1 | no_event_keyword |
| crontab 备份路径 | 1 | durable_keyword |
| CTR | 1 | no_event_keyword |
| CUDA 二进制架构 | 1 | no_event_keyword |
| current default model | 1 | no_event_keyword |
| current runtime memory | 1 | no_event_keyword |
| custom模式锁定字段 | 1 | no_event_keyword |
| CVR | 1 | no_event_keyword |
| decode 主导因素 | 1 | no_event_keyword |
| decode performance gain | 1 | no_event_keyword |
| deployment risk | 1 | no_event_keyword |
| dflash2 参数 | 1 | no_event_keyword |
| DFlash2 来源 | 1 | no_event_keyword |
| dflash2 性能 | 1 | no_event_keyword |
| DHCP 地址 | 1 | durable_keyword |
| disposition方法 | 1 | no_event_keyword |
| dist-tags | 1 | no_event_keyword |
| DNS | 1 | no_event_keyword |
| DNS 配置 | 1 | durable_keyword |
| dsh-fact-memory目录行数 | 1 | durable_keyword |
| DSN 形态 | 1 | no_event_keyword |
| EasyCache提速 | 1 | no_event_keyword |
| effort 档位 | 1 | no_event_keyword |
| Embedding依赖 | 1 | durable_keyword |
| empty-facts语义 | 1 | no_event_keyword |
| exe 字段 | 1 | no_event_keyword |
| expert-cache 参数 | 1 | no_event_keyword |
| expert-cache-per-layer | 1 | no_event_keyword |
| extractBudget | 1 | no_event_keyword |
| extractReasoningEffort | 1 | no_event_keyword |
| failure reason | 1 | no_event_keyword |
| failure stage | 1 | no_event_keyword |
| family 枚举值 | 1 | no_event_keyword |
| family 取值 | 1 | no_event_keyword |
| fileSize 取值 | 1 | no_event_keyword |
| FP16 image-generation performance gain | 1 | no_event_keyword |
| FP8 编码 | 1 | no_event_keyword |
| fragment cleanup method | 1 | no_event_keyword |
| free generation image limit | 1 | no_event_keyword |
| global事实数 | 1 | no_event_keyword |
| GPU 空闲超时 | 1 | no_event_keyword |
| GPU 控制面地址 | 1 | durable_keyword |
| GPU 型号 | 1 | no_event_keyword |
| gpu-unlock 采用决定 | 1 | no_event_keyword |
| health 模型名 | 1 | durable_keyword |
| Highlight Tile | 1 | no_event_keyword |
| Host 条件 | 1 | no_event_keyword |
| host模式锁定字段 | 1 | no_event_keyword |
| host字段特征 | 1 | no_event_keyword |
| HS 加收规则 | 1 | durable_keyword |
| HS 码数量 | 1 | no_event_keyword |
| HTTP端点数 | 1 | no_event_keyword |
| index.js校验值 | 1 | no_event_keyword |
| init 精修参数 | 1 | no_event_keyword |
| invalid 判定机制 | 1 | no_event_keyword |
| invalid 数据特征 | 1 | no_event_keyword |
| IOR 职责 | 1 | no_event_keyword |
| IP 解锁能力 | 1 | no_event_keyword |
| jar大小 | 1 | durable_keyword |
| JPEG备用 | 1 | no_event_keyword |
| JSON抽取输出速度 | 1 | no_event_keyword |
| JSON抽取速度 | 1 | no_event_keyword |
| JSON结构与数量 | 1 | durable_keyword |
| JSON输出速度 | 1 | no_event_keyword |
| JSON吞吐 | 1 | no_event_keyword |
| KLD | 1 | no_event_keyword |
| KV 单份占用 | 1 | no_event_keyword |
| KV 缓存方式 | 1 | durable_keyword |
| KV 开销 | 1 | no_event_keyword |
| kv 量化 | 1 | no_event_keyword |
| KV 默认精度 | 1 | durable_keyword |
| KV 头数 | 1 | no_event_keyword |
| KV格式 | 1 | durable_keyword |
| KV合法值 | 1 | no_event_keyword |
| language_drift标签 | 1 | no_event_keyword |
| latest 删除方式 | 1 | durable_keyword |
| launch parameters | 1 | no_event_keyword |
| license | 1 | no_event_keyword |
| list 分页上限 | 1 | durable_keyword |
| Listing标题 | 1 | no_event_keyword |
| llama.cpp performance gain | 1 | no_event_keyword |
| LLM端口配置 | 1 | durable_keyword |
| LoRA 挂载限制 | 1 | no_event_keyword |
| LoRA 依赖 | 1 | durable_keyword |
| LoRA生效路由 | 1 | no_event_keyword |
| MAIN 背景设置 | 1 | no_event_keyword |
| MAIN 策划要点 | 1 | no_event_keyword |
| marketplaceId 取值 | 1 | no_event_keyword |
| max 档位效果 | 1 | no_event_keyword |
| measured performance gain | 1 | no_event_keyword |
| memory shortfall | 1 | no_event_keyword |
| memory-limit-mib | 1 | no_event_keyword |
| mlock 实际锁定 | 1 | no_event_keyword |
| mmproj | 1 | no_event_keyword |
| model 枚举数量 | 1 | no_event_keyword |
| MTP 打包方式 | 1 | durable_keyword |
| MTP 启动失败行为 | 1 | no_event_keyword |
| MTP 引擎开关 | 1 | no_event_keyword |
| n-gram 表加载方式 | 1 | durable_keyword |
| n-gram 表内存占用 | 1 | no_event_keyword |
| n-gram表精度 | 1 | no_event_keyword |
| No-DF2 cold results | 1 | no_event_keyword |
| No-DF2 warm results | 1 | no_event_keyword |
| npm 包 | 1 | no_event_keyword |
| npm scope | 1 | no_event_keyword |
| npm token 名称 | 1 | durable_keyword |
| npm用户名 | 1 | no_event_keyword |
| offload 性能开销 | 1 | no_event_keyword |
| operating system support | 1 | no_event_keyword |
| P0写入边界 | 1 | no_event_keyword |
| P3 记录数量 | 1 | no_event_keyword |
| PCIe 实测带宽 | 1 | no_event_keyword |
| planId | 1 | no_event_keyword |
| PLE 表 | 1 | no_event_keyword |
| PLE 表精度 | 1 | no_event_keyword |
| PLE 表量化精度 | 1 | no_event_keyword |
| ple-io | 1 | no_event_keyword |
| ple-io 参数 | 1 | no_event_keyword |
| PLE表精度收益 | 1 | no_event_keyword |
| PLE读取方式 | 1 | durable_keyword |
| prefill 8192 效果 | 1 | no_event_keyword |
| prefill 配置 | 1 | durable_keyword |
| prefill 速度对比 | 1 | no_event_keyword |
| prefill 性能 | 1 | no_event_keyword |
| prefill 优化 | 1 | no_event_keyword |
| prefill 最优长度 | 1 | no_event_keyword |
| prefill长度 | 1 | no_event_keyword |
| Prefix Cache兼容 | 1 | durable_keyword |
| project type | 1 | no_event_keyword |
| prompt-cache规格 | 1 | no_event_keyword |
| prompt缓存优化配置与复测 | 1 | durable_keyword |
| PT01 策划要点 | 1 | no_event_keyword |
| PT02 策划要点 | 1 | no_event_keyword |
| PT03 策划要点 | 1 | no_event_keyword |
| PT04 策划要点 | 1 | no_event_keyword |
| PT05 策划要点 | 1 | no_event_keyword |
| PT06 策划要点 | 1 | no_event_keyword |
| Q8_0 表路径 | 1 | durable_keyword |
| Quality comparison | 1 | no_event_keyword |
| reasoning_effort 支持 | 1 | no_event_keyword |
| recommended output sizes | 1 | no_event_keyword |
| recommended reference count | 1 | no_event_keyword |
| recommended reference resolution | 1 | no_event_keyword |
| recovery strategy | 1 | no_event_keyword |
| reference count validation | 1 | no_event_keyword |
| reference image limit | 1 | no_event_keyword |
| refineFrom | 1 | no_event_keyword |
| refresh_token | 1 | no_event_keyword |
| Retest date | 1 | no_event_keyword |
| RTX 40-series support | 1 | no_event_keyword |
| running status | 1 | no_event_keyword |
| SageAttention提速 | 1 | no_event_keyword |
| selectedDefault | 1 | no_event_keyword |
| sellingPoints 参数类型 | 1 | no_event_keyword |
| served 参数限制 | 1 | no_event_keyword |
| session事实数 | 1 | no_event_keyword |
| skills 数量 | 1 | no_event_keyword |
| spec | 1 | no_event_keyword |
| spec 配置 | 1 | durable_keyword |
| spec数量 | 1 | no_event_keyword |
| speedup | 1 | no_event_keyword |
| spread 效果 | 1 | no_event_keyword |
| stage参数 | 1 | no_event_keyword |
| strata | 1 | no_event_keyword |
| strata 代码引用数 | 1 | no_event_keyword |
| swap 容量 | 1 | no_event_keyword |
| swappiness | 1 | no_event_keyword |
| T1任务 | 1 | no_event_keyword |
| T1验收要求 | 1 | no_event_keyword |
| T2任务 | 1 | no_event_keyword |
| T2验收要求 | 1 | no_event_keyword |
| T3任务 | 1 | no_event_keyword |
| T4任务 | 1 | no_event_keyword |
| T4验收要求 | 1 | no_event_keyword |
| Temperature | 1 | no_event_keyword |
| Test prompt | 1 | no_event_keyword |
| threads | 1 | no_event_keyword |
| token 节省 | 1 | no_event_keyword |
| token embedding 精度 | 1 | no_event_keyword |
| tools 配置 | 1 | durable_keyword |
| Top-1 | 1 | no_event_keyword |
| TUI监视器命令 | 1 | durable_keyword |
| UD 55G内存预算配置 | 1 | durable_keyword |
| UD 默认配置 | 1 | durable_keyword |
| UD启动脚本 | 1 | no_event_keyword |
| unlock mechanism | 1 | no_event_keyword |
| upload batch limit | 1 | no_event_keyword |
| url | 1 | no_event_keyword |
| v0.10.0-ada.1 改进 | 1 | no_event_keyword |
| v0.9.0-ada.2 改进 | 1 | no_event_keyword |
| VAE显存 | 1 | no_event_keyword |
| vision 兼容机制 | 1 | durable_keyword |
| vision 模式 | 1 | no_event_keyword |
| vision 配置 | 1 | durable_keyword |
| VRAM limit | 1 | no_event_keyword |
| VRAM usage | 1 | no_event_keyword |
| vram-reserve 配置 | 1 | durable_keyword |
| Warm decode speed | 1 | no_event_keyword |
| Warm end-to-end latency | 1 | no_event_keyword |
| Warm wall time | 1 | no_event_keyword |
| Web 端口 | 1 | durable_keyword |
| web静态文件位置 | 1 | durable_keyword |
| WeKnora 规则 | 1 | durable_keyword |
| XSS 防护 | 1 | no_event_keyword |

### 形状不合格（2）

| 谓词 | 事实数 | 判据 |
| --- | ---: | --- |
| 2FA Enable 被 Bitwarden 接管 | 1 | predicate_too_long |
| STRATA_PCIE_FAST_LINK A/B 结论 | 1 | predicate_too_long |

## 超级主体假拆分

| 主体 | 事实 | 谓词 | 模块 | one-off | 复用收益 | 建议 |
| --- | ---: | ---: | --- | ---: | ---: | --- |
| dsh-fact-memory | 484 | 428 | other(365)、extract(21)、model(20)、release(19)、storage(16)、test(14)、directory(8)、search(6)、graph(5)、conflict(4)、inject(4)、dream(3)、schema(3)、vector(3)、import(1)、panel(1) | 96% | 1.9% | 不建议拆 |
| strata | 362 | 334 | other(316)、model(21)、test(10)、release(6)、storage(4)、directory(2)、conflict(1)、graph(1)、inject(1)、panel(1)、schema(1)、search(1) | 95% | 0.8% | 不建议拆 |
| dsh-amazon-image-studio | 181 | 169 | other(159)、test(8)、image(4)、panel(4)、graph(3)、release(3)、import(1)、storage(1) | 96% | 1.1% | 不建议拆 |
| Basalt-Ada | 157 | 154 | other(128)、model(10)、test(10)、extract(3)、storage(3)、directory(2)、release(2) | 98% | 0.6% | 不建议拆 |
| Confluence 6.8.5 COS 附件插件 | 129 | 114 | other(117)、release(4)、storage(3)、directory(2)、test(2)、graph(1)、schema(1) | 95% | 0.8% | 不建议拆 |
| sd-server | 117 | 111 | other(106)、storage(4)、test(4)、graph(1)、model(1)、release(1) | 95% | 0% | 不建议拆 |
| A+L01 | 77 | 61 | other(76)、test(1) | 87% | 0% | 不建议拆 |
| PT05 | 75 | 69 | other(74)、image(1) | 96% | 0% | 不建议拆 |
| dsh-login-gateway-desktop | 68 | 36 | other(55)、release(9)、test(3)、inject(1) | 75% | 0% | 不建议拆 |
| A+L04 | 65 | 58 | other(64)、test(1) | 91% | 0% | 不建议拆 |
| 插件 | 60 | 55 | other(51)、extract(3)、release(3)、test(2)、directory(1) | 95% | 0% | 不建议拆 |
| UD-Q4_K_XL | 60 | 58 | other(50)、model(5)、test(3)、release(1)、search(1) | 97% | 0% | 不建议拆 |
| GSQ | 58 | 58 | other(50)、model(3)、test(3)、directory(1)、release(1)、storage(1) | 100% | 1.7% | 不建议拆 |
| A+L03 | 55 | 46 | other(53)、release(2) | 87% | 0% | 不建议拆 |
| Qwen | 52 | 48 | other(46)、model(2)、extract(1)、release(1)、test(1)、vector(1) | 94% | 0% | 不建议拆 |

## 常驻目录

- 可见主体：29 / 748
- 目录字符数：1569
- Footer：… 另有 719 个主体未列出（优先：GSQ、DFlash2、A+L01、plan-mxpwfcvy-cxm4、amazon-ads），用 memory_search 检索。

