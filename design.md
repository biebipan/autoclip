# AutoClip Web 化 — 最小实现方案设计

- 平台工作项：`issue-1795186956009181256`
- 执行角色：方案设计
- 交付物：本文件 `design.md`
- 需求依据：`/workspace/requirement.md`（AC-1 ～ AC-7）
- 背景依据：节点任务书 + 上游 `github.com/zhouxiaoka/autoclip` 公开 README（本节点通过 WebFetch 只读查阅）
- 仓库状态：**工作区未绑定 Git 仓库，无项目源码**；上游为第三方仓库，通常无写权限，不创建真实 MR。源码与报告保留在工作区。
- 本节点范围：**仅设计，不编码、不构建、不录制演示**。下述命令与验证步骤为后续实现/验收节点的执行计划，本节点未执行，也不声称任何验收已通过。

---

## 1. 设计目标与指导原则

| 原则 | 落地方式 |
|---|---|
| **不重造引擎** | 上游已具备拆条、字幕、取景、包装、CLI/MCP/Docker Web 能力。本方案只做「面向非程序员的两层薄壳」：极简前端 + 任务编排适配层。 |
| **点两下** | 主路径只有两个关键按钮：`一键拆片`（第 1 下）、`生成发布包并下载`（第 2 下）。粘贴链接/选文件是输入行为，不计次；高级选项默认折叠。 |
| **静态可预览** | `npm run build` 产出 `dist/`，内含首页、中文说明、3 分钟演示视频；`npm run preview` 可脱离后端完整演示 UI 与说明。 |
| **真路径与示例路径清晰分离** | 无后端时进入「示例模式」，用上游内置示例项目/预生成素材演示界面，并**显式标注「示例数据」**；AC-2 必须用真实后端验证，示例模式不算通过。 |
| **凭据不上前端** | 模型 API Key、转写凭据只存在于服务端配置；静态产物中不出现任何密钥。 |
| **中文优先 + 可访问 + 响应式** | 按 AC-3/5/6/7 逐条落到组件与验证步骤，而不是事后补丁。 |

### 1.1 与上游现状的关系（重要事实）

上游 README 显示它**已经有 Docker Compose Web 界面与后端 API**，技术栈正是 FastAPI + React；CLI 有稳定入口：

```bash
autoclip produce talk.mp4 --srt talk.srt --platform douyin --portrait-style podcast --json
autoclip outputs PROJECT_ID --export-kits
```

因此本方案的定位是：**复用上游出片引擎，新增一个「两下出片」的极简前端与薄编排层**，而不是复制一套视频处理能力。这也解释了为什么本设计的后端只有任务编排、状态与打包职责。

---

## 2. 总体架构

```text
┌──────────────────────────────────────────────────────────────┐
│ 浏览器（非程序员）                                            │
│  ┌────────────────────────────────────────────────────────┐  │
│  │ 静态前端 dist/  (Vite + React + TypeScript)            │  │
│  │  首页 → 进度 → 结果 → 发布包  |  中文说明  |  演示播放器 │  │
│  └───────────────┬───────────────────────────┬────────────┘  │
│                  │ /api/*（真实模式）         │ 示例数据（示例模式）│
└──────────────────┼───────────────────────────┼───────────────┘
                   │                           │
        ┌──────────▼──────────┐        ┌───────▼────────────┐
        │ 薄编排服务 (FastAPI) │        │ public/fixtures/   │
        │ 任务 / 状态 / 打包   │◄──────►│ 示例片段 + 示例 ZIP │
        └──────────┬──────────┘        │ （演示与静态预览用） │
                   │ 子进程 / MCP      └────────────────────┘
        ┌──────────▼──────────────────────────┐
        │ AutoClip 引擎（上游，只读消费）       │
        │ CLI: produce / outputs --export-kits │
        │ 可选：yt-dlp、字幕/转写、模型配置      │
        └─────────────────────────────────────┘
```

两种运行形态：

1. **静态预览形态**：只跑 `npm run preview`，无后端 → 首页、说明、演示、示例模式结果页全部可用（满足 AC-1/3/4/5/6/7 的前端部分）。
2. **完整服务形态**：编排服务 + AutoClip 引擎同时可用 → 走真实拆片与 ZIP 下载（满足 AC-2）。

