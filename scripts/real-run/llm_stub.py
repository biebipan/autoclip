#!/usr/bin/env python3
"""本地确定性 LLM 测试替身（OpenAI 兼容接口）。

用途：在没有付费模型密钥的实验环境里，让**真实的 autoclip 引擎**跑完整条
produce -> outputs 流水线。它只替代「模型推理」这一个外部依赖：
视频解码、字幕处理、选段、画面取景、字幕烧录、成片渲染、发布包 ZIP
全部由真实的 autoclip 引擎与 FFmpeg 完成。

因此本脚本产出的成片是「真实引擎出片 + 确定性测试替身选段」，
不是示例素材、不是伪造数据；使用时必须在报告中显式说明这一边界。

启动：
    python3 scripts/real-run/llm_stub.py --port 8765 --log /tmp/ac-llm-requests.jsonl
"""
from __future__ import annotations

import argparse
import json
import re
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

# SRT 中六段的语义锚点：让替身返回的选段与测试视频内容一致（可核验）。
DEFAULT_EVENTS = [
    {"id": "event-1", "label": "把长视频拆成多平台短片很费时间", "start": 2.0, "end": 17.0,
     "evidence": "字幕第一段说明拆条耗时；画面为测试图案的时间推进。", "event_type": "other",
     "watch_score": 78, "selection_reason": "主题明确、边界清晰、可见画面变化"},
    {"id": "event-2", "label": "粘贴链接并选择发布平台", "start": 22.0, "end": 37.0,
     "evidence": "字幕第二段对应链接输入与平台选择。", "event_type": "other",
     "watch_score": 82, "selection_reason": "操作路径完整，适合做平台化短片"},
    {"id": "event-3", "label": "一键拆片开始识别与筛选", "start": 42.0, "end": 57.0,
     "evidence": "字幕第三段对应任务处理阶段。", "event_type": "other",
     "watch_score": 86, "selection_reason": "阶段展示明确，画面变化明显"},
    {"id": "event-4", "label": "查看多平台结果与封面文案", "start": 62.0, "end": 77.0,
     "evidence": "字幕第四段对应结果页检查。", "event_type": "other",
     "watch_score": 80, "selection_reason": "结果确认环节，信息完整"},
    {"id": "event-5", "label": "下载发布包", "start": 82.0, "end": 97.0,
     "evidence": "字幕第五段对应 ZIP 下载。", "event_type": "other",
     "watch_score": 84, "selection_reason": "交付闭环，动作明确"},
]


def _text_of(messages: list[dict[str, Any]]) -> str:
    parts: list[str] = []
    for msg in messages:
        content = msg.get("content", "")
        if isinstance(content, str):
            parts.append(content)
        elif isinstance(content, list):
            for item in content:
                if isinstance(item, dict) and isinstance(item.get("text"), str):
                    parts.append(item["text"])
    return "\n".join(parts)


def _response(content: Any, model: str) -> dict[str, Any]:
    return {
        "id": f"chatcmpl-stub-{int(time.time() * 1000)}",
        "object": "chat.completion",
        "created": int(time.time()),
        "model": model,
        "choices": [{
            "index": 0,
            "message": {"role": "assistant", "content": json.dumps(content, ensure_ascii=False)},
            "finish_reason": "stop",
        }],
        "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2},
    }


SUBTITLE_ROWS = [
    "0|0:00|第一段：介绍本期主题，说明为什么把一条长视频拆成多平台短片很费时间。",
    "1|0:20|第二段：演示粘贴视频链接并选择需要发布的平台。",
    "2|0:40|第三段：点击一键拆片，系统开始识别字幕并筛选高光片段。",
    "3|1:00|第四段：查看结果页，确认各平台短片的封面、时长和文案。",
    "4|1:20|第五段：点击生成发布包并下载，获得包含视频与文案的压缩包。",
    "5|1:40|第六段：总结使用步骤，提醒发布前人工检查字幕与版权。",
]

OUTLINE_TOPICS = [
    {"title": "拆条痛点与主题介绍", "subtopics": ["一条长视频拆多平台很费时间", "本期要解决的问题"]},
    {"title": "输入素材与平台选择", "subtopics": ["粘贴视频链接", "选择目标平台"]},
    {"title": "一键拆片处理流程", "subtopics": ["创建任务", "识别字幕与筛选高光"]},
    {"title": "多平台结果检查", "subtopics": ["查看短片卡片", "确认封面与文案"]},
    {"title": "发布包下载与总结", "subtopics": ["下载 ZIP 发布包", "发布前人工检查"]},
]


