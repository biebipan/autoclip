import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { SITE } from './content/zh';
import { useAppMode } from './AppContext';
import Home from './views/Home';
import Processing from './views/Processing';
import Results from './views/Results';
import Guide from './views/Guide';
import Demo from './views/Demo';
import History from './views/History';
import Publish from './views/Publish';

function ScrollToTop(): null {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      return;
    }
    // 跨页锚点（如 /guide#faq）在目标组件挂载后才能定位，等一帧再滚动。
    const id = decodeURIComponent(hash.slice(1));
    const frame = requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView();
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, hash]);
  return null;
}

export default function App(): JSX.Element {
  const mode = useAppMode();
  return (
    <div className="app-shell">
      <button
        type="button"
        className="skip-link"
        onClick={() => document.getElementById('main')?.focus()}
      >
        跳到主要内容
      </button>
      <header className="site-header">
        <div className="wrap header-inner">
          <Link className="brand" to="/" aria-label={`${SITE.name}首页`}>
            <span className="brand-mark" aria-hidden="true">
              ✂
            </span>
            <span>{SITE.name}</span>
          </Link>
          <nav aria-label="主导航">
            <ul className="nav-list">
              <li>
                <Link to="/history">{SITE.historyLink}</Link>
              </li>
              <li>
                <Link to="/publish">{SITE.publishLink}</Link>
              </li>
              <li>
                <Link to="/guide">{SITE.guideLink}</Link>
              </li>
              <li>
                <Link to="/demo">{SITE.demoLink}</Link>
              </li>
            </ul>
          </nav>
        </div>
      </header>
      {mode === 'demo' && (
        <div className="mode-banner" role="status">
          <div className="wrap">
            示例模式：当前未连接出片服务，界面与演示可正常浏览，但不会真实处理视频。
            <Link to="/guide#faq">了解详情</Link>
          </div>
        </div>
      )}
      <main id="main" tabIndex={-1}>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/task/:id" element={<Processing />} />
          <Route path="/task/:id/result" element={<Results />} />
          <Route path="/history" element={<History />} />
          <Route path="/publish" element={<Publish />} />
          <Route path="/guide" element={<Guide />} />
          <Route path="/demo" element={<Demo />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      <footer className="site-footer">
        <div className="wrap footer-inner">
          <span>{SITE.name} · {SITE.tagline}</span>
          <span>发布前请人工检查字幕、取景与内容完整性；请确认素材版权。</span>
        </div>
      </footer>
    </div>
  );
}
