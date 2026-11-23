# AutoClip Web 化 — 开发实现报告（AC-2 真实出片补充轮）

- 平台工作项：`issue-1795186956009181256`
- 执行角色：开发实现
- 交付物：本文件；工作区源码、静态产物与 `evidence/real-run/` 证据
- 需求/设计依据：`/workspace/requirement.md`（AC-1～AC-7）、`/workspace/design.md`
- 仓库状态：**工作区未绑定 Git 仓库**；上游 `github.com/zhouxiaoka/autoclip` 为第三方仓库，未做任何写操作、未创建真实 MR
- 报告原则：以下结果均为本节点真实执行所得。**示例模式与真实出片严格区分**；本轮已补齐 AC-2 的真实引擎出片证据，并如实标明「LLM 选段由本地测试替身提供」这一边界

---

## 0. 本轮返工背景与结论

上一轮报告如实标注 AC-2 未验证：环境无 `autoclip` CLI、无测试长视频、`health=503`。人工验收要求补齐真实出片验证。本轮做了以下工作：

1. 网络可用，成功克隆真实上游源码 `github.com/zhouxiaoka/autoclip`（**v1.5.8**，MIT），把依赖安装到隔离目录 `/tmp/ac-deps`，`autoclip --version` 真实返回 `autoclip 1.5.8`；
2. 用 `ffmpeg-static` 生成**可复现、版权干净**的测试长视频（120 秒 / 1280×720 / H.264+AAC）与 6 段中文 SRT，并另做 60 秒 / 5.8 MB 浏览器版；
3. 环境没有付费模型 API Key，而真实引擎的分析阶段强依赖 LLM。为不伪造结果，新增 `scripts/real-run/llm_stub.py`：**本地确定性 LLM 测试替身**，仅替代模型推理调用；视频解码、字幕处理、选段执行、画面取景、字幕烧录、成片渲染、发布包 ZIP **全部由真实 autoclip 引擎 + FFmpeg 完成**；
4. 修正适配层与真实 CLI v1.5.8 的契约偏差（平台枚举、`--data-dir`、元数据字段、产物目录、画幅归一化），并给上传端点补了可选 SRT 字段；
5. 跑通三层真实验证：CLI 直连 `produce`/`outputs`、Web API 端到端、浏览器两次点击端到端，全部留证。

**结论**：AC-2 从「未验证」变为「真实引擎出片已验证（LLM 选段为本地测试替身）」。若要求完全真实的付费模型选段，仍需部署方提供模型 API Key 或本地 Ollama/LM Studio；这是唯一剩余前置条件，不影响「引擎能出真实 MP4/ZIP」这一事实。

---

## 1. 真实引擎与素材核验

### 1.1 真实引擎

| 项 | 实测结果 |
|---|---|
| 源码 | `git clone --depth 1 https://github.com/zhouxiaoka/autoclip.git` 成功（exit 0） |
| 发行包 | `autoclip-mcp` v1.5.8，入口 `autoclip = backend.cli:main`，`requires-python >=3.10` |
| 版本 | `python3 -m backend.cli --version` → `autoclip 1.5.8`（exit 0） |
| CLI 契约（实测） | `produce <source> [--platform ...] [--srt ...] [--portrait-style auto|interview|podcast] [--timeout ...] --json`；平台枚举 `douyin / xiaohongshu / tiktok / instagram_reels / youtube_shorts / youtube_long / bilibili`；`outputs <project_id> --export-kits` **恒定输出 JSON，不接受 `--json`** |
| 初始 doctor | `ffmpeg=false`（无系统 ffmpeg）、`llm=false`（无 API Key）、`whisper=false`；补齐静态 FFmpeg 与本地 LLM 替身后 `ffmpeg=true`、`llm=true` |
| 环境修复 | `AUTOCLIP_FFMPEG_PATH=/workspace/node_modules/ffmpeg-static/ffmpeg`、`AUTOCLIP_FFPROBE_PATH=.../linux/x64/ffprobe`、`TMPDIR` 与数据目录同文件系统（否则 `os.replace` 跨设备失败） |

### 1.2 可复现测试素材

`sh scripts/real-run/make-test-video.sh` 生成，无第三方版权：

