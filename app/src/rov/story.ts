// ROV video (G3 · PROA · ICTI/UFBA): 14 scenes timed from voice/words.json.
// Everything here is a pure function of time, so the 3D world and the SVG overlay share one camera.
import { STARTS, TOTAL_S } from "./words";

export const FPS = 30;
export const TOTAL = Math.round(TOTAL_S * FPS);
export type V3 = [number, number, number];
export type Env = "sea" | "void" | "sim" | "hull" | "reef";
export type Pose = { p: V3; yaw: number; pitch: number; roll: number };
export type RovS = Pose & { th: V3; spin?: V3; lamps: number };
export type Cam = { p: V3; look: V3; up: V3; fov: number };
export type State = { k: number; t: number; env: Env; cam: Cam; rovs: RovS[]; trail?: { id: number; prog: number }; axes?: number; bubbles: boolean; marker?: boolean };

/** scene k (0-based) runs [B[k], B[k+1]); the picture leads each take by 0.6 s */
export const B = [0, ...STARTS.slice(1).map((s) => s - 0.6), TOTAL_S];
export const REEF_CUT = 135.3; // hull -> reef inside scene 13
export const sceneAt = (t: number) => { let k = 0; while (k < 13 && t >= B[k + 1]) k++; return k; };

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (x: number) => { const c = clamp(x); return c * c * (3 - 2 * c); };
export const lerp = (a: number, b: number, x: number) => a + (b - a) * x;
export const lerp3 = (a: V3, b: V3, x: number): V3 => [lerp(a[0], b[0], x), lerp(a[1], b[1], x), lerp(a[2], b[2], x)];
export const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const hash = (n: number) => { const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };

// ---------------- moves ----------------
type Kind = "fwd" | "side" | "up" | "yaw" | "arc" | "roll" | "pitch";
export type Move = { t0: number; t1: number; k: Kind; a: number; r?: number; e?: "io" | "in" | "lin"; th?: boolean };
const EASE = { io: (x: number) => x * x * (3 - 2 * x), in: (x: number) => x * x, lin: (x: number) => x };
export const fwdOf = (yaw: number): V3 => [Math.cos(yaw), 0, -Math.sin(yaw)];
export const rightOf = (yaw: number): V3 => [Math.sin(yaw), 0, Math.cos(yaw)];

/** pose + thrusts [left, right, vertical] in -1..1 (positive = pushes the robot forward / up) */
export function run(p0: Pose, moves: Move[], t: number): { pose: Pose; th: V3 } {
  let p: V3 = [...p0.p]; let { yaw, pitch, roll } = p0;
  const th: V3 = [0, 0, 0];
  for (const m of moves) {
    if (t < m.t0 - 0.4) break;
    const e = EASE[m.e ?? "io"](clamp((t - m.t0) / (m.t1 - m.t0)));
    const env = smooth((t - (m.t0 - 0.25)) / 0.3) * (1 - smooth((t - (m.t1 - 0.35)) / 0.3));
    const s = Math.sign(m.a);
    const f = fwdOf(yaw), r = rightOf(yaw);
    switch (m.k) {
      case "fwd": p = add3(p, [f[0] * m.a * e, 0, f[2] * m.a * e]); if (m.th !== false) { th[0] += s * env; th[1] += s * env; } break;
      case "side": p = add3(p, [r[0] * m.a * e, 0, r[2] * m.a * e]); break;
      case "up": p[1] += m.a * e; if (m.th !== false) th[2] += s * env; break;
      case "yaw": yaw += m.a * e; if (m.th !== false) { th[0] += -s * env * 0.85; th[1] += s * env * 0.85; } break;
      case "roll": roll += m.a * e; break;
      case "pitch": pitch += m.a * e; break;
      case "arc": {
        const R = m.r ?? 1, d = m.a * e;
        p = [p[0] + R * s * (Math.sin(yaw + d) - Math.sin(yaw)), p[1], p[2] + R * s * (Math.cos(yaw + d) - Math.cos(yaw))];
        yaw += d;
        if (m.th !== false) { if (m.a < 0) { th[0] += env; th[1] += 0.45 * env; } else { th[0] += 0.45 * env; th[1] += env; } }
        break;
      }
    }
  }
  return { pose: { p, yaw, pitch, roll }, th: th.map((x) => clamp(x, -1, 1)) as V3 };
}
const bob = (pose: Pose, t: number, amt = 1): Pose => ({
  p: [pose.p[0], pose.p[1] + 0.014 * amt * Math.sin(t * 1.3), pose.p[2]],
  yaw: pose.yaw + 0.006 * amt * Math.sin(t * 0.7), pitch: pose.pitch + 0.01 * amt * Math.sin(t * 1.1 + 1), roll: pose.roll + 0.012 * amt * Math.sin(t * 0.9),
});
const P = (x: number, y: number, z: number, yaw = 0): Pose => ({ p: [x, y, z], yaw, pitch: 0, roll: 0 });
const rov = (r: { pose: Pose; th: V3 }, t: number, lamps = 0, spin?: V3, bobAmt = 1): RovS => ({ ...bob(r.pose, t, bobAmt), th: r.th, spin, lamps });
const cam = (p: V3, look: V3, fov = 38, up: V3 = [0, 1, 0]): Cam => ({ p, look, up, fov });
const top = (look: V3, h: number, fov = 40): Cam => cam([look[0] - 0.001, look[1] + h, look[2]], look, fov, [1, 0, 0]);

