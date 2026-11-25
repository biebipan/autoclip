export type PlatformKey =
  | 'douyin'
  | 'xiaohongshu'
  | 'tiktok'
  | 'reels'
  | 'shorts'
  | 'bilibili'
  | 'youtube';

export type TaskStatus = 'queued' | 'running' | 'succeeded' | 'failed';
export type Stage = 'received' | 'transcribe' | 'select' | 'frame' | 'package' | 'done';

export type TaskError = { code: string; zhMessage: string };

export type Task = {
  taskId: string;
  status: TaskStatus;
  stage: Stage;
  progress: number;
  message: string;
  createdAt: string;
  error?: TaskError;
  resultSummary?: {
    platforms: string[];
    clipCount: number;
    title?: string;
    thumbnailUrl?: string;
  };
};

export type Clip = {
  clipId: string;
  platform: PlatformKey;
  aspectRatio: '9:16' | '16:9';
  durationSec: number;
  thumbnailUrl: string;
  videoUrl: string;
  title: string;
  description: string;
  hashtags: string[];
  score: number;
  rank: number;
};

export type CreateTaskInput =
  | { type: 'url'; url: string; platforms: PlatformKey[]; options: Record<string, unknown> }
  | { type: 'upload'; file: File; srt?: File; platforms: PlatformKey[]; options: Record<string, unknown> };

export type AppMode = 'real' | 'demo';
