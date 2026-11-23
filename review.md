# 独立评审报告 — AutoClip Web 化

- 平台工作项：`issue-1795186956009181256`
- 执行角色：独立评审（前端页面、交互、可访问性、响应式；核对改动与测试证据）
- 评审对象：`/workspace` 中的 Vite + React + TS 前端、FastAPI 编排层、中文说明、演示、静态产物与 `evidence/real-run/` 证据
- 评审原则：只读取/验证，不修改业务代码；示例模式不冒充真实出片；所有结论均基于本轮真实执行的命令或浏览器操作

---

## 评审结论

**PASS（无 REJECT 级阻断问题）。**

上一轮的 4 项阻断问题（R1 项目 ID 解析、R2 真实元数据臆造、R3 下载 15 秒硬超时、R4 无真实出片证据）均已从代码与证据两侧修复；R5–R9 非阻断项亦已处理。本轮复核确认：

- 静态构建、类型检查、静态产物校验、后端单测全部通过；
- 静态预览两次点击主路径可走通，演示视频可播放/暂停/拖动，三档视口无横向滚动；
- 真实 `autoclip 1.5.8` 出片链路有 CLI、Web API、浏览器 E2E 三层证据，产物是真实 1080×1920 MP4 与 ZIP 发布包；
- 上轮遗留的“LLM 选段由本地测试替身提供”边界已在报告与证据中显式声明，未用示例素材冒充真实出片。

本轮发现 4 个新的非阻断缺陷，集中在 HashRouter 与文档/页面内锚点冲突、真实文案字段为空、移动端次要链接触控区。建议上线前修复，但不足以推翻核心验收通过结论，故不写 REJECT。

---

## 一、本轮实际验证

| 项目 | 方法 | 真实结果 |
|---|---|---|
| 类型检查 | `npm run typecheck` | exit 0 |
| 生产构建 | `npm run build` | exit 0；49 模块；产出 `dist/index.html`、`index-CDAfm3PV.css`、`index-CyfvxBRx.js` |
| 静态产物校验 | `npm run verify` | 14/14 PASS，0 FAIL；演示时长 180.000 秒；示例包 8.5 MB；凭据扫描 PASS |
| 后端语法/单测 | `python3 -m py_compile server/*.py`、`python3 -m unittest discover -s server/tests -v` | exit 0；7/7 PASS |
| 演示媒体 | `ffprobe public/demo/autoclip-demo.mp4` | 180.000 秒，1280×720 H.264 + AAC；`dist/` 中同名资源存在 |
| 预览服务 | `npm run preview -- --host 127.0.0.1 --port 4173` + 浏览器 | HTTP 200；首页、说明、演示、结果页均可访问；控制台 0 errors / 0 warnings |
| 静态模式两下主路径 | 浏览器填 URL → 点「一键拆片」→ 等进度 → 结果页 → 点「生成发布包并下载」 | 5 平台 / 15 条卡片；首条视频 `readyState=4`；ZIP 200、8,925,380 字节、魔数 `50 4B 03 04`；结果页无错误 |
| 演示播放器 | 浏览器 `play()` / `pause()` / `currentTime=90` | `duration=180`、`readyState=4`、`error=null`；播放进度推进；拖动生效；120s 帧可见中文字幕与「演示为加速展示 · 使用示例素材」角标 |
| 响应式 | 浏览器视口 1440 / 768 / 375，逐页测 `scrollWidth <= clientWidth` | 全部通过；主按钮 44px，结果页下载按钮 52px；375px 下无横向滚动 |
| 可访问性基础 | 键盘 Tab、DOM/ARIA 检查 | 焦点样式可见；输入有关联 label；`aria-live`、`role=progressbar`、图标 + 文字状态齐备 |
| 真实出片证据 | 复核 `evidence/real-run/` 与 `data/real*` | CLI `produce`/`outputs` exit 0；Web API E2E exit 0；浏览器 E2E 5 平台 10 短片、ZIP 200；实测成片 1080×1920 / 25.835s；ZIP 31 条目含视频/封面/文案 |

真实证据中的关键文件均已核实存在：`produce.stdout.json`、`outputs.stdout.json`、`manifest.tsv`、`web-e2e.log/json`、`web-release-kit.zip`、`browser-e2e.json`、`browser-real-home.png`、`browser-real-result.png`、`BILI_VERIFICATION.md` 与真实 B 站素材。

