# 测试验证报告 — AutoClip Web 化

- 平台工作项：`issue-1795186956009181256`
- 执行角色：测试验证（前端页面、交互、可访问性、响应式、构建与必要端到端场景）
- 测试对象：`/workspace` 中的 Vite + React + TS 前端、FastAPI 编排层、中文说明、演示、静态产物与 `evidence/real-run/` 真实出片证据
- 上游输入：独立评审 `review.md` 结论 PASS，附 4 项非阻断缺陷 F1–F4；本节点按「仅修复失败项 / 必要时修复并复测」处理
- 报告原则：只记录本轮真实执行的命令、退出码与浏览器操作；示例模式不冒充真实出片；未执行项明确写为「未验证」

---

## 1. 结论摘要

1. **验收标准 AC-1～AC-7 全部通过**：构建、静态校验、API 冒烟、浏览器两下主路径、中文说明、3 分钟演示、可访问性、响应式均取得真实结果。
2. **评审 4 项缺陷已全部修复并复测**：F1 路由文档不一致、F2 HashRouter 与页内锚点冲突、F3 真实文案字段为空、F4 小屏触控区不足；见第 5 节的「修复前 → 修复后」对照。
3. **真实出片证据已按 F3 修复重新生成**：`python3 scripts/real-run/verify_web_e2e.py` exit 0，任务 `tsk_20261121_80b6da70` succeeded，产出 4 条真实 9:16 短片与 28.5 MB ZIP；`copy.txt` 现含明确的诚实占位说明，不再留空。
4. **唯一持续边界**：环境无付费模型 API Key，选段由 `scripts/real-run/llm_stub.py` 本地确定性替身提供；视频解码、取景、字幕、渲染、ZIP 打包均为真实 autoclip 1.5.8 + FFmpeg。该边界随证据引用，未用示例素材冒充真实出片。
5. 终态建议：**pass**（核心验收通过，无阻断项）。

---

## 2. 环境与前置条件

| 项目 | 实测 |
|---|---|
| 工作目录 | `/workspace`，未绑定 Git 仓库；未创建真实 MR |
| Node / npm | `v22.23.5` / `10.9.9` |
| Python | `3.11.2` |
| 前端路由 | `HashRouter`（`src/main.tsx`）；README 与设计文档已按此同步 |
| 出片引擎 | `autoclip 1.5.8`（`/tmp/autoclip-upstream` + `/tmp/ac-deps`，`PYTHONPATH` 注入） |
| FFmpeg / FFprobe | 系统无；使用项目内 `ffmpeg-static` / `ffprobe-static` |
| LLM | 本地测试替身 `llm_stub.py` 监听 `127.0.0.1:8765` |
| 预览服务 | `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort`，HTTP 200 |
| 浏览器 | Playwright MCP Chromium，视口 1440 / 768 / 375 |
| 测试素材 | 演示/示例素材随仓库；真实出片用 `evidence/real-run/input/test-video-small.mp4` + `.srt`（60 秒，版权干净，可复现） |

---

## 3. 命令、退出码与真实结果（修复后重跑）