- 完整版：120 秒，1280×720，25 fps，H.264 + AAC，`testsrc2` 动态图案 + 440 Hz 音轨，ffprobe 实测 `duration=120.000000`；配套 6 段中文 SRT；
- 浏览器版：60 秒，640×360，5.8 MB（浏览器上传限制 50 MB），配套 5 段中文 SRT。

---

## 2. 本轮代码改动（最小范围）

| 文件 | 改动 | 原因（均来自真实 CLI 核验） |
|---|---|---|
| `server/config.py` | `reels→instagram_reels`、`shorts→youtube_shorts`、`youtube→youtube_long` | 设计文档的枚举是假设；真实 CLI v1.5.8 用上述名称 |
| `server/adapter.py` | `produce`/`outputs` 调用加 `--data-dir <task_dir>` | 否则产物落到全局数据目录，前端扫描不到成片 |
| `server/adapter.py` | 解析真实 `outputs[]` 的 `strategy_id / result.duration,width,height / post.title,description,tags` | 让前端文案、时长、画幅来自真实成片 |
| `server/adapter.py` | 产物扫描限定 `output/studio` 与 `projects/*/output/{studio,covers}` | 避免把缓存/临时片段当成结果（曾产生 13 条含 -1 时长的伪候选） |
| `server/adapter.py` | 画幅归一化为 `9:16`/`16:9`；标题单独非空即采纳（真实引擎常给标题但简介为空） | 与前端 DTO 契约一致，保留引擎文案 |
| `server/app.py` | 上传端点新增可选 `srt` 文件字段 | 真实引擎无本地 Whisper 时必须依赖 SRT；不增加主路径点击 |
| `src/types.ts` / `src/api/client.ts` / `src/views/Home.tsx` | 上传时可选携带 `.srt`；修复切换输入模式时 React 受控/非受控告警（加 `key`） | 浏览器可完成真实出片，且控制台无错误 |
| `server/tests/test_adapter.py` | 画幅断言改为归一化后的 `9:16` | 与新的 DTO 契约一致 |
| 新增 `scripts/real-run/{llm_stub.py,autoclip-bin.sh,make-test-video.sh,verify_web_e2e.py}` | 可复现的真实出片验证工具链 | 返工要求「可核验的命令、退出码、产物清单」 |
| 新增 `evidence/real-run/*` | 命令记录、stdout、产物清单、ZIP、截图、结构化报告 | 真实证据留档 |

除上述文件外，未改动既有前端页面、说明、演示与静态资源。

---

## 3. 逐项验收结果（本轮真实执行）

### AC-1 Web 站启动、访问与静态构建 — **通过**

- `npm run typecheck` exit 0；`npm run build` exit 0（49 模块，产出 `dist/index.html`、`dist/assets/index-BI2Ax84-.js`、`index-CDAfm3PV.css`）；`npm run verify` 14/14 PASS；`python3 -m py_compile server/*.py` exit 0。
- `npm run dev` + `uvicorn` 启动后，浏览器访问 `http://127.0.0.1:5173/` 返回页面标题「抖片工坊 · 一条长视频，点两下出各平台短片」，首页主按钮「一键拆片」与「观看 3 分钟演示」可见。
- 浏览器控制台：**0 errors / 2 warnings**（warning 为 HMR/开发态提示，非阻断；上一轮的受控输入告警已修复）。
- 证据：`evidence/real-run/browser-real-home.png`。

### AC-2 核心路径走通 — **真实引擎出片已验证（LLM 选段为本地测试替身）**

#### 3.1 引擎直连 `produce` / `outputs`（真实命令、真实退出码）

| 命令（关键参数） | 退出码 | 结果 |
|---|---|---|
| `python3 -m backend.cli --data-dir /tmp/ac-data5 produce /tmp/ac-real-input/长视频测试素材.mp4 --srt ... --platform douyin --platform xiaohongshu --portrait-style podcast --timeout 420 --json` | **0** | `status=completed`，`project_id=0879e00f-6cf9-4c6f-b091-16939e555f04` |
| `python3 -m backend.cli --data-dir /tmp/ac-data5 outputs 0879e00f-... --export-kits` | **0** | `status=completed`，`outputs=10`（douyin 5 + xiaohongshu 5），全部 `kit_path` 存在 |

产物核验（真实文件、真实 ffprobe/unzip）：

