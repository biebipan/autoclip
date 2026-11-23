# 抖片工坊（AutoClip Web 化）

不用装环境，贴一条长视频，点两下，出各平台短片。

本项目把开源项目 AutoClip 的出片能力包装成浏览器可用的极简 Web 站：前端负责「两下出片」体验和中文说明，后端只做任务编排、状态与发布包，视频处理能力一律复用上游 CLI（只读消费，不修改、不向第三方仓库提交 MR）。

---

## 1. 先看效果（最简单，不需要后端）

只需 Node.js 18+（推荐 20/22）：

```bash
npm install
npm run fixtures      # 生成示例模式素材（可重复执行）
npm run build         # 构建静态站点到 dist/
npm run preview       # 预览：http://localhost:4173
```

打开 `http://localhost:4173` 即可看到首页、中文使用说明（`/#/guide`）和 3 分钟演示（`/#/demo`）。站点使用 hash 路由（地址里的 `#` 必须保留），静态产物可直接托管在任意静态服务器，子路径直接刷新也能打开，无需服务端重写规则。

> 没有启动后端时，页面顶部会显示「示例模式 · 使用示例数据」。示例模式用本地计时器推进阶段、用预生成短片渲染结果页，**只用于界面浏览、演示与验收，不会真实处理视频，也不计入真实出片验收**。

可选：重新生成示例素材和演示视频

```bash
npm run fixtures      # 示例短片、封面、data.json、sample-kit.zip
npm run demo          # 3 分钟演示视频（依赖 ffmpeg-static 与中文字体，见第 6 节）
```

---

## 2. 真实出片（需要出片引擎）

真实路径要求服务端环境准备好上游能力：

- Python 3.10+；
- 已安装并可用 `autoclip` 命令行工具（上游 `github.com/zhouxiaoka/autoclip`，本仓库不修改它）；
- FFmpeg（引擎依赖）；
- 如使用云端转写/模型，凭据只配置在服务端环境变量中，**不要写进前端或静态产物**。

安装后端依赖并启动编排服务：

```bash
python3 -m pip install -r server/requirements.txt
python3 -m uvicorn server.app:app --host 0.0.0.0 --port 8000
```

另开一个终端启动前端开发服务（`/api` 自动代理到 `:8000`）：

```bash
npm run dev           # http://localhost:5173
```

此时 `GET /api/health` 返回 `{"status":"ok","engine":"autoclip",...}`，前端自动进入真实模式。若引擎不可用，health 返回 503，前端自动降级为示例模式。

### 服务端环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `AUTOCLIP_BIN` | `autoclip` | 上游可执行文件路径 |
| `AUTOCLIP_DATA_DIR` | `<项目>/data` | 任务与运行时数据目录 |
| `AUTOCLIP_UPLOAD_DIR` | `<data>/uploads` | 上传暂存目录 |
| `AUTOCLIP_MAX_UPLOAD_MB` | `500` | 单文件上传上限（MB） |
| `AUTOCLIP_ALLOWED_ORIGINS` | 空 | CORS 白名单，逗号分隔；空表示不启用跨域中间件 |

任务结果保存在 `data/tasks/<任务编号>/`，上传暂存于 `data/uploads/`，日志在 `data/logs/`。默认保留 24 小时可由运维定期清理；这些目录不应提交到版本库。

---

## 3. 「点两下」怎么用

1. **第 1 下**：首页粘贴公开可访问的视频链接，或上传本地视频（mp4 / mov / webm / mkv，建议 ≤ 500 MB）。已有 `.srt` 字幕可一并上传（可选但推荐，可跳过语音识别）；保持默认平台勾选，点击 **「一键拆片」**。
2. 进度页展示 6 个阶段：接收素材 → 转写/读取字幕 → 片段筛选 → 画面取景 → 字幕与包装 → 生成结果。
3. 结果页按平台展示短片卡片，可播放、复制文案、单独下载；默认每个平台展示前 3 条，可展开备选。
4. **第 2 下**：点击 **「生成发布包并下载」**，得到 ZIP，内含视频、封面和标题/简介/话题文案，文件名含平台与序号。

