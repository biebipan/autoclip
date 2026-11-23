import { STAGES } from '../content/zh';
import type { Stage } from '../types';

type Props = { current: Stage; failed: boolean };

export default function StepList({ current, failed }: Props): JSX.Element {
  const currentIndex = STAGES.findIndex((s) => s.key === current);
  return (
    <ol className="step-list">
      {STAGES.map((stage, index) => {
        const done = !failed && index < currentIndex;
        const active = !failed && index === currentIndex;
        const state = failed && index === currentIndex ? '失败' : done ? '完成' : active ? '进行中' : '等待中';
        const icon = failed && index === currentIndex ? '!' : done ? '✓' : active ? '●' : '○';
        return (
          <li key={stage.key} className={`step${active ? ' step--active' : ''}${done ? ' step--done' : ''}`}>
            <span className="step-icon" aria-hidden="true">
              {icon}
            </span>
            <span className="step-label">{stage.label}</span>
            <span className="step-state">（{state}）</span>
          </li>
        );
      })}
    </ol>
  );
}