---

## 二、缺陷清单

### F1【高 / P1】README 给出的页面地址与 HashRouter 实际路由不一致

- **位置**：`README.md:20`、`README.md:82-92`；`src/main.tsx:19` 使用 `HashRouter`
- **实测**：
  - 访问 `http://127.0.0.1:4173/guide` → `<h1>` 仍是首页标题，`guide-section` 数为 0；
  - 访问 `http://127.0.0.1:4173/#/guide` → `<h1>` 为「中文使用说明」，10 节齐全。
- **影响**：按 README「页面与地址」直接打开 `/guide`、`/demo`、`/task/:id/...` 会落到首页；验收人员或用户可能误判说明/演示不存在。站内导航链接可用，因此未判为 REJECT。
- **修复建议**：二选一：① 若坚持 HashRouter，把 README 全部路由改为 `/#/guide`、`/#/demo`、`/#/task/:id...`，并明确“需保留 hash”；② 若希望保留干净路径，改回 BrowserRouter 并保留 `vite preview` 的 SPA 回退与生产服务器重写规则。无论哪种，都要同步 README 与 `design.md` 第 5.1 节。

### F2【高 / P1】HashRouter 与页面内 `#anchor` 冲突，说明目录和跳转顶部会把用户带离说明页

- **位置**：`src/views/Guide.tsx:21`（目录 `<a href="#${section.id}">`）、`src/views/Guide.tsx:53`（`<a href="#main">`）；`src/App.tsx:32-34`（skip link）；根因是 `src/main.tsx:19` 的 HashRouter 把任意 hash 当作路由
- **实测**：
  - 在 `/#/guide` 点击目录「5. 字幕与转写说明」→ URL 变为 `/#subtitles`，`<h1>` 变为首页标题，`document.getElementById('subtitles')` 为 `null`；
  - 在 `/#/guide` 用键盘聚焦首个 skip link「跳到主要内容」并回车 → URL 变为 `/#main`，页面跳回首页；焦点虽落在 `main`，但已不在原页面；
  - 跨页链接 `/#/guide#faq` 正常，`#faq` 距视口顶 88px，说明 `ScrollToTop` 本身无问题。
- **影响**：中文说明页自带目录与“返回顶部”不可用；从说明/演示页使用 skip link 会意外跳转到首页，影响键盘与读屏用户的页面内导航。内容本身仍可通过滚动阅读，故列为高优先级非阻断缺陷。
- **修复建议**：不要在同一 HashRouter 应用里使用原生 `#id` 锚点。将目录/返回顶部改为 React Router `<Link to={{ pathname: location.pathname, hash: '#subtitles' }}>` 并保留 `ScrollToTop` 的 hash 滚动逻辑；skip link 改为按钮或 `Link`，通过 `document.getElementById('main')?.focus()` 聚焦，不改变路由。若改回 BrowserRouter，则原生锚点可恢复，但仍需复核跨页 hash。

### F3【中 / P2】真实出片结果的简介与话题为空，发布包文案三件套不完整

- **位置**：`server/adapter.py:385-399` `_copywriting()` 在标题非空时直接返回上游空 `description`/`hashtags`；展示端 `src/components/ClipCard.tsx:50-52`；打包端 `server/adapter.py:557-560`
- **实测**：`data/realweb/tasks/tsk_20261121_1d91bed2/clips/clips.json` 前 3 条均为 `description: ""`、`hashtags: []`；`unzip -p evidence/real-run/web-release-kit.zip 抖音_douyin_1/copy.txt` 输出为「标题：一键拆片背后的步骤 / 简介： / 话题：」。
- **影响**：与需求 G3「标题、简介、话题和下载包一次给齐」及 5.1.3「每张卡片至少包含标题、简介、话题」不完全相符；用户仍需自行补写发布文案。当前上游真实输出确实缺少这些字段，且 LLM 选段由测试替身提供，真正的付费模型选段可能补齐文案，因此不判阻断。
- **修复建议**：不要伪造文案。对缺失字段实施诚实降级：卡片显示「简介未提供，发布前请补充」「话题未提供」，ZIP 的 `copy.txt` 同样写入明确占位说明；若目标模型支持，应在服务端配置中启用真实文案生成并在证据中补测非空率。

### F4【低 / P2】375px 下说明页「返回顶部」触控高度不足 44px