粘贴链接、选择文件、展开高级设置都不计入点击次数。发布前请人工检查字幕、取景与内容完整性。

---

## 4. 页面与地址

| 地址 | 内容 |
|---|---|
| `/#/` | 首页：输入、平台选择、一键拆片 |
| `/#/task/:id` | 进度页：阶段、进度条、任务编号、中文错误与重试 |
| `/#/task/:id/result` | 结果页：平台卡片与发布包下载 |
| `/#/guide` | 完整中文使用说明（10 节） |
| `/#/demo` | 3 分钟中文演示播放器与下载入口 |

前端使用 hash 路由；`#` 及其后的路径要完整保留（例如 `/#/guide#faq` 表示说明页的常见问题小节）。纯静态托管不需要配置单页回退或重写规则。

---

## 5. 验证命令

```bash
npm run typecheck                       # TypeScript 类型检查
npm run build                           # 构建静态站点
python3 -m py_compile server/*.py       # 后端语法检查
python3 -m unittest discover -s server/tests -v  # 适配层回归测试（项目 ID / 元数据 / 平台归属）
unzip -l public/fixtures/sample-kit.zip # 校验示例发布包
./node_modules/ffprobe-static/bin/linux/x64/ffprobe \
  -v error -show_entries format=duration \
  -of default=nw=1:nk=1 public/demo/autoclip-demo.mp4   # 演示时长（应为 165–195 秒）
grep -r -n -E 'sk-|api[_-]?key|token|password' dist/ || true  # 凭据扫描
```

真实引擎出片验证（需已部署 autoclip v1.5.8 与模型服务/本地测试替身）；命令、退出码与产物清单见 `evidence/real-run/commands.txt`：

```bash
sh scripts/real-run/make-test-video.sh            # 可复现测试视频与 SRT
python3 scripts/real-run/llm_stub.py --port 8765  # 仅实验用 LLM 测试替身
python3 scripts/real-run/verify_web_e2e.py        # Web API 真实出片端到端
```

逐项实现记录见 `implementation.md`；测试节点真实命令、退出码与结果见 `test-report.md`（AC-2 补充轮见第 9 节）。

---

## 6. 演示视频制作说明

`npm run demo` 会读取 `public/demo/frames/` 中的真实前端截图，用 `ffmpeg-static` 烧录 `public/demo/demo.zh.srt` 中文字幕，输出 `public/demo/autoclip-demo.mp4` 与 `poster.jpg`。演示明确标注「加速展示 / 示例素材」，不依赖登录、网盘或第三方嵌入，静态预览即可播放。

字幕使用 `@expo-google-fonts/noto-sans-sc` 提供的中文字体（随 npm 依赖安装），无需系统安装中文字体。

---

## 7. 排错

| 现象 | 处理 |
|---|---|
| 首页显示示例模式 | 后端未启动或 `/api/health` 不可用；按第 2 节启动服务 |
| 提示链接无法访问 | 确认链接公开可访问、无需登录、无防盗链；或改用上传本地视频 |
| 提示文件过大 | 压缩视频或改用链接；上限由 `AUTOCLIP_MAX_UPLOAD_MB` 控制 |
| 任务失败 | 查看进度页任务编号与 `data/logs/<任务编号>.log`，点击「重新生成」；单任务失败不影响新任务 |
| 演示视频不播放 | 确认 `public/demo/autoclip-demo.mp4` 存在并已执行 `npm run build`；或使用演示页直接下载链接 |
| 发布包下载失败 | 结果页状态不会丢失，点击重试即可 |

---

## 8. 隐私、费用与版权

- 你上传或填写的视频会被提交到服务端处理，可能调用云端转写/模型并产生按量费用；凭据只在服务端配置。
- 本工具**不会**在你未主动确认时把视频或结果发布到任何第三方平台。
- 请仅使用你拥有版权或已获授权的视频素材；演示素材为明确标注的效果展示。

## 9. 仓库说明

当前工作区未绑定 Git 仓库；上游 `github.com/zhouxiaoka/autoclip` 为第三方仓库，本项目不向其提交 MR。源码与报告保留在工作区。
