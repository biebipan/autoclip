#!/bin/sh
# 一键启动真实后端全套服务（LLM 替身 + FastAPI 编排 + 前端）。
# 用法：sh scripts/deploy/start.sh
# 前提：Python3(含pip)、Node18+；首次运行会自动 npm install 与准备 vendor（若缺失）。
set -e

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

# 0) 依赖准备（幂等）
[ -d node_modules ] || npm install
if [ ! -d vendor/ac-deps ] || [ ! -d vendor/autoclip/upstream ]; then
  echo "缺少 vendor 引擎依赖：请把 vendor/ 一并部署（含 autoclip/upstream 与 ac-deps）。" >&2
  exit 1
fi
mkdir -p data/liverun data/tmp data/logs

# 1) LLM 测试替身：无付费 API Key 时提供选段/文案。有真实密钥时把下面三行改为真实端点即可。
export LLM_PROVIDER="${LLM_PROVIDER:-openai}"
export OPENAI_BASE_URL="${OPENAI_BASE_URL:-http://127.0.0.1:8765/v1}"
export API_OPENAI_API_KEY="${API_OPENAI_API_KEY:-local-stub-test-key}"
export API_MODEL_NAME="${API_MODEL_NAME:-stub-local-model}"
if [ "${USE_LLM_STUB:-1}" = "1" ]; then
  nohup python3 scripts/real-run/llm_stub.py --port 8765 > data/logs/llm-stub.log 2>&1 &
fi

# 2) 真实后端：AUTOCLIP_BIN 指向工作区内的引擎包装器
export PYTHONPATH="$ROOT/vendor/ac-deps:$ROOT/vendor/autoclip/upstream"
export AC_ROOT="$ROOT"
export AUTOCLIP_BIN="$ROOT/scripts/deploy/autoclip-bin.sh"
export AUTOCLIP_DATA_DIR="$ROOT/data/liverun"
nohup python3 -m uvicorn server.app:app --host 0.0.0.0 --port "${BACKEND_PORT:-8000}" \
  > data/logs/backend.log 2>&1 &

# 3) 前端（含 /api 代理到后端）
nohup npm run dev -- --host 0.0.0.0 --port "${FRONTEND_PORT:-5173}" > data/logs/frontend.log 2>&1 &

sleep 5
echo "启动完成。"
echo "  前端：http://<服务器IP>:${FRONTEND_PORT:-5173}/"
echo "  健康检查：curl http://127.0.0.1:${BACKEND_PORT:-8000}/api/health"
