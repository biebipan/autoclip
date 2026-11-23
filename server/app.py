"""薄编排服务：任务、状态、静态资源与 ZIP 下载；不实现视频处理能力。"""
from __future__ import annotations

import json
import os
import re
import tempfile
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse

from . import adapter, config
from .adapter import AdapterError
from .task_manager import store

app = FastAPI(title="AutoClip Web 编排服务", version="1.0.0")

if config.ALLOWED_ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.ALLOWED_ORIGINS,
        allow_credentials=False,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )


def zh_error(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "zhMessage": message})


@app.get("/api/health")
def health() -> JSONResponse:
    version = config.engine_version()
    if version is None:
        return JSONResponse(
            status_code=503,
            content={"status": "unavailable", "engine": "autoclip", "version": None},
        )
    return JSONResponse(content={"status": "ok", "engine": "autoclip", "version": version})


def _validate_platforms(raw: Any) -> list[str]:
    if not isinstance(raw, list) or not raw:
        raise zh_error(400, "NO_PLATFORM", "请至少选择一个平台。")
    platforms = [str(p) for p in raw if str(p) in config.KNOWN_PLATFORMS]
    if not platforms:
        raise zh_error(400, "NO_PLATFORM", "所选平台不受支持，请返回首页重新选择。")
    return list(dict.fromkeys(platforms))


def _start_task(source: dict[str, Any], platforms: list[str], upload_path: Path | None) -> dict[str, Any]:
    task = store.create()
    store.submit(
        task["taskId"],
        lambda current: adapter.run_pipeline(current["taskId"], source, platforms, upload_path),
    )
    return store.get(task["taskId"]) or task


@app.post("/api/tasks")
async def create_task(request: Request) -> JSONResponse:
    try:
        body = await request.json()
    except Exception as exc:  # noqa: BLE001
        raise zh_error(400, "BAD_JSON", "请求格式不正确，请返回首页重试。") from exc
    source = body.get("source") if isinstance(body, dict) else None
    if not isinstance(source, dict) or source.get("type") != "url":
        raise zh_error(400, "INVALID_SOURCE", "请提供有效的视频链接。")
    platforms = _validate_platforms(body.get("platforms"))
    options = body.get("options") if isinstance(body.get("options"), dict) else {}
    return JSONResponse(_start_task({"type": "url", "url": source.get("url", "")}, platforms, None))


@app.post("/api/tasks/upload")
async def upload_task(
    file: UploadFile = File(...),
    platforms: str = Form(...),
    options: str = Form("{}"),
    srt: UploadFile = File(None),
) -> JSONResponse:
    filename = file.filename or "input.mp4"
    if Path(filename).suffix.lower() not in adapter.VIDEO_EXT:
        raise zh_error(400, "BAD_FILE_TYPE", "只支持 mp4 / mov / webm / mkv 视频文件。")
    try:
        raw_platforms = json.loads(platforms)
    except json.JSONDecodeError as exc:
        raise zh_error(400, "BAD_PLATFORMS", "平台参数格式不正确，请返回首页重试。") from exc
    validated = _validate_platforms(raw_platforms)

    config.ensure_dirs()
    max_bytes = config.MAX_UPLOAD_MB * 1024 * 1024
    with tempfile.NamedTemporaryFile(
        dir=str(config.UPLOAD_DIR), suffix=Path(filename).suffix.lower(), delete=False
    ) as tmp:
        total = 0
        while True:
            chunk = await file.read(1024 * 1024)
            if not chunk:
                break
            total += len(chunk)
            if total > max_bytes:
                tmp.close()
                Path(tmp.name).unlink(missing_ok=True)
                raise zh_error(413, "FILE_TOO_LARGE", f"文件超过 {config.MAX_UPLOAD_MB} MB，请压缩后重试。")
            tmp.write(chunk)
        upload_path = Path(tmp.name)

    # 可选字幕：真实引擎在没有本地 Whisper / 云端转写配置时必须依赖 SRT。
    srt_path: Path | None = None
    if srt is not None and srt.filename:
        if Path(srt.filename).suffix.lower() != ".srt":
            upload_path.unlink(missing_ok=True)
            raise zh_error(400, "BAD_SRT_TYPE", "字幕文件只支持 .srt 格式。")
        with tempfile.NamedTemporaryFile(
            dir=str(config.UPLOAD_DIR), suffix=".srt", delete=False
        ) as srt_tmp:
            srt_tmp.write(await srt.read(2 * 1024 * 1024))
            srt_path = Path(srt_tmp.name)
    # 选项只在服务端解析，语义由 adapter 消费，不下发到前端
    try:
        _ = json.loads(options)
    except json.JSONDecodeError:
        pass
    source: dict[str, Any] = {"type": "upload"}
    if srt_path is not None:
        source["srtPath"] = str(srt_path)
    return JSONResponse(_start_task(source, validated, upload_path))