---

## 3. 技术选型与理由

| 层 | 选型 | 理由 |
|---|---|---|
| 前端 | Vite + React + TypeScript | 与上游技术栈一致；`vite build` 直接产出纯静态 `dist/`；组件化便于结果卡片/进度/无障碍状态管理。 |
| 样式 | 原生 CSS（CSS 变量 + Flex/Grid），不引入 UI 框架 | 依赖最少，便于精确控制 1440/768/375 响应式与 44×44 触控区；避免组件库默认样式破坏对比度。 |
| 图标/字体 | 系统字体 + 少量内联 SVG | 无外部资源依赖，静态站点离线可看。 |
| 后端 | Python 3.10+ / FastAPI + uvicorn | 与上游一致；异步任务、文件流、ZIP 生成实现成本低。 |
| 引擎调用 | CLI 子进程（首选）+ 可选 MCP | README 明确给出 `produce`/`outputs` 命令与 `--json`，契约最稳定；与上游内部 API 解耦。 |
| 任务存储 | 进程内队列 + `data/tasks/<taskId>/` 目录持久化 | 单机最小实现；单任务失败不影响后续；重启可恢复状态。 |
| 演示录制 | Playwright 录屏 + ffmpeg 烧录中文字幕 | 无需安装桌面录屏软件，可脚本化复现；产出自托管 MP4，不依赖第三方嵌入。 |

> 备选（不采用但可接受）：若实现节点更熟悉，可用 Node/Express 做编排层通过 `child_process` 调 CLI；但不得改变第 6 节的 API 契约与第 7 节的目录/命令约定。

---

## 4. 目录结构与命令约定

```text
/workspace
├── design.md                  # 本文件
├── requirement.md             # 上游需求
├── README.md                  # 中文：安装、构建、预览、完整服务启动、排错
├── package.json
├── tsconfig.json
├── vite.config.ts             # build.outDir=dist；dev.proxy /api → :8000
├── index.html
├── src/
│   ├── main.tsx               # 入口、路由、模式探测（/api/health）
│   ├── api/
│   │   ├── client.ts          # 真实模式请求封装 + 轮询 + AbortController
│   │   └── demo.ts            # 示例模式：分期推进 + fixture 结果
│   ├── views/
│   │   ├── Home.tsx           # 输入 + 平台 + 第 1 下
│   │   ├── Processing.tsx     # 阶段进度 + 任务 ID + 错误重试
│   │   ├── Results.tsx        # 平台卡片 + 第 2 下
│   │   ├── Guide.tsx          # 中文使用说明（10 个主题）
│   │   └── Demo.tsx           # 站内演示播放器
│   ├── components/            # PlatformPicker / StepList / ClipCard / ErrorNotice 等
│   ├── styles/                # base.css / layout.css / a11y.css
│   └── content/zh.ts          # 全部中文文案集中管理，便于校对无 TODO/占位符
├── public/
│   ├── demo/autoclip-demo.mp4 # 3 分钟演示（自托管）
│   ├── demo/poster.jpg
│   ├── demo/demo.zh.srt       # 可下载字幕
│   └── fixtures/              # 示例模式用：封面、短片、示例发布包.zip
├── server/
│   ├── app.py                 # FastAPI 路由
│   ├── task_manager.py        # 任务状态机 + 持久化
│   ├── adapter.py             # 唯一封装对上游 CLI 的调用与 JSON→DTO 映射
│   ├── config.py              # 环境变量校验，禁止回传密钥
│   └── requirements.txt
├── docs/                      # 中文说明源文件（构建时拷贝进站点资源）
├── tests/                     # 可访问性/响应式/接口契约脚本
└── data/                      # 运行时：uploads/ tasks/ logs/（不进 git）
```

**命令（实现节点需写入 README 并真实执行）：**

