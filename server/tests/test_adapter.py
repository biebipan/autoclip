"""适配层回归测试：覆盖项目 ID 嵌套 JSON、元数据透传与平台归属。

运行：python3 -m unittest discover -s server/tests -v
"""
from __future__ import annotations

import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from server import adapter, config  # noqa: E402  (需先设置 sys.path)


class ProjectIdTests(unittest.TestCase):
    def test_nested_json_variants(self) -> None:
        cases = {
            '{"project_id":"p-123"}': "p-123",
            '{"project_id":"p-456","meta":{"engine":"autoclip"}}': "p-456",
            '{"meta":{"engine":"autoclip"},"project_id":"p-789"}': "p-789",
            'prefix log\n{"data":{"result":{"projectId":"p-321"}},"ok":true}\nsuffix': "p-321",
            '{"clips":[{"clipId":"c-1"}],"project_id":"p-999"}': "p-999",
        }
        for stdout, expected in cases.items():
            with self.subTest(stdout=stdout):
                self.assertEqual(adapter._extract_project_id(stdout), expected)

    def test_text_fallback(self) -> None:
        self.assertEqual(adapter._extract_project_id("INFO project_id = p-text\n"), "p-text")

    def test_no_project_id(self) -> None:
        self.assertIsNone(adapter._extract_project_id("no structured output"))


class MetadataTests(unittest.TestCase):
    def test_extract_clip_metadata_passthrough(self) -> None:
        stdout = (
            '{"project_id":"p-1","clips":['
            '{"platform":"tiktok","duration":"00:00:23","score":91.5,'
            '"title":"上游标题","description":"上游简介","hashtags":["甲","乙"],'
            '"aspectRatio":"9:16"}]}'
        )
        records = adapter._extract_clip_metadata(stdout)
        self.assertEqual(len(records), 1)
        record = records[0]
        self.assertEqual(record["platform"], "tiktok")
        self.assertEqual(record["durationSec"], 23.0)
        self.assertEqual(record["score"], 91.5)
        self.assertEqual(record["title"], "上游标题")
        self.assertEqual(record["description"], "上游简介")
        self.assertEqual(record["hashtags"], ["甲", "乙"])
        self.assertEqual(record["aspectRatio"], "9:16")

    def test_missing_metadata_returns_empty(self) -> None:
        self.assertEqual(adapter._extract_clip_metadata('{"project_id":"p-1","ok":true}'), [])


class NormalizeTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.tmp_path = Path(self.tmp.name)
        self.patch = mock.patch.object(config, "TASKS_DIR", self.tmp_path)
        self.patch.start()
        self.addCleanup(self.patch.stop)
        task_dir = self.tmp_path / "tsk_test"
        task_dir.mkdir(parents=True)
        self.douyin_video = task_dir / "engine" / "dy.mp4"
        self.tiktok_video = task_dir / "engine" / "tt.mp4"
        self.douyin_video.parent.mkdir()
        self.douyin_video.write_bytes(b"video")
        self.tiktok_video.write_bytes(b"video")

    def test_platform_score_duration_from_metadata(self) -> None:
        assets = {
            "douyin": {"videos": [self.douyin_video], "images": []},
            "tiktok": {"videos": [self.tiktok_video], "images": []},
        }
        meta = {
            "douyin": [
                {
                    "platform": "douyin",
                    "durationSec": 18.0,
                    "score": 88,
                    "title": "抖音上游标题",
                    "description": "抖音上游简介",
                    "hashtags": ["抖音"],
                    "aspectRatio": "9:16",
                }
            ],
            "tiktok": [
                {
                    "platform": "tiktok",
                    "durationSec": 27.0,
                    "score": 95,
                    "title": "TikTok 上游标题",
                    "description": "TikTok 上游简介",
                    "hashtags": ["tiktok"],
                    "aspectRatio": "9:16",
                }
            ],
        }
        with mock.patch.object(adapter, "_probe_media", return_value={}):
            clips, grouped = adapter._normalize_clips("tsk_test", assets, meta)

        self.assertEqual({clip["platform"] for clip in clips}, {"douyin", "tiktok"})
        by_id = {clip["clipId"]: clip for clip in clips}
        self.assertEqual(by_id["douyin_1"]["score"], 88)
        self.assertEqual(by_id["douyin_1"]["durationSec"], 18)
        self.assertEqual(by_id["douyin_1"]["title"], "抖音上游标题")
        self.assertEqual(by_id["douyin_1"]["hashtags"], ["抖音"])
        self.assertEqual(by_id["tiktok_1"]["score"], 95)
        self.assertEqual(by_id["tiktok_1"]["durationSec"], 27)
        self.assertEqual(by_id["tiktok_1"]["aspectRatio"], "9:16")
        self.assertEqual(set(grouped), {"douyin", "tiktok"})

    def test_missing_metadata_uses_probe_and_marks_copy_pending(self) -> None:
        assets = {"douyin": {"videos": [self.douyin_video], "images": []}}
        probe = {"durationSec": 31.6, "width": 1080, "height": 1920}
        with mock.patch.object(adapter, "_probe_media", return_value=probe):
            clips, grouped = adapter._normalize_clips("tsk_test", assets, {})

        self.assertEqual(len(clips), 1)
        clip = clips[0]
        self.assertEqual(clip["durationSec"], 32)
        # 前端 DTO 统一使用 9:16 / 16:9，真实像素画幅需归一化。
        self.assertEqual(clip["aspectRatio"], "9:16")
        self.assertEqual(clip["score"], 0)
        self.assertIn("待人工核对", clip["title"])
        self.assertEqual(clip["hashtags"], [])
        self.assertEqual(list(grouped), ["douyin"])


class PackageTests(unittest.TestCase):
    def test_copy_placeholders_when_upstream_fields_empty(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        tmp_path = Path(tmp.name)
        patch = mock.patch.object(config, "TASKS_DIR", tmp_path)
        patch.start()
        self.addCleanup(patch.stop)

        task_dir = tmp_path / "tsk_package"
        task_dir.mkdir()
        video = task_dir / "douyin_1.mp4"
        video.write_bytes(b"video")
        grouped = {
            "douyin": [(video, None, {"title": "上游标题", "description": "", "hashtags": []})]
        }

        adapter._build_package(task_dir, grouped)

        with zipfile.ZipFile(task_dir / "release-kit.zip") as archive:
            text = archive.read("抖音_douyin_1/copy.txt").decode("utf-8")
        self.assertIn("标题：上游标题", text)
        self.assertIn("简介未提供，发布前请补充", text)
        self.assertIn("话题未提供，发布前请补充", text)


if __name__ == "__main__":
    unittest.main()
