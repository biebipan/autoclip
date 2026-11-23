import { DEFAULT_PLATFORMS, STAGES } from '../content/zh';
import type { Clip, CreateTaskInput, Stage, Task } from '../types';

const KEY = 'autoclip-demo-tasks';
const STAGE_MS = 2200; // 6 阶段约 13 秒，演示中足以看清进度
let timer: number | null = null;

type Stored = Record<string, Task>;

function readAll(): Stored {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') as Stored;
  } catch {
    return {};
  }
}

function writeAll(all: Stored): void {
  localStorage.setItem(KEY, JSON.stringify(all));
}

export function getDemoTask(id: string): Task | null {
  return readAll()[id] || null;
}

/** 历史记录页在示例模式下使用：从 localStorage 读取演示任务，按创建时间倒序。 */
export function listDemoTasks(): Task[] {
  return Object.values(readAll()).sort(
    (a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''),
  );
}

export async function getDemoClips(): Promise<Clip[]> {
  const res = await fetch('/fixtures/data.json', { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('fixtures_unavailable');
  const data = (await res.json()) as { clips: Clip[] };
  return data.clips || [];
}

export function demoPackageUrl(): string {
  return '/fixtures/sample-kit.zip';
}

export function startDemoTask(input: CreateTaskInput): Task {
  const taskId = `demo_${Date.now().toString(36)}`;
  const task: Task = {
    taskId,
    status: 'running',
    stage: 'received',
    progress: 5,
    message: STAGES[0].message,
    createdAt: new Date().toISOString(),
  };
  const all = readAll();
  all[taskId] = task;
  writeAll(all);
  runClock(input.platforms.length ? input.platforms : DEFAULT_PLATFORMS);
  return task;
}

/** 模块级单一时钟推进所有进行中的示例任务，切换路由不会中断。 */
function runClock(platforms: string[]): void {
  if (timer !== null) return;
  const stageOrder: Stage[] = STAGES.map((s) => s.key);
  timer = window.setInterval(() => {
    const all = readAll();
    let active = false;
    for (const current of Object.values(all)) {
      if (current.status !== 'running') continue;
      active = true;
      const index = stageOrder.indexOf(current.stage);
      if (index < 0 || index >= stageOrder.length - 1) {
        current.status = 'succeeded';
        current.stage = 'done';
        current.progress = 100;
        current.message = STAGES[STAGES.length - 1].message;
        current.resultSummary = { platforms, clipCount: platforms.length };
      } else {
        const next = index + 1;
        current.stage = stageOrder[next];
        current.progress = Math.round(((next + 1) / stageOrder.length) * 100);
        current.message = STAGES[next].message;
      }
    }
    writeAll(all);
    if (!active && timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
  }, STAGE_MS);
}