| 目的 | 命令 | 产物/结果 |
|---|---|---|
| 安装前端依赖 | `npm install` | `node_modules/` |
| 构建静态站点 | `npm run build` | `dist/index.html` + 全部静态资源（含演示视频） |
| 静态预览 | `npm run preview -- --host 0.0.0.0` | `http://localhost:4173` |
| 前端开发（带代理） | `npm run dev` | `http://localhost:5173`，`/api` 代理到 `:8000` |
| 启动编排服务 | `python -m uvicorn server.app:app --host 0.0.0.0 --port 8000` | `/api/health` 返回 ok |
| 安装后端依赖 | `python -m pip install -r server/requirements.txt` | FastAPI/uvicorn 等 |
| 完整服务（可选） | `docker compose up -d --build`（复用上游 compose 时按其文档） | 上游引擎 + Web |
| 演示时长校验 | `ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 public/demo/autoclip-demo.mp4` | 落在 165–195 秒 |
| 静态产物凭据扫描 | `grep -r -n -E 'sk-|api[_-]?key|token|password' dist/ || true` | 无命中 |

---

## 5. 前端设计

### 5.1 路由与页面

| 路径 | 页面 | 要点 |
|---|---|---|
| `/#/` | 首页 | 收益型文案 + 极简输入 + 平台默认勾选 + 第 1 下按钮；次级入口不超过 3 个：观看演示 / 使用说明 / 示例效果。 |
| `/#/task/:id` | 进度 | 阶段列表、进度条、任务 ID 复制、中文错误与重试。成功后自动跳结果页。 |
| `/#/task/:id/result` | 结果 | 平台卡片网格、第 2 下按钮、复制文案、备选展开。 |
| `/#/guide` | 中文使用说明 | 第 8 节 10 个主题，侧边锚点导航（用 router Link 的 hash，非原生 `#id`）；顶部「观看 3 分钟演示」。 |
| `/#/demo` | 演示 | `<video controls playsinline poster>` + 直接下载链接 + 「加速展示/示例素材」说明。 |

前端采用 HashRouter：`#` 之后的路径为站内路由，纯静态托管无需服务端重写；页面内锚点统一使用 router `Link` 的 `hash`（如 `/#/guide#faq`），skip link 用按钮聚焦 `<main>`，不改变路由。

### 5.2 「点两下」交互细节

**第 1 下 — 「一键拆片」**

- 输入控件两个模式 Tab：`贴视频链接` / `上传本地视频`；标签、示例、格式说明均为中文。
- 平台芯片默认勾选：抖音、小红书、TikTok、Reels、YouTube Shorts；B 站 / YouTube 横版与版式选项放在折叠的「高级设置」中。
- 点击后：前端先做输入校验（中文错误、保留已填内容），再 `POST /api/tasks`（或 upload），跳 `/task/:id` 并启动轮询。
- 禁用态只在「输入为空/明显无效」时出现，同时给出中文原因，不让用户困惑「为什么不能点」。

**第 2 下 — 「生成发布包并下载」**

- 结果页顶部有中文提示：「下载前请检查字幕、取景与内容完整性」。这是**提示文字**，不额外增加点击；按钮本身即第 2 下。
- 点击后 `GET /api/tasks/:id/package`，用 Blob + `URL.createObjectURL` 触发下载；失败给中文错误 + 重试，结果页状态不丢。
- 每张卡片另有独立下载入口（可选增强，不影响主路径计数）。

### 5.3 状态、进度与错误

- 轮询间隔 2 秒（满足「至少每 5 秒一次可见进展/心跳」）；请求超时 15 秒，超时显示「仍在处理中，当前阶段：…」而不是空白页。
- 阶段固定 6 个：接收素材 → 转写/读取字幕 → 片段筛选 → 画面取景 → 字幕与包装 → 生成结果。
- 单一 `aria-live="polite"` 区域播报阶段变化与错误；不使用仅颜色表达状态（成功/失败同时有图标 + 文字）。
- 所有错误来自 `code + zhMessage` 结构；后端异常不在前端直接展示英文堆栈。
- 任务失败保留任务 ID 与「重新生成」按钮；单任务失败不阻塞新建任务。

### 5.4 可访问性与响应式（对应 AC-5 / AC-6）

