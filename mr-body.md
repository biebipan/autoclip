# MR 降级说明 — AutoClip Web 化（抖片工坊）

- 平台工作项：`issue-1795186956009181256`
- 执行角色：发起 MR（前端页面、交互、可访问性与响应式）
- 需求来源：本地；外部 ID：无
- 上游 `github.com/zhouxiaoka/autoclip` 为第三方仓库（MIT，v1.5.8），仅只读消费其出片能力，**未做任何写操作**

---

## 1. 仓库绑定状态：未绑定代码仓库，源码保留在任务工作区

**未绑定代码仓库，源码保留在任务工作区。**

依照任务书第 1 条：未绑定仓库时不推送、不创建 MR/PR。本轮**未执行任何 `git commit` / `git push` 写操作**，也未创建任何 MR/PR，源码、静态产物、报告与证据完整保留在 `/workspace` 工作区。

### 真实命令证据（本节点实际执行）

| 命令 | 真实输出 |
|---|---|
| `pwd` | `/workspace` |
| `git rev-parse --is-inside-work-tree 2>&1` | `fatal: not a git repository (or any parent up to mount point /)`；`NOT A GIT REPO` |
| `git config --get remote.origin.url 2>&1` | `no remote` |
| `find /workspace -maxdepth 3 -name .git -type d` | 无输出（工作区内无 `.git` 目录） |

### MR/PR 登记信息

| 项目 | 值 |
|---|---|
| MR/PR 链接 | 无（未绑定代码仓库，本轮无 MR） |
| 源分支 | 不适用（无仓库、无工作分支） |
| 目标分支 | 不适用 |
| 提交 SHA | 无（未执行 `git commit` / `git push`） |

---

## 2. 需求摘要

把命令行工具 AutoClip 包装成「非程序员点两下就出片」的 Web 站，面向短视频剪辑号与矩阵号代运营。交付：Web 站（上传/填入长视频 → 两次点击拆成各平台短片）、完整中文使用说明、可通过前端预览播放的 3 分钟演示。核心路径全程不需要命令行或环境安装。

---

## 3. 改动要点

1. **前端（Vite + React + TS，HashRouter）**：首页「一键拆片」→ 进度页 → 结果页（多平台短片卡片、首条可播放）→ 「生成发布包并下载」；含中文说明页 `/#/guide`、演示页 `/#/demo`；示例模式与真实引擎模式严格区分。
2. **后端编排（FastAPI）**：任务创建/轮询/发布包接口、状态管理、与真实 `autoclip 1.5.8` CLI 的适配层；空平台、无有效源、未就绪均有中文错误码。
3. **可访问性与响应式**：label 关联、`aria-live`、`role=progressbar`、skip link、焦点可见；1440 / 768 / 375 三档视口无横向滚动，触控区 ≥44px。
4. **缺陷修复 F1–F4**（见 `test-report.md` 第 5 节）：路由文档与 HashRouter 对齐、页内锚点与 hash 路由冲突、真实结果简介/话题空值诚实占位、375px 返回顶部触控区。
5. **真实出片证据**：`scripts/real-run/` 提供可复现脚本与本地 LLM 测试替身，产出真实 9:16 短片与 ZIP 发布包并留证于 `evidence/real-run/`。

---

## 4. 测试结果（依据 `test-report.md`）

- **验收 AC-1～AC-7 全部通过**：构建、静态校验、API 冒烟、浏览器两下主路径、中文说明、3 分钟演示、可访问性、响应式均取得真实结果。
- `npm run typecheck` exit 0；`npm run build` exit 0（49 模块）；`npm run verify` exit 0（14/14 PASS，0 FAIL；演示 180.000 秒）。
- `python3 -m py_compile server/*.py` exit 0；`python3 -m unittest discover -s server/tests -v` exit 0（8/8 PASS，含 F3 新增用例）。
- 预览服务 HTTP 200；示例包 8,925,380 B、演示 MP4 1,311,547 B 均 HTTP 200；浏览器控制台 0 errors / 0 warnings。
- 真实出片：`python3 scripts/real-run/verify_web_e2e.py ...` exit 0，任务 `tsk_20261121_80b6da70` succeeded，4 条真实 9:16 短片，ZIP 28,547,071 B（魔数 `50 4B 03 04`，13 条目）。
- 独立评审 `review.md` 结论 PASS（无 REJECT 级阻断），F1–F4 已修复并复测。
- 终态建议：**pass**。