def _answer(text: str) -> Any:
    """按提示词关键词返回确定性的、符合 autoclip 各阶段契约的 JSON。"""
    # 字幕高光挑选：返回行号区间，与测试 SRT 的 6 行一一对应（每段 20 秒）。
    if "短视频主编" in text and "clips" in text:
        return {"clips": [
            {"start": 0, "end": 0, "title": "长视频拆条为什么费时间",
             "reason": "主题明确且信息完整，适合独立发布", "score": 0.86},
            {"start": 1, "end": 1, "title": "粘链接选平台两步完成",
             "reason": "操作路径清晰，可复用性强", "score": 0.84},
            {"start": 2, "end": 2, "title": "一键拆片背后的步骤",
             "reason": "阶段说明完整，观众可获得方法", "score": 0.88},
            {"start": 3, "end": 3, "title": "结果页要检查什么",
             "reason": "封面时长文案齐全，实用度高", "score": 0.82},
            {"start": 4, "end": 4, "title": "发布包一次下载到位",
             "reason": "交付闭环明确，适合做结尾短片", "score": 0.85},
        ]}
    # 大纲提取：解析器接受 JSON 数组，每项含 title + subtopics。
    if "视频内容结构分析师" in text or "话题大纲" in text:
        return OUTLINE_TOPICS
    if "hooks" in text and "title" in text:
        return {"hooks": [
            {"title": "一条长视频，点两下出各平台短片", "hook": "两下出片，真的不用装环境"},
            {"title": "剪辑号的批量拆条工作流", "hook": "五平台短片，一次打包带走"},
        ]}
    if "events" in text and "watch_score" in text:
        # 视觉扫描与密集复核：按提示词中的时间区间过滤，避免越界。
        match = re.search(r"候选区间\s*([\d.]+)[–-]([\d.]+)", text)
        if match:
            lo, hi = float(match.group(1)), float(match.group(2))
            kept = [e for e in DEFAULT_EVENTS if e["start"] >= lo and e["end"] <= hi]
            return {"events": kept[:1] if kept else [DEFAULT_EVENTS[0]]}
        return {"events": DEFAULT_EVENTS}
    if "start_time" in text or "end_time" in text:
        return {"highlights": [
            {"id": f"hl-{i}", "start_time": e["start"], "end_time": e["end"],
             "title": e["label"], "reason": e["selection_reason"], "score": e["watch_score"] / 100}
            for i, e in enumerate(DEFAULT_EVENTS, 1)
        ]}
    if "推荐理由" in text or "reason" in text:
        return {"reasons": [{"id": f"hl-{i}", "reason": e["selection_reason"]}
                            for i, e in enumerate(DEFAULT_EVENTS, 1)]}
    if "title" in text and ("简介" in text or "description" in text):
        return {"title": "长视频一键拆成多平台短片", "description": "点两下完成拆条、字幕、取景与打包。",
                "hashtags": ["短视频运营", "剪辑效率", "内容矩阵"]}
    return {"ok": True}


class Handler(BaseHTTPRequestHandler):
    log_path: Path = Path("/tmp/ac-llm-requests.jsonl")
    model: str = "stub-local-model"

    def _send(self, payload: dict[str, Any], status: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:  # noqa: N802
        if self.path.endswith("/models"):
            self._send({"object": "list", "data": [{"id": self.model, "object": "model",
                                                     "created": 0, "owned_by": "local-stub"}]})
        else:
            self._send({"ok": True})

    def do_POST(self) -> None:  # noqa: N802
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length)
        try:
            body = json.loads(raw or b"{}")
        except json.JSONDecodeError:
            body = {}
        record = {"ts": time.time(), "path": self.path, "body": body}
        self.log_path.parent.mkdir(parents=True, exist_ok=True)
        with self.log_path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(record, ensure_ascii=False) + "\n")
        messages = body.get("messages") or []
        text = _text_of(messages)
        model = str(body.get("model") or self.model)
        self._send(_response(_answer(text), model))

    def log_message(self, fmt: str, *args: Any) -> None:
        return  # 静默，避免污染引擎日志


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--log", default="/tmp/ac-llm-requests.jsonl")
    args = parser.parse_args()
    Handler.log_path = Path(args.log)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"llm stub listening on http://127.0.0.1:{args.port}/v1", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