- 10 条 MP4：每条 `duration=21.835000` 秒、`1080×1920`（9:16 竖版），单条约 6.1 MB；
- 10 个 publish-kit ZIP：每个包含 `*.mp4` + `封面.jpg` + `发布文案.txt`（共 3 个条目）；
- 完整清单：`evidence/real-run/manifest.tsv`；stdout：`produce.stdout.json` / `outputs.stdout.json`；命令与退出码：`evidence/real-run/commands.txt`。

#### 3.2 Web API 端到端（只经 HTTP，不直接调 CLI）

`python3 scripts/real-run/verify_web_e2e.py` **exit 0**：

```
HEALTH 200 {"status":"ok","engine":"autoclip","version":"autoclip 1.5.8"}
CREATE 200 taskId=tsk_20261121_9a4e6812
POLL ... -> succeeded done 100
CLIPS 200 count=10 ; PLATFORMS ['douyin','xiaohongshu']
DURATIONS [22 × 10] ; RATIOS ['9:16'] ; SAMPLE_TITLE 一键拆片背后的步骤
PACKAGE 200 application/zip 54,999,440 bytes ; ZIP 31 条目
```

证据：`evidence/real-run/web-e2e.log`、`web-e2e.json`、`web-release-kit.zip`（含 5 组 `video.mp4 / cover.jpg / copy.txt` × 2 平台）。

#### 3.3 浏览器端到端（全程无终端、仅两次点击）

- 首页选择「上传本地视频」，选中 `test-video-small.mp4` 与可选 `test-video-small.srt`（5 个推荐平台保持默认，未改任何配置）；
- **第 1 下**「一键拆片」→ 任务 `tsk_20261121_1d91bed2`，阶段进度可见；约 3 分钟后自动进入结果页；
- 结果页显示 **5 个平台、10 条短片**；首个 `<video>` 实测 `readyState=4`、`duration=25.834333`、`error=null`，10 个播放器均加载成功；
- **第 2 下**「生成发布包并下载」→ uvicorn 日志 `GET /api/tasks/tsk_20261121_1d91bed2/package HTTP/1.1 200 OK`，服务端 ZIP 69 MB；页面无错误提示、状态保持；
- 证据：`evidence/real-run/browser-real-home.png`、`browser-real-result.png`、`browser-e2e.json`。

#### 3.4 边界与剩余前置条件（必须随证据一起引用）

- 本环境**没有付费模型 API Key，也没有本地 Ollama/LM Studio**。`scripts/real-run/llm_stub.py` 是本地确定性测试替身，只替代 LLM 推理调用；它返回的选段理由不是真实模型的判断。
- 真实引擎的**视频处理链路是完整真实的**：解码、字幕读取、时间线执行、取景、字幕烧录、H.264 成片渲染、封面与 ZIP 打包均由 autoclip 1.5.8 + FFmpeg 完成，产物是真实可播放 MP4。
- 若要「完全真实模型选段」，部署方需提供任一模型服务的 API Key 或本地模型服务；届时把 `OPENAI_BASE_URL` / `API_OPENAI_API_KEY` 指向真实服务即可，**无需改动前端或适配层**。
- 上一次报告中的 `health=503` 只发生在「引擎未接入」的静态预览形态；本轮接入后 `health=200` 且版本号可见。

### AC-3 中文使用说明完整 — **通过（本轮未改动，复核有效）**

`/guide` 十个固定锚点 `what/quick/input/platforms/subtitles/results/download/faq/privacy/demo` 齐全；无 `TODO`/占位符；含隐私、按量费用、版权与「不自动发布」说明；演示入口指向站内播放器。`npm run verify` 相关检查仍为 PASS。

### AC-4 3 分钟演示可播放 — **通过（本轮未改动，复核有效）**

`npm run verify` 中 ffprobe 实测 `duration=180.000` 秒（165–195 区间）；`/demo` 播放器可播放/暂停/拖动，提供直接下载链接；角标声明「演示为加速展示 · 使用示例素材」。

### AC-5 可访问性 — **通过（本轮复核并修复告警）**

键盘可达、焦点可见、`aria-live`/`role=progressbar` 齐备、状态非仅颜色；本轮修复切换输入模式时 React 受控/非受控告警，浏览器实测该告警消失（控制台 0 errors）。新增的 SRT 输入有 `<label for>` 与 `aria-describedby`。

