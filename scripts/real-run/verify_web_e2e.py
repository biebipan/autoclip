#!/usr/bin/env python3
"""真实出片 Web 端到端验证（可复现）。

前置条件：
  1) LLM 测试替身已启动：python3 scripts/real-run/llm_stub.py --port 8765
  2) 真实 autoclip 引擎已就绪（本实验环境放在 /tmp/autoclip-upstream + /tmp/ac-deps）
  3) 测试视频与 SRT 已生成（见 implementation.md 的复现命令）

本脚本只通过 HTTP API 操作，不直接调用引擎 CLI；验证的是 Web 站真实主路径。
"""
from __future__ import annotations

import json
import os
import sys
import time
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

# config / adapter 在 import 时读环境变量，必须先设置。
os.environ.setdefault("AUTOCLIP_BIN", str(ROOT / "scripts/real-run/autoclip-bin.sh"))
os.environ.setdefault("AUTOCLIP_DATA_DIR", str(ROOT / "data/realrun"))
os.environ.setdefault("AUTOCLIP_UPLOAD_DIR", str(ROOT / "data/realrun/uploads"))

from fastapi.testclient import TestClient  # noqa: E402

from server.app import app  # noqa: E402


def main() -> int:
    video = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/ac-real-input/长视频测试素材.mp4")
    srt = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("/tmp/ac-real-input/长视频测试素材.srt")
    client = TestClient(app)

    health = client.get("/api/health")
    print("HEALTH", health.status_code, json.dumps(health.json(), ensure_ascii=False))
    if health.status_code != 200:
        return 1

    with video.open("rb") as vf, srt.open("rb") as sf:
        created = client.post(
            "/api/tasks/upload",
            files=[("file", (video.name, vf, "video/mp4")), ("srt", (srt.name, sf, "application/x-subrip"))],
            data={"platforms": json.dumps(["douyin", "xiaohongshu"])},
            timeout=120,
        )
    print("CREATE", created.status_code, json.dumps(created.json(), ensure_ascii=False))
    if created.status_code != 200:
        return 2
    task_id = created.json()["taskId"]

    deadline = time.monotonic() + 600
    last: dict = {}
    while time.monotonic() < deadline:
        last = client.get(f"/api/tasks/{task_id}").json()
        print("POLL", last.get("status"), last.get("stage"), last.get("progress"), last.get("message"))
        if last.get("status") in ("succeeded", "failed"):
            break
        time.sleep(3)
    if last.get("status") != "succeeded":
        print("FAILED", json.dumps(last, ensure_ascii=False))
        return 3

    clips_resp = client.get(f"/api/tasks/{task_id}/clips")
    clips = clips_resp.json().get("clips", [])
    print("CLIPS", clips_resp.status_code, "count=", len(clips))
    print("PLATFORMS", sorted({c["platform"] for c in clips}))
    print("DURATIONS", [c["durationSec"] for c in clips[:10]])
    print("RATIOS", sorted({c["aspectRatio"] for c in clips}))
    print("SAMPLE_TITLE", clips[0]["title"] if clips else "")

    package = client.get(f"/api/tasks/{task_id}/package", timeout=180)
    print("PACKAGE", package.status_code, package.headers.get("content-type"), len(package.content))
    if package.status_code != 200 or not package.content.startswith(b"PK"):
        return 4
    out = ROOT / "evidence/real-run/web-release-kit.zip"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(package.content)
    with zipfile.ZipFile(out) as archive:
        names = archive.namelist()
        print("ZIP_ENTRIES", len(names))
        print("ZIP_SAMPLE", names[:6])

    report = {
        "taskId": task_id,
        "status": last["status"],
        "resultSummary": last.get("resultSummary"),
        "clipCount": len(clips),
        "platforms": sorted({c["platform"] for c in clips}),
        "aspectRatios": sorted({c["aspectRatio"] for c in clips}),
        "durations": [c["durationSec"] for c in clips],
        "packageBytes": len(package.content),
        "zipEntries": len(names),
    }
    (ROOT / "evidence/real-run/web-e2e.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print("E2E_OK", json.dumps(report, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
