#!/bin/sh
# 生成可复现、版权干净的测试长视频与配套 SRT（ffmpeg-static，无需系统 ffmpeg）。
# 输出目录：evidence/real-run/input/
set -e
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
FF="$ROOT/node_modules/ffmpeg-static/ffmpeg"
OUT="$ROOT/evidence/real-run/input"
mkdir -p "$OUT"

# 1) 完整版（120 秒，用于 CLI / API 真实出片验证）
"$FF" -y -f lavfi -i "testsrc2=size=1280x720:rate=25:duration=120" \
  -f lavfi -i "sine=frequency=440:sample_rate=48000:duration=120" \
  -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -b:a 96k -shortest \
  "$OUT/test-video.mp4" >/dev/null 2>&1

cat > "$OUT/test-video.srt" <<'EOF'
1
00:00:00,000 --> 00:00:20,000
第一段：介绍本期主题，说明为什么把一条长视频拆成多平台短片很费时间。

2
00:00:20,000 --> 00:00:40,000
第二段：演示粘贴视频链接并选择需要发布的平台。

3
00:00:40,000 --> 00:01:00,000
第三段：点击一键拆片，系统开始识别字幕并筛选高光片段。

4
00:01:00,000 --> 00:01:20,000
第四段：查看结果页，确认各平台短片的封面、时长和文案。

5
00:01:20,000 --> 00:01:40,000
第五段：点击生成发布包并下载，获得包含视频与文案的压缩包。

6
00:01:40,000 --> 00:02:00,000
第六段：总结使用步骤，提醒发布前人工检查字幕与版权。
EOF

# 2) 浏览器版（60 秒 / 5.8 MB，受浏览器上传 50 MB 限制）
"$FF" -y -f lavfi -i "testsrc2=size=640x360:rate=15:duration=60" \
  -f lavfi -i "sine=frequency=440:sample_rate=24000:duration=60" \
  -c:v libx264 -preset ultrafast -crf 30 -pix_fmt yuv420p -c:a aac -b:a 32k -shortest \
  "$OUT/test-video-small.mp4" >/dev/null 2>&1

cat > "$OUT/test-video-small.srt" <<'EOF'
1
00:00:00,000 --> 00:00:12,000
第一段：介绍长视频拆条的痛点。

2
00:00:12,000 --> 00:00:24,000
第二段：粘贴链接并选择平台。

3
00:00:24,000 --> 00:00:36,000
第三段：点击一键拆片开始处理。

4
00:00:36,000 --> 00:00:48,000
第四段：查看平台短片结果。

5
00:00:48,000 --> 00:01:00,000
第五段：下载发布包。
EOF

echo "generated: $OUT/test-video.mp4 $OUT/test-video.srt $OUT/test-video-small.mp4 $OUT/test-video-small.srt"