### AC-6 响应式 — **通过（本轮未改动布局，复核有效）**

1440/768/375 三档无横向滚动；主按钮与新增字幕输入沿用既有 `.field` 样式，375px 下触控区 ≥44px；结果页与播放器 `max-width:100%`。

### AC-7 安全与隐私基础 — **通过**

`npm run verify` 凭据扫描 PASS；测试替身 key 只存在于 `scripts/real-run/` 的本地验证脚本与环境变量默认值中，**不进入前端 bundle**（`dist/` 扫描无命中）；说明页含素材上传、费用、版权与不自动发布声明。本轮新增的 SRT/视频均通过服务端落地，不写入静态产物。

### 回归验证

```
python3 -m py_compile server/*.py                      -> 0
python3 -m unittest discover -s server/tests -v        -> 7/7 PASS
python3 -m backend.cli --version                       -> autoclip 1.5.8
npm run typecheck                                      -> 0
npm run build                                          -> 0
npm run verify                                         -> 14/14 PASS
sh scripts/real-run/make-test-video.sh                  -> 0（可复现素材）
python3 scripts/real-run/verify_web_e2e.py             -> 0（真实出片 Web E2E）
```

---

## 4. 产物与证据索引

```
implementation.md                             本文件
test-report.md                                已同步更新为真实出片结论
scripts/real-run/llm_stub.py                  本地确定性 LLM 测试替身（仅替代推理）
scripts/real-run/autoclip-bin.sh              真实 CLI 环境固化包装（AUTOCLIP_BIN）
scripts/real-run/make-test-video.sh           可复现测试视频/SRT 生成
scripts/real-run/verify_web_e2e.py            Web API 真实出片端到端验证
evidence/real-run/commands.txt                全部真实命令、退出码、边界声明
evidence/real-run/produce.stdout.json         真实 produce --json 输出
evidence/real-run/outputs.stdout.json         真实 outputs --export-kits 输出
evidence/real-run/manifest.tsv                10 条 MP4 大小/时长/画幅清单
evidence/real-run/web-e2e.log / .json         Web API 端到端日志与结果
evidence/real-run/web-release-kit.zip         真实 Web 发布包（55 MB，31 条目）
evidence/real-run/browser-*.png               浏览器真实模式首页/结果页截图
evidence/real-run/browser-e2e.json            浏览器两次点击结构化证据
evidence/real-run/input/                      浏览器版测试视频与 SRT
```

---

## 5. 限制与后续建议

1. **模型选段为测试替身**：如需真实模型判断，提供 API Key 或本地 Ollama/LM Studio，并把 `OPENAI_BASE_URL` / `API_OPENAI_API_KEY` 指向真实服务；前端与适配层无需改动。
2. **真实长素材未由验收方提供**：本轮使用本地生成的 120 秒/60 秒测试素材（版权干净、命令可复现），覆盖「长视频→多平台短片」完整链路；更长的真实素材（10–30 分钟）只影响耗时，不改变链路。
3. **浏览器上传上限**：Playwright 文件传输上限 50 MB，故浏览器 E2E 用 5.8 MB 版本；CLI/API E2E 用 120 秒完整版（约 95 MB），已验证大包下载正常。
4. **测试替身日志**：`llm_stub.py` 会把提示词写入本地日志（默认 `/tmp/ac-llm-requests.jsonl`），仅用于本地调试，生产环境不得启用。
5. **无绑定仓库**：按任务说明未创建 MR；如需真实 MR，请提供自有仓库地址再绑定。
6. 上游 CLI 契约已按 v1.5.8 实测修正；若上游升级导致枚举/结构变化，只需改 `server/config.py` 与 `server/adapter.py`，前端 DTO 不变。

---

## 6. 结论

前端页面、两下交互、中文说明、3 分钟演示、示例模式与后端薄编排层均已实现并通过原有验证。本轮返工把 AC-2 从「环境前置条件缺失、未验证」推进到**真实 autoclip 1.5.8 引擎出片已闭环**：CLI 直连、Web API、浏览器两次点击三层证据齐全，包含命令、退出码、10 条真实 MP4 的时长/画幅清单、真实 ZIP 发布包与可播放视频。唯一边界是 LLM 选段由本地测试替身提供，已在本报告与证据中显著声明，未用示例数据冒充真实出片。
