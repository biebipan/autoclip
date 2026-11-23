#!/bin/sh
# 用 setsid 完全脱离命令会话启动三件套，确保跨会话长期存活。
# 用法：sh scripts/deploy/launch_detached.sh
cd /workspace || exit 1
mkdir -p data/logs data/liverun data/tmp

# LLM 测试替身
setsid sh -c 'cd /workspace && exec python3 scripts/real-run/llm_stub.py --port 8765' \
  > data/logs/llm-stub.log 2>&1 < /dev/null &

# 真实后端（引擎从工作区 vendor 加载，不依赖 /tmp）
setsid sh -c 'cd /workspace && \
  PYTHONPATH=/workspace/vendor/ac-deps:/workspace/vendor/autoclip/upstream \
  AC_ROOT=/workspace \
  AUTOCLIP_BIN=/workspace/scripts/deploy/autoclip-bin.sh \
  AUTOCLIP_DATA_DIR=/workspace/data/liverun \
  LLM_PROVIDER=openai \
  OPENAI_BASE_URL=http://127.0.0.1:8765/v1 \
  API_OPENAI_API_KEY=local-stub-test-key \
  API_MODEL_NAME=stub-local-model \
  exec python3 -m uvicorn server.app:app --host 0.0.0.0 --port 8000' \
  > data/logs/backend.log 2>&1 < /dev/null &

# 前端（/api 代理到 8000）
setsid sh -c 'cd /workspace && exec npm run dev -- --host 0.0.0.0 --port 5173' \
  > data/logs/frontend.log 2>&1 < /dev/null &

echo launched
