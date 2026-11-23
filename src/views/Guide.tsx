import { Link } from 'react-router-dom';
import { GUIDE_SECTIONS, SITE } from '../content/zh';

export default function Guide(): JSX.Element {
  return (
    <div className="wrap guide">
      <header className="guide-head">
        <h1>中文使用说明</h1>
        <p className="lead">第一次使用？建议先花 3 分钟看演示，再按下面的步骤操作。</p>
        <Link className="btn btn--primary" to="/demo">
          {SITE.demoLink}
        </Link>
      </header>

      <div className="guide-layout">
        <nav className="guide-nav" aria-label="说明目录">
          <p className="guide-nav-title">本页目录</p>
          <ol>
            {GUIDE_SECTIONS.map((section, index) => (
              <li key={section.id}>
                {/* HashRouter 下原生 #id 会被当作路由；用 Link 的 hash 交给 ScrollToTop 滚动。 */}
                <Link to={{ pathname: '/guide', hash: `#${section.id}` }}>
                  {index + 1}. {section.title}
                </Link>
              </li>
            ))}
          </ol>
        </nav>

        <div className="guide-content">
          {GUIDE_SECTIONS.map((section, index) => (
            <section key={section.id} id={section.id} className="guide-section" aria-labelledby={`h-${section.id}`}>
              <h2 id={`h-${section.id}`}>
                {index + 1}. {section.title}
              </h2>
              {section.paragraphs.map((text, i) => (
                <p key={i}>{text}</p>
              ))}
              {section.list && (
                <ol className="guide-steps">
                  {section.list.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ol>
              )}
              {section.id === 'demo' && (
                <p>
                  <Link className="text-link" to="/demo">
                    立即观看 3 分钟演示 →
                  </Link>
                </p>
              )}
              <p className="guide-back">
                <Link to="/guide">返回顶部</Link>
              </p>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
