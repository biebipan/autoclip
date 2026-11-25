import { useState } from 'react';
import { RESULTS } from '../content/zh';
import { copyText as writeClipboard } from '../utils/clipboard';
import type { Clip } from '../types';

type Props = { clip: Clip; platformLabel: string };

export default function ClipCard({ clip, platformLabel }: Props): JSX.Element {
  const [copied, setCopied] = useState(false);
  // 上游未提供简介/话题时用诚实占位说明，卡片与 ZIP 文案保持一致，不伪造引擎文案。
  const description = clip.description || RESULTS.descriptionMissing;
  const topics = clip.hashtags.length
    ? clip.hashtags.map((h) => `#${h}`).join(' ')
    : RESULTS.hashtagsMissing;
  const copyPayload = [clip.title, description, topics].join('\n');

  const handleCopy = async (): Promise<void> => {
    const ok = await writeClipboard(copyPayload);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      window.alert('复制失败，请手动选中文案复制。');
    }
  };

  return (
    <article className="clip-card">
      <div className="clip-media">
        <video
          controls
          playsInline
          preload="metadata"
          poster={clip.thumbnailUrl}
          aria-label={`${RESULTS.play}：${clip.title}`}
        >
          <source src={clip.videoUrl} type="video/mp4" />
          你的浏览器不支持视频播放，请下载发布包后本地查看。
        </video>
      </div>
      <div className="clip-body">
        <div className="clip-meta">
          <span className="tag tag--platform">{platformLabel}</span>
          <span className="tag">{clip.aspectRatio}</span>
          <span className="tag">
            {clip.durationSec < 0
              ? `${RESULTS.duration}待确认`
              : `${RESULTS.duration} ${clip.durationSec} 秒`}
          </span>
          <span className="tag">
            {RESULTS.rank} {clip.rank}
          </span>
        </div>
        <h3>{clip.title}</h3>
        <p className="clip-desc">{description}</p>
        <p className="clip-tags">{topics}</p>
        <div className="clip-actions">
          <button type="button" className="btn btn--ghost btn--small" onClick={handleCopy}>
            {copied ? RESULTS.copied : RESULTS.copy}
          </button>
          <a className="btn btn--ghost btn--small" href={clip.videoUrl} download>
            {RESULTS.downloadVideo}
          </a>
          {clip.thumbnailUrl && (
            <a
              className="btn btn--ghost btn--small"
              href={clip.thumbnailUrl}
              download={`autoclip-${clip.clipId}-封面.jpg`}
            >
              {RESULTS.downloadThumbnail}
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
