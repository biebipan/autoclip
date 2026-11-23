#!/bin/sh
# 生产/常驻部署用的真实 autoclip CLI 包装器。
# AUTOCLIP_BIN 指向本脚本即可让后端调用真实引擎；引擎源码与依赖来自工作区 vendor/，
# 不依赖 /tmp，重启机器后仍可用。凭据只从环境变量读取，绝不写死。
set -e

ROOT="${AC_ROOT:-/workspace}"
export PYTHONPATH="${ROOT}/vendor/ac-deps:${ROOT}/vendor/autoclip/upstream${PYTHONPATH:+:$PYTHONPATH}"
export AUTOCLIP_FFMPEG_PATH="${AC_FFMPEG:-${ROOT}/node_modules/ffmpeg-static/ffmpeg}"
export AUTOCLIP_FFPROBE_PATH="${AC_FFPROBE:-${ROOT}/node_modules/ffprobe-static/bin/linux/x64/ffprobe}"
# 临时目录与数据目录必须同文件系统，否则 publish-kit 的 os.replace 会跨设备失败。
export TMPDIR="${AC_TMPDIR:-${ROOT}/data/tmp}"
mkdir -p "$TMPDIR"

cd "${ROOT}/vendor/autoclip/upstream"
exec python3 -m backend.cli "$@"
