#!/bin/sh
# 生产环境真实 autoclip CLI 包装器（部署到 /opt/autoclip/scripts/）。
# 使用系统 ffmpeg/ffprobe，引擎源码与 Python 依赖来自 /opt/autoclip/vendor。
set -e
ROOT="${AC_ROOT:-/opt/autoclip}"
export PYTHONPATH="${ROOT}/vendor/ac-deps:${ROOT}/vendor/autoclip/upstream${PYTHONPATH:+:$PYTHONPATH}"
export AUTOCLIP_FFMPEG_PATH="${AC_FFMPEG:-/usr/bin/ffmpeg}"
export AUTOCLIP_FFPROBE_PATH="${AC_FFPROBE:-/usr/bin/ffprobe}"
export TMPDIR="${AC_TMPDIR:-${ROOT}/data/tmp}"
mkdir -p "$TMPDIR"
cd "${ROOT}/vendor/autoclip/upstream"
exec python3 -m backend.cli "$@"
