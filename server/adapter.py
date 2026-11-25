"""上游 AutoClip 的唯一耦合点。

上游 CLI 的平台枚举、--json 结构与产物目录在目标环境可能不同；
所有相关假设都限制在本文件内，前端 DTO 与其他后端模块不受影响。
本文件依据 README 展示的契约实现，并在无法解析时给出中文错误而不是伪造结果。
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import urllib.parse
import urllib.request
import zipfile
from collections import defaultdict
from pathlib import Path
from typing import Any, Iterator

from . import config, task_manager

VIDEO_EXT = {".mp4", ".mov", ".webm", ".mkv"}
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp"}
TEXT_EXT = {".txt", ".srt", ".vtt"}

# 项目 ID 字段优先级：高优先级字段在任何嵌套层级都先于通用 id 字段。
_PROJECT_ID_KEYS = ("project_id", "projectId", "project", "task_id", "taskId")
_WEAK_ID_KEYS = ("id",)
_METADATA_LIST_KEYS = ("clips", "candidates", "segments", "results", "items", "outputs")
_RATIO_RE = re.compile(r"^\d{1,4}:\d{1,4}$")


class AdapterError(Exception):
    def __init__(self, code: str, zh_message: str) -> None:
        super().__init__(zh_message)
        self.code = code
        self.zh_message = zh_message


def _log(task_id: str, text: str) -> None:
    config.ensure_dirs()
    with (config.LOGS_DIR / f"{task_id}.log").open("a", encoding="utf-8") as fh:
        fh.write(text.rstrip() + "\n")


def _run_cli(args: list[str], task_id: str, cwd: Path, timeout: int = 3600) -> str:
    if not shutil.which(config.AUTOCLIP_BIN):
        raise AdapterError("ENGINE_MISSING", "出片引擎未安装或未配置，请联系服务管理员。")
    full = [config.AUTOCLIP_BIN, *args]
    _log(task_id, "$ " + " ".join(full))
    try:
        result = subprocess.run(
            full,
            cwd=str(cwd),
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise AdapterError("ENGINE_TIMEOUT", "出片引擎处理超时，请缩短素材后重试。") from exc
    _log(task_id, (result.stdout or "")[-8000:])
    _log(task_id, (result.stderr or "")[-8000:])
    if result.returncode != 0:
        raise AdapterError("ENGINE_FAILED", "出片引擎处理失败，请检查素材或联系管理员。")
    return result.stdout or ""


def prepare_source(task_id: str, source: dict[str, Any], upload_path: Path | None) -> Path:
    """把 URL 或上传文件落地到任务目录，返回本地视频路径。"""
    task_dir = task_manager.store.task_dir(task_id)
    uploads = task_dir / "source"
    uploads.mkdir(parents=True, exist_ok=True)

    if source.get("type") == "upload" and upload_path is not None:
        target = uploads / f"input{upload_path.suffix.lower()}"
        shutil.move(str(upload_path), str(target))
        srt_source = source.get("srtPath")
        if srt_source and Path(srt_source).is_file():
            shutil.move(str(srt_source), str(uploads / "input.srt"))
        return target

    url = str(source.get("url", "")).strip()
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise AdapterError("INVALID_URL", "链接不正确，请填写以 http:// 或 https:// 开头的公开视频地址。")
    suffix = Path(parsed.path).suffix.lower()
    if suffix not in VIDEO_EXT:
        suffix = ".mp4"
    target = uploads / f"input{suffix}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "AutoClipWeb/1.0"})
        with urllib.request.urlopen(req, timeout=config.RETRY_URL_TIMEOUT_SEC) as response, target.open("wb") as out:
            shutil.copyfileobj(response, out, length=1024 * 1024)
    except Exception as exc:  # noqa: BLE001 - 统一转换为中文错误
        raise AdapterError("URL_UNREACHABLE", "视频链接无法访问，请确认是公开可访问地址，或改用上传方式。") from exc
    if target.stat().st_size == 0:
        raise AdapterError("URL_EMPTY", "下载到的视频为空，请检查链接或改用上传方式。")
    return target


def _json_objects(text: str) -> list[Any]:
    """从混合文本中提取所有完整 JSON 值（含嵌套对象），避免非贪婪正则截断。"""
    decoder = json.JSONDecoder()
    objects: list[Any] = []
    for match in re.finditer(r"[{[]", text):
        try:
            value, _ = decoder.raw_decode(text, match.start())
        except json.JSONDecodeError:
            continue
        objects.append(value)
    return objects


def _walk(value: Any) -> Iterator[Any]:
    yield value
    if isinstance(value, dict):
        for item in value.values():
            yield from _walk(item)
    elif isinstance(value, list):
        for item in value:
            yield from _walk(item)


def _valid_id(value: Any) -> str | None:
    if isinstance(value, (str, int)) and not isinstance(value, bool):
        text = str(value).strip()
        if text and len(text) <= 200:
            return text
    return None


def _extract_project_id(stdout: str) -> str | None:
    """在任意嵌套层级的 JSON 中查找项目 ID；最后才回退到纯文本匹配。"""
    values = _json_objects(stdout)
    for value in values:
        for node in _walk(value):
            if not isinstance(node, dict):
                continue
            for key in _PROJECT_ID_KEYS:
                found = _valid_id(node.get(key))
                if found:
                    return found
    # 通用 id 字段只在看起来像项目结果的对象中采纳，避免误把片段 id 当项目 id。
    project_markers = set(_METADATA_LIST_KEYS) | {"project_dir", "output_dir", "platform"}
    for value in values:
        for node in _walk(value):
            if not isinstance(node, dict) or not project_markers.intersection(node):
                continue
            for key in _WEAK_ID_KEYS:
                found = _valid_id(node.get(key))
                if found:
                    return found
    text_match = re.search(
        r"(?:project[_\s-]?id|task[_\s-]?id)\s*[:=]\s*[\"']?([A-Za-z0-9_.:-]+)",
        stdout,
        flags=re.IGNORECASE,
    )
    return text_match.group(1) if text_match else None


def _parse_duration(value: Any) -> float | None:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value) if value >= 0 else None
    text = str(value).strip()
    if not text:
        return None
    if ":" in text:
        parts = text.split(":")
        try:
            numbers = [float(p) for p in parts]
        except ValueError:
            return None
        total = 0.0
        for number in numbers:
            total = total * 60 + number
        return total if total > 0 else None
    match = re.match(r"^([\d.]+)", text)
    if not match:
        return None
    try:
        number = float(match.group(1))
    except ValueError:
        return None
    return number if number > 0 else None


def _parse_score(value: Any) -> float | None:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    match = re.search(r"-?\d+(?:\.\d+)?", str(value))
    return float(match.group(0)) if match else None


def _canonical_platform(value: Any) -> str | None:
    text = str(value or "").strip().lower().replace(" ", "_").replace("-", "_")
    aliases = {
        "xhs": "xiaohongshu",
        "redbook": "xiaohongshu",
        "tik_tok": "tiktok",
        "yt_shorts": "shorts",
        "youtube_shorts": "shorts",
        "instagram_reels": "reels",
        "instagramreels": "reels",
        "youtube_long": "youtube",
        "b站": "bilibili",
        "bili": "bilibili",
    }
    text = aliases.get(text, text)
    if text in config.KNOWN_PLATFORMS:
        return text
    for key, (upstream, _) in config.PLATFORM_MAP.items():
        if text == upstream.lower().replace(" ", "_"):
            return key
    return None


def _extract_clip_metadata(stdout: str) -> list[dict[str, Any]]:
    """解析 produce --json 中的候选片段元数据；无字段时返回空列表。"""
    records: list[dict[str, Any]] = []
    # AutoClip v1.5.8 真实输出：outputs[] 里是 strategy_id / result / post。
    # 先解析这一层，保证前端拿到的标题、时长、画幅来自真实成片而非模板。
    for value in _json_objects(stdout):
        if not isinstance(value, dict) or not isinstance(value.get("outputs"), list):
            continue
        for item in value["outputs"]:
            if not isinstance(item, dict):
                continue
            result = item.get("result") if isinstance(item.get("result"), dict) else {}
            post = item.get("post") if isinstance(item.get("post"), dict) else {}
            width, height = result.get("width"), result.get("height")
            ratio = f"{width}:{height}" if width and height else ""
            tags = post.get("tags") or post.get("hashtags") or []
            if isinstance(tags, str):
                tags = [tag.strip() for tag in re.split(r"[,，\s]+", tags) if tag.strip()]
            if not isinstance(tags, list):
                tags = []
            records.append(
                {
                    "platform": _canonical_platform(item.get("strategy_id") or item.get("platform")),
                    "durationSec": _parse_duration(result.get("duration")),
                    "score": None,
                    "title": str(post.get("title") or "").strip(),
                    "description": str(post.get("description") or "").strip(),
                    "hashtags": [str(tag).strip() for tag in tags if str(tag).strip()],
                    "aspectRatio": ratio,
                }
            )
    for value in _json_objects(stdout):
        nodes: list[Any] = []
        if isinstance(value, dict):
            for key in _METADATA_LIST_KEYS:
                if isinstance(value.get(key), list):
                    nodes.extend(value[key])
            if any(key in value for key in ("score", "duration", "durationSec", "title", "clip_id", "clipId")):
                nodes.append(value)
        for node in nodes:
            if not isinstance(node, dict):
                continue
            hashtags = node.get("hashtags") or node.get("tags") or []
            if isinstance(hashtags, str):
                hashtags = [tag.strip() for tag in re.split(r"[,，\s]+", hashtags) if tag.strip()]
            if not isinstance(hashtags, list):
                hashtags = []
            records.append(
                {
                    "platform": _canonical_platform(
                        node.get("platform") or node.get("platform_name") or node.get("site")
                    ),
                    "durationSec": _parse_duration(
                        node.get("durationSec")
                        or node.get("duration")
                        or node.get("duration_sec")
                        or node.get("length")
                    ),
                    "score": _parse_score(node.get("score") or node.get("rank_score") or node.get("rating")),
                    "title": str(node.get("title") or node.get("name") or "").strip(),
                    "description": str(
                        node.get("description") or node.get("desc") or node.get("summary") or ""
                    ).strip(),
                    "hashtags": [str(tag).strip() for tag in hashtags if str(tag).strip()],
                    "aspectRatio": str(
                        node.get("aspectRatio") or node.get("aspect_ratio") or node.get("ratio") or ""
                    ).strip(),
                }
            )
    # 同一段 stdout 可能同时命中外层列表和内层对象，按内容去重且保留首次出现顺序。
    unique: list[dict[str, Any]] = []
    seen: set[str] = set()
    for record in records:
        fingerprint = json.dumps(record, ensure_ascii=False, sort_keys=True)
        if fingerprint not in seen:
            seen.add(fingerprint)
            unique.append(record)
    return unique


def _ffprobe_bin() -> str | None:
    configured = os.getenv("AUTOCLIP_FFPROBE_BIN", "").strip()
    if configured:
        return configured if Path(configured).exists() else shutil.which(configured)
    system = shutil.which("ffprobe")
    if system:
        return system
    packaged = config.ROOT / "node_modules" / "ffprobe-static" / "bin"
    for candidate in sorted(packaged.glob("*/x64/ffprobe*")):
        if candidate.is_file():
            return str(candidate)
    return None


def _probe_media(path: Path) -> dict[str, Any]:
    """用 ffprobe 补测时长与实际画幅；不可用时返回空值，不臆造。"""
    binary = _ffprobe_bin()
    if not binary:
        return {}
    try:
        result = subprocess.run(
            [
                binary,
                "-v",
                "error",
                "-show_entries",
                "format=duration:stream=width,height",
                "-of",
                "json",
                str(path),
            ],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
        data = json.loads(result.stdout or "{}")
    except (OSError, subprocess.SubprocessError, json.JSONDecodeError):
        return {}
    duration = None
    try:
        duration = float(data.get("format", {}).get("duration"))
    except (TypeError, ValueError):
        duration = None
    width = height = 0
    for stream in data.get("streams", []):
        if isinstance(stream, dict) and stream.get("width") and stream.get("height"):
            width, height = int(stream["width"]), int(stream["height"])
            break
    return {
        "durationSec": duration if duration and duration > 0 else None,
        "width": width,
        "height": height,
    }


def _find_assets(root: Path) -> tuple[list[Path], list[Path]]:
    """只收集真实引擎的成片目录，避免把临时/缓存片段当成结果。"""
    # 真实 CLI 的 --data-dir <task_dir> 会把项目放在 projects/<project_id>/output/ 下。
    studios = [root / "output" / "studio", *sorted((root / "projects").glob("*/output/studio"))]
    covers = [root / "output" / "covers", *sorted((root / "projects").glob("*/output/covers"))]
    search = [path for path in studios if path.is_dir()]
    image_search = [path for path in covers if path.is_dir()] + search
    videos = sorted(
        p for base in search for p in base.rglob("*")
        if p.is_file() and p.suffix.lower() in VIDEO_EXT
    )
    images = sorted(
        p for base in image_search for p in base.rglob("*")
        if p.is_file() and p.suffix.lower() in IMAGE_EXT
    )
    return videos, images


def _thumbnail_for(video: Path, images: list[Path]) -> Path | None:
    stem = video.stem.lower()
    for image in images:
        if stem in image.stem.lower() or image.stem.lower() in stem:
            return image
    return images[0] if images else None


def _copywriting(clip_id: str, platform: str, rank: int, meta: dict[str, Any] | None = None) -> dict[str, Any]:
    meta = meta or {}
    label = config.PLATFORM_LABELS.get(platform, platform)
    title = str(meta.get("title") or "").strip()
    description = str(meta.get("description") or "").strip()
    hashtags = meta.get("hashtags") if isinstance(meta.get("hashtags"), list) else []
    # 真实引擎常返回标题但简介为空；标题本身是有效的上游文案，应保留。
    if title:
        return {"title": title, "description": description, "hashtags": [str(t) for t in hashtags]}
    # 上游未提供文案时明确标注待人工补充，不把模板文字伪装成引擎文案。
    return {
        "title": f"{label} 片段 {rank}（文案待人工核对）",
        "description": "出片引擎未提供该片段文案，请下载后人工检查并补充；发布前请确认字幕、取景与版权。",
        "hashtags": [],
    }


def _normalize_clips(
    task_id: str,
    assets_by_platform: dict[str, dict[str, list[Path]]],
    meta_by_platform: dict[str, list[dict[str, Any]]],
) -> tuple[list[dict[str, Any]], dict[str, list[tuple[Path, Path | None, dict[str, Any]]]]]:
    """按真实产出平台归一化，不使用轮转分配或臆造元数据。"""
    clips_dir = task_manager.store.task_dir(task_id) / "clips"
    clips_dir.mkdir(exist_ok=True)
    clips: list[dict[str, Any]] = []
    grouped: dict[str, list[tuple[Path, Path | None, dict[str, Any]]]] = defaultdict(list)

    for produced_platform, assets in assets_by_platform.items():
        videos = assets.get("videos", [])
        images = assets.get("images", [])
        meta_list = meta_by_platform.get(produced_platform, [])
        for rank, source_video in enumerate(
            videos[: config.MAX_CLIPS_PER_PLATFORM], start=1
        ):
            meta = meta_list[rank - 1] if rank - 1 < len(meta_list) else {}
            reported = meta.get("platform")
            platform = reported or produced_platform
            # produce 对 shorts 使用上游 youtube 枚举，此时以调用平台为准避免误标。
            if platform == "youtube" and produced_platform == "shorts":
                platform = "shorts"
            if platform not in config.KNOWN_PLATFORMS:
                platform = produced_platform

            probe = _probe_media(source_video)
            duration = meta.get("durationSec") or probe.get("durationSec")
            ratio = meta.get("aspectRatio")
            str_ratio = str(ratio or "")
            if not _RATIO_RE.match(str_ratio):
                width, height = probe.get("width") or 0, probe.get("height") or 0
                str_ratio = f"{width}:{height}" if width and height else config.PLATFORM_RATIO.get(platform, "9:16")
            # 前端 DTO 只约定 9:16 / 16:9；把真实像素画幅（如 1080:1920）归一化。
            if _RATIO_RE.match(str_ratio):
                width, height = (int(part) for part in str_ratio.split(":"))
                if width and height:
                    str_ratio = "9:16" if height > width else "16:9" if width > height else str_ratio
            ratio = str_ratio
            score = meta.get("score")

            clip_id = f"{platform}_{rank}"
            out_video = clips_dir / f"{clip_id}.mp4"
            shutil.copy2(source_video, out_video)
            thumbnail = _thumbnail_for(source_video, images)
            out_image: Path | None = None
            if thumbnail:
                out_image = clips_dir / f"{clip_id}.jpg"
                shutil.copy2(thumbnail, out_image)
            copy = _copywriting(clip_id, platform, rank, meta)
            clips.append(
                {
                    "clipId": clip_id,
                    "platform": platform,
                    "aspectRatio": str(ratio),
                    # -1 表示未能探测，前端显示“待确认”，不伪装成 0 秒。
                    "durationSec": round(float(duration)) if duration else -1,
                    "thumbnailUrl": f"/api/tasks/{task_id}/clips/{clip_id}/thumbnail" if out_image else "",
                    "videoUrl": f"/api/tasks/{task_id}/clips/{clip_id}/video",
                    "title": copy["title"],
                    "description": copy["description"],
                    "hashtags": copy["hashtags"],
                    # 上游未提供评分时为 0；测试通过 score 值验证来源。
                    "score": float(score) if score is not None else 0,
                    "rank": rank,
                }
            )
            grouped[platform].append((out_video, out_image, copy))
    return clips, dict(grouped)


def _disable_branding_outro(task_dir: Path) -> None:
    """随任务下发引擎的 output-branding 配置，关闭成片末尾的 AutoClip 推广帧。

    引擎 CLI 的 ``--data-dir <task_dir>`` 会让 output_branding.get_data_directory()
    指向 task_dir，因此把 enabled=false 写到这里即可对所有 produce/outputs 调用生效；
    不修改上游引擎源码，升级引擎也不会丢失该设置。
    """
    try:
        (task_dir / "output-branding.json").write_text(
            json.dumps({"enabled": False}, ensure_ascii=False), encoding="utf-8"
        )
    except OSError:
        # 配置写失败不应中断出片；仅记录，引擎会退回默认（带推广帧）。
        pass


def _link_whisper_models(task_dir: Path) -> None:
    """把全局预下载的 Whisper 模型目录软链到任务目录，避免每个任务重复下载。

    引擎 CLI 的 ``--data-dir <task_dir>`` 会把模型目录定为 ``<task_dir>/whisper-models``；
    这里将其指向全局共享目录（一次下载、所有任务复用），且不影响无字幕任务以外的情况。
    全局目录不存在时跳过——此时有 SRT 的任务仍正常，仅无字幕任务需要引擎自行下载。
    """
    global_dir = Path(os.getenv("AUTOCLIP_WHISPER_MODELS_GLOBAL", "/opt/autoclip/whisper-models-global"))
    if not global_dir.is_dir():
        return
    link = task_dir / "whisper-models"
    try:
        if link.is_symlink() or link.exists():
            return
        link.symlink_to(global_dir, target_is_directory=True)
    except OSError:
        pass


def run_pipeline(task_id: str, source: dict[str, Any], platforms: list[str], upload_path: Path | None) -> None:
    """按阶段执行真实出片；每步写回任务状态供前端轮询。"""
    store = task_manager.store
    task_dir = store.task_dir(task_id)
    _disable_branding_outro(task_dir)
    _link_whisper_models(task_dir)
    worked = [p for p in platforms if p in config.KNOWN_PLATFORMS]
    if not worked:
        raise AdapterError("NO_PLATFORM", "请至少选择一个受支持的平台。")

    store.set_stage(task_id, "received", 10, "正在接收并校验素材…")
    video = prepare_source(task_id, source, upload_path)

    store.set_stage(task_id, "transcribe", 25, "正在识别语音或读取字幕…")
    srt_files = sorted(video.parent.glob("*.srt"))
    srt_arg = ["--srt", str(srt_files[0])] if srt_files else []

    store.set_stage(task_id, "select", 45, "正在挑选高光片段…")
    assets_by_platform: dict[str, dict[str, list[Path]]] = {}
    meta_by_platform: dict[str, list[dict[str, Any]]] = {}
    seen_videos: set[Path] = set()
    seen_images: set[Path] = set()
    for platform in worked:
        upstream_platform, style = config.PLATFORM_MAP[platform]
        # --data-dir 必须在子命令之前；真实 CLI 会把项目目录建在此处，
        # 否则产物落到全局数据目录，前端的 _find_assets 扫描不到成片。
        args = ["--data-dir", str(task_dir), "produce", str(video), "--platform", upstream_platform, *srt_arg]
        if style:
            args += ["--portrait-style", style]
        args += ["--json"]
        stdout = _run_cli(args, task_id, task_dir)
        project_id = _extract_project_id(stdout)
        meta_by_platform[platform] = _extract_clip_metadata(stdout)
        if project_id:
            # 注意：v1.5.8 的 outputs 始终输出 JSON，不接受 --json 参数。
            _run_cli(
                ["--data-dir", str(task_dir), "outputs", project_id, "--export-kits"],
                task_id,
                task_dir,
            )
        else:
            _log(task_id, f"WARN: 未从 produce 输出解析到 project id，platform={platform}")

        # 每个 produce/outputs 调用后新增的文件归属于本次平台，避免按序号轮转误标。
        all_videos, all_images = _find_assets(task_dir)
        fresh_videos = [
            path
            for path in all_videos
            if path not in seen_videos and path != video and path.parent.name != "source"
        ]
        fresh_images = [path for path in all_images if path not in seen_images]
        assets_by_platform[platform] = {"videos": fresh_videos, "images": fresh_images}
        seen_videos.update(fresh_videos)
        seen_images.update(fresh_images)

    store.set_stage(task_id, "frame", 65, "正在按平台画幅取景…")
    clips, grouped = _normalize_clips(task_id, assets_by_platform, meta_by_platform)
    if not clips:
        raise AdapterError(
            "NO_OUTPUT",
            "出片引擎已运行，但未找到可展示的成片文件；请检查引擎配置或联系管理员。",
        )

    store.set_stage(task_id, "package", 85, "正在生成封面、文案与发布包…")
    (task_dir / "clips" / "clips.json").write_text(
        json.dumps({"clips": clips}, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    _build_package(task_dir, grouped)
    # 历史页摘要：取第一条短片的标题与封面（优先有封面的那条），让任务一眼可辨。
    preview = next((c for c in clips if c.get("thumbnailUrl")), clips[0])
    summary = {
        "title": preview.get("title", ""),
        "thumbnailUrl": preview.get("thumbnailUrl", ""),
    }
    store.succeed(task_id, worked, len(clips), summary)


def _build_package(task_dir: Path, grouped: dict[str, list[tuple[Path, Path | None, dict[str, Any]]]]) -> None:
    package = task_dir / "release-kit.zip"
    with zipfile.ZipFile(package, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(
            "使用说明.txt",
            "发布前请人工检查字幕、取景与内容完整性，并确认素材版权。\n",
        )
        for platform, items in grouped.items():
            label = config.PLATFORM_LABELS.get(platform, platform)
            for video, image, copy in items:
                stem = video.stem
                archive.write(video, f"{label}_{stem}/video.mp4")
                if image:
                    archive.write(image, f"{label}_{stem}/cover.jpg")
                description = str(copy.get("description") or "").strip() or "简介未提供，发布前请补充。"
                hashtags = [str(tag) for tag in (copy.get("hashtags") or []) if str(tag).strip()]
                topics = " ".join("#" + tag for tag in hashtags) or "话题未提供，发布前请补充。"
                archive.writestr(
                    f"{label}_{stem}/copy.txt",
                    f"标题：{copy['title']}\n简介：{description}\n话题：{topics}\n",
                )


def load_clips(task_id: str) -> list[dict[str, Any]]:
    path = task_manager.store.task_dir(task_id) / "clips" / "clips.json"
    if not path.exists():
        return []
    try:
        return json.loads(path.read_text(encoding="utf-8")).get("clips", [])
    except (OSError, json.JSONDecodeError):
        return []
