#!/bin/sh
# 生产环境真实 autoclip CLI 包装器（部署到 /opt/autoclip/scripts/）。
# 使用系统 ffmpeg/ffprobe，引擎源码与 Python 依赖来自 /opt/autoclip/vendor。
set -e
ROOT="${AC_ROOT:-/opt/autoclip}"
export PYTHONPATH="${ROOT}/vendor/ac-deps:${ROOT}/vendor/autoclip/upstream${PYTHONPATH:+:$PYTHONPATH}"
# 系统 ffmpeg 未编译 libx264，studio 渲染会报 Unknown encoder 'libx264'；
# 默认使用 /opt/autoclip/bin 下的静态 ffmpeg（含 libx264）。
export AUTOCLIP_FFMPEG_PATH="${AC_FFMPEG:-${ROOT}/bin/ffmpeg}"
export AUTOCLIP_FFPROBE_PATH="${AC_FFPROBE:-/usr/bin/ffprobe}"
# 引擎默认作业预算 20 分钟，长视频（如 50 分钟以上）真实模型推理会超时；
# 这里放宽到 50 分钟，后端 CLI 超时相应放宽到 90 分钟。
export AUTOCLIP_CLIP_JOB_BUDGET_SEC="${AC_JOB_BUDGET_SEC:-3000}"
export TMPDIR="${AC_TMPDIR:-${ROOT}/data/tmp}"
mkdir -p "$TMPDIR"
cd "${ROOT}/vendor/autoclip/upstream"
exec python3 -m backend.cli "$@"