- 语义化 `label for`、fieldset/legend 包裹平台选择；错误 `aria-describedby` 关联字段。
- 焦点顺序：输入 → 平台 → 主按钮 → 次级链接；`:focus-visible` 有 2px 以上高对比描边。
- 主按钮与关键控件 `min-height/min-width: 44px`。
- 正文 `#1f2329` on `#ffffff`（约 14:1），次要文字不低于 4.5:1；状态不靠颜色单独传达。
- 断点：`>=1024px` 双列、`640–1023px` 单列宽卡片、`<=639px` 单列 + 平台芯片换行 + 视频 `max-width:100%`。
- 验证方式：浏览器 `browser_resize` 到 1440/768/375，检查 `document.documentElement.scrollWidth <= clientWidth`。

---

## 6. 后端与适配层设计

### 6.1 REST 接口契约（新增对外接口）

| 方法 | 路径 | 请求 | 响应 |
|---|---|---|---|
| GET | `/api/health` | — | `{ status:"ok", engine:"autoclip", version:"..." }`；未就绪时非 200，前端据此切换示例模式 |
| POST | `/api/tasks` | JSON：`{ source:{type:"url",url}, platforms:[...], options:{...} }` | `Task` |
| POST | `/api/tasks/upload` | `multipart/form-data`：`file`, `platforms`(JSON 字符串), `options`(JSON 字符串) | `Task` |
| GET | `/api/tasks/{id}` | — | `Task`（含 `resultSummary`） |
| GET | `/api/tasks/{id}/clips` | — | `{ clips: Clip[] }` |
| GET | `/api/tasks/{id}/package` | — | `application/zip`，`Content-Disposition: attachment` |
| GET | `/api/tasks/{id}/clips/{clipId}/video` | — | 视频文件流（支持 Range 以便拖动进度） |
| GET | `/api/tasks/{id}/clips/{clipId}/thumbnail` | — | 封面图 |

> 实现可将两个创建接口合并为一个按 `Content-Type` 分发的 `POST /api/tasks`，但响应结构必须一致。

**DTO（字段稳定，前端只依赖这些字段）：**

```ts
type Task = {
  taskId: string;                 // 如 tsk_20260601_ab12cd
  status: "queued"|"running"|"succeeded"|"failed";
  stage: "received"|"transcribe"|"select"|"frame"|"package"|"done";
  progress: number;               // 0-100
  message: string;                // 中文阶段说明
  createdAt: string;              // ISO 8601
  error?: { code: string; zhMessage: string };
  resultSummary?: { platforms: string[]; clipCount: number };
};

type Clip = {
  clipId: string;
  platform: "douyin"|"xiaohongshu"|"tiktok"|"reels"|"shorts"|"bilibili"|"youtube";
  aspectRatio: "9:16"|"16:9";
  durationSec: number;
  thumbnailUrl: string;
  videoUrl: string;
  title: string;
  description: string;
  hashtags: string[];
  score: number;                  // 排序用，默认只展示前 3
  rank: number;
};
```

**平台映射常量（前后端共用一份语义）：**

| 前端 key | 上游 `--platform` | 默认画幅 | 默认版式 |
|---|---|---|---|
| douyin | douyin | 9:16 | 访谈式 / `interview` |
| xiaohongshu | xiaohongshu | 9:16 | 访谈式 / `interview` |
| tiktok | tiktok | 9:16 | 满屏播客 / `podcast` |
| reels | reels | 9:16 | 满屏播客 / `podcast` |
| shorts | shorts（以实际 CLI 枚举为准） | 9:16 | 满屏播客 / `podcast` |
| bilibili | bilibili | 16:9 | — |
| youtube | youtube | 16:9 | — |

> **待实现节点确认**：上游 CLI 对 Reels/Shorts 的准确枚举名、版式参数取值、`--json` 输出结构。这些细节**只允许在 `server/adapter.py` 内修正**，不得泄漏到前端或改变上面的 DTO。

### 6.2 适配层工作流（`server/adapter.py` 是唯一的上游耦合点）

1. **素材落地**：URL → `yt-dlp` 下载到 `data/uploads/<taskId>/`；上传 → 流式写盘并校验大小/扩展名。
2. **字幕准备**：若上游或用户提供 `.srt` 则传 `--srt` 跳过转写；否则按服务端配置的本地/云端转写执行。
3. **逐平台产出**：对每个已选平台调用
   `autoclip produce <local_video> [--srt ...] --platform <p> [--portrait-style <s>] --json`，
   解析 JSON 得到 `PROJECT_ID` 与候选片段评分。
