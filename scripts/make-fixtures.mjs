// 生成「示例模式」素材：带中文角标的演示短片、封面、示例数据与示例发布包。
// 这些是明确标注的示例素材，不是真实拆片结果（见 README / implementation.md）。
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(ROOT, 'public', 'fixtures');
const CLIPS = join(FIX, 'clips');
const THUMBS = join(FIX, 'thumbs');
const FONT_DIR = join(ROOT, 'node_modules', '@expo-google-fonts', 'noto-sans-sc', '400Regular');
const FONT_PATH = join(FONT_DIR, 'NotoSansSC_400Regular.ttf');

const PLATFORMS = [
  { key: 'douyin', label: '抖音', ratio: '9:16', count: 3, hue: 0 },
  { key: 'xiaohongshu', label: '小红书', ratio: '9:16', count: 3, hue: 40 },
  { key: 'tiktok', label: 'TikTok', ratio: '9:16', count: 3, hue: 120 },
  { key: 'reels', label: 'Reels', ratio: '9:16', count: 3, hue: 200 },
  { key: 'shorts', label: 'YouTube Shorts', ratio: '9:16', count: 3, hue: 280 },
];

const FORCE_STYLE =
  "FontName=Noto Sans SC,Fontsize=34,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=3,Shadow=1,Alignment=10,MarginV=60";

function run(args) {
  execFileSync(ffmpeg, args, { stdio: ['ignore', 'ignore', 'pipe'] });
}

function srt(textA, textB) {
  return (
    `1\n00:00:00,500 --> 00:00:05,000\n${textA}\n\n` +
    `2\n00:00:05,200 --> 00:00:10,000\n${textB}\n\n`
  );
}

function makeClip(platform, rank) {
  const id = `${platform.key}_${rank}`;
  const srtPath = join(FIX, `${id}.srt`);
  const videoPath = join(CLIPS, `${id}.mp4`);
  const thumbPath = join(THUMBS, `${id}.jpg`);
  const title = `示例短片 ${rank} · ${platform.label} · 访谈高光`;
  writeFileSync(
    srtPath,
    srt(`示例短片 · ${platform.label}`, '仅作效果展示 · 非真实拆片结果'),
  );
  if (!existsSync(videoPath)) {
    // 使用带色相的测试画面，确保一眼看出是示例素材；文字由 libass 烧录。
    run([
      '-y',
      '-f', 'lavfi',
      '-i', `testsrc2=size=540x960:rate=25:duration=10`,
      '-vf',
      `hue=h=${platform.hue}:s=0.55,subtitles=${srtPath}:fontsdir=${FONT_DIR}:force_style='${FORCE_STYLE}'`,
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30',
      '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an',
      videoPath,
    ]);
  }
  if (!existsSync(thumbPath)) {
    run(['-y', '-ss', '2', '-i', videoPath, '-frames:v', '1', '-vf', 'scale=270:480', '-q:v', '5', thumbPath]);
  }
  return {
    clipId: id,
    platform: platform.key,
    aspectRatio: platform.ratio,
    durationSec: 10,
    thumbnailUrl: `/fixtures/thumbs/${id}.jpg`,
    videoUrl: `/fixtures/clips/${id}.mp4`,
    title,
    description: `这是一条用于界面与演示展示的示例短片，模拟从一条长视频中拆出的「${platform.label}」高光片段。真实使用时，这里会是自动挑选并包装后的成片。`,
    hashtags: ['示例数据', platform.label === 'YouTube Shorts' ? 'Shorts' : platform.label, '长视频拆条'],
    score: Math.round((100 - rank * 7 + platform.hue / 10) * 10) / 10,
    rank,
  };
}

/* ---------- 极简 ZIP 写入（store 模式，无外部依赖） ---------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosTime(d = new Date()) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

function writeZip(outPath, files) {
  const { time, date } = dosTime();
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of files) {
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 文件名
    local.writeUInt16LE(0, 8); // store
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBuf, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8); // UTF-8 文件名
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + data.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  writeFileSync(outPath, Buffer.concat([...locals, centralBuf, eocd]));
}

/* ---------- 主流程 ---------- */
mkdirSync(CLIPS, { recursive: true });
mkdirSync(THUMBS, { recursive: true });
if (!existsSync(FONT_PATH)) throw new Error(`缺少中文字体：${FONT_PATH}`);

const clips = [];
for (const p of PLATFORMS) {
  for (let rank = 1; rank <= p.count; rank++) clips.push(makeClip(p, rank));
}
writeFileSync(join(FIX, 'data.json'), JSON.stringify({ clips }, null, 2));

const zipFiles = [
  {
    name: 'README-示例说明.txt',
    data: Buffer.from(
      '这是示例发布包，仅用于界面演示与测试。视频为带中文角标的测试画面，不是真实拆片结果。\n真实使用时，发布包由后端调用出片引擎生成。\n',
      'utf8',
    ),
  },
];
for (const c of clips) {
  const base = c.clipId; // 形如 douyin_1，已包含平台标识与序号
  zipFiles.push({ name: `${base}/video.mp4`, data: readFileSync(join(ROOT, 'public', c.videoUrl.slice(1))) });
  zipFiles.push({ name: `${base}/cover.jpg`, data: readFileSync(join(ROOT, 'public', c.thumbnailUrl.slice(1))) });
  zipFiles.push({
    name: `${base}/copy.txt`,
    data: Buffer.from(`标题：${c.title}\n简介：${c.description}\n话题：${c.hashtags.map((h) => `#${h}`).join(' ')}\n`, 'utf8'),
  });
}
writeZip(join(FIX, 'sample-kit.zip'), zipFiles);

// 清理仅用于烧录字幕的临时 SRT，避免混入静态产物
for (const p of PLATFORMS) {
  for (let rank = 1; rank <= p.count; rank++) {
    const tmp = join(FIX, `${p.key}_${rank}.srt`);
    if (existsSync(tmp)) unlinkSync(tmp);
  }
}
console.log(
  `示例素材生成完成：${clips.length} 条短片，发布包 ${(statSync(join(FIX, 'sample-kit.zip')).size / 1024 / 1024).toFixed(1)} MB`,
);
