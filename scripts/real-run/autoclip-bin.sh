#!/bin/sh
# 仅供本地可复现的真实出片验证使用（不是生产部署脚本）。
# 把环境变量固化到真实 autoclip CLI 的调用上，供 AUTOCLIP_BIN 指向。
# 凭据不写死：从调用方环境读取，测试替身默认 key 仅用于本地 stub。
set -e

export PYTHONPATH="${AC_PYTHONPATH:-/tmp/ac-deps:/tmp/autoclip-upstream}"
export AUTOCLIP_FFMPEG_PATH="${AC_FFMPEG:-/workspace/node_modules/ffmpeg-static/ffmpeg}"
export AUTOCLIP_FFPROBE_PATH="${AC_FFPROBE:-/workspace/node_modules/ffprobe-static/bin/linux/x64/ffprobe}"
# 临时目录与数据目录必须同文件系统，否则 publish-kit 的 os.replace 会跨设备失败。
export TMPDIR="${AC_TMPDIR:-/workspace/data/tmp}"
mkdir -p "$TMPDIR"

export LLM_PROVIDER="${LLM_PROVIDER:-openai}"
export OPENAI_BASE_URL="${OPENAI_BASE_URL:-http://127.0.0.1:8765/v1}"
export API_OPENAI_API_KEY="${API_OPENAI_API_KEY:-local-stub-test-key}"
export API_MODEL_NAME="${API_MODEL_NAME:-stub-local-model}"

cd /tmp/autoclip-upstream
exec python3 -m backend.cli "$@"