4. **导出套件**：`autoclip outputs <PROJECT_ID> --export-kits`，收集视频/封面/文案。
5. **归一化**：把结果复制成前端可直接访问的静态资源，按 `/api/tasks/{id}/clips/{clipId}/video|thumbnail` 暴露；按评分排序，每平台至多 10 条、默认展示前 3。
6. **聚合打包**：生成 ZIP，文件名为 `<platform>_<rank>_<clipId>.{mp4,jpg,txt}`，包含视频、封面、标题/简介/话题文案；可读命名满足要求。
7. **阶段回报**：每步写入 `Task.stage/progress/message`，供轮询读取。

### 6.3 任务状态机与失败处理

```text
queued → running( received → transcribe → select → frame → package ) → succeeded
                     └────────── 任意阶段异常 → failed(error.code, zhMessage)
```

- 串行执行（单 worker）避免 CPU/GPU 争用；队列排队时仍显示 `queued` 与中文说明。
- 单任务异常只落在本任务目录，不抛出到进程外；后续任务可继续创建。
- 持久化：`data/tasks/<taskId>/state.json` + 产物；服务重启时标记为 `failed` 并提示重试，不留下永久 loading。
- 保留期作为 Should：默认 24 小时后清理 `uploads/` 与任务产物，README 中说明。

### 6.4 服务端配置（仅服务端可见）

| 变量 | 用途 |
|---|---|
| `AUTOCLIP_BIN` | `autoclip` 可执行文件路径 |
| `AUTOCLIP_DATA_DIR` / `AUTOCLIP_UPLOAD_DIR` | 任务与上传目录 |
| `AUTOCLIP_MAX_UPLOAD_MB` | 上传大小上限（超限给中文错误） |
| `AUTOCLIP_ALLOWED_ORIGINS` | CORS 白名单（与上游同名，便于统一部署） |
| 模型/转写相关配置 | 沿用上游配置机制；**禁止**下发到前端或写入静态产物 |

---

## 7. 静态预览、示例模式与演示数据

- 应用启动时 `GET /api/health`（2 秒超时）。可达 → 真实模式；不可达 → **示例模式**。
- 示例模式行为：
  - 首页显示醒目但不喧宾夺主的「示例模式 · 使用示例数据」标签；
  - 「一键拆片」用本地定时器推进 6 个阶段，随后读取 `public/fixtures/` 中的预生成片段渲染结果页；
  - 「生成发布包并下载」下载随包提供的 `sample-kit.zip`。
- 示例模式**只用于静态预览、界面的键盘/响应式验证与演示录制**，不满足 AC-2；这一点必须在 README、验证记录和演示视频中写明，避免把示例当成真实出片证据。
- 示例素材优先复用上游内置示例项目或已标注「仅作效果展示」的公开案例；若引入外部案例，保留来源与版权说明。

---

## 8. 中文使用说明设计（`/#/guide`）

必须包含以下 10 节（锚点 id 固定，便于验收逐项核对），全部简体中文、无 `TODO`/占位符/未替换模板变量：

1. `#what` 这个工具能做什么
2. `#quick` 30 秒快速开始
3. `#input` 如何填写视频链接或上传文件
4. `#platforms` 支持哪些平台和画幅
5. `#subtitles` 字幕与转写说明
6. `#results` 如何查看结果和播放短片
7. `#download` 如何下载和解压发布包
8. `#faq` 常见问题与故障排查
9. `#privacy` 隐私、费用与素材版权提醒
10. `#demo` 3 分钟演示入口

内容要点：明确「素材会被上传/处理」「不会在用户未确认时自动发布」「云端模型/转写可能按量计费」「发布前请人工检查字幕、取景与内容完整性」「需确认素材版权」。全部外链加 `rel="noopener noreferrer"`。

---

## 9. 3 分钟演示制作方案