---

## 5. 已知限制

1. 环境无付费模型 API Key，选段由 `scripts/real-run/llm_stub.py` 本地确定性测试替身提供；视频解码、取景、字幕、渲染、ZIP 打包均为真实 `autoclip 1.5.8` + FFmpeg。选段理由非真实模型判断，需部署方提供 API Key 后补测。
2. 真实出片仅用 60s / 120s 版权干净素材覆盖完整链路；10–30 分钟长素材、数百 MB 级浏览器下载未做新测试（此前浏览器 E2E 下载 72 MB 已通过）。
3. 浏览器仅覆盖 Chromium（1440 / 768 / 375）；Firefox / Safari、真机触屏与外部静态托管未覆盖。
4. `clips.json` 上游 `description`/`hashtags` 原始字段为空是真实事实；F3 为展示层与发布包层的诚实占位，非虚构文案。
5. **仓库未绑定**：本轮无 commit / push / MR；如需真实 MR，请先提供自有仓库地址并完成绑定后重试。

---

## 6. 交付文件清单（保留在 `/workspace` 任务工作区）

### 前端源码 `src/`（18 个文件）
`main.tsx`、`App.tsx`、`AppContext.tsx`、`types.ts`、`api/client.ts`、`api/demo.ts`、`components/ClipCard.tsx`、`components/ErrorNotice.tsx`、`components/PlatformPicker.tsx`、`components/StepList.tsx`、`content/zh.ts`、`styles/base.css`、`styles/layout.css`、`styles/a11y.css`、`views/Home.tsx`、`views/Processing.tsx`、`views/Results.tsx`、`views/Guide.tsx`、`views/Demo.tsx`

### 后端编排 `server/`
`__init__.py`、`adapter.py`、`app.py`、`config.py`、`task_manager.py`、`requirements.txt`、`tests/test_adapter.py`

### 构建配置与脚本（根目录 + `scripts/`）
`package.json`、`package-lock.json`、`tsconfig.json`、`vite.config.ts`、`index.html`、`.gitignore`、`scripts/build-demo.mjs`、`scripts/make-fixtures.mjs`、`scripts/verify.mjs`、`scripts/real-run/autoclip-bin.sh`、`scripts/real-run/llm_stub.py`、`scripts/real-run/make-test-video.sh`、`scripts/real-run/verify_web_e2e.py`

### 中文使用说明与报告文档
`README.md`（含使用说明、路由说明与运行方式）、`requirement.md`、`design.md`、`implementation.md`、`review.md`、`test-report.md`、`decision.md`（本文件 `mr-body.md` 为当前交付物）

### 演示与静态站点产物
`public/demo/autoclip-demo.mp4`、`public/demo/demo.zh.srt`、`public/demo/corner.zh.srt`、`public/demo/poster.jpg`、`public/demo/frames/*`、`public/fixtures/*`（示例短片/封面/`data.json`/`sample-kit.zip`）、`autoclip-experience.html`
`dist/`：`index.html`、`assets/index-BXYkDNPR.js`、`assets/index--o5nBaOH.css`，以及 `dist/demo/*`、`dist/fixtures/*`（可由 `npm run build` 自动重建）

### 真实出片证据 `evidence/real-run/`
`commands.txt`、`produce.stdout.json`、`outputs.stdout.json`、`manifest.tsv`、`web-e2e.log`、`web-e2e.json`、`browser-e2e.json`、`BILI_VERIFICATION.md`、bili/youtube produce & outputs 日志，`web-release-kit.zip`（28,547,071 B）及输入素材、截图 `browser-real-*.png`

> 未纳入交付：`.agentflow/`、`node_modules/`、`.venv-autoclip/`、`data/`（运行时缓存/依赖，已在 `.gitignore` 中排除）、`*.tsbuildinfo`、`__pycache__/`。

---

## 7. 本节点结论

工作区确认未绑定 Git 仓库（无 `.git`、无 remote），按任务书降级路径处理：不提交、不推送、不创建 MR/PR；源码与报告保留在工作区，并在本文件登记绑定状态、交付文件与 MR 登记信息（均为「无/不适用」）。上游评审 PASS、测试报告终态 pass，无阻断项。**终态：pass**。
