// 用真实前端截图 + 中文字幕合成 3 分钟演示视频（示例模式、加速展示）。
// 依赖：ffmpeg-static（含 libass/x264）、ffprobe-static、@expo-google-fonts/noto-sans-sc。
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';
import ffprobe from 'ffprobe-static';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEMO = join(ROOT, 'public', 'demo');
const FRAMES = join(DEMO, 'frames');
const FONT_DIR = join(ROOT, 'node_modules', '@expo-google-fonts', 'noto-sans-sc', '400Regular');
const OUT = join(DEMO, 'autoclip-demo.mp4');
const POSTER = join(DEMO, 'poster.jpg');
const NARRATION = join(DEMO, 'demo.zh.srt');
const CORNER = join(DEMO, 'corner.zh.srt');
const CONCAT = join(FRAMES, 'concat.txt');

// 时间轴对应需求 9.2 / design.md 第 9 节；总时长 180 秒。
const SEGMENTS = [
  { file: '01-home.png', seconds: 20 },
  { file: '02-input.png', seconds: 30 },
  { file: '02-input.png', seconds: 30 },
  { file: '03-processing.png', seconds: 25 },
  { file: '05-results-cards.png', seconds: 30 },
  { file: '04-results-top.png', seconds: 30 },
  { file: '06-guide.png', seconds: 15 },
];

const NARRATION_LINES = [
  [0, 5, '一条长视频要拆成抖音、小红书、TikTok 能发的短片'],
  [5, 10, '过去要装环境、试参数，往往花上两三天'],
  [10, 20, '现在打开浏览器，点两下就出片'],
  [20, 30, '第一步：贴一条公开可访问的视频链接'],
  [30, 40, '也可以上传本地视频，支持 mp4、mov、webm'],
  [40, 50, '粘贴链接和选择文件都属于输入，不计入点击次数'],
  [50, 60, '五个推荐平台已经默认勾选，不用做任何调整'],
  [60, 70, '展开高级设置，还能选 B 站与 YouTube 横版'],
  [70, 80, '现在点击「一键拆片」——这是第一下'],
  [80, 95, '六个阶段持续显示进度，不会空白或假死'],
  [95, 105, '结果按平台展示，封面、标题、简介、话题齐全'],
  [105, 115, '每条短片都能在当前页面直接播放预览'],
  [115, 125, '确认无误后，点击「生成发布包并下载」'],
  [125, 135, '这是第二下：拿到视频、封面与文案的 ZIP 包'],
  [135, 150, '文件名带平台与序号，解压后按平台发布即可'],
  [150, 165, '发布前请人工检查字幕、取景与内容完整性'],
  [165, 175, '首页还有完整中文使用说明与故障排查'],
  [175, 180, '打开浏览器，贴一条长视频，现在就试试'],
];

function ts(sec) {
  const h = String(Math.floor(sec / 3600)).padStart(2, '0');
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${h}:${m}:${s},000`;
}

function main() {
  mkdirSync(DEMO, { recursive: true });
  for (const seg of SEGMENTS) {
    if (!existsSync(join(FRAMES, seg.file))) throw new Error(`缺少演示截图：${seg.file}`);
  }
  if (!existsSync(join(FONT_DIR, 'NotoSansSC_400Regular.ttf'))) throw new Error('缺少中文字体');

  writeFileSync(
    CONCAT,
    SEGMENTS.map((s) => `file '${join(FRAMES, s.file)}'\nduration ${s.seconds}`).join('\n') + '\n',
  );
  writeFileSync(
    NARRATION,
    NARRATION_LINES.map(([a, b, text], i) => `${i + 1}\n${ts(a)} --> ${ts(b)}\n${text}\n`).join('\n'),
  );
  // SRT 文本中的 ASS 覆盖标签用于把角标固定到右上角
  writeFileSync(CORNER, `1\n00:00:00,000 --> 00:03:00,000\n{\\an9}演示为加速展示 · 使用示例素材\n`);

  // SRT 默认 PlayRes 较小，Fontsize 需相应缩小，否则烧录后字号过大
  const narrationStyle =
    "FontName=Noto Sans SC,Fontsize=16,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2,Shadow=1,Alignment=2,MarginV=48";
  const cornerStyle =
    "FontName=Noto Sans SC,Fontsize=10,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2,Alignment=9,MarginV=16";

  execFileSync(
    ffmpeg,
    [
      '-y',
      '-f', 'concat', '-safe', '0', '-i', CONCAT,
      '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo',
      '-vf', [
        'fps=30',
        'scale=1280:720:force_original_aspect_ratio=decrease',
        'pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=black',
        'setsar=1',
        `subtitles=${NARRATION}:fontsdir=${FONT_DIR}:force_style='${narrationStyle}'`,
        `subtitles=${CORNER}:fontsdir=${FONT_DIR}:force_style='${cornerStyle}'`,
      ].join(','),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '27',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '64k',
      '-t', '180',
      '-movflags', '+faststart',
      OUT,
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );

  execFileSync(ffmpeg, ['-y', '-ss', '8', '-i', OUT, '-frames:v', '1', '-q:v', '3', POSTER], {
    stdio: ['ignore', 'ignore', 'pipe'],
  });

  const probe = execFileSync(
    ffprobe.path,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', OUT],
    { encoding: 'utf8' },
  ).trim();
  console.log(`演示视频已生成：${OUT}`);
  console.log(`ffprobe 实测时长：${probe} 秒（目标 165–195 秒）`);
  if (!(Number(probe) >= 165 && Number(probe) <= 195)) throw new Error('演示时长超出验收区间');
}

main();