| 项 | 方案 |
|---|---|
| 时长 | `180 秒 ± 15 秒`（AC-4 的 165–195 秒区间），用 `ffprobe` 实测记录 |
| 内容 | 使用**示例模式 + 预生成结果**录制真实前端界面，脚本按需求 9.2 的六段时间轴 |
| 讲解 | 烧录中文字幕（`demo.zh.srt`），或中文配音 + 字幕；画面中同时出现中文标签 |
| 标注 | 片头/片尾固定角标与说明文字：「演示为加速展示，使用示例素材」 |
| 录制 | Playwright `recordVideo` 脚本驱动构建后的 `dist/`（或 OBS），1280×720 / 30fps |
| 合成 | ffmpeg 烧字幕 → H.264/AAC MP4，控制体积；导出 `poster.jpg` |
| 托管 | `public/demo/`，Vite 构建自动拷入 `dist/demo/`；`/#/demo` 页 `<video controls>` 站内播放，并提供直接下载链接 |
| 独立性 | 不依赖登录、网盘跳转或第三方视频嵌入；离线静态预览即可播放 |

**脚本时间轴**（对应需求 9.2）：00:00–00:20 痛点 → 00:20–00:50 输入素材 → 00:50–01:20 选平台并点第 1 下 → 01:20–02:15 进度与结果卡片、播放一条 → 02:15–02:45 点第 2 下并展示 ZIP 内容 → 02:45–03:00 指向使用说明与开始使用。

---

## 10. 接口影响

**新增的对外接口：**

1. 第 6.1 节的 REST API（7 个端点）与 DTO；
2. 构建/预览/服务启动命令（第 4 节），成为公开契约并写入中文 README；
3. 服务端环境变量（第 6.4 节）；
4. 静态资源路径：`/demo/*`、`/fixtures/*`。

**对现有系统的影响：** 无。当前是新项目、无绑定仓库、无既有接口，不存在破坏性变更。

**对上游 AutoClip 的影响：** 无写操作、无 MR。仅以 CLI/MCP 方式只读消费；若上游 CLI 参数或 `--json` 结构变化，只需修改 `server/adapter.py`。**不假设对 `github.com/zhouxiaoka/autoclip` 有写权限。**

**浏览器端能力依赖：** `fetch`、`FormData`、`Blob`/`URL.createObjectURL`、`<video controls>`、CSS Grid/Flex。支持最新两个稳定版 Chromium/Firefox/Safari，不支持 IE。

**数据影响：** 新增 `data/uploads/`、`data/tasks/`、`data/logs/` 运行时目录；需在 README 说明保留期与清理方式。

---

## 11. 风险与缓解

| # | 风险 | 影响 | 缓解 |
|---|---|---|---|
| R1 | 无本地源码、无绑定仓库；上游为第三方无写权限 | 无法修改/提交上游，无法复用其现成 UI 代码 | 在工作区从零建薄壳；必要时取得用户自有仓库地址再绑定；不创建假 MR |
| R2 | 上游已有 Web UI，容易重复造轮子或范围失控 | 工期膨胀、与引擎版本冲突 | 明确只做「两下出片」体验层；引擎能力一律通过 CLI 复用 |
| R3 | CLI `--json` 结构/平台枚举未知（本节点无源码可核对） | 适配层映射错误 | 隔离在 `adapter.py`；实现节点用 `autoclip --version` 与一次真实 produce 校验后定稿 |
| R4 | 引擎运行依赖（Python 3.10+/3.11、FFmpeg、模型/转写配置） | 完整服务无法启动 | README 给出 CLI ZIP 安装与 Docker 两条路径；密钥仅在服务端 |
| R5 | 真实出片耗时从数分钟到数十分钟（README 实测） | 用户以为卡死 | 异步任务 + 阶段进度 + 2 秒轮询 + 不承诺固定时长；示例模式用于演示 |
| R6 | 云端模型/转写按量计费 | 费用与隐私争议 | 服务端配置 + 中文费用/隐私说明 + 演示不依赖真实密钥 |
| R7 | 3 分钟演示需录制与压制 tooling | AC-4 无法达成 | Playwright 录屏 + ffmpeg 烧字幕；若环境缺 ffmpeg 需提前补齐或人工录制，作为实现阻塞项上报 |
| R8 | 第三方视频链接防盗链/不可访问 | 输入失败 | 保留中文错误并检查公开可访问性；提供上传替代路径 |
| R9 | 大文件上传超时/占满磁盘 | 稳定性 | `AUTOCLIP_MAX_UPLOAD_MB` 限制 + 流式写盘 + 中文超限提示 |
| R10 | 可访问性/响应式易漏 | AC-5/6 失败 | 按 5.4 清单实现，并用键盘 + 三档视口逐项验证 |
| R11 | 静态产物意外包含凭据 | AC-7 失败 | 密钥只在服务端；构建后 grep 扫描 + 人工复核 |
| R12 | 示例模式被误认为真实出片 | 交付证据失真 | 显式标签 + 文档与验证记录声明示例模式不计入 AC-2 |

