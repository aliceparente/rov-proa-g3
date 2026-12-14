# Joins the Nikolas takes (whole, no cuts) with short gaps, then times every script word with faster-whisper.
import json, os, re, subprocess, wave, sys
import numpy as np
from faster_whisper import WhisperModel
SR, HOP = 48000, 240
D = os.path.dirname(os.path.abspath(__file__)).replace("\\", "/") + "/"
texts = json.load(open(D + "texts.json", encoding="utf8"))
GAPS = {"c01": 0.8, "c02": 1.6, "c03": 1.5, "c04": 1.8, "c05": 1.8, "c06": 1.5, "c07": 1.5, "c08": 1.6, "c09": 1.6, "c10": 1.6, "c11": 3.6, "c12": 1.8, "c13": 1.6, "c14": 1.8}
TAIL = 14.0
def load(p):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(r, np.float32).copy()
def env_db(a):
    n = len(a) // HOP
    return 20 * np.log10(np.sqrt((a[:n * HOP].reshape(n, HOP) ** 2).mean(1)) + 1e-9)
def letters(w): return max(1, len(re.sub(r"[^\wÀ-ÿ]", "", w)))
model = WhisperModel("small", device="cpu", compute_type="int8")
mix, words, starts, pos = [], [], [], 0.0
for tid, text in texts:
    a = load(D + "raw/" + tid + ".mp3")
    e = env_db(a); idx = np.where(e > e.max() - 42)[0]
    s0, s1 = max(0, idx[0] - 6) * HOP, min(len(a), (idx[-1] + 24) * HOP)   # keep the whole last syllable + decay
    a = a[s0:s1]
    n = int(0.03 * SR); a[-n:] *= np.linspace(1, 0, n); a[:int(0.004*SR)] *= np.linspace(0, 1, int(0.004*SR))
    pos += GAPS[tid]; starts.append(round(pos, 3))
    segs, _ = model.transcribe(a[::3].astype(np.float32), language="pt", word_timestamps=True)  # 16 kHz
    toks = [(w.word.strip(), w.start, w.end) for s in segs for w in s.words if w.word.strip()]
    dur = len(a) / SR
    xs, ts, c = [0.0], [toks[0][1]], 0.0
    for w, s, t in toks: c += letters(w); xs.append(c); ts.append(min(dur, max(ts[-1], t)))
    xs = np.array(xs) / c
    sw = text.split(); tot = sum(letters(w) for w in sw); k = 0
    for w in sw:
        k0, k = k, k + letters(w)
        words.append({"w": w, "s": round(pos + float(np.interp(k0 / tot, xs, ts)), 3), "e": round(pos + float(np.interp(k / tot, xs, ts)), 3), "take": tid})
    print(f"{pos:6.2f}-{pos+dur:6.2f} {tid} | whisper: {' '.join(t[0] for t in toks)[:150]}")
    mix.append((pos, a)); pos += dur
total = float(np.ceil((pos + TAIL) * 2) / 2)
out = np.zeros(int(total * SR), np.float32)
for p, a in mix: i = int(round(p * SR)); out[i:i + len(a)] += a
out *= 0.89 / np.abs(out).max()
with wave.open(D + "voice.wav", "wb") as f:
    f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((out * 32767).astype(np.int16).tobytes())
for i in range(len(words) - 1): words[i]["e"] = round(max(words[i]["s"] + 0.07, min(words[i]["e"], words[i + 1]["s"])), 3)
json.dump({"total": round(total, 2), "starts": starts, "words": words}, open(D + "words.json", "w", encoding="utf8"), ensure_ascii=False, indent=0)
print("total", round(total, 2))
