# Audio for "Como um robô submarino se move" (G3 · PROA): underwater bed, thruster hum driven by the
# per-frame thrust of the 3D scene (thrust.json), UI blips on the on-screen texts, calm synth score, ducking,
# limiter + two-pass loudnorm to -12 LUFS / -1.4 dBTP. Output: mix.wav (48 kHz stereo) + stems.
import json, os, subprocess
import numpy as np
import soundfile as sf
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
SR = 48000
W = json.load(open(os.path.join(ROOT, "voice", "words.json"), encoding="utf8"))
DUR = W["total"]; N = int(round(DUR * SR))
TH = json.load(open(os.path.join(HERE, "thrust.json")))
rng = np.random.default_rng(11)
t_ = lambda d: np.arange(int(d * SR)) / SR
def env(n, a=0.005, r=0.1):
    e = np.ones(n); na, nr = int(a * SR), int(r * SR)
    if na: e[:na] = np.linspace(0, 1, na)
    if nr: e[-nr:] *= np.linspace(1, 0, nr) ** 2
    return e
def bp(x, lo, hi, o=2): b, a = signal.butter(o, [lo / (SR / 2), hi / (SR / 2)], "band"); return signal.lfilter(b, a, x)
def lp(x, f, o=2): b, a = signal.butter(o, f / (SR / 2)); return signal.lfilter(b, a, x)
def hp(x, f, o=2): b, a = signal.butter(o, f / (SR / 2), "high"); return signal.lfilter(b, a, x)
def add(buf, ts, x, g=1.0):
    i = int(ts * SR); n = min(len(x), len(buf) - i)
    if n > 0 and i >= 0: buf[i:i + n] += x[:n] * g
def note(m): return 440 * 2 ** ((m - 69) / 12)
def frame_curve(vals):  # per-frame values -> per-sample, smoothed
    x = np.interp(np.arange(N) / SR, np.arange(len(vals)) / 30, vals)
    k = int(0.06 * SR); return np.convolve(x, np.ones(k) / k, mode="same")

env_k = [r[1] for r in TH]
wet = frame_curve([0.0 if e in ("void", "sim") else 1.0 for e in env_k])
sim = frame_curve([1.0 if e == "sim" else 0.0 for e in env_k])
thr = frame_curve([min(2.0, r[2]) for r in TH])

# ---------------- underwater bed: deep rumble + slow swell + random bubbles
rum = lp(np.cumsum(rng.standard_normal(N)) * 0.02, 180); rum -= lp(rum, 15); rum /= np.abs(rum).max()
swell = 0.6 + 0.4 * np.sin(2 * np.pi * np.arange(N) / SR / 7.3)
bed = rum * swell
def blip(f0):
    t = t_(0.06); f = f0 * (1 + 1.5 * t / 0.06)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 60)
bub = np.zeros(N)
for _ in range(int(DUR * 2.2)): add(bub, rng.uniform(0, DUR - 0.1), blip(rng.uniform(500, 1400)), rng.uniform(0.2, 0.7))
bed = bed * 0.5 + bub * 0.15
bed *= wet
# void / sim: soft electronic hum
tt = np.arange(N) / SR
hum = (np.sin(2 * np.pi * 110 * tt) + 0.5 * np.sin(2 * np.pi * 165 * tt)) * 0.05 * (1 - wet)
bed += hum + bp(rng.standard_normal(N), 3000, 6000) * 0.01 * sim

