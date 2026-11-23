import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ClipCard from '../components/ClipCard';
import ErrorNotice from '../components/ErrorNotice';
import { useAppMode } from '../AppContext';
import { downloadBlob, getClips, packageUrl } from '../api/client';
import { demoPackageUrl, getDemoClips } from '../api/demo';
import { ERRORS, PLATFORMS, RESULTS, SITE } from '../content/zh';
import { copyText as writeClipboard } from '../utils/clipboard';
import type { Clip } from '../types';

export default function Results(): JSX.Element {
  const { id = '' } = useParams();
  const mode = useAppMode();
  const [clips, setClips] = useState<Clip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = async (): Promise<void> => {
      try {
        const data = mode === 'demo' ? await getDemoClips() : await getClips(id);
        if (alive) setClips(data);
      } catch {
        if (alive) setError('结果加载失败，请返回重试或联系管理员。');
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [id, mode]);

  const groups = PLATFORMS.map((p) => ({
    meta: p,
    items: clips.filter((c) => c.platform === p.key).sort((a, b) => a.rank - b.rank),
  })).filter((g) => g.items.length > 0);

  const handleDownload = useCallback(async (): Promise<void> => {
    setDownloading(true);
    setDownloadError('');
    setDownloadProgress(null);
    try {
      const url = mode === 'demo' ? demoPackageUrl() : packageUrl(id);
      await downloadBlob(url, `autoclip-${id}-发布包.zip`, setDownloadProgress);
    } catch {
      setDownloadError(ERRORS.downloadFailed);
    } finally {
      setDownloading(false);
      setDownloadProgress(null);
    }
  }, [id, mode]);

  const copyId = async (): Promise<void> => {
    const ok = await writeClipboard(id);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      window.alert('复制失败，请手动选任务编号复制。');
    }
  };

  return (
    <section className="wrap results" aria-labelledby="results-title">
      <h1 id="results-title" className="section-title">
        短片已生成
      </h1>
      <p className="lead">
        共 {groups.length} 个平台、{clips.length} 条短片。{RESULTS.checkBeforeDownload}
      </p>
      <div className="task-id-row">
        <span>
          {RESULTS.taskId}：<code>{id}</code>
        </span>
        <button type="button" className="btn btn--small btn--ghost" onClick={copyId}>
          {copied ? RESULTS.copied : RESULTS.copyTaskId}
        </button>
      </div>

      <div className="download-bar">
        <button className="btn btn--primary btn--large" type="button" onClick={handleDownload} disabled={downloading}>
          <span aria-hidden="true">↓</span>{' '}
          {downloading
            ? downloadProgress !== null && downloadProgress >= 0
              ? `${RESULTS.downloading} ${downloadProgress}%`
              : RESULTS.downloading
            : SITE.secondaryAction}
        </button>
        <p className="download-hint">
          {RESULTS.downloadHint} 这是第 2 下点击；上方提示文字不属于点击步骤。
        </p>
      </div>
      {downloadError && <ErrorNotice message={downloadError} onRetry={handleDownload} />}

      <div className="status-live" aria-live="polite" aria-atomic="true">
        {downloading
          ? downloadProgress !== null && downloadProgress >= 0
            ? `${RESULTS.downloading} ${downloadProgress}%`
            : RESULTS.downloading
          : downloadError
            ? ERRORS.downloadFailed
            : '结果已就绪，可预览与下载。'}
      </div>

      {error && <ErrorNotice message={error} />}
      {loading && <p className="loading-text">正在加载短片结果…</p>}
      {!loading && groups.length === 0 && !error && (
        <ErrorNotice message="暂未找到可展示的短片，请返回首页重新生成。" />
      )}

      {groups.map((group) => {
        const isOpen = expanded[group.meta.key] || false;
        const shown = isOpen ? group.items : group.items.slice(0, 3);
        return (
          <section className="platform-group" key={group.meta.key} aria-labelledby={`grp-${group.meta.key}`}>
            <div className="platform-head">
              <h2 id={`grp-${group.meta.key}`}>
                {group.meta.label} <span className="tag">{group.meta.ratio}</span>
              </h2>
              <span className="platform-count">{group.items.length} 条候选</span>
            </div>
            <div className="clip-grid">
              {shown.map((clip: Clip) => (
                <ClipCard
                  key={clip.clipId}
                  clip={clip}
                  platformLabel={PLATFORMS.find((p) => p.key === clip.platform)?.label || (clip.platform as string)}
                />
              ))}
            </div>
            {group.items.length > 3 && (
              <button
                type="button"
                className="btn btn--ghost btn--small expand-btn"
                aria-expanded={isOpen}
                onClick={() => setExpanded((prev) => ({ ...prev, [group.meta.key]: !isOpen }))}
              >
                {isOpen ? RESULTS.collapse : RESULTS.expand}
              </button>
            )}
          </section>
        );
      })}

      <p className="footnote">
        <Link to="/publish">去一键发布 →</Link> · <Link to="/">返回首页重新生成</Link> ·{' '}
        <Link to="/guide#download">下载与解压说明</Link> · <Link to="/demo">{SITE.demoLink}</Link>
      </p>
    </section>
  );
}
