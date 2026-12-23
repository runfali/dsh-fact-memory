# 状态槽位单值化报告（已执行）

- 生成时间：2026-12-23T09:37:55.487Z
- 数据库：C:\Users\Doctor\.dsh\fact-memory\memory.db
- 活跃事实：5254，其中状态谓词活跃事实：1243
- 多值状态槽位：153，将转为 superseded 的旧行：354
- 说明：Only the state predicate family is touched; durable configuration facts are never modified. Old snapshots stay as superseded rows with valid_to/superseded_by.
- 执行前备份：C:\Users\Doctor\.dsh\fact-memory\backups\memory.state-cleanup.2026-12-23T093753986Z.sqlite3
- 实际标记 superseded 行数：354

## 涉及谓词

| 谓词 | 待归档行数 |
|---|---:|
| 测试结果 | 62 |
| 验证结果 | 51 |
| 运行状态 | 41 |
| 版本号 | 32 |
| 部署状态 | 27 |
| 采用状态 | 26 |
| 提交状态 | 24 |
| 审计结果 | 21 |
| 显存占用 | 19 |
| 校验结果 | 12 |
| 全链路耗时 | 10 |
| 预计出图耗时 | 5 |
| 生成状态 | 4 |
| 主机状态 | 3 |
| 摆放状态 | 2 |
| 直连状态 | 2 |
| 连接状态 | 1 |
| 整体解码速度 | 1 |
| 建设状态 | 1 |
| 真机验证结果 | 1 |
| 长上下文测试结果 | 1 |
| 构建状态 | 1 |
| 跟踪状态 | 1 |
| 解码速度 | 1 |
| 回滚状态 | 1 |
| 引擎版本 | 1 |
| 下载状态 | 1 |
| 下载速度 | 1 |
| 冷预填充速度 | 1 |

## 明细（前 80 个槽位）

