import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppMode } from '../AppContext';
import { listTasks } from '../api/client';
import { listDemoTasks } from '../api/demo';
import { PLATFORMS, RESULTS, SITE } from '../content/zh';
import type { Task, TaskStatus } from '../types';

const STATUS_LABEL: Record<TaskStatus, string> = {
  queued: '排队中',
  running: '处理中',
  succeeded: '已完成',
  failed: '失败',
};

function platformLabel(key: string): string {
  return PLATFORMS.find((p) => p.key === key)?.label || key;
}

function formatTime(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function History(): JSX.Element {
  const mode = useAppMode();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const load = async (): Promise<void> => {
      try {
        const data = mode === 'demo' ? listDemoTasks() : await listTasks();
        if (alive) setTasks(data);
      } catch {
        if (alive) setError('历史记录加载失败，请稍后刷新重试。');
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [mode]);

  return (
    <section className="history">
      <div className="history-head">
        <div>
          <p className="eyebrow">任务管理</p>
          <h1>历史记录</h1>
          <p className="lead">所有拆片任务都在这里，点开任意一条可查看进度或最终结果。</p>
        </div>
        <Link className="btn btn--primary" to="/">
          开始新任务
        </Link>
      </div>

      {loading && <p className="loading-text">正在加载历史记录…</p>}
      {error && <div className="error-notice">{error}</div>}

      {!loading && !error && tasks.length === 0 && (
        <div className="value-card">
          <h2>还没有任务</h2>
          <p>回到首页贴一条视频，点两下就能生成第一批短片。</p>
          <Link className="text-link" to="/">
            去首页开始 →
          </Link>
        </div>
      )}

      {!loading && !error && tasks.length > 0 && (
        <div className="history-list">
          {tasks.map((task) => {
            const done = task.status === 'succeeded';
            const platforms = task.resultSummary?.platforms || [];
            const clipCount = task.resultSummary?.clipCount;
            const title = task.resultSummary?.title || task.message;
            const thumbnail = task.resultSummary?.thumbnailUrl;
            const target = done ? `/task/${task.taskId}/result` : `/task/${task.taskId}`;
            return (
              <article className="history-item" key={task.taskId}>
                {thumbnail && (
                  <Link className="history-thumb" to={target} aria-label={`查看 ${title}`}>
                    <img src={thumbnail} alt="" loading="lazy" />
                  </Link>
                )}
                <div className="history-main">
                  <div className="history-row-top">
                    <span className={`status-tag status-tag--${task.status}`}>
                      {STATUS_LABEL[task.status]}
                    </span>
                    <time dateTime={task.createdAt}>{formatTime(task.createdAt)}</time>
                  </div>
                  <p className="history-title">{title}</p>
                  <p className="history-task-id">
                    {RESULTS.taskId}：{task.taskId}
                  </p>
                  {platforms.length > 0 && (
                    <p className="history-meta">
                      平台：{platforms.map(platformLabel).join('、')}
                      {typeof clipCount === 'number' ? ` · 共 ${clipCount} 条短片` : ''}
                    </p>
                  )}
                </div>
                <div className="history-actions">
                  <Link className="btn btn--small btn--primary" to={target}>
                    {done ? '查看结果' : task.status === 'failed' ? '查看详情' : '查看进度'}
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="footnote">共 {tasks.length} 条记录 · {SITE.name}</p>
    </section>
  );
}
