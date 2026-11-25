#!/usr/bin/env python3
"""修补报告中"生成失败"的要点：精确识别失败 Q 段，串行短输入补跑。"""
import sys, json, os, re, urllib.request
from pathlib import Path
BASE = os.getenv("OPENAI_BASE_URL", "https://tokenlink.woa.com/openapi/v1").rstrip("/")
KEY = os.getenv("API_OPENAI_API_KEY", "")
MODEL = os.getenv("API_MODEL_NAME", "hy4")

qa = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
report = Path(sys.argv[2])
text = report.read_text(encoding="utf-8")

# 精确定位失败项：逐行扫描，记录当前 Q
failed = []
cur = None
for line in text.splitlines():
    hm = re.match(r'## Q(\d+)\u3000', line)
    if hm:
        cur = int(hm.group(1))
    if '（生成失败' in line and cur is not None:
        failed.append(cur)
failed = sorted(set(failed))
print("failed Qs:", failed, flush=True)

def ask(prompt):
    data = json.dumps({"model": MODEL, "messages": [{"role": "user", "content": prompt}],
                       "stream": False, "temperature": 0.2}).encode()
    req = urllib.request.Request(BASE + "/chat/completions", data=data,
        headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=90) as r:
        return json.load(r)["choices"][0]["message"]["content"].strip()

by = {it["index"]: it for it in qa["items"]}
for idx in failed:
    it = by.get(idx)
    if not it:
        continue
    prompt = (f"访谈问答。请用3-5条中文要点总结回答核心观点，每条一句，不要编造。\n\n"
              f"问题：{it['question']}\n\n回答字幕：\n{it['answer'][:900]}")
    try:
        summ = ask(prompt)
        print("Q", idx, "ok", flush=True)
    except Exception as e:
        summ = f"（补跑仍失败：{type(e).__name__}）"
        print("Q", idx, "FAIL", type(e).__name__, flush=True)
    # 定位 Q 段：从 "## Qidx　" 到下一个 "## Qn　"
    marker = "## Q%d\u3000" % idx
    start = text.find(marker)
    if start < 0:
        continue
    nexts = [text.find("## Q%d\u3000" % n, start + len(marker)) for n in range(idx+1, idx+50)]
    nexts = [p for p in nexts if p > 0]
    end = min(nexts) if nexts else len(text)
    seg = text[start:end]
    seg2 = re.sub(r'（(?:生成失败|补跑仍失败)：[^）]*）', lambda m: summ, seg, count=1)
    text = text[:start] + seg2 + text[end:]

report.write_text(text, encoding="utf-8")
left = text.count("（生成失败")
print("repaired ->", str(report), "remaining failures:", left, flush=True)