# ---------------- thrusters: motor whine + churn, level and pitch follow the thrust
ph = 2 * np.pi * np.cumsum(140 + 160 * np.clip(thr, 0, 1.5)) / SR
motor = (np.sin(ph) + 0.45 * np.sin(2 * ph) + 0.25 * np.sin(5 * ph)) * 0.25
churn = bp(rng.standard_normal(N), 200, 1600) * (0.6 + 0.4 * np.abs(np.sin(2 * np.pi * 9 * tt)))
thrusters = (motor + churn * 0.8 * wet) * np.clip(thr, 0, 1.5) / 1.5
bubburst = np.zeros(N)
for i in range(0, N - SR // 10, SR // 25):
    if thr[i] > 0.15 and wet[i] > 0.5 and rng.random() < 0.6: add(bubburst, i / SR + rng.uniform(0, 0.04), blip(rng.uniform(700, 1600)), 0.4 * min(1, thr[i]))
thrusters += bubburst * 0.5

# ---------------- UI / transition SFX
def whoosh(d=0.45, lo=200, hi=2500):
    n = int(d * SR); x = rng.standard_normal(n); out = np.zeros(n); seg = 256
    for i in range(0, n, seg):
        c = lo * (hi / lo) ** (i / n); out[i:i + seg] = bp(x[max(0, i - 2048):i + seg], c * 0.7, c * 1.4)[-len(out[i:i + seg]):]
    return out * np.sin(np.pi * np.linspace(0, 1, n)) ** 1.5
def pop(f0=900):
    t = t_(0.14); f = f0 * (1 + 1.2 * np.exp(-t * 50)); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 28)
def chime(f0=1320, d=1.0):
    t = t_(d); return sum(np.sin(2 * np.pi * f0 * r * t) * np.exp(-t * (3 + 2 * i)) for i, r in enumerate([1, 2, 3])) * 0.3
def sonar(d=2.0):
    t = t_(d); return np.sin(2 * np.pi * 1150 * t) * np.exp(-t * 3.2) * env(len(t), 0.004, 0.2)
def tick():
    t = t_(0.08); return np.sin(2 * np.pi * 2000 * t) * np.exp(-t * 50)
def beep(f=1500, d=0.1):
    t = t_(d); return np.sin(2 * np.pi * f * t) * env(len(t), 0.003, 0.03)
from_story = [0.0, 12.005, 22.46, 33.365, 43.395, 53.165, 62.71, 72.09, 81.945, 92.58, 105.7, 117.96, 130.425, 140.94, 135.3]
EV = [(0.25, sonar(), -10), (3.3, sonar(1.5), -18)]
EV += [(c - 0.3, whoosh(0.55), -14) for c in from_story[1:]]
CHIPS = [9.6, 16.2, 18.0, 19.8, 27.6, 28.4, 30.45, 36.8, 38.45, 40.45, 51.35, 61.1, 69.35, 74.9, 75.3, 79.5, 83.7, 88.25, 89.35, 90.5,
         94.6, 96.7, 107.1, 109.3, 113.3, 132.9, 135.5, 137.8, 142.1]
EV += [(c, pop(850 + 60 * (i % 4)), -15) for i, c in enumerate(CHIPS)]
EV += [(101.9, chime(990, 1.4), -10), (40.5, chime(1320, 1.2), -13)]
EV += [(c, beep(1200 + 200 * i), -16) for i, c in enumerate([118.6, 122.3, 126.2, 127.1])] + [(124.0, beep(400, 0.35), -17), (129.6, chime(1760, 0.8), -14)]
EV += [(148.2 + i, tick(), -9) for i in range(3)] + [(151.3, chime(1320, 1.6), -7), (156.2, chime(880, 2.2), -9), (156.25, chime(1320, 2.2), -12)]
sfx = np.zeros(N)
for ts, x, g in EV: add(sfx, ts, x, 10 ** (g / 20))

# ---------------- score: calm, curious pads + plucked arpeggio (C - Am - F - G), 96 BPM
BPM = 96; beat = 60 / BPM; bar = 4 * beat
CH = [[48, 55, 60, 64, 71], [45, 52, 57, 60, 64], [41, 48, 53, 57, 64], [43, 50, 55, 59, 62]]
music = np.zeros(N)
def pad(ms, d):
    t = t_(d); x = sum(np.sin(2 * np.pi * note(m) * t * (1 + dt)) for m in ms for dt in (-0.002, 0.002))
    return lp(x, 1800) * env(len(t), 0.8, 0.9) * 0.06