| 命令 / 方法 | 退出码 / 状态 | 真实结果 |
|---|---|---|
| `npm run typecheck` | `0` | TypeScript 类型检查通过（含 Link/to 对象与 skip-link 按钮改动） |
| `python3 -m py_compile server/*.py` | `0` | 后端语法检查通过 |
| `python3 -m unittest discover -s server/tests -v` | `0` | **8/8 PASS**；新增 `PackageTests.test_copy_placeholders_when_upstream_fields_empty` 覆盖 F3 发布包占位 |
| `npm run build` | `0` | 49 模块；产出 `dist/assets/index-BXYkDNPR.js`、`index--o5nBaOH.css`、`dist/index.html` |
| `npm run verify` | `0` | **14/14 PASS，0 FAIL**；演示 180.000 秒；示例包 8.5 MB；静态产物无凭据 |
| `curl http://127.0.0.1:4173/` | HTTP 200 | 754 B，标题「抖片工坊 · 一条长视频，点两下出各平台短片」 |
| `curl /fixtures/sample-kit.zip` | HTTP 200 | 8,925,380 B |
| `curl /demo/autoclip-demo.mp4` | HTTP 200 | 1,311,547 B |
| `curl /demo/demo.zh.srt` | HTTP 200 | 1,621 B |
| TestClient `GET /api/health`（无引擎） | 503 | `{"status":"unavailable","engine":"autoclip","version":null}` — 示例模式降级设计 |
| TestClient `GET /api/tasks/does-not-exist` | 404 | `TASK_NOT_FOUND` + 中文消息 |
| TestClient `POST /api/tasks`（空平台） | 400 | `NO_PLATFORM` + 中文消息 |
| TestClient `POST /api/tasks`（无有效源） | 400 | `INVALID_SOURCE` + 中文消息 |
| TestClient `GET /api/tasks/<queued>/package` | 409 | `NOT_READY` + 中文消息 |
| `python3 scripts/real-run/verify_web_e2e.py <mp4> <srt>` | `0` | 真实引擎 Web E2E，详见第 6 节 |
| 浏览器控制台 | 0 errors / 0 warnings | 主路径、页面切换、演示页均无阻断性报错 |

> 说明：TestClient 输出中的 `StarletteDeprecationWarning` 来自当前环境 starlette/httpx 版本组合，不影响接口结果。

---

## 4. 浏览器端到端验收结果（修复后新 bundle）

### AC-1 启动、访问与静态构建 — 通过

- `typecheck / build / verify / preview` 全部成功；`dist/` 中首页、演示、字幕、示例发布包均存在且 HTTP 200。
- 首页主按钮「一键拆片」与入口「观看 3 分钟演示」可见；控制台 0 errors / 0 warnings。
- README 所列 `/#/guide`、`/#/demo` 直接打开可正确渲染（见 F1 复测）。

### AC-2 核心路径 — 通过（示例模式交互 + 真实引擎出片双层）

示例模式（真实浏览器操作，非真实出片）：

| 步骤 | 结果 |
|---|---|
| 填入 `https://example.com/talk-episode-01` | 输入框接受，无错误提示 |
| 第 1 下：点击「一键拆片」 | 进入 `/#/task/demo_mwqiw13n`，`role=progressbar` 1 个、`aria-live` 1 个，阶段文案持续变化 |
| 等待完成 | 自动进入 `.../result`，显示 **5 平台 / 15 条短片**，首条 `<video>` `readyState=4` |
| 第 2 下：点击「生成发布包并下载」 | 无错误提示，结果页状态保持；ZIP 资源 HTTP 200 / 8,925,380 B / 魔数 `50 4B 03 04` |

真实引擎路径见第 6 节。

### AC-3 中文使用说明 — 通过

- `/#/guide` 十节锚点 `what / quick / input / platforms / subtitles / results / download / faq / privacy / demo` 齐全。
- 无 `TODO`/占位符/`{{}}` 模板变量；含隐私、按量费用、版权与「不自动发布」说明；演示入口指向站内播放器。
- 修复后目录锚点可正常跳转到本节（见 F2 复测）。

### AC-4 3 分钟演示 — 通过

- 站内 `/#/demo` 播放器实测：`duration=180`、`error=null`、`controls=true`。
- `play()` 后 `currentTime` 由 0 推进到 >0；`pause()` 生效；`currentTime=90` 拖动成功（375px 与桌面各测一次）。
- `npm run verify` 用 ffprobe 实测 `180.000` 秒；字幕与演示 MP4 均可下载。

### AC-5 可访问性 — 通过

- `label` 关联、焦点可见（`outline-width=3px`）、`aria-live`、`role=progressbar`、状态图标 + 文字齐备。
- 输入方式用 `role=group` + `aria-pressed`，无错误 tabpanel 语义。
- **skip link 修复后**：点击「跳到主要内容」不再改变路由，`document.activeElement` 为 `<main id="main">`，键盘用户留在当前页（见 F2 复测）。

