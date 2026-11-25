#!/usr/bin/env python3
"""用 faster-whisper 把视频转写成 SRT 字幕（本地、无需 API key）。

用法:
  python3 transcribe.py <video.mp4> <output.srt> [model] [language]
默认 model=base, language=zh。模型从 AUTOCLIP_WHISPER_MODELS_GLOBAL 或 HF 缓存加载。
"""
import sys, os
from pathlib import Path

def main():
    video = Path(sys.argv[1]); out = Path(sys.argv[2])
    model_name = sys.argv[3] if len(sys.argv) > 3 else "base"
    lang = sys.argv[4] if len(sys.argv) > 4 else "zh"
    if not video.is_file():
        print("ERROR video not found", flush=True); sys.exit(1)
    out.parent.mkdir(parents=True, exist_ok=True)

    from faster_whisper import WhisperModel
    # 优先用全局预下载模型；否则交给 faster-whisper 从 HF 下载
    global_dir = Path(os.getenv("AUTOCLIP_WHISPER_MODELS_GLOBAL", "/opt/autoclip/whisper-models-global"))
    snap = global_dir / "hub" / ("models--Systran--faster-whisper-" + model_name) / "snapshots"
    model_src = None
    if snap.is_dir():
        cands = [p for p in snap.iterdir() if p.is_dir() and (p / "model.bin").exists()]
        if cands: model_src = str(sorted(cands, key=lambda p: p.stat().st_mtime, reverse=True)[0])
    print("model_src:", model_src or "hf-download", "lang:", lang, flush=True)
    model = WhisperModel(model_src or model_name, device="cpu", compute_type="int8")
    segments, info = model.transcribe(str(video), language=lang, vad_filter=True,
                                       beam_size=5, condition_on_previous_text=False)
    print("detected language:", info.language, "duration:", round(info.duration, 1), flush=True)

    def ts(sec):
        h = int(sec // 3600); m = int((sec % 3600) // 60); s = sec % 60
        return f"{h:02d}:{m:02d}:{s:06.3f}".replace(".", ",")

    n = 0
    with out.open("w", encoding="utf-8") as f:
        for seg in segments:
            n += 1
            text = (seg.text or "").strip()
            if not text: continue
            f.write(f"{n}\n{ts(seg.start)} --> {ts(seg.end)}\n{text}\n\n")
            if n % 50 == 0: print("segments:", n, "at", round(seg.end, 1), "s", flush=True)
    print("DONE segments:", n, "->", str(out), flush=True)

if __name__ == "__main__":
    main()