- **位置**：`src/content/zh.ts` 中 `guide-back` 段落；`src/styles/layout.css:661-664`
- **实测**：375px 视口下每个「返回顶部」链接为 55×20px；需求只明确「移动端主要按钮」不小于 44×44，故此为非阻断。
- **影响**：次要链接在小屏上略难点按，与页面其他已修复的次级链接触控区标准不一致。
- **修复建议**：为 `.guide-back a` 增加 `min-height:44px; display:inline-flex; align-items:center`，与 `.text-link`、`.footnote a` 保持一致。

---

## 三、上一轮阻断项的复核结果

| 上一轮编号 | 复核结论 | 证据 |
|---|---|---|
| R1 项目 ID 嵌套 JSON 解析失败 | **已修复** | `server/adapter.py:103-160` 改用 `JSONDecoder.raw_decode()` + 递归查找；`server/tests/test_adapter.py` 5 类嵌套 JSON 与文本兜底 7/7 PASS |
| R2 时长/平台/评分/文案臆造 | **已修复（文案字段为空见 F3）** | `server/adapter.py:223-300` 解析上游 `outputs[]`；`_normalize_clips()` 按真实产出平台分组并用 ffprobe 补测；真实 `clips.json` 中平台、时长、画幅正确 |
| R3 下载 15 秒硬超时 | **已修复** | `src/api/client.ts:96-134` 无下载超时，使用 `ReadableStream` 分块读取并回报进度；浏览器真实 E2E 下载 72 MB ZIP 返回 200 |
| R4 无真实 AC-2 正向证据 | **已补齐** | `evidence/real-run/commands.txt`、`produce/outputs.stdout.json`、`manifest.tsv`、`web-e2e.*`、`browser-e2e.json`、`web-release-kit.zip`；另有真实 B 站 5 分钟素材验证 |
| R5 README 路由错误 | **部分修复并产生 F1** | README 已由 `/#/guide` 改回 `/guide`，但实现改用 HashRouter，方向相反 |
| R6 跨页 hash 锚点不滚动 | **已修复** | `src/App.tsx:11-24` 监听 `pathname/hash`；实测 `/#/guide#faq` 滚动到 `#faq` 距顶 88px |
| R7 tab 语义不完整 | **已修复** | `src/views/Home.tsx:84-107` 改为 `role=group` + `aria-pressed` |
| R8 上传进度文案不实 | **已修复** | `src/content/zh.ts:115` 改为「按钮显示正在创建任务…」 |
| R9 375px 次级链接触控区 | **已修复（除 F4）** | `.text-link`、`.mode-banner a`、`.footnote a` 均设 44px；实测通过 |

---

## 四、通过项

- **AC-1 构建与访问**：`npm run typecheck/build/verify` 均 exit 0；预览可访问；控制台 0 错误。
- **AC-2 核心路径**：静态模式两下路径通过；真实引擎路径在 CLI、Web API、浏览器三层均有证据。边界：LLM 选段使用本地测试替身，完全真实模型选段未验证。
- **AC-3 中文说明**：`/guide` 十节锚点齐全、无 TODO/占位符、含隐私/费用/版权/不自动发布说明；演示入口跳转站内播放器（目录锚点问题见 F2）。
- **AC-4 演示**：180 秒；站内播放/暂停/拖动通过；中文字幕与示例素材角标可见；提供 MP4/SRT 直链。
- **AC-5 可访问性基础**：label、焦点样式、ARIA live、progressbar、状态文字 + 图标齐备；主路径键盘可达（skip link 问题见 F2）。
- **AC-6 响应式**：1440 / 768 / 375 三档各页无横向滚动，主按钮与结果卡片可用。
- **AC-7 安全与隐私**：静态产物凭据扫描通过；说明页披露上传、按量费用、版权与不自动发布；无第三方视频嵌入或登录依赖。

---

## 五、放行建议

1. 当前结论 **PASS**，本轮无 REJECT。
2. 上线前优先修复 F1、F2：统一路由策略，避免 README 地址失效和页面内锚点跳出。
3. 随后处理 F3，保证真实出片发布包中的文案字段有明确、诚实的内容或占位说明；最后处理 F4 触控区。
4. 若部署方接入真实模型 API Key，应追加一次非空简介/话题与端到端出片复测，并更新证据；当前证据的 LLM 替身边界必须继续随结果引用。
