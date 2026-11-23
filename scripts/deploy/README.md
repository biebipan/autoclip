# 抖片工坊 · 真实后端长期部署说明

本目录把已在当前环境验证通过的"真实出片后端"固化为可长期运行的部署单元。

## 这个环境 vs 常驻服务器

- 当前会话沙箱里的进程会在会话结束后被清理，因此这里启动的服务只在本会话内可访问，**不能当作长期对外地址**。
- 平台的文件发布只支持单文件 HTML/Markdown，无法托管后端进程。
- 要长期对外服务，请把整个工作区目录部署到一台常驻主机（云主机 / 自有服务器 / 容器），按下面步骤启动。

## 组成

- `vendor/autoclip/upstream`：真实 `autoclip 1.5.8` 引擎源码（来自 github.com/zhouxiaoka/autoclip）。
- `vendor/ac-deps`：引擎 Python 依赖（含 ffmpeg-static / yt-dlp 等所需包）。
- `server/`：FastAPI 薄编排（任务、状态、片段、视频流、ZIP 发布包）。
- `scripts/real-run/llm_stub.py`：无付费模型密钥时的本地选段/文案替身。
- `scripts/deploy/autoclip-bin.sh`：`AUTOCLIP_BIN` 指向的真实引擎包装器（不依赖 /tmp）。
- `scripts/deploy/start.sh`：一键启动三个进程。
- `dist/`、`node_modules/`：前端静态构建与依赖。

## 前置条件

- Python 3.10+（含 pip）、Node.js 18+。
- 首次在新机器部署：若 `vendor/` 完整拷贝过去则无需重装；若需重建依赖，在有网机器上执行
  `python3 -m pip install --target vendor/ac-deps -r <autoclip requirements>`，并从上游仓库拉取源码到 `vendor/autoclip/upstream`。
- FFmpeg：默认用 `node_modules/ffmpeg-static/ffmpeg` 与 `ffprobe-static`；也可用 `AC_FFMPEG` / `AC_FFPROBE` 指向系统 ffmpeg。

## 启动

```sh
sh scripts/deploy/start.sh
```

启动后：
- 前端：`http://<服务器IP>:5173/`
- 健康检查：`curl http://127.0.0.1:8000/api/health` → `{"status":"ok","engine":"autoclip","version":"autoclip 1.5.8"}`
- 前端会自动检测后端：health 为 ok 时进入真实模式（无"示例模式"提示条）。

## 接入真实模型（去掉测试替身）

当前 `USE_LLM_STUB=1`，选段与文案由本地替身生成；视频拆条/取景/编码/打包均为真实引擎。
要启用真实模型：设置 `USE_LLM_STUB=0`，并配置 `LLM_PROVIDER` / `OPENAI_BASE_URL` / `API_OPENAI_API_KEY` / `API_MODEL_NAME`
为你自己的服务商与密钥（凭据只在服务端环境变量，绝不下发前端）。

## 对外暴露 / 长期运行

- 开发验证可直接用 5173/8000 端口；正式对外建议在前面放 Nginx/Caddy 反向代理并配 HTTPS。
- 后台常驻：用 systemd / supervisor / Docker 托管 `start.sh` 启动的三个进程；日志在 `data/logs/`。
- 数据（任务、上传、日志）在 `data/`，默认保留 24 小时可按需清理；不要提交到版本库。

## 已验证的边界

- 真实引擎 1.5.8；用 B 站公开视频跑通 produce → outputs --export-kits，产出 1080×1920 竖版短片与含视频/封面/文案的发布包，证据见 `evidence/real-run/`。
- YouTube 等有 bot 检测的站点在无人值守服务端可能被拒；此类链接需可登录 Cookie 或改用本地上传。
- 本部署说明只描述如何把已交付的系统长期跑起来，不改变产品功能。
