import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PlatformPicker from '../components/PlatformPicker';
import ErrorNotice from '../components/ErrorNotice';
import { useAppMode } from '../AppContext';
import { createTask } from '../api/client';
import { startDemoTask } from '../api/demo';
import { DEFAULT_PLATFORMS, ERRORS, SITE } from '../content/zh';
import type { CreateTaskInput, PlatformKey } from '../types';

type InputMode = 'url' | 'file';

export default function Home(): JSX.Element {
  const mode = useAppMode();
  const navigate = useNavigate();
  const [inputMode, setInputMode] = useState<InputMode>('url');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [srt, setSrt] = useState<File | null>(null);
  const [platforms, setPlatforms] = useState<PlatformKey[]>(DEFAULT_PLATFORMS);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const validate = (): string => {
    if (inputMode === 'url') {
      if (!url.trim()) return ERRORS.emptyUrl;
      if (!/^https?:\/\/\S+$/i.test(url.trim())) return ERRORS.invalidUrl;
    } else {
      if (!file) return ERRORS.emptyFile;
      if (!/\.(mp4|mov|webm|mkv)$/i.test(file.name)) return ERRORS.invalidFileType;
      if (file.size > 500 * 1024 * 1024) return ERRORS.fileTooLarge;
    }
    if (platforms.length === 0) return ERRORS.noPlatform;
    return '';
  };

  const handleSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const input: CreateTaskInput =
        inputMode === 'url'
          ? { type: 'url', url: url.trim(), platforms, options: {} }
          : { type: 'upload', file: file!, ...(srt ? { srt } : {}), platforms, options: {} };
      const task = mode === 'demo' ? startDemoTask(input) : await createTask(input);
      navigate(`/task/${task.taskId}`);
    } catch (e) {
      setError(e instanceof Error && e.message ? `${ERRORS.network}（${e.message}）` : ERRORS.network);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <section className="hero wrap">
        <p className="eyebrow">短视频批量拆条 · 浏览器直接用</p>
        <h1>{SITE.heroTitle}</h1>
        <p className="hero-sub">{SITE.heroSub}</p>
        <div className="hero-links">
          <Link className="text-link" to="/demo">
            {SITE.demoLink}
          </Link>
          <Link className="text-link" to="/guide">
            {SITE.guideLink}
          </Link>
          <Link className="text-link" to="/guide#results">
            {SITE.exampleLink}
          </Link>
        </div>
      </section>

      <section className="wrap workbench" aria-labelledby="workbench-title">
        <h2 id="workbench-title" className="section-title">
          开始出片
        </h2>
        <form onSubmit={handleSubmit} noValidate>
          <div className="tabs" role="group" aria-label="输入方式">
            <button
              type="button"
              aria-pressed={inputMode === 'url'}
              className={`tab${inputMode === 'url' ? ' tab--on' : ''}`}
              onClick={() => {
                setInputMode('url');
                setError('');
              }}
            >
              贴视频链接
            </button>
            <button
              type="button"
              aria-pressed={inputMode === 'file'}
              className={`tab${inputMode === 'file' ? ' tab--on' : ''}`}
              onClick={() => {
                setInputMode('file');
                setError('');
              }}
            >
              上传本地视频
            </button>
          </div>

          {inputMode === 'url' ? (
            <div className="field" key="url-field">
              <label htmlFor="video-url">视频链接</label>
              <input
                id="video-url"
                type="url"
                inputMode="url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  setError('');
                }}
                placeholder="例如：https://example.com/talk-episode-01"
                aria-describedby="url-hint url-error"
                aria-invalid={error ? 'true' : 'false'}
                autoComplete="url"
              />
              <p className="field-hint" id="url-hint">
                请填写公开可访问、无需登录的视频地址。受防盗链限制的链接可能无法读取，可改用上传方式。
              </p>
            </div>
          ) : (
            <div className="field" key="file-field">
              <label htmlFor="video-file">本地视频文件</label>
              <input
                id="video-file"
                type="file"
                accept="video/mp4,video/quicktime,video/webm,video/x-matroska,.mp4,.mov,.webm,.mkv"
                onChange={(e) => {
                  setFile(e.target.files?.[0] || null);
                  setError('');
                }}
                aria-describedby="file-hint file-error"
                aria-invalid={error ? 'true' : 'false'}
              />
              <p className="field-hint" id="file-hint">
                支持 mp4 / mov / webm / mkv，单个文件建议不超过 500 MB。请保持页面打开直到任务创建成功。
              </p>
            </div>
          )}

          {inputMode === 'file' && (
            <div className="field">
              <label htmlFor="subtitle-file">字幕文件（.srt，可选但推荐）</label>
              <input
                id="subtitle-file"
                type="file"
                accept=".srt,application/x-subrip"
                onChange={(e) => setSrt(e.target.files?.[0] || null)}
                aria-describedby="subtitle-hint"
              />
              <p className="field-hint" id="subtitle-hint">
                已有字幕时上传可跳过语音识别、更快出片；没有字幕时请留空。
              </p>
            </div>
          )}

          <PlatformPicker value={platforms} onChange={setPlatforms} />

          <div id="url-error" className="sr-only" aria-live="polite">
            {inputMode === 'url' ? error : ''}
          </div>
          <div id="file-error" className="sr-only" aria-live="polite">
            {inputMode === 'file' ? error : ''}
          </div>
          {error && <ErrorNotice message={error} />}

          <div className="submit-row">
            <button className="btn btn--primary" type="submit" disabled={submitting}>
              <span aria-hidden="true">✂</span> {submitting ? '正在创建任务…' : SITE.primaryAction}
            </button>
            <p className="submit-note">
              第 1 下：默认平台已选好，直接点即可。粘贴链接或选择文件不算点击。
            </p>
          </div>
        </form>
      </section>

      <section className="wrap value-row" aria-label="使用理由">
        <div className="value-card">
          <h3>零安装</h3>
          <p>不用装 Python、FFmpeg、CLI 或模型，打开浏览器就能用。</p>
        </div>
        <div className="value-card">
          <h3>点两下</h3>
          <p>「一键拆片」加「生成发布包并下载」，主路径就这两下。</p>
        </div>
        <div className="value-card">
          <h3>多平台可发</h3>
          <p>画幅、封面、标题、简介、话题和 ZIP 发布包一次给齐。</p>
        </div>
      </section>
    </>
  );
}
