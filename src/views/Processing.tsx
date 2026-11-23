import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import StepList from '../components/StepList';
import ErrorNotice from '../components/ErrorNotice';
import { useAppMode } from '../AppContext';
import { getTask } from '../api/client';
import { getDemoTask } from '../api/demo';
import { ERRORS, RESULTS, SITE, STAGES } from '../content/zh';
import { copyText as writeClipboard } from '../utils/clipboard';
import type { Task } from '../types';

const POLL_MS = 2000;

export default function Processing(): JSX.Element {
  const { id = '' } = useParams();
  const mode = useAppMode();
  const navigate = useNavigate();
  const [task, setTask] = useState<Task | null>(() => (mode === 'demo' ? getDemoTask(id) : null));
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const redirected = useRef(false);

  const poll = useCallback(async (): Promise<void> => {
    try {
      const next = mode === 'demo' ? getDemoTask(id) : await getTask(id);
      if (next) setTask(next);
      if (next?.status === 'succeeded' && !redirected.current) {
        redirected.current = true;
        navigate(`/task/${id}/result`);
      } else if (next?.status === 'failed') {
        setError(next.error?.zhMessage || ERRORS.taskFailed);
      }
    } catch (e) {
      setError(e instanceof Error && e.message ? `${ERRORS.network}（${e.message}）` : ERRORS.network);
    }
  }, [id, mode, navigate]);

  useEffect(() => {
    void poll();
    const timer = window.setInterval(() => void poll(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [poll]);

  const stageIndex = task ? STAGES.findIndex((s) => s.key === task.stage) : 0;
  const percent = task?.progress ?? 0;
  const message = task?.message || STAGES[0].message;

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
    <section className="wrap processing" aria-labelledby="processing-title">
      <h1 id="processing-title" className="section-title">
        正在拆片
      </h1>
      <p className="lead">
        已完成输入，第 1 下点击生效。系统正在处理，页面会持续显示进度，不会空白或假死。
      </p>

      <div className="task-id-row">
        <span>
          {RESULTS.taskId}：<code>{id}</code>
        </span>
        <button type="button" className="btn btn--small btn--ghost" onClick={copyId}>
          {copied ? RESULTS.copied : RESULTS.copyTaskId}
        </button>
      </div>

      <div
        className="progress-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label="出片进度"
      >
        <span className="progress-fill" style={{ width: `${percent}%` }} />
      </div>
      <p className="progress-percent">{percent}%</p>

      <div className="status-live" aria-live="polite" aria-atomic="true">
        <span className="status-icon" aria-hidden="true">
          {task?.status === 'failed' ? '!' : '●'}
        </span>
        {task?.status === 'failed' ? ERRORS.taskFailed : message}
      </div>

      <StepList current={task?.stage || 'received'} failed={task?.status === 'failed'} />

      {error && (
        <div className="error-block">
          <ErrorNotice message={error} />
          <Link className="btn btn--primary" to="/">
            {ERRORS.retry}
          </Link>
        </div>
      )}

      <p className="processing-hint" aria-hidden={stageIndex < 0}>
        处理耗时取决于素材长度与服务配置，本页不承诺固定完成时间。
      </p>
      <p className="sr-only">
        当前阶段：{STAGES[stageIndex]?.label || '接收素材'}，进度 {percent}% 。
      </p>
      <p className="footnote">
        <Link to="/guide#faq">遇到问题？查看故障排查</Link> · <Link to="/demo">{SITE.demoLink}</Link>
      </p>
    </section>
  );
}