### AC-6 响应式 — 通过

| 视口 | 页面 | `scrollWidth / clientWidth` | 关键控件 |
|---|---|---|---|
| 1440 | 首页 | 1425 / 1425 | 主按钮 44px |
| 768 | 首页 | 753 / 753 | 无横向滚动 |
| 375 | 首页 | 360 / 360 | 主按钮 44px |
| 375 | `/#/guide` | 360 / 360 | 返回顶部链接 55×**44**px（修复前 55×20） |
| 375 | `/#/demo` | 360 / 360 | 播放器可播放/拖动 |
| 1440 | 结果页 | 1425 / 1425 | 15 卡片，下载按钮 52px |

### AC-7 安全与隐私基础 — 通过

- `npm run verify` 凭据扫描 PASS；`dist/` 中无 `sk-` 长串、`api_key`、`password=`、`secret_key`。
- 说明页含素材上传、按量费用、版权与「不自动发布」声明；无第三方视频嵌入或登录依赖。

---

## 5. 缺陷修复与复测记录（本轮发现并修复）

| 编号 | 修复前实测 | 改动 | 修复后实测 |
|---|---|---|---|
| **F1** README 路由与 HashRouter 不一致 | `curl /guide` → 200 但 `<h1>` 为首页标题、`.guide-section`=0；只有 `/#/guide` 才显示 10 节 | `README.md` 全部路由改为 `/#/...` 并说明 hash 必须保留；`design.md` 第 5.1/8/9/11 节同步；保持 HashRouter（纯静态托管无需重写） | 直接打开 `/#/guide` → `<h1>`=「中文使用说明」、10 节齐全；文档与实现一致 |
| **F2** 页内锚点与 HashRouter 冲突 | 在 `/#/guide` 点目录「5. 字幕与转写说明」→ URL 变 `/#subtitles`，`<h1>` 回首页、`#subtitles` 不存在；点 skip link → `/#main` 回首页 | `Guide.tsx` 目录改为 `<Link to={{pathname:'/guide',hash:'#id'}}>`，返回顶部改为 `<Link to="/guide">`；`App.tsx` skip link 改为按钮 `focus(#main)`，`a11y.css` 补按钮样式 | 点目录 → URL `/#/guide#subtitles`、仍在说明页、`#subtitles` 存在且距顶 88px、`scrollY=1658`；skip link → URL 不变、`activeElement.id=main` |
| **F3** 真实结果简介/话题为空 | `data/realweb/.../clips.json` 前 3 条 `description:""`、`hashtags:[]`；ZIP `copy.txt` 为「简介： / 话题：」 | `ClipCard.tsx` 与 `adapter.py::_build_package` 对缺失字段写诚实占位；`zh.ts` 新增两条占位文案；新增单测 | 重新生成 ZIP 的 `copy.txt` 为「简介：简介未提供，发布前请补充。/ 话题：话题未提供，发布前请补充。」；8/8 单测通过 |
| **F4** 375px 返回顶部触控区不足 | `.guide-back a` 实测 55×20px | `layout.css` 增加 `min-height:44px; display:inline-flex; align-items:center` | 375px 实测 55×**44**px，无横向滚动 |

> 未改动范围：核心交互流程、输入校验、平台选择、进度阶段、演示素材与引擎调用契约均未改动；F1/F2 仅动路由文档与导航实现，F3/F4 仅动文案兜底与样式。

---

## 6. 真实出片验证（AC-2，本轮重新生成）

命令：`python3 scripts/real-run/verify_web_e2e.py evidence/real-run/input/test-video-small.mp4 evidence/real-run/input/test-video-small.srt` → **exit 0**

