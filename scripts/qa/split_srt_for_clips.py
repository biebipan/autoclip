#!/usr/bin/env python3
"""按问答块时间区间，把全片 SRT 切成每段切片对应的字幕（时间归零）。

用法: python3 split_srt_for_clips.py full.srt qa.json clips_dir
输出 clips_dir/qa_001.srt ... 与切片 qa_001.mp4 对应。
"""
import sys, re, json
from pathlib import Path

def parse_srt(path):
    text=Path(path).read_text(encoding='utf-8',errors='replace')
    blocks=re.split(r'\n\s*\n',text.strip()); out=[]
    for b in blocks:
        lines=b.strip().splitlines()
        if len(lines)<3: continue
        m=re.search(r'(\d\d):(\d\d):(\d\d)[,.](\d+)\s*-->\s*(\d\d):(\d\d):(\d\d)[,.](\d+)',lines[1])
        if not m: continue
        g=m.groups()
        def sec(h,mi,s,ms): return int(h)*3600+int(mi)*60+int(s)+int(ms)/1000
        out.append({'start':sec(g[0],g[1],g[2],g[3]),'end':sec(g[4],g[5],g[6],g[7]),
                    'text':' '.join(l.strip() for l in lines[2:] if l.strip())})
    return out

def fmt(sec):
    if sec<0: sec=0
    h=int(sec//3600); m=int((sec%3600)//60); s=int(sec%60); ms=int((sec%1)*1000)
    return f'{h:02d}:{m:02d}:{s:02d},{ms:03d}'

def main():
    segs=parse_srt(sys.argv[1]); qa=json.loads(Path(sys.argv[2]).read_text(encoding='utf-8'))
    outdir=Path(sys.argv[3]); outdir.mkdir(parents=True,exist_ok=True)
    for it in qa['items']:
        s0,e0=it['start'],it['end']
        sel=[x for x in segs if x['start']>=s0-0.5 and x['start']<e0]
        lines=[]; n=0
        for x in sel:
            n+=1
            lines += [str(n), f'{fmt(x["start"]-s0)} --> {fmt(x["end"]-s0)}', x['text'], '']
        p=outdir/f'qa_{it["index"]:03d}.srt'
        p.write_text('\n'.join(lines),encoding='utf-8')
        print(f'{p.name}: {n} subtitle lines, span {e0-s0:.1f}s',flush=True)

if __name__=='__main__': main()
