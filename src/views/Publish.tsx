import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppMode } from '../AppContext';
import { downloadBlob, getClips, listTasks, packageUrl } from '../api/client';
import { demoPackageUrl, getDemoClips, listDemoTasks } from '../api/demo';
import { ERRORS, PLATFORMS, PUBLISH, RESULTS, STUDIO_URLS } from '../content/zh';
import { copyText as writeClipboard } from '../utils/clipboard';
import type { Clip, Task } from '../types';

const MARK_KEY = 'autoclip-published-marks';

type Marks = Record<string, boolean>;

function readMarks(): Marks {
  try {
    return JSON.parse(localStorage.getItem(MARK_KEY) || '{}') as Marks;
  } catch {
    return {};
  }
}

function copyTextOf(clip: Clip): string {
  const description = clip.description || RESULTS.descriptionMissing;
  const topics = clip.hashtags.length
    ? clip.hashtags.map((h) => `#${h}`).join(' ')
    : RESULTS.hashtagsMissing;
  return [clip.title, description, topics].join('\n');
}

export default function Publish(): JSX.Element {
  const mode = useAppMode();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selected, setSelected] = useState('');
  const [clips, setClips] = useState<Clip[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [loadingClips, setLoadingClips] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [marks, setMarks] = useState<Marks>(readMarks);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = async (): Promise<void> => {
      try {
        const all = mode === 'demo' ? listDemoTasks() : await listTasks();
        const done = all.filter((t) => t.status === 'succeeded');
        if (alive) {
          setTasks(done);
          if (done.length) setSelected(done[0].taskId);
        }
      } catch {
        if (alive) setError('任务列表加载失败，请刷新重试。');
      } finally {
        if (alive) setLoadingTasks(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [mode]);

  useEffect(() => {
    if (!selected) return;
    let alive = true;
    setLoadingClips(true);
    setError('');
    const load = async (): Promise<void> => {
      try {
        const data = mode === 'demo' ? await getDemoClips() : await getClips(selected);
        if (alive) setClips(data);
      } catch {
        if (alive) {
          setClips([]);
          setError(PUBLISH.loadFailed);
        }
      } finally {
        if (alive) setLoadingClips(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [selected, mode]);

  const toggleMark = (clipId: string): void => {
    setMarks((prev) => {
      const next = { ...prev, [clipId]: !prev[clipId] };
      try {
        localStorage.setItem(MARK_KEY, JSON.stringify(next));
      } catch {
        /* 存储不可用时仅保留本次会话状态 */
      }
      return next;
    });
  };

  const copy = async (clip: Clip): Promise<void> => {
    const ok = await writeClipboard(copyTextOf(clip));
    if (ok) {
      setCopiedId(clip.clipId);
      window.setTimeout(() => setCopiedId(''), 1800);
    } else {
      window.alert('复制失败，请手动选中文案复制。');
    }
  };

  const downloadPackage = async (): Promise<void> => {
    if (!selected) return;
    setDownloading(true);
    try {
      const url = mode === 'demo' ? demoPackageUrl() : packageUrl(selected);
      await downloadBlob(url, `autoclip-${selected}-发布包.zip`);
    } catch {
      setError(ERRORS.downloadFailed);
    } finally {
      setDownloading(false);
    }
  };

  const groups = PLATFORMS.map((p) => ({
    meta: p,
    items: clips.filter((c) => c.platform === p.key).sort((a, b) => a.rank - b.rank),
  })).filter((g) => g.items.length > 0);

  const doneCount = clips.filter((c) => marks[c.clipId]).length;

  return (
    <section className="wrap publish" aria-labelledby="publish-title">
      <h1 id="publish-title" className="section-title">
        {PUBLISH.title}
      </h1>
      <p className="lead">{PUBLISH.intro}</p>

      <div className="publish-boundary">
        <h2>{PUBLISH.boundaryTitle}</h2>
        <p>{PUBLISH.boundary}</p>
      </div>

      {loadingTasks && <p className="loading-text">正在加载已完成任务…</p>}
      {!loadingTasks && tasks.length === 0 && (
        <div className="value-card">
          <h2>暂无可发布的任务</h2>
          <p>{PUBLISH.noTask}</p>
          <Link className="btn btn--primary" to="/">
            {PUBLISH.goNew}
          </Link>
        </div>
      )}

      {tasks.length > 0 && (
        <>
          <div className="publish-select">
            <label htmlFor="publish-task">{PUBLISH.selectTask}</label>
            <select
              id="publish-task"
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              {tasks.map((t) => (
                <option key={t.taskId} value={t.taskId}>
                  {t.taskId} · {t.createdAt ? new Date(t.createdAt).toLocaleString('zh-CN') : ''} ·{' '}
                  {t.resultSummary?.clipCount ?? '?'} 条
                </option>
              ))}
            </select>
            <span className="field-hint">{PUBLISH.selectHint}</span>
          </div>

          <div className="publish-progress" aria-live="polite">
            <strong>{PUBLISH.progress}：</strong>
            {PUBLISH.publishedCount(doneCount, clips.length)}
            <button
              type="button"
              className="btn btn--small btn--ghost"
              onClick={downloadPackage}
              disabled={downloading || loadingClips}
            >
              {downloading ? '正在下载…' : PUBLISH.packageBtn}
            </button>
          </div>
          <p className="footnote">{PUBLISH.localOnly}</p>

          {error && <div className="error-notice">{error}</div>}
          {loadingClips && <p className="loading-text">正在加载短片…</p>}

          {groups.map((group) => {
            const url = STUDIO_URLS[group.meta.key];
            return (
              <section className="platform-group" key={group.meta.key}>
                <div className="platform-head">
                  <h2>
                    {group.meta.label} <span className="tag">{group.meta.ratio}</span>
                  </h2>
                  <div className="publish-studio">
                    <span className="platform-count">{group.items.length} 条</span>
                    {url && (
                      <a
                        className="btn btn--small btn--primary"
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {PUBLISH.openStudio} ↗
                      </a>
                    )}
                  </div>
                </div>
                <p className="field-hint">{PUBLISH.studioHint}</p>
                <div className="publish-clips">
                  {group.items.map((clip) => (
                    <article className="publish-clip" key={clip.clipId}>
                      <div className="publish-clip-media">
                        <video controls playsInline preload="metadata" poster={clip.thumbnailUrl}>
                          <source src={clip.videoUrl} type="video/mp4" />
                        </video>
                      </div>
                      <div className="publish-clip-body">
                        <h3>{clip.title}</h3>
                        <p className="clip-desc">{clip.description || RESULTS.descriptionMissing}</p>
                        <p className="clip-tags">
                          {clip.hashtags.length
                            ? clip.hashtags.map((h) => `#${h}`).join(' ')
                            : RESULTS.hashtagsMissing}
                        </p>
                        <div className="clip-actions">
                          <button
                            type="button"
                            className="btn btn--ghost btn--small"
                            onClick={() => copy(clip)}
                          >
                            {copiedId === clip.clipId ? PUBLISH.copied : PUBLISH.copyCopy}
                          </button>
                          <a className="btn btn--ghost btn--small" href={clip.videoUrl} download>
                            {PUBLISH.downloadVideo}
                          </a>
                          {clip.thumbnailUrl && (
                            <a
                              className="btn btn--ghost btn--small"
                              href={clip.thumbnailUrl}
                              download={`autoclip-${clip.clipId}-封面.jpg`}
                            >
                              {PUBLISH.downloadThumbnail}
                            </a>
                          )}
                          <button
                            type="button"
                            className={`btn btn--small ${marks[clip.clipId] ? 'btn--primary' : 'btn--ghost'}`}
                            aria-pressed={!!marks[clip.clipId]}
                            onClick={() => toggleMark(clip.clipId)}
                          >
                            {marks[clip.clipId] ? `✓ ${PUBLISH.marked}` : PUBLISH.markPublished}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </>
      )}

      <p className="footnote">
        <Link to="/history">返回历史记录</Link> · <Link to="/guide#download">下载与解压说明</Link>
      </p>
    </section>
  );
}