```
HEALTH 200 {"status":"ok","engine":"autoclip","version":"autoclip 1.5.8"}
CREATE 200 taskId=tsk_20261121_80b6da70
POLL ... -> succeeded done 100 短片已生成
CLIPS 200 count=4
PLATFORMS ['douyin','xiaohongshu']
DURATIONS [38, 26, 38, 26]
RATIOS ['9:16']
PACKAGE 200 application/zip 28,547,071 bytes ; ZIP 13 条目
E2E_OK clipCount=4 platforms=2 zipEntries=13
```

- 产物核验：`evidence/real-run/web-release-kit.zip` 大小 28,547,071 B，魔数 `504b0304`；`copy.txt` 含 F3 占位说明。
- 本轮使用 60 秒版权干净素材，因此产出 4 条（每平台 2 条）；此前用 120 秒素材产出 10 条，两次均为真实引擎产物。时长/平台来自上游 `outputs[]`，未臆造。
- **边界声明（必须随证据引用）**：环境无付费模型 API Key，`scripts/real-run/llm_stub.py` 是本地确定性测试替身，只替代 LLM 推理；视频解码、字幕读取、时间线执行、取景、字幕烧录、H.264 渲染、封面与 ZIP 打包均由真实 autoclip 1.5.8 + FFmpeg 完成。选段理由不是真实模型判断。

---

## 7. 未验证范围与原因

1. **完全真实模型选段**：无 API Key / 本地模型服务；生产接入真实模型后需追加一次非空简介/话题与出片复测。
2. **10–30 分钟真实长素材**：仅用本地生成的 60 秒 / 120 秒素材覆盖完整链路；更长素材只影响耗时，不改变链路。
3. **浏览器覆盖范围**：仅 Chromium；Firefox / Safari 未覆盖。
4. **真机触屏与第三方静态托管**：仅用 Chromium 模拟 1440/768/375 视口与 `vite preview`；未在真实手机或外部静态托管平台部署验证（HashRouter 设计上无需重写）。
5. **数百 MB 级浏览器下载**：本轮 API 层下载 28.5 MB ZIP 通过；此前浏览器真实 E2E 下载 72 MB 通过；未做数百 MB 级新测试。
6. **Git / MR**：工作区未绑定仓库，按任务说明不创建真实 MR；本节点未执行任何 git 写操作。
7. **`clips.json` 原始字段**：上游 `description`/`hashtags` 仍为空（真实事实，不伪造）；F3 的修复是展示层与发布包层的诚实占位，而非虚构文案。

---

## 8. 证据索引

- 可复现命令：`npm run typecheck && npm run build && npm run verify && python3 -m py_compile server/*.py && python3 -m unittest discover -s server/tests -v`
- 真实出片：`evidence/real-run/commands.txt`、`produce.stdout.json`、`outputs.stdout.json`、`manifest.tsv`、`web-e2e.log/json`、`web-release-kit.zip`
- 浏览器截图/快照：`.agentflow/browser/page-2026-11-21T14-4*.yml`；D 站真实出片截图 `evidence/real-run/browser-real-*.png`
- 自动化回归：`server/tests/test_adapter.py`（8 条用例，含 F3 新增用例）
- 修复文件：`README.md`、`design.md`、`src/main.tsx`（未改，确认为 HashRouter）、`src/App.tsx`、`src/views/Guide.tsx`、`src/components/ClipCard.tsx`、`src/content/zh.ts`、`src/styles/a11y.css`、`src/styles/layout.css`、`server/adapter.py`、`server/tests/test_adapter.py`

---

## 9. 节点结论

测试验证节点已完成构建、静态校验、API 冒烟、浏览器端到端、可访问性、响应式与真实出片复测。评审遗留的 F1–F4 四项缺陷已全部修复并通过「修复前 → 修复后」对照复测；真实引擎 Web E2E 已重新生成并含 F3 诚实占位。核心验收 AC-1～AC-7 通过，无阻断项；剩余限制为「完全真实模型选段所需凭据」等可配置前置条件，已如实声明。

**终态：pass**