@app.get("/api/tasks")
def list_tasks() -> dict[str, Any]:
    """历史任务列表（倒序），供历史记录页展示。"""
    return {"tasks": store.list()}


@app.get("/api/tasks/{task_id}")
def get_task(task_id: str) -> dict[str, Any]:
    task = store.get(task_id)
    if not task:
        raise zh_error(404, "TASK_NOT_FOUND", "找不到该任务，请返回首页重新生成。")
    return task


@app.get("/api/tasks/{task_id}/clips")
def get_clips(task_id: str) -> dict[str, Any]:
    if not store.get(task_id):
        raise zh_error(404, "TASK_NOT_FOUND", "找不到该任务，请返回首页重新生成。")
    return {"clips": adapter.load_clips(task_id)}


def _find_clip_file(task_id: str, clip_id: str, suffix: str) -> Path:
    if not re.fullmatch(r"[A-Za-z0-9_-]+", clip_id):
        raise zh_error(400, "BAD_CLIP_ID", "片段编号不正确。")
    path = store.task_dir(task_id) / "clips" / f"{clip_id}{suffix}"
    if not path.exists():
        raise zh_error(404, "CLIP_NOT_FOUND", "找不到该短片，请返回结果页刷新。")
    return path


@app.get("/api/tasks/{task_id}/clips/{clip_id}/video")
def clip_video(task_id: str, clip_id: str, request: Request) -> Response:
    path = _find_clip_file(task_id, clip_id, ".mp4")
    size = path.stat().st_size
    range_header = request.headers.get("range")
    if range_header:
        match = re.match(r"bytes=(\d+)-(\d*)", range_header.strip())
        if match:
            start = int(match.group(1))
            end = int(match.group(2)) if match.group(2) else size - 1
            end = min(end, size - 1)
            if start > end or start >= size:
                return Response(status_code=416, headers={"Content-Range": f"bytes */{size}"})
            length = end - start + 1

            def stream() -> Any:
                with path.open("rb") as fh:
                    fh.seek(start)
                    remaining = length
                    while remaining > 0:
                        chunk = fh.read(min(64 * 1024, remaining))
                        if not chunk:
                            break
                        remaining -= len(chunk)
                        yield chunk

            return StreamingResponse(
                stream(),
                status_code=206,
                media_type="video/mp4",
                headers={
                    "Content-Range": f"bytes {start}-{end}/{size}",
                    "Accept-Ranges": "bytes",
                    "Content-Length": str(length),
                },
            )
    return FileResponse(path, media_type="video/mp4", headers={"Accept-Ranges": "bytes"})


@app.get("/api/tasks/{task_id}/clips/{clip_id}/thumbnail")
def clip_thumbnail(task_id: str, clip_id: str) -> FileResponse:
    return FileResponse(_find_clip_file(task_id, clip_id, ".jpg"), media_type="image/jpeg")


@app.get("/api/tasks/{task_id}/package")
def download_package(task_id: str) -> FileResponse:
    task = store.get(task_id)
    if not task:
        raise zh_error(404, "TASK_NOT_FOUND", "找不到该任务，请返回首页重新生成。")
    if task.get("status") != "succeeded":
        raise zh_error(409, "NOT_READY", "发布包还没准备好，请等待任务完成后重试。")
    path = store.task_dir(task_id) / "release-kit.zip"
    if not path.exists():
        raise zh_error(404, "PACKAGE_MISSING", "发布包不存在，请重新生成。")
    return FileResponse(
        path,
        media_type="application/zip",
        filename=f"autoclip-{task_id}-发布包.zip",
    )


@app.exception_handler(AdapterError)
async def adapter_error_handler(request: Request, exc: AdapterError) -> JSONResponse:
    return JSONResponse(
        status_code=500,
        content={"code": exc.code, "zhMessage": exc.zh_message},
    )