// ---------------- the 14 scenes ----------------
const M1: Move[] = [
  { t0: 0.95, t1: 2.15, k: "fwd", a: 0.8 }, { t0: 2.3, t1: 3.35, k: "fwd", a: -0.8 }, { t0: 3.4, t1: 4.7, k: "arc", a: -0.7, r: 1.0 },
  { t0: 5.95, t1: 6.55, k: "up", a: 0.32 }, { t0: 6.6, t1: 7.35, k: "up", a: -0.32 }, { t0: 9.7, t1: 12.8, k: "arc", a: -0.9, r: 2.2 },
];
const M2: Move[] = [{ t0: 15.3, t1: 24.5, k: "fwd", a: 3.4, e: "in" }];
const M4: Move[] = [
  { t0: 33.4, t1: 36.4, k: "yaw", a: 0.35, th: false },
  { t0: 36.7, t1: 36.98, k: "fwd", a: 0.28, th: false }, { t0: 36.98, t1: 37.26, k: "fwd", a: -0.28, th: false },
  { t0: 37.26, t1: 37.54, k: "side", a: 0.28 }, { t0: 37.54, t1: 37.82, k: "side", a: -0.28 },
  { t0: 37.82, t1: 38.1, k: "up", a: 0.25, th: false }, { t0: 38.1, t1: 38.38, k: "up", a: -0.25, th: false },
  { t0: 38.45, t1: 38.8, k: "yaw", a: 0.55, th: false }, { t0: 38.8, t1: 39.15, k: "yaw", a: -0.55, th: false },
  { t0: 39.15, t1: 39.5, k: "roll", a: 0.5 }, { t0: 39.5, t1: 39.85, k: "roll", a: -0.5 },
  { t0: 39.85, t1: 40.2, k: "pitch", a: 0.45 }, { t0: 40.2, t1: 40.55, k: "pitch", a: -0.45 },
  { t0: 40.8, t1: 43.4, k: "yaw", a: -0.5, th: false },
];
const M5: Move[] = [{ t0: 45.4, t1: 47.7, k: "fwd", a: 1.8 }, { t0: 48.0, t1: 50.3, k: "fwd", a: -1.8 }];
const M6: Move[] = [{ t0: 56.2, t1: 58.4, k: "up", a: 1.1 }, { t0: 59.2, t1: 61.3, k: "up", a: -1.1 }];
const M7: Move[] = [{ t0: 66.0, t1: 69.8, k: "yaw", a: -Math.PI }];
const M8: Move[] = [{ t0: 74.0, t1: 81.6, k: "arc", a: -0.55 * Math.PI, r: 1.9 }];
const M9: Move[] = [{ t0: 88.3, t1: 89.3, k: "yaw", a: -Math.PI / 2 }, { t0: 89.35, t1: 90.45, k: "fwd", a: 1.2 }, { t0: 90.5, t1: 91.5, k: "yaw", a: Math.PI / 2 }];
const M10: Move[] = [
  { t0: 94.7, t1: 95.5, k: "roll", a: 0.5 }, { t0: 95.6, t1: 96.4, k: "roll", a: -0.5 },
  { t0: 96.8, t1: 97.5, k: "pitch", a: 0.4 }, { t0: 97.55, t1: 98.3, k: "pitch", a: -0.8 }, { t0: 98.35, t1: 99.0, k: "pitch", a: 0.4 },
];
const M12: Move[] = [{ t0: 126.7, t1: 129.6, k: "yaw", a: -Math.PI }];
const M13a: Move[] = [{ t0: 130.6, t1: 135.6, k: "fwd", a: 2.0, e: "lin" }];
const M13b: Move[] = [{ t0: 135.4, t1: 141.0, k: "fwd", a: 1.1, e: "lin" }];
const M14: Move[] = [{ t0: 151.5, t1: 152.8, k: "up", a: 0.45 }, { t0: 153.3, t1: 155.1, k: "yaw", a: -Math.PI / 2 }];