| 主体 | 谓词 | 保留值 | 证据 | 归档行 | 归档值（前 3 个） |
|---|---|---|---|---:|---|
| Confluence 6.8.5 COS 附件插件 | 测试结果 | bundle259 状态 32 为 ACTIVE；cos-config 返回 403、cos-upload 返回 200，不存在路径返回 404 | confirmed_user | 12 | KeyLayoutTest、ConfigTest、AdminPageTest、COS mock 自测均通过；AdminPageTest、ConfigTest、KeyLayoutTest、CosSelfTest、run-claim-test.sh 全部通过；新包被正经工厂认领并生成 Spring 容器，线上旧包被复现为无容器插件 |
| dsh-fact-memory | 版本号 | Schema v17 新增 `facts.approval` | assistant_asserted | 12 | 0.11.5；0.12.0；0.12.1 |
| dsh-fact-memory | 审计结果 | P0 零；P1 2 条；P2 4 条；P3 2 条 | assistant_asserted | 10 | P0 无；P2 三处已修；P3 四处中修复三处，保留两个预存在问题；发现并修复 3 个真实问题；不是膨胀，而是齐全但冷热不均，六层没有一层是死代码 |
| dsh-fact-memory | 测试结果 | npm test 521 pass / 0 fail | assistant_asserted | 10 | apply 与 sinks 测试 57 pass / 0 fail；全量测试 399 pass / 0 fail；399 pass；llm.test.js 14 项通过，全部测试 401 项通过。 |
| Basalt-Ada | 运行状态 | loaded=true、service=basalt、max_context=262144、images=true | assistant_asserted | 9 | 监听 0.0.0.0:8080，由 basalt-ada.service 管理并已设为开机自启；测试期间服务全程保持正常。；basalt-ada.service 已启用并处于运行状态，/health 返回 loaded=true，观测入口为 http://10.220.0.21:8080/。 |
| dsh-fact-memory | 验证结果 | low 档 reasoning_tokens 35、completion_tokens 70，成功 | assistant_asserted | 9 | 切到自定义端点后extractFallbackModelRef字段变灰，切回宿主模式后恢复；临时恢复截断时新用例立即失败，恢复后通过；node --check 全部通过 |
| Basalt-Ada | 测试结果 | 上游单测 190 通过、4 个可选跳过 | assistant_asserted | 8 | 长文多跳5题中，关闭思考时答对4/5，开启思考时答对5/5；重复Fox长文本几乎全被小型行缓存兜住，不能公平比较ple-io direct与ram，真实多样化长文A/B尚未完成。；长文冷预读取中位耗时由9540.9毫秒降至9100.4毫秒，吞吐由3372提升至4114 tok/s，增幅22.0%。 |
| dsh-amazon-image-studio | 测试结果 | generation-safety 19、主测试 141、自检 17、API 141、panel-check 149 全部通过，client-smoke 正常 | assistant_asserted | 8 | test/lib.test.mjs 129 用例全绿，scripts/panel-check.mjs 112/112，selftest、client-smoke 和 .NET ZipFile.OpenRead 真机交叉验证通过；npm test 129 个用例全部通过；unit 130、api 126/126、panel-check 114/114 |
| Basalt-Ada | 部署状态 | 10:31 重启 | user_stated | 7 | 只适合先在隔离目录做试点，暂不适合直接替换现役引擎；已完成；部署完成，已切换到 Basalt-Ada + Qwen4-35B-A3B NVFP4 |
| Basalt-Ada | 验证结果 | 发送一次 OK 对话请求，HTTP 200，返回 OK | assistant_asserted | 6 | 服务默认配置稳定且功能正常。；最终组合17/17个请求返回HTTP 200，引擎及服务错误日志为空，dmesg无NVIDIA或OOM记录；纯红图请求返回HTTP 200并回复“红色”；无密钥访问/v1/models返回401、带密钥返回200，/health返回200且；4条16GB DDR4-2133已插满四通道且处于单NUMA节点，不是内存通道漏插问题。 |
| dsh-fact-memory | 提交状态 | 6e7f396 feat(evidence): separate provenance from proposal approval (P0-3)，仅本地未 push | assistant_asserted | 6 | 改动尚未提交，留在工作区；推送完成，git rev-parse HEAD origin/main 两端都是 d139b88，工作区干净；仓库同步提交 c246444，并已推送。 |
| dsh-login-gateway-desktop | 验证结果 | 执行 npm view '@runfa.li/dsh-login-gateway-desktop' dist-tags 复核，输出里只剩 latest | assistant_asserted | 6 | 其余宿主契约复核无漂移，包括端口发现、cookie 名、303 交换、浏览器端 isLoopback 和 configForms；测试断言中文按钮为“改密、退出”，英文按钮为“Password、Sign out”，提示包含“已下线其他会话 2 个”；变异反证可复现 ReferenceError，恢复代码后测试重新通过 |
| strata | 显存占用 | 约 15,324 MiB used / 677 MiB free | assistant_asserted | 6 | 15458 / 16380 MiB；引擎进程VRAM 15340/16380 MiB；已用 15230 MiB，总量 16380 MiB，剩余 771 MiB |
| strata | 运行状态 | 已停用并禁用自启，状态为 inactive、disabled | assistant_asserted | 6 | 下载及安装过程不中断，下载完成后启动服务并进行探活验证；/health ok 且 loaded，/ 与 /api-monitor 均 200，正常；health images:false |
| Confluence 6.8.5 COS 附件插件 | 运行状态 | 已修好并验收 | assistant_asserted | 5 | 文件内容仅在浏览器和 COS 之间流动一次，Confluence 不传输文件内容；连接失败，java.security.cert.CertificateException: No subject alternative DNS name matching aw-wiki.wenwo.com found.；弹窗所有按钮无响应 |
| dsh-amazon-image-studio | 审计结果 | 没有 P0 / P1，修了两处 P2 | confirmed_user | 5 | P0/P1 零，P2 三条（已修）；P0 零，P1 三条全修，P2 全修，P3 记档。；档案核对通过，仅修改 PT03–06 的策划说明、提示词、系列指引和更新时间 |
| dsh-login-gateway-desktop | 提交状态 | 本地 HEAD == origin/master（README 双语化 cd7fdc1），工作树干净 | assistant_asserted | 5 | 提交为 6e69a7c，尚未 push；修改已提交为 88aea78；本地已打 v0.3.0-rc.1 标签，但尚未 push；提交为 `fc10ae4`，标签 `v0.3.0-rc.1` 已指向该提交 |
| dsh-login-gateway-desktop | 验证结果 | 预期 npm dist-tags 中 latest 为 0.1.0 | assistant_asserted | 5 | 宿主真闸验证通过：0.3.0-rc.1、0.3.0、0.2.2-rc.1 通过，0.4.0 与 0.1.5 被拒绝；变异反证通过，区间改回旧值后两条守护变红，恢复后全绿；代码图谱已增量同步，resolveDshAuth 已由新用例覆盖 |
| sd-server | 全链路耗时 | 三参考图压力场景整图耗时降至约 1/2.4，采样约加速 3.12 倍，恢复到接近正常原 prompt 的速度。 | assistant_asserted | 5 | 44 秒；39 秒/张；sd → llm 切换 4.2 秒，冷缓存约 10 秒 |
| Basalt-Ada | 显存占用 | 约 15.3G / 16.4G | assistant_asserted | 4 | 约 15454 / 16380 MiB；已用15344/16380 MiB，仅余657 MiB；15,344/16,380 MiB |
| dsh-amazon-image-studio | 提交状态 | 本轮未提交、未推送 | assistant_asserted | 4 | 未执行提交、推送或宿主重启。；不提交、推送或重启宿主；改动保留在本地，未提交、推送或重启宿主 |
| dsh-login-gateway-desktop | 测试结果 | 全量 node --test 共 185 项，185 项通过、0 项失败，退出码为 0 | confirmed_user | 4 | 校验器改为返回消息 key 后，同步了两处断言并补充新测试文件；node --test 共 182 项测试全部通过，失败 0 项、跳过 0 项，耗时 4295 毫秒；新增 test/injected-bar.test.js，真实执行注入脚本并驱动改密对话框 |
| dsh-skill-curator | 验证结果 | 安装后没有嵌套 node_modules | confirmed_user | 4 | 222例测试全绿，反向对照断言修复后通过；真闸函数 `evaluatePluginCompatibility` 返回 `undefined` 表示通过；已完成LLM适配器方法和agent事件面核对，未发现静默断点 |
| PT05 | 生成状态 | 已生成 1024 无字底图、2048×2048 超分 2K 带字成品及 JPEG 备用文件。 | confirmed_user | 4 | 已重新生成；无字版已经生成好了；2K 成品已经生成 |
| strata | 部署状态 | 已停止并 disable，原配置保留，可随时回滚 | assistant_asserted | 4 | 未执行，只完成只读调研，试点形态等确认；已按 Balanced + PLE-Q4 方案安装到 10.220.0.21，正在下载模型；已上线 --prompt-cache-spread，服务已恢复并验收通过 |
| UD-Q4_K_XL | 采用状态 | 不建议用这套替换现役 Qwen | assistant_asserted | 4 | 性能优先采用自定义打包路线，vision 作为可选附加项单独 A/B；维持采用；当前不建议升级词表精度 |
| 插件 | 测试结果 | 479 测试全绿、0 跳过 | assistant_asserted | 3 | 召回 11/12（91.7%），精确 11/13（84.6%）；修补后的全量测试已通过一次，真实插件入口也能正常加载；原有 430 个测试现场重跑仍然全绿 |
| Basalt-Ada | 采用状态 | NVFP4 现役（已恢复） | assistant_asserted | 3 | 已切换为吞吐优先组合：ple-io=ram、drafter=mtp（默认spec=8）、conversation-cache-mib=3072。；NVFP4（实测后恢复原配置）；生产服务已切到 MXFP8 并重启生效 |
| dsh-fact-memory | 运行状态 | 13:32:14Z 抽取记录运行状态为 ok，6 条候选写入 5 条 | assistant_asserted | 3 | 可用；仍差重启生效；插件本体走 package.json 的 dsh.profile.bundles 列表，所以服务端照常运行，并提示“记忆已就绪”。 |
| dsh-fact-memory | 部署状态 | 已同步到 C:\Users\Doctor\.dsh\profiles\desktop\node_modules\@runfa.li\dsh-fact-memory | assistant_asserted | 3 | 相关改动范围仅限 docs，不涉及代码；client.js 和 index.js 已部署到安装副本，版本对齐 0.13.4；latest 已发布为 0.13.7，推送后约 2 分钟由 publish.yml 自动发布 |
| dsh-login-gateway-desktop | 审计结果 | P0 为 0，无凭据泄漏、无认证绕过、无越权 | confirmed_user | 3 | P1 为 2，注入悬浮栏不挂载及 logoutButtonTag 缺闭合括号；P3 为 2，locale Cookie 未加 HttpOnly，且存在一处过时注释；P2 为 1，配置钉死语言时仍显示无效的语言切换按钮 |
| dsh-login-gateway-desktop | 部署状态 | 确认并推送 master 后，CI 将把 latest 从 0.3.0-rc.1 移到 0.1.0 | assistant_asserted | 3 | 运行中的桌面宿主仍加载旧代码，需重启桌面端后完成活体验收；尚未发布，当前不能安装；本机未登录 npm，也未 push；尚未推送 master，CI 也尚未真正发布 0.1.0 |
| dsh-prompt-injector | 验证结果 | 重启后首轮注入为单份，没有再成对重复 | confirmed_user | 3 | 图谱已同步，detect_changes 风险为 0.40；installAgentHooks 仍存在“经 caller 触达”的既有测试覆盖缺口，并非本次修改引入。；回归测试覆盖重入后仍为单份的场景；测试全部通过 |
| dsh-prompt-injector | 版本号 | tag v0.3.0-rc.1 仍指向 743c3e9，不包含本次修复。 | assistant_asserted | 3 | 0.2.2-rc.1；0.3.0-rc.1；npm 版本号与 GitHub tag 版本号分开 |
| llama-server | 运行状态 | 已启 | assistant_asserted | 3 | 已在 10.220.0.21 启动完成，正在监听 0.0.0.0:8090；已启动，27B 权重加载中；正在加载 27B（8090 就绪中） |
| plan-mxpwfcvy-cxm4 | 采用状态 | 成品均为无字、无logo、无水印底图，尚未加字、尚未超分，等待发哥选定方向和保留版本后再排字。 | confirmed_user | 3 | 已通过校验并存档，尚未生成任何图片；获得确认前不加字、不超分；五张均为插件新生成的无字底图，未排字且未超分 |
| qwen-image-2.1-turbo-Q5_K_M | 全链路耗时 | 66.2 s | assistant_asserted | 3 | 53–57 s；57 s；54.1 s |
| runfali/dsh-web-custom | 提交状态 | 修复提交为 814dc72，tag v0.3.0-rc.1 已跟移 | assistant_asserted | 3 | 未提交、未 push，HEAD 仍为 0adedbf；提交 d359552 与 tag v0.3.0-rc.1 已落本地；main 已推送至 7f2f2bc，本地与远端一致 |
| sd-server | 主机状态 | active、HTTP 状态码 200 | assistant_asserted | 3 | SSH 失联，用户态无响应；已恢复 active，重启后运行正常；active |
| sd-server | 运行状态 | 新进程 PID 为 2648752，启动时间为 09:41:43。 | assistant_asserted | 3 | 可启动，但运行真实出图任务时崩溃并触发服务重启；已停止；inactive |
| sd-server | 验证结果 | 2026-12-17 采样OOM根因修复验收：3参考图1600x992、同seed202612170010，6448字符4倍压力prompt下 F16 engine179.883s/sample158.93s 发生transformer_b | confirmed_user | 3 | 全程无 OOM、无重试降级、无 [E]/[W]；已验证到三张参考图、6448 字符压力 prompt；压力时 nvidia-smi 峰值为 15438–15488 MiB，日志全程干净。；已完成单参考图 1024×1024 回归，engine 耗时 30.17 秒、采样耗时 18.33 秒、GPU 峰值 9950 MiB，无报错且目视正常。 |
| strata | 版本号 | 0.2.33（build 0.1.83） | user_stated | 3 | Terminal v0.2.29；引擎 v0.1.77；0.2.31（build 0.1.80） |
| 翡翠吊坠 | 摆放状态 | 竖直立于前方 | assistant_asserted | 2 | 在正前方斜立；平放 |
| A+L01 | 采用状态 | 已重出并替换进候选 | assistant_asserted | 2 | 与 a+l02、a+l03、a+l04、a+l05 五张无字底图已获认可，完整保留在 selected-five-for-confirmation，未被覆盖；候选已批准 |
| A+L03 | 版本号 | 第四版 | assistant_asserted | 2 | gen-mxq9wlb3-9dkeks；第三版 |
| Basalt-Ada | 版本号 | v0.8.0-ada.2，基于上游 v0.8.0 重定基 | assistant_asserted | 2 | v0.8.0-ada.1；v0.8.0-ada.2 |
| Confluence 6.8.5 COS 附件插件 | 审计结果 | P0 为 0；P1 1 条、P2 3 条、P3 6 条，均已给出修复和验证 | assistant_asserted | 2 | P0 0 条，P1 3 条（全部已修），P2 2 条（已修），P3 8 条（4 修 4 接受）；问题出在腾讯云边缘节点的证书下发不一致，跟插件无关。 |
| Confluence 6.8.5 COS 附件插件 | 采用状态 | 生产环境热安装尚待确认，由用户选择上传方。 | assistant_asserted | 2 | 修复完成并打包，需重新上传 jar；尚未安装到生产实例，等待选择 UPM 上传重装或手动上传 |
| CosDownloadFilter | 直连状态 | 已生效（2026-12-06 17:15 验收）：小程序下载 COS-only 附件返回 302 + 预签名 URL，跟进 URL 得 200/126467 字节，md5 cebd3456cf1afb10bf0892be8bcc13fb；本 | assistant_asserted | 2 | 下载直连 COS 未生效，响应没有 Location，附件字节仍由 Confluence 回源；redirect() 某一步静默返回 false，异常被捕获后仅记录 DEBUG，而插件日志级别为 WARN |
| dsh-amazon-image-studio | 部署状态 | 本轮未重启 DSH | assistant_asserted | 2 | 必须重启dsh或重载插件，lib目录改动不会自动进入运行中的宿主；代码已写入当前安装所链接的插件目录，但完整启用仍需重新打开一次 DSH。 |
| dsh-login-gateway-desktop | 版本号 | next 为 0.3.0-rc.1 | assistant_asserted | 2 | npm 版本独立语义化（0.1.0 起），git tag 对齐所适配的 dsh 宿主版本（v0.3.0-rc.1），两条线不再逐字相等；latest 为 0.1.0 |
| dsh-login-gateway-desktop | 提交状态 | 本地提交为 ea7cd56，尚未推送 | assistant_asserted | 2 | 本地提交 a8ed6a8，未 push；打 tag 和 push 尚未执行 |
| dsh-skill-curator | 测试结果 | 222 个测试全部通过、0 跳过；entry 15 组、smoke 11 组、client-smoke 20 组及 preset 真实 restrict() 正反对照均通过 | assistant_asserted | 2 | 222例单测全部通过，SKIP为0；旧版夹具下222例测试全绿，但仅证明旧版自洽，不构成0.3.0适配证据 |
| gpu-gate | 运行状态 | holder=llm、llm_active=true、inflight=0 | assistant_asserted | 2 | active，holder=llm；inactive + disabled |
| GSQ | 部署状态 | 已在 8080 测试运行，备份与回滚就绪 | assistant_asserted | 2 | 暂不处理，半成品位于 /data/strata/archive/gguf-gsq/；官方后台下载中 |
| lab/app.js | 测试结果 | panel-check.mjs 补 5 条断言后 node scripts/panel-check.mjs → 163/163 通过 | assistant_asserted | 2 | 面板检查 149/149 通过；node scripts/panel-check.mjs 149/149 通过，页面无 JS 报错 |
| lab/app.js | 验证结果 | 修订号已拿到，no-ref-warn 不存在 | confirmed_user | 2 | 语法通过；node --check lab/app.js 结果 SYNTAX_OK |
| llama-server | 显存占用 | 15172 MiB | assistant_asserted | 2 | 4988 MiB；14,244 MiB / 16,380 MiB，剩余约 1.7GB |
| npm run verify | 测试结果 | 退出码0，含既有单测141项、新增回归45项、API 141/141、面板149/149 | assistant_asserted | 2 | 退出码 0：单元测试 141、API 130/130、面板 136/136；退出码为0；单元测试141项、API测试130项全部通过、面板测试136项全部通过 |
| plan-mxpwfcvy-cxm4 | 校验结果 | 成品与“成品”目录文件哈希一致，待加字底图与“原图”目录文件字节一致 | assistant_asserted | 2 | 五张图片哈希仍全部为HASH-OK；五张尺寸分别为970×300和970×600，均为RGB PNG；原始底图哈希未变，输出差异区域与五张商品主体零重叠，产品细节未被覆盖或改色 |
| Qwen | 显存占用 | 2K 直出 15.07G | assistant_asserted | 2 | 9.7G；15.1G |
| qwen-image-2.1-turbo-Q5_K_M | 显存占用 | 15424/16380 MiB (95%) | assistant_asserted | 2 | 15346 MiB；15424 / 16380 MiB |
| Qwen4-35B-A3B | 校验结果 | 模型配置和文件哈希均未改变 | assistant_asserted | 2 | SHA-256 校验与官方 release 一致；独立计算整个文件的 SHA-256 与 Hugging Face 匹配：75c5399d…36edf |
| Qwen4-35B-A3B | 运行状态 | active/running，重启计数 0 | assistant_asserted | 2 | loaded=true，下载期间照常可用；已加载 |
| RTX 4060 Ti | 显存占用 | 被现役 Qwen4 占用 | assistant_asserted | 2 | 15348 / 16380 MiB，占用率0%；GPU 基准峰值 16,201,613,312 字节（15.089 GiB） |
| runfali/dsh-web-custom | 测试结果 | 同步更新 client-smoke.mjs 与 entry.test.mjs 的断言，全量测试通过 | assistant_asserted | 2 | 全量测试已绿；8 个测试文件全绿：entry 14、host 11、search 18、cdp 21、tavily、anysearch、frames 13、client 16 |
| sd-server | 测试结果 | 原 prompt 使用 q8_0 时 engine 耗时 68.10 秒、采样耗时 47.99 秒，采样耗时仅比 F16 基线多 0.85 秒。 | assistant_asserted | 2 | node test/lib.test.mjs 共 127 用例通过；panel-check 为 110/110；selftest 和 client-smoke 通过；压力场景重跑使用 q8_0 时 engine 耗时 65.28 秒、采样耗时 50.66 秒，命中 conditioning cache，输出字节级相同。 |
| strata | 采用状态 | 已搁置 | user_stated | 2 | performance-first UD route；prefill 块设为 20480 的方案真实有效，已采纳并上线 |
| UD-Q4_K_XL | 测试结果 | 八题固定小样两臂均正确交付 6/8，回答相同 | assistant_asserted | 2 | SHORT 63.7/67.3 LONG 63.5/69.3 prefill(long) 2230/2616；冷35.98s/热14.01s recall20/20 items35/33 quote逐字100% fact_mentions23/21 |
| @deepseek-ai/dsh-feishu | 连接状态 | 未连接，config-init exit 3 | assistant_asserted | 1 | 未连接，需在插件页点「连接飞书」完成 |
| 官方 Unsloth MTP | 整体解码速度 | 默认 spec3 / P0.5 下较现役低 3.9% | assistant_asserted | 1 | 默认 spec3 / P0.5 下较现役低 2.2% |
| 广告位报告 | 建设状态 | 已建好（控制台三份） | assistant_asserted | 1 | 未建 |
| 捆绑主图 | 采用状态 | 采用bundle-main-depth-v2.png | assistant_asserted | 1 | 已采用 |
| 宿主 | 版本号 | 0.3.0-rc.2 | user_stated | 1 | 0.3.0-rc.1 |
| 亚马逊图片工作台 | 验证结果 | 5 张图已核验，主体是同款蓝绿色首饰盒，3 个挂钩、6 个卡槽和四宫格与文案相符 | assistant_asserted | 1 | 已通过校验并存档 |
| 以太网 | 运行状态 | 自动兜底看门狗正在运行 | assistant_asserted | 1 | 仍为已禁用 |
| 以太网 | 运行状态 | 已禁用，且无法启用 | user_stated | 1 | Disabled / Disconnected（netsh interface show interface） |
| 桌面端 | 运行状态 | 当前仍是旧状态，不会热加载 mcp__crg__* | assistant_asserted | 1 | 运行时 SDK 的 83 个工具中 `mcp__crg*` 命中 0 个，也没有 `code-review-graph.exe` 子进程 |
| A+L01 | 校验结果 | SHA-256 为 92b33b25…7167，selection.json 已重写并读回校验 | assistant_asserted | 1 | SHA-256 为 7b4db576…6edf，与交接文档一致 |
| A+L01 | 验证结果 | 留白成立，但背景光斑会影响标题字色对比，需要调整标题断行。 | assistant_asserted | 1 | 冷调第2版的蓝绿水青感更接近参考，顶面和侧壁均可见细密压纹，并保留陶土墙和黄铜托盘。 |
