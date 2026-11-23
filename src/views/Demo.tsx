import { Link } from 'react-router-dom';
import { DEMO, SITE } from '../content/zh';

export default function Demo(): JSX.Element {
  return (
    <div className="wrap demo-page">
      <h1 className="section-title">3 分钟演示</h1>
      <p className="lead">
        看一遍就知道能帮你做什么：输入素材 → 选择平台 → 一键拆片 → 查看结果 → 下载发布包。
      </p>

      <div className="demo-player-wrap">
        <video
          className="demo-player"
          controls
          playsInline
          preload="metadata"
          poster="/demo/poster.jpg"
          aria-label="AutoClip Web 三分钟中文演示视频"
        >
          <source src="/demo/autoclip-demo.mp4" type="video/mp4" />
          你的浏览器不支持在线播放，请使用下方下载链接观看。
        </video>
      </div>

      <p className="demo-note" role="note">
        {DEMO.note}
      </p>

      <div className="demo-downloads">
        <a className="btn btn--primary" href="/demo/autoclip-demo.mp4" download>
          {DEMO.downloadVideo}
        </a>
        <a className="btn btn--ghost" href="/demo/demo.zh.srt" download>
          {DEMO.subtitle}
        </a>
      </div>

      <p className="demo-timeline">
        演示环节：00:00 痛点 → 00:20 输入素材 → 00:50 选平台并一键拆片 → 01:20 进度与结果 → 02:15
        下载发布包 → 02:45 使用说明与开始使用。
      </p>

      <p className="footnote">
        <Link to="/">返回首页开始使用</Link> · <Link to="/guide">{SITE.guideLink}</Link>
      </p>
    </div>
  );
}