---

## 12. 验证计划（供实现/验收节点执行；本节点未执行）

> 下列步骤全部要求**真实执行并记录输出**。示例模式只用于前端与演示类验收；AC-2 必须使用真实后端与测试长视频。

| AC | 验证步骤 | 证据 |
|---|---|---|
| AC-1 | `npm install && npm run build`；检查 `dist/index.html` 与 `dist/demo/autoclip-demo.mp4`；`npm run preview` 后浏览器打开 `http://localhost:4173`；用 `browser_take_screenshot` 存首页；查看 `browser_console_messages` 无阻断错误 | 构建退出码、`dist/` 文件清单、首页截图、控制台记录 |
| AC-2 | 启动编排服务与引擎；浏览器完成：贴链接/上传 → 点「一键拆片」→ 观察阶段进度 → 结果页 ≥2 平台且可播放 → 点「生成发布包并下载」；对 ZIP 执行 `unzip -l` | 任务 ID、结果页截图、ZIP 内容清单；全程无终端操作说明 |
| AC-3 | 进入 `/#/guide`，逐项核对第 8 节 10 个主题；`grep -R -n -E 'TODO|占位|lorem|\{\{' dist/`；点击演示入口 | 说明页截图、主题核对表、grep 输出 |
| AC-4 | 打开 `/#/demo` 播放/暂停/拖动；`ffprobe` 校验 165–195 秒；核对中文字幕与五个环节；点击直接下载链接 | 播放器截图、ffprobe 输出、字幕片段说明 |
| AC-5 | 仅用键盘 Tab 走完输入→第 1 下→结果→第 2 下；检查焦点可见与 `aria-live` 播报；检查状态非仅颜色 | 键盘操作记录、`browser_snapshot` 无障碍树片段 |
| AC-6 | `browser_resize` 到 1440/768/375，逐页检查 `scrollWidth<=clientWidth`、44×44 触控区、无截断重叠 | 三档视口截图与测量值 |
| AC-7 | `grep -r -n -E 'sk-|api[_-]?key|token|password' dist/`；核对隐私/费用/版权说明与外链 `rel` | grep 输出、说明段截图 |
| 附加 | 失败路径：无效链接、不可访问链接、超大文件、引擎失败、下载失败，各给中文错误与重试 | 各错误态截图 |

---

## 13. 假设与待实现节点确认

1. `autoclip` CLI 在目标环境可用，且 `produce ... --json` / `outputs ... --export-kits` 行为与 README 一致；**本节点未拿到源码，未实测**。
2. 上游平台枚举名与版式参数取值需在实现时按实际版本校验（见 6.1 表下注释）。
3. 演示录制所需 ffmpeg / 录屏能力在实现环境可用；若不可用，R7 升级为阻塞项，需上报而非伪造视频。
4. 测试用长视频（建议 10–30 分钟、带清晰人声、已获授权）由验收方提供；无该素材时 AC-2 只能标记「未验证」。
5. 是否部署为公开服务、是否提供示例项目入口（Should）由产品侧决定；本设计默认先做本地/内网可运行版本。

---

## 14. 完成定义（本节点）

1. `/workspace/design.md` 已创建；
2. 文档覆盖最小实现方案、接口影响、风险与验证计划，并与 AC-1～AC-7 对齐；
3. 未修改其他业务文件，未开始编码，未伪造构建、测试或演示证据；
4. 明确记录：无绑定仓库、无项目源码、无既有构建/测试命令，以及由此产生的实现前置条件。

后续实现节点应以本文件的第 4、6、12 节为执行与验收依据，并逐项给出真实验证结果与限制。