// scene 11: thrust ramps up slowly, then the water brakes the robot once the motor is off
const S11_ON: [number, number][] = [[106.4, 109.4], [111.8, 113.4]];
const S11_X0 = -3.4, S11_Y = -1.8;
const S11_TAB: { x: number[]; v: number[] } = (() => {
  const x: number[] = [], v: number[] = []; let xx = S11_X0, vv = 0;
  for (let i = 0; i <= Math.ceil((B[11] - B[10]) * 120) + 1; i++) {
    const t = B[10] + i / 120;
    const on = S11_ON.some(([a, b]) => t >= a && t < b);
    vv += ((on ? 0.9 - vv : 0) / 1.3 - (on ? 0 : vv / 1.0)) / 120; xx += vv / 120;
    x.push(xx); v.push(vv);
  }
  return { x, v };
})();
export const s11 = (t: number) => { const i = clamp(Math.round((t - B[10]) * 120), 0, S11_TAB.x.length - 1); return { x: S11_TAB.x[i], v: S11_TAB.v[i] }; };
export const S11_STOP = S11_TAB.x[S11_TAB.x.length - 1];
export const s11On = (t: number) => S11_ON.reduce((m, [a, b]) => Math.max(m, smooth((t - a) / 0.15) * (1 - smooth((t - b) / 0.15))), 0);

