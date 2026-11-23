import { PLATFORMS } from '../content/zh';
import type { PlatformKey } from '../types';

type Props = {
  value: PlatformKey[];
  onChange: (next: PlatformKey[]) => void;
};

export default function PlatformPicker({ value, onChange }: Props): JSX.Element {
  const toggle = (key: PlatformKey): void => {
    onChange(value.includes(key) ? value.filter((v) => v !== key) : [...value, key]);
  };

  const chip = (key: PlatformKey): JSX.Element => {
    const meta = PLATFORMS.find((p) => p.key === key)!;
    const checked = value.includes(key);
    return (
      <label className={`chip${checked ? ' chip--on' : ''}`} key={key}>
        <input
          type="checkbox"
          name="platforms"
          value={key}
          checked={checked}
          onChange={() => toggle(key)}
        />
        <span aria-hidden="true">{checked ? '✓' : '＋'}</span>
        <span>{meta.label}</span>
        <small>{meta.ratio}</small>
      </label>
    );
  };

  return (
    <fieldset className="platform-picker">
      <legend>发布平台（已为你选好推荐项）</legend>
      <p className="field-hint">默认勾选 5 个短视频平台，无需调整即可开始。</p>
      <div className="chip-grid">{PLATFORMS.filter((p) => !p.advanced).map((p) => chip(p.key))}</div>
      <details className="advanced">
        <summary>高级设置（横版平台与版式）</summary>
        <div className="chip-grid">{PLATFORMS.filter((p) => p.advanced).map((p) => chip(p.key))}</div>
        <p className="field-hint">版式由系统按平台自动推荐；发布前请人工检查取景效果。</p>
      </details>
    </fieldset>
  );
}
