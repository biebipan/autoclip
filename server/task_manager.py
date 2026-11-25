"""任务状态机：进程内队列 + data/tasks/<id>/state.json 持久化。"""
from __future__ import annotations

import json
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

from . import config


class TaskStore:
    def __init__(self) -> None:
        config.ensure_dirs()
        self._lock = threading.RLock()
        self._pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="autoclip-worker")
        self._recover()

    def _path(self, task_id: str) -> Path:
        return config.TASKS_DIR / task_id / "state.json"

    def _recover(self) -> None:
        """服务重启后不再留下永久 loading，未完成任务标记失败并提示重试。"""
        for state_file in config.TASKS_DIR.glob("*/state.json"):
            try:
                data = json.loads(state_file.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            if data.get("status") in ("queued", "running"):
                data["status"] = "failed"
                data["error"] = {
                    "code": "SERVER_RESTARTED",
                    "zhMessage": "服务重启中断了任务，请重新生成。",
                }
                data["message"] = "服务重启，任务已中断"
                state_file.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def create(self) -> dict[str, Any]:
        now = datetime.now(timezone.utc).isoformat()
        task = {
            "taskId": f"tsk_{datetime.now().strftime('%Y%m%d')}_{uuid.uuid4().hex[:8]}",
            "status": "queued",
            "stage": "received",
            "progress": 0,
            "message": "任务已排队，等待处理…",
            "createdAt": now,
        }
        self.save(task)
        return task

    def save(self, task: dict[str, Any]) -> None:
        with self._lock:
            task_dir = config.TASKS_DIR / task["taskId"]
            task_dir.mkdir(parents=True, exist_ok=True)
            self._path(task["taskId"]).write_text(
                json.dumps(task, ensure_ascii=False, indent=2), encoding="utf-8"
            )

    def get(self, task_id: str) -> dict[str, Any] | None:
        if not task_id or "/" in task_id or ".." in task_id:
            return None
        path = self._path(task_id)
        if not path.exists():
            return None
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return None

    def task_dir(self, task_id: str) -> Path:
        return config.TASKS_DIR / task_id

    def list(self, limit: int = 100) -> list[dict[str, Any]]:
        """按创建时间倒序返回任务摘要，供历史记录页展示。

        只读取 state.json，不加载产物，避免列表接口随视频体积变慢。
        """
        items: list[dict[str, Any]] = []
        for state_file in config.TASKS_DIR.glob("*/state.json"):
            try:
                data = json.loads(state_file.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            task_id = data.get("taskId") or state_file.parent.name
            items.append(
                {
                    "taskId": task_id,
                    "status": data.get("status", "failed"),
                    "stage": data.get("stage", "received"),
                    "progress": data.get("progress", 0),
                    "message": data.get("message", ""),
                    "createdAt": data.get("createdAt", ""),
                    "resultSummary": data.get("resultSummary"),
                }
            )
        items.sort(key=lambda t: (t.get("createdAt") or ""), reverse=True)
        return items[:limit]

    def submit(self, task_id: str, worker: Callable[[dict[str, Any]], None]) -> None:
        def wrapper() -> None:
            task = self.get(task_id)
            if not task:
                return
            task["status"] = "running"
            self.save(task)
            try:
                worker(task)
            except Exception as exc:  # noqa: BLE001 - 单任务失败必须隔离，不能抛出到进程外
                task = self.get(task_id) or task
                code = getattr(exc, "code", "ENGINE_FAILED")
                zh_message = getattr(exc, "zhMessage", None) or "出片引擎处理失败，请检查素材后重试。"
                task["status"] = "failed"
                task["error"] = {"code": code, "zhMessage": zh_message}
                task["message"] = zh_message
                self.save(task)

        self._pool.submit(wrapper)

    def set_stage(
        self,
        task_id: str,
        stage: str,
        progress: int,
        message: str,
        status: str = "running",
    ) -> None:
        task = self.get(task_id)
        if not task:
            return
        task["stage"] = stage
        task["progress"] = progress
        task["message"] = message
        task["status"] = status
        self.save(task)

    def fail(self, task_id: str, code: str, zh_message: str) -> None:
        task = self.get(task_id)
        if not task:
            return
        task["status"] = "failed"
        task["stage"] = task["stage"]
        task["error"] = {"code": code, "zhMessage": zh_message}
        task["message"] = zh_message
        self.save(task)

    def succeed(
        self,
        task_id: str,
        platforms: list[str],
        clip_count: int,
        summary: dict[str, Any] | None = None,
    ) -> None:
        task = self.get(task_id)
        if not task:
            return
        task["status"] = "succeeded"
        task["stage"] = "done"
        task["progress"] = 100
        task["message"] = "短片已生成"
        result = {"platforms": platforms, "clipCount": clip_count}
        if summary:
            # 历史页用第一条短片标题与封面缩略图摘要任务内容，便于辨认。
            result.update(summary)
            if summary.get("title"):
                task["message"] = summary["title"]
        task["resultSummary"] = result
        self.save(task)


store = TaskStore()


def sleep_heartbeat(seconds: float = 0.2) -> None:
    """给单 worker 一个可预测的让出点，便于阶段状态被轮询看到。"""
    time.sleep(seconds)