def pluck(f, d=0.5):
    t = t_(d); return sum(np.sin(2 * np.pi * f * k * t) / k ** 1.7 for k in range(1, 5)) * np.exp(-t * 6) * env(len(t), 0.003, 0.05) * 0.16
def soft_kick():
    t = t_(0.3); return np.sin(2 * np.pi * 55 * t * (1 + 1.5 * np.exp(-t * 35))) * np.exp(-t * 10) * 0.3
nb = int(DUR / bar) + 1
ARP = [0, 2, 1, 3, 2, 4, 3, 2]
for b in range(nb):
    t0 = b * bar; ch = CH[b % 4]
    add(music, t0, pad(ch[1:4], bar + 0.9))
    add(music, t0, (np.sin(2 * np.pi * note(ch[0] - 12) * t_(bar)) * env(int(bar * SR), 0.05, 0.4)) * 0.09)
    if b >= 2:
        for k in range(8): add(music, t0 + k * beat / 2, pluck(note(ch[ARP[k]] + 12)), 0.9 if k % 2 == 0 else 0.6)
    if b >= 4 and b < nb - 3:
        for k in (0, 2): add(music, t0 + k * beat, soft_kick())
fade = np.ones(N); nf = int(4.0 * SR); fade[-nf:] = np.linspace(1, 0, nf) ** 1.5; fade[:int(1.0 * SR)] = np.linspace(0, 1, int(1.0 * SR))
music *= fade

# ---------------- voice, ducking, levels
v, vsr = sf.read(os.path.join(ROOT, "voice", "voice.wav"))
if v.ndim > 1: v = v.mean(1)
voice = np.zeros(N); voice[:min(N, len(v))] = v[:N]
duck = np.ones(N)
for w in W["words"]:
    i0, i1 = int((w["s"] - 0.1) * SR), int((w["e"] + 0.15) * SR); duck[max(0, i0):i1] = 0.45
k = int(0.12 * SR); duck = np.convolve(duck, np.ones(k) / k, mode="same")
def rms_db(x): return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)
vr = rms_db(voice[np.abs(voice) > 1e-4])
music *= 10 ** ((vr - 13 - rms_db(music[np.abs(music) > 1e-5])) / 20); music *= duck
bed *= 10 ** ((vr - 21 - rms_db(bed)) / 20)
thrusters *= 10 ** ((vr - 15 - rms_db(thrusters[np.abs(thrusters) > 1e-4])) / 20); thrusters *= 0.55 + 0.45 * duck
sfx *= 10 ** ((vr - 5 - rms_db(sfx[np.abs(sfx) > 1e-4])) / 20)
mix = voice + music + bed + thrusters + sfx
st = np.stack([mix, mix], 1); st[:, 0] += music * 0.12 + bed * 0.15; st[:, 1] -= music * 0.12 + bed * 0.15
tmp = os.path.join(HERE, "_pre.wav"); sf.write(tmp, st, SR, subtype="FLOAT")
for name, x in (("stem_voice", voice), ("stem_music", music), ("stem_bed", bed), ("stem_thrusters", thrusters), ("stem_sfx", sfx)):
    sf.write(os.path.join(HERE, name + ".wav"), x.astype(np.float32), SR, subtype="FLOAT")
out = os.path.join(HERE, "mix.wav")
r = subprocess.run(["ffmpeg", "-hide_banner", "-i", tmp, "-af", "alimiter=limit=0.5:attack=3:release=60:level=0,loudnorm=I=-12:TP=-1.4:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True)
j = json.loads(r.stderr[r.stderr.rindex("{"):r.stderr.rindex("}") + 1])
af = (f"alimiter=limit=0.5:attack=3:release=60:level=0,loudnorm=I=-12:TP=-1.4:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:"
      f"measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true,aresample=48000")
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", tmp, "-af", af, "-ar", "48000", "-c:a", "pcm_s16le", "-t", f"{DUR:.4f}", out], check=True)
os.remove(tmp)
print("ok", DUR, len(EV), "events")
