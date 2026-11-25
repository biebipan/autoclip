#!/usr/bin/env python3
"""用 OpenAI 兼容模型为每个问答块生成精炼要点，输出最终 Markdown 报告。

依赖: extract_qa.py 输出的 JSON。模型配置从环境变量读取：
  OPENAI_BASE_URL, API_OPENAI_API_KEY, API_MODEL_NAME（默认 hy4）

用法:
  python3 summarize_qa.py qa.json report.md
"""
import sys, json, os, urllib.request, concurrent.futures
from pathlib import Path

BASE = os.getenv("OPENAI_BASE_URL", "https://tokenlink.woa.com/openapi/v1").rstrip("/")
KEY = os.getenv("API_OPENAI_API_KEY", "")
MODEL = os.getenv("API_MODEL_NAME", "hy4")

def ask(prompt):
    data = json.dumps({"model": MODEL, "messages": [{"role":"user","content":prompt}],
                       "stream": False, "temperature": 0.2}).encode()
    req = urllib.request.Request(BASE + "/chat/completions", data=data,
        headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=240) as r:
        d = json.load(r)
    return d["choices"][0]["message"]["content"].strip()

def ts(sec):
    h=int(sec//3600); m=int((sec%3600)//60); s=int(sec%60)
    return f"{h:02d}:{m:02d}:{s:02d}"

def main():
    qa = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    outp = Path(sys.argv[2])
    if not KEY:
        print("WARN no API key; writing report without LLM summaries", flush=True)
    lines = ["# 问答要点报告", "",
             f"来源字幕：{qa.get('source_srt','')}",
             f"视频时长：{ts(qa.get('video_duration',0))}（{qa.get('video_duration',0)} 秒）",
             f"提取到 {qa.get('question_count',0)} 个问题", ""]
    items = qa.get("items", [])
    def summarize_one(it):
        if not KEY: return None
        prompt = (f"Below is one question and its answer transcript from an interview. "
                  f"Summarize the core points of the answer in 3-5 concise Chinese bullet points, "
                  f"one sentence each. Do NOT invent content not in the transcript.\n\n"
                  f"Question: {it['question']}\n\nAnswer transcript:\n{it['answer'][:1800]}")
        for attempt in range(2):
            try: return ask(prompt)
            except Exception as e:
                if attempt == 1: return f"（生成失败：{type(e).__name__}）"
    summaries = {}
    if KEY:
        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
            futs = {ex.submit(summarize_one, it): it['index'] for it in items}
            for fut in concurrent.futures.as_completed(futs):
                summaries[futs[fut]] = fut.result()
                print("summarized Q", futs[fut], flush=True)
    for it in items:
        lines += [f'## Q{it["index"]}　{it["question"]}',
                  f'**时间**：{ts(it["start"])} – {ts(it["end"])}（{it["duration"]} 秒）', ""]
        if KEY:
            lines += ["**回答要点**：", summaries.get(it['index'], "（未生成）"), ""]
        else:
            lines += [f'> 回答字幕节选：{it.get("answer_preview","")}', ""]
    outp.write_text("\n".join(lines), encoding="utf-8")
    print("report ->", str(outp), "items:", len(qa.get("items", [])), flush=True)

if __name__ == "__main__":
    main()