export function stateAt(t: number): State {
  const k = sceneAt(t);
  const base = { k, t, bubbles: true };
  switch (k) {
    case 0: {
      const r = run(P(-0.4, 0, 0), M1, t);
      return { ...base, env: "sea", cam: cam([1.45, 0.42, 2.35], add3(r.pose.p, [0.2, 0, 0])), rovs: [rov(r, t)] };
    }
    case 1: {
      const r = run(P(0, 0, 0), M2, t); const x = r.pose.p[0];
      return { ...base, env: "sea", cam: cam([x * 0.82 - 0.08, 0.12, 1.25], [x * 0.82 + 0.04, 0, 0.26], 35), rovs: [rov(r, t, 0, undefined, 0.4)] };
    }
    case 2: {
      const spin: V3 = [0.6 * smooth((t - 27.6) / 0.4), 0.6 * smooth((t - 28.4) / 0.4), 0.6 * smooth((t - 30.5) / 0.4)];
      const u = smooth((t - B[2]) / (27.3 - B[2])), v = clamp((t - 27.3) / (B[3] - 27.3));
      const phi = ((40 + 140 * u + 25 * v) * Math.PI) / 180, th = ((14 + 26 * u) * Math.PI) / 180, R = 1.75;
      return { ...base, env: "sea", cam: cam([R * Math.cos(phi) * Math.cos(th), R * Math.sin(th), R * Math.sin(phi) * Math.cos(th)], [0, 0, 0]), rovs: [rov(run(P(0, 0, 0), [], t), t, 0, spin)] };
    }
    case 3: {
      const r = run(P(0, 0, 0), M4, t); const z = lerp(1.08, 0.92, (t - B[3]) / (B[4] - B[3]));
      return { ...base, env: "void", bubbles: false, cam: cam([1.75 * z, 0.95 * z, 2.35 * z], [0, 0, 0]), rovs: [rov(r, t, 0, undefined, 0.5)], axes: smooth((t - 35.9) / 0.5) };
    }
    case 4: return { ...base, env: "sea", cam: cam([0, 0.25, 3.4], [0, 0, 0], 40), rovs: [rov(run(P(-0.9, 0, 0), M5, t), t)] };
    case 5: return { ...base, env: "sea", cam: cam([0.5, -1.45, 3.8], [0, -1.7, 0], 40), rovs: [rov(run(P(0, -2.0, 0), M6, t), t)] };
    case 6: return { ...base, env: "sea", cam: top([0, 0, 0], 2.9), rovs: [rov(run(P(0, 0, 0), M7, t), t, 0, undefined, 0.3)] };
    case 7: {
      const r = run(P(-1.4, 0, -1.2), M8, t);
      return { ...base, env: "sea", cam: top([-0.3, 0, -0.05], 5.4), rovs: [rov(r, t, 0, undefined, 0.3)], trail: { id: 0, prog: clamp((t - 74.0) / (81.6 - 74.0)) } };
    }
    case 8: {
      const r = run(P(-0.5, 0, -0.6), M9, t);
      return { ...base, env: "sea", cam: top([-0.45, 0, 0], 3.7), rovs: [rov(r, t, 0, undefined, 0.3)], trail: { id: 1, prog: clamp((t - 88.3) / (91.5 - 88.3)) } };
    }
    case 9: {
      const r = run(P(0, 0, 0), M10, t); const z = 1 + 0.25 * smooth((t - 100.5) / 4);
      return { ...base, env: "sea", cam: cam([1.75 * z, 0.38 * z, 1.55 * z], [0, 0, 0]), rovs: [rov(r, t, 0, undefined, 0.6)] };
    }
    case 10: {
      const { x } = s11(t); const on = s11On(t);
      const cx = -1.6 + (x - S11_X0) * 0.5;
      return { ...base, env: "sea", marker: true, cam: cam([cx, S11_Y + 0.35, 4.3], [cx, S11_Y - 0.1, 0], 40), rovs: [{ ...bob(P(x, S11_Y, 0), t, 0.5), th: [on, on, 0], lamps: 0 }] };
    }
    case 11: {
      const a = run(P(0, 0, -1.3), [], t), b = run(P(0, 0, 1.3), M12, t);
      return { ...base, env: "sim", bubbles: false, cam: top([0, 0, 0], 4.6), rovs: [rov(a, t, 0, undefined, 0), rov(b, t, 0, undefined, 0)] };
    }
    case 12: {
      if (t < REEF_CUT) {
        const r = run(P(-1.5, 0, 0), M13a, t); const x = r.pose.p[0];
        return { ...base, env: "hull", cam: cam([x + 1.5, 0.3, 1.5], [x - 0.15, 0.05, -0.3], 40), rovs: [rov(r, t, 1)] };
      }
      const r = run(P(-0.8, -1.7, 0.2), M13b, t); const x = r.pose.p[0];
      return { ...base, env: "reef", cam: cam([x + 1.9, -0.95, 2.1], [x + 0.1, -2.05, 0], 40), rovs: [rov(r, t, 1)] };
    }
    default: {
      const r = run(P(0, -1.7, 0), M14, t);
      const u = smooth((t - 143.0) / 3.6);
      const fpv: Cam = cam([0.36, -1.78, 0], [4, -2.25, 0.1], 46);
      const rp = r.pose.p, back: Cam = cam([rp[0] + 2.3, rp[1] + 0.55, rp[2] + 1.6], [rp[0], rp[1] - 0.05, rp[2]], 40);
      let c: Cam = { p: lerp3(fpv.p, back.p, u), look: lerp3(fpv.look, back.look, smooth((t - 143.2) / 2.4)), up: [0, 1, 0], fov: lerp(46, 40, u) };
      const w = smooth((t - 147) / 15); c = { ...c, p: add3(c.p, [0.2 * w, 0.1 * w, 0.35 * w]) };
      return { ...base, env: "reef", cam: c, rovs: [rov(r, t, 1, undefined, 0.6)] };
    }
  }
}

/** sampled path of a scene for the light trail (top-down scenes 8 and 9) */
export const TRAILS: V3[][] = [
  Array.from({ length: 121 }, (_, i) => run(P(-1.4, 0, -1.2), M8, lerp(74.0, 81.6, i / 120)).pose.p),
  Array.from({ length: 121 }, (_, i) => run(P(-0.5, 0, -0.6), M9, lerp(88.3, 91.5, i / 120)).pose.p),
];

/** dark dips at the cuts */
export const CUTS = [...B.slice(1, 14), REEF_CUT];
export const dipAt = (t: number) => {
  let d = Math.max(1 - t / 0.5, 1 - (TOTAL_S - t) / 1.2);
  for (const c of CUTS) d = Math.max(d, 1 - Math.abs(t - c) / 0.28);
  return clamp(d);
};
