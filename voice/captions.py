# words.json -> app/src/rov/words.ts (every word + phrase subtitles) and rov-proa.srt
import json, os, re
D = os.path.dirname(os.path.dirname(os.path.abspath(__file__))).replace("\\", "/") + "/"
J = json.load(open(D + "voice/words.json", encoding="utf8"))
W = J["words"]
subs, cur = [], []
def flush():
    if cur: subs.append({"w": " ".join(x["w"] for x in cur), "s": cur[0]["s"], "e": cur[-1]["e"]}); cur.clear()
for i, w in enumerate(W):
    if cur and (w["take"] != cur[-1]["take"]): flush()
    cur.append(w)
    txt = " ".join(x["w"] for x in cur)
    nxt = W[i + 1]["w"] if i + 1 < len(W) else ""
    if re.search(r"[.?!:]$", w["w"]) or (re.search(r",$", w["w"]) and len(txt) > 16) or len(txt + " " + nxt) > 44: flush()
flush()
open(D + "app/src/rov/words.ts", "w", encoding="utf8").write(
    "export const TOTAL_S = " + str(J["total"]) + ";\nexport const STARTS: number[] = " + json.dumps(J["starts"]) + ";\n"
    "export const WORDS: { w: string; s: number; e: number; take: string }[] = " + json.dumps(W, ensure_ascii=False) + ";\n"
    "export const SUBS: { w: string; s: number; e: number }[] = " + json.dumps(subs, ensure_ascii=False) + ";\n")
ts = lambda x: f"{int(x//3600):02d}:{int(x%3600//60):02d}:{int(x%60):02d},{min(999,int(round((x%1)*1000))):03d}"
with open(D + "rov-proa.srt", "w", encoding="utf8") as f:
    for k, c in enumerate(subs):
        e = min(c["e"] + 0.35, subs[k + 1]["s"]) if k + 1 < len(subs) else c["e"] + 0.6
        f.write(f"{k+1}\n{ts(c['s'])} --> {ts(e)}\n{c['w']}\n\n")
print(len(subs), "subs"); [print(round(s["s"],2), s["w"]) for s in subs[:12]]
