#!/usr/bin/env python3
"""从 SRT 字幕中提取"问题清单"，按问题切问答块，输出 JSON。

识别策略（针对访谈/问答类视频）：
  1. 字幕句含中文问号「？」或英文问号，或以典型疑问词/提问句式开头 -> 记为问题候选；
  2. 把问题句与其后若干句合并为一个 QA 块（默认到下一个问题出现前，最多 max_span 秒），
     作为"该问题的回答"；
  3. 合并过短的问题（<6 字）与过密的问题（间隔<15 秒）以降噪。

用法:
  python3 extract_qa.py input.srt output.json [--max-span 90]

输出 JSON: {video_duration, question_count, items:[{index, question, start, end, duration, answer}]}
start/end 为秒，便于 ffmpeg -ss/-to 精确切片。
"""
import sys, re, json
from pathlib import Path

QUESTION_MARKS = "？?"
# 中文疑问词（句中出现即可，中文访谈问句常无问号）
QUESTION_WORDS_ZH = [
    "为什么", "怎么做", "如何", "什么是", "是否", "能不能", "可以吗", "会不会",
    "有没有", "是不是", "你觉得", "你认为", "你怎么看", "哪一项", "哪个",
    "多久", "多少", "哪里", "何时", "凭什么", "为什么不",
]
# 英文：仅在句首出现疑问词才算问题，避免把 "What the AI wants will happen" 这类陈述误判
QUESTION_STARTS_EN = [
    "what ", "why ", "how ", "when ", "where ", "who ", "which ", "do you ", "does ",
    "did you ", "are you ", "is it ", "is there ", "can you ", "could you ", "would you ",
    "should ", "will you ", "have you ", "tell me ", "so what ", "and what ", "but why ",
]

def parse_srt(path):
    text = Path(path).read_text(encoding="utf-8", errors="replace")
    blocks = re.split(r"\n\s*\n", text.strip())
    out = []
    for b in blocks:
        lines = b.strip().splitlines()
        if len(lines) < 3: continue
        m = re.search(r"(\d\d):(\d\d):(\d\d)[,.](\d+)\s*-->\s*(\d\d):(\d\d):(\d\d)[,.](\d+)", lines[1])
        if not m: continue
        g = m.groups()
        def sec(h, mi, s, ms): return int(h)*3600 + int(mi)*60 + int(s) + int(ms)/1000
        start = sec(g[0],g[1],g[2],g[3]); end = sec(g[4],g[5],g[6],g[7])
        content = " ".join(l.strip() for l in lines[2:] if l.strip())
        if content: out.append({"start": start, "end": end, "text": content})
    return out

def is_question(t):
    s = t.strip()
    low = s.lower()
    # 有明确问号：中英文都算（但英文需有一定长度，避免碎片）
    if any(m in s for m in QUESTION_MARKS):
        return len(low) >= 12 or any(w in low for w in QUESTION_WORDS_ZH)
    # 无问号时：中文靠疑问词命中；英文必须句首疑问词且足够长
    if any(w in s for w in QUESTION_WORDS_ZH):
        return len(s) >= 8
    return len(low) >= 20 and any(low.startswith(w) for w in QUESTION_STARTS_EN)

def main():
    inp = Path(sys.argv[1]); outp = Path(sys.argv[2])
    max_span = 90
    if "--max-span" in sys.argv:
        max_span = int(sys.argv[sys.argv.index("--max-span")+1])
    max_questions = 30
    if "--max-questions" in sys.argv:
        max_questions = int(sys.argv[sys.argv.index("--max-questions")+1])
    segs = parse_srt(inp)
    if not segs:
        print("ERROR no subtitles parsed", flush=True); sys.exit(1)

    # 1) 候选问题句，合并连续字幕里属于同一问题的片段
    cand = []
    for s in segs:
        if is_question(s["text"]) and len(s["text"].strip()) >= 4:
            if cand and s["start"] - cand[-1]["start"] < 12 and not cand[-1]["text"].endswith(("？","?")):
                # 同一问题的续句，拼进去
                cand[-1]["text"] += " " + s["text"]
                cand[-1]["end"] = s["end"]
            else:
                cand.append({"start": s["start"], "end": s["end"], "text": s["text"]})

    # 2) 降噪：太短 / 太密的问题
    picked = []
    for c in cand:
        if len(c["text"].strip()) < 12: continue
        if picked and c["start"] - picked[-1]["start"] < 30:
            continue
        picked.append(c)

    # 2b) 数量上限：按均匀采样保留最重要的前 max_questions 个
    if len(picked) > max_questions:
        step = len(picked) / max_questions
        picked = [picked[int(i * step)] for i in range(max_questions)]

    # 3) 每个问题 = 问题文本 + 其后到下一问题前的回答字幕
    items = []
    for i, q in enumerate(picked):
        q_end = min(q["end"] + max_span, picked[i+1]["start"] if i+1 < len(picked) else q["end"] + max_span)
        q_end = min(q_end, segs[-1]["end"])
        ans = " ".join(s["text"] for s in segs if s["start"] >= q["end"] and s["start"] < q_end)
        items.append({
            "index": i+1,
            "question": q["text"].strip(),
            "start": round(q["start"], 2),
            "end": round(q_end, 2),
            "duration": round(q_end - q["start"], 2),
            "answer": ans.strip(),
            "answer_preview": ans.strip()[:300],
        })

    result = {
        "source_srt": str(inp),
        "video_duration": round(segs[-1]["end"], 2),
        "question_count": len(items),
        "items": items,
    }
    outp.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print("questions:", len(items), "->", str(outp), flush=True)
    for it in items[:5]:
        print(f'  Q{it["index"]} [{it["start"]}-{it["end"]}s] {it["question"][:60]}', flush=True)

if __name__ == "__main__":
    main()
