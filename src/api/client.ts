import type { AppMode, Clip, CreateTaskInput, Task } from '../types';

const BASE = '';
const HEALTH_TIMEOUT_MS = 2000;
const REQUEST_TIMEOUT_MS = 15000;

/** 探测后端是否就绪。静态预览下 /api/health 可能命中 SPA 回退返回 HTML，
 *  因此必须同时校验 JSON 与 status 字段，不能只看 HTTP 200。 */
export async function detectMode(): Promise<AppMode> {
  try {
    const res = await fetch(`${BASE}/api/health`, {
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return 'demo';
    const ctype = res.headers.get('content-type') || '';
    if (!ctype.includes('application/json')) return 'demo';
    const data = (await res.json()) as { status?: string; engine?: string };
    return data.status === 'ok' && data.engine === 'autoclip' ? 'real' : 'demo';
  } catch {
    return 'demo';
  }
}

async function parseJson<T>(res: Response): Promise<T> {
  const ctype = res.headers.get('content-type') || '';
  const body = ctype.includes('application/json') ? await res.json() : null;
  if (!res.ok) {
    // FastAPI 的 HTTPException 把内容放在 detail 下；适配器异常放在顶层。
    const detail = body?.detail;
    const msg =
      (typeof detail === 'object' && detail?.zhMessage) ||
      body?.zhMessage ||
      body?.message ||
      `服务返回 ${res.status}`;
    throw new Error(String(msg));
  }
  return body as T;
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    let res: Response;
    if (input.type === 'url') {
      res = await fetch(`${BASE}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: { type: 'url', url: input.url },
          platforms: input.platforms,
          options: input.options,
        }),
        signal: controller.signal,
      });
    } else {
      const form = new FormData();
      form.append('file', input.file);
      if (input.srt) form.append('srt', input.srt);
      form.append('platforms', JSON.stringify(input.platforms));
      form.append('options', JSON.stringify(input.options));
      res = await fetch(`${BASE}/api/tasks/upload`, {
        method: 'POST',
        body: form,
        signal: controller.signal,
      });
    }
    return await parseJson<Task>(res);
  } finally {
    clearTimeout(timer);
  }
}

export async function listTasks(signal?: AbortSignal): Promise<Task[]> {
  const res = await fetch(`${BASE}/api/tasks`, {
    headers: { Accept: 'application/json' },
    signal,
  });
  const data = await parseJson<{ tasks?: Task[] }>(res);
  return data.tasks || [];
}

export async function getTask(taskId: string, signal?: AbortSignal): Promise<Task> {
  const res = await fetch(`${BASE}/api/tasks/${encodeURIComponent(taskId)}`, {
    headers: { Accept: 'application/json' },
    signal,
  });
  return parseJson<Task>(res);
}

export async function getClips(taskId: string, signal?: AbortSignal): Promise<Clip[]> {
  const res = await fetch(`${BASE}/api/tasks/${encodeURIComponent(taskId)}/clips`, {
    headers: { Accept: 'application/json' },
    signal,
  });
  const data = await parseJson<{ clips: Clip[] }>(res);
  return data.clips || [];
}

export function packageUrl(taskId: string): string {
  return `${BASE}/api/tasks/${encodeURIComponent(taskId)}/package`;
}

/** 流式读取并以 Blob 触发下载；发布包可能达数百 MB，不能套用普通请求的 15 秒超时。 */
export async function downloadBlob(
  url: string,
  filename: string,
  onProgress?: (percent: number) => void,
): Promise<void> {
  // 下载请求不传 AbortSignal.timeout：真实发布包传输时间远大于接口请求超时。
  const res = await fetch(url, { headers: { Accept: 'application/zip,application/octet-stream' } });
  if (!res.ok) throw new Error(`download_${res.status}`);

  let blob: Blob;
  if (!res.body) {
    blob = await res.blob();
  } else {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    const total = Number(res.headers.get('content-length') || 0);
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        onProgress?.(total > 0 ? Math.min(100, Math.round((received / total) * 100)) : -1);
      }
    }
    blob = new Blob(chunks as BlobPart[], { type: res.headers.get('content-type') || 'application/zip' });
  }

  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
