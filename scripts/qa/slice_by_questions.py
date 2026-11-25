#!/usr/bin/env python3
"""按 extract_qa.py 的问题时间点，用 ffmpeg 从原视频切出每个问答片段。

用法:
  python3 slice_by_questions.py <video> qa.json <outdir>
输出 outdir/qa_001.mp4 ... 以及 manifest.json。
"""
import sys, json, subprocess
from pathlib import Path

def main():
    video = Path(sys.argv[1]); qa = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
    outdir = Path(sys.argv[3]); outdir.mkdir(parents=True, exist_ok=True)
    manifest=[]
    for it in qa.get("items", []):
        name = f'qa_{it["index"]:03d}.mp4'
        dst = outdir/name
        cmd=["ffmpeg","-y","-loglevel","error","-ss",str(it["start"]),"-i",str(video),
             "-t",str(min(it["duration"],180)),"-c:v","libx264","-preset","veryfast","-crf","22",
             "-c:a","aac","-movflags","+faststart",str(dst)]
        print("cut", name, it["start"], it["duration"], flush=True)
        r=subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode==0 and dst.exists():
            manifest.append({"index":it["index"],"question":it["question"],
                             "start":it["start"],"end":it["end"],"file":name})
    (outdir/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding="utf-8")
    print("sliced", len(manifest), "->", str(outdir), flush=True)

if __name__ == "__main__":
    main()
