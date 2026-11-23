"""服务端配置：所有密钥/凭据只在此层从环境变量读取，绝不下发到前端。"""
from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

AUTOCLIP_BIN = os.getenv("AUTOCLIP_BIN", "autoclip")
DATA_DIR = Path(os.getenv("AUTOCLIP_DATA_DIR", str(ROOT / "data")))
UPLOAD_DIR = Path(os.getenv("AUTOCLIP_UPLOAD_DIR", str(DATA_DIR / "uploads")))
TASKS_DIR = DATA_DIR / "tasks"
LOGS_DIR = DATA_DIR / "logs"
MAX_UPLOAD_MB = int(os.getenv("AUTOCLIP_MAX_UPLOAD_MB", "500"))
ALLOWED_ORIGINS = [
    origin.strip() for origin in os.getenv("AUTOCLIP_ALLOWED_ORIGINS", "").split(",") if origin.strip()
]
MAX_CLIPS_PER_PLATFORM = 10
RETRY_URL_TIMEOUT_SEC = 120

# 平台语义映射：前端 key -> (上游 --platform 参数, --portrait-style 参数)
# 上游平台枚举/版式参数若与实现不一致，只改这里，不影响前端 DTO。
# 平台枚举已用真实 CLI v1.5.8 的 `produce --help` 与一次真实产出核验：
# douyin / xiaohongshu / tiktok / instagram_reels / youtube_shorts / youtube_long / bilibili
PLATFORM_MAP: dict[str, tuple[str, str | None]] = {
    "douyin": ("douyin", "interview"),
    "xiaohongshu": ("xiaohongshu", "interview"),
    "tiktok": ("tiktok", "podcast"),
    "reels": ("instagram_reels", "podcast"),
    "shorts": ("youtube_shorts", "podcast"),
    "bilibili": ("bilibili", None),
    "youtube": ("youtube_long", None),
}

PLATFORM_LABELS = {
    "douyin": "抖音",
    "xiaohongshu": "小红书",
    "tiktok": "TikTok",
    "reels": "Reels",
    "shorts": "YouTube Shorts",
    "bilibili": "B 站",
    "youtube": "YouTube 横版",
}

PLATFORM_RATIO = {
    "douyin": "9:16",
    "xiaohongshu": "9:16",
    "tiktok": "9:16",
    "reels": "9:16",
    "shorts": "9:16",
    "bilibili": "16:9",
    "youtube": "16:9",
}

KNOWN_PLATFORMS = set(PLATFORM_MAP)


def ensure_dirs() -> None:
    for path in (DATA_DIR, UPLOAD_DIR, TASKS_DIR, LOGS_DIR):
        path.mkdir(parents=True, exist_ok=True)


def engine_version() -> str | None:
    """返回上游 CLI 版本字符串；不可用时返回 None，用于 /api/health 降级。"""
    if not shutil.which(AUTOCLIP_BIN):
        return None
    try:
        result = subprocess.run(
            [AUTOCLIP_BIN, "--version"],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
        if result.returncode != 0:
            return "unknown"
        return (result.stdout or result.stderr).strip().splitlines()[0][:120] or "unknown"
    except (OSError, subprocess.SubprocessError):
        return "unknown"
