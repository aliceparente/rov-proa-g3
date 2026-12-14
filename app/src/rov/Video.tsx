// "Como um robô submarino se move" — G3 · Projeto PROA · ICTI/UFBA. 1920x1080, 30 fps.
import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { World } from "./world";
import { FPS, State, V3, stateAt, dipAt, smooth, clamp, s11, s11On, B, lerp } from "./story";
import { SUBS } from "./words";

const WD = 1920, HT = 1080;
const setCam = (c: THREE.PerspectiveCamera, st: State) => {
  c.fov = st.cam.fov; c.aspect = WD / HT; c.near = 0.03; c.far = 1200;
  c.position.set(...st.cam.p); c.up.set(...st.cam.up); c.lookAt(...st.cam.look); c.updateProjectionMatrix(); c.updateMatrixWorld(true);
};

const Inner: React.FC<{ st: State }> = ({ st }) => {
  const { camera, scene } = useThree();
  const world = useMemo(() => new World(), []);
  scene.fog = world.fog;
  setCam(camera as THREE.PerspectiveCamera, st);
  world.update(st, camera as THREE.PerspectiveCamera);
  return <primitive object={world.root} dispose={null} />;
};

// ---------------- overlay helpers ----------------
const pc = new THREE.PerspectiveCamera();
const e = new THREE.Euler(0, 0, 0, "YZX");
/** world point -> screen px */
const proj = (st: State, p: V3): [number, number] => { setCam(pc, st); const v = new THREE.Vector3(...p).project(pc); return [(v.x * 0.5 + 0.5) * WD, (-v.y * 0.5 + 0.5) * HT]; };
/** point in robot i's own frame -> world */
const onRov = (st: State, i: number, l: V3): V3 => { const r = st.rovs[i]; e.set(r.roll, r.yaw, r.pitch, "YZX"); const v = new THREE.Vector3(...l).applyEuler(e).add(new THREE.Vector3(...r.p)); return [v.x, v.y, v.z]; };
const pr = (st: State, i: number, l: V3) => proj(st, onRov(st, i, l));

const FONT = "'Segoe UI', Arial, sans-serif";
const fade = (t: number, a: number, b = 1e9, d = 0.3) => smooth((t - a) / d) * (1 - smooth((t - b) / d));

const Chip: React.FC<{ x: number; y: number; text: string; o: number; size?: number; color?: string; bg?: string; anchor?: "middle" | "start" | "end" }> = ({ x, y, text, o, size = 40, color = "#fff", bg = "rgba(3,22,44,0.78)", anchor = "middle" }) => {
  if (o <= 0.001) return null;
  const w = text.length * size * 0.56 + size * 1.1, h = size * 1.55;
  const x0 = anchor === "middle" ? x - w / 2 : anchor === "start" ? x : x - w;
  const sc = 0.85 + 0.15 * o;
  return (
    <g opacity={o} transform={`translate(${x} ${y}) scale(${sc}) translate(${-x} ${-y})`}>
      <rect x={x0} y={y - h / 2} width={w} height={h} rx={h / 2} fill={bg} stroke="#ffc61a" strokeWidth={3} />
      <text x={x0 + w / 2} y={y + size * 0.36} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={size} fill={color}>{text}</text>
    </g>
  );
};
const Arrow: React.FC<{ a: [number, number]; b: [number, number]; o: number; color?: string; w?: number; dash?: boolean; grow?: number }> = ({ a, b, o, color = "#ffc61a", w = 9, dash, grow = 1 }) => {
  if (o <= 0.001) return null;
  const bx = a[0] + (b[0] - a[0]) * grow, by = a[1] + (b[1] - a[1]) * grow;
  const ang = Math.atan2(by - a[1], bx - a[0]), hl = w * 3.2;
  const lx = bx - Math.cos(ang) * hl * 0.8, ly = by - Math.sin(ang) * hl * 0.8;
  const head = `${bx},${by} ${bx - Math.cos(ang - 0.5) * hl},${by - Math.sin(ang - 0.5) * hl} ${bx - Math.cos(ang + 0.5) * hl},${by - Math.sin(ang + 0.5) * hl}`;
  return (
    <g opacity={o}>
      <line x1={a[0]} y1={a[1]} x2={lx} y2={ly} stroke="rgba(0,0,0,0.55)" strokeWidth={w + 6} strokeLinecap="round" strokeDasharray={dash ? `${w * 2} ${w * 1.6}` : undefined} />
      <polygon points={head} fill="rgba(0,0,0,0.55)" stroke="rgba(0,0,0,0.55)" strokeWidth={6} strokeLinejoin="round" />
      <line x1={a[0]} y1={a[1]} x2={lx} y2={ly} stroke={color} strokeWidth={w} strokeLinecap="round" strokeDasharray={dash ? `${w * 2} ${w * 1.6}` : undefined} />
      <polygon points={head} fill={color} />
    </g>
  );
};
const Title: React.FC<{ text: string; o: number; y?: number; size?: number; color?: string; x?: number }> = ({ text, o, y = 120, size = 64, color = "#fff", x = WD / 2 }) => o <= 0.001 ? null : (
  <text x={x} y={y + (1 - o) * 20} opacity={o} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={size} fill={color} stroke="#04182e" strokeWidth={size * 0.16} strokeLinejoin="round" paintOrder="stroke">{text}</text>
);
const Leader: React.FC<{ from: [number, number]; to: [number, number]; o: number }> = ({ from, to, o }) => o <= 0.001 ? null : (
  <g opacity={o}><line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke="#ffc61a" strokeWidth={4} /><circle cx={to[0]} cy={to[1]} r={9} fill="#ffc61a" stroke="#04182e" strokeWidth={3} /></g>
);

const Subtitle: React.FC<{ t: number }> = ({ t }) => {
  const i = SUBS.findIndex((s, k) => t >= s.s - 0.05 && t < Math.min(s.e + 0.35, SUBS[k + 1]?.s ?? 1e9) - 0.05);
  if (i < 0) return null;
  return <text x={WD / 2} y={1032} textAnchor="middle" fontFamily={FONT} fontWeight={700} fontSize={44} fill="#fff" stroke="#05121f" strokeWidth={9} strokeLinejoin="round" paintOrder="stroke">{SUBS[i].w}</text>;
};

// ---------------- per-scene overlays ----------------
const GREEN = "#5dff9b", ORANGE = "#ff9a3c", RED = "#ff5d5d";
const Overlay: React.FC<{ st: State }> = ({ st }) => {
  const t = st.t;
  switch (st.k) {
    case 0: return <Title text="Como um robô submarino se move?" o={fade(t, 9.6, B[1] - 0.35)} y={150} size={76} />;
    case 1: {
      const x = st.rovs[0].p[0];
      const a1 = proj(st, [x - 0.14, -0.13, 0.3]), b1 = proj(st, [x - 0.62, -0.13, 0.3]);
      const a2 = proj(st, [x - 0.05, 0.21, 0.25]), b2 = proj(st, [x + 0.38, 0.21, 0.25]);
      const g1 = smooth((t - 16.2) / 0.5), g2 = smooth((t - 18.0) / 0.5);
      return <>
        <Arrow a={a1} b={b1} o={fade(t, 16.2)} color="#7fe3ff" grow={g1} w={12} />
        <Chip x={(a1[0] + b1[0]) / 2} y={a1[1] + 95} text="água vai para trás" o={fade(t, 16.5)} size={38} />
        <Arrow a={a2} b={b2} o={fade(t, 18.0)} grow={g2} w={12} />
        <Chip x={(a2[0] + b2[0]) / 2} y={Math.max(70, a2[1] - 75)} text="robô vai para frente" o={fade(t, 18.3)} size={38} />
        <Title text="ação e reação" o={fade(t, 19.8)} y={110} size={60} color="#ffc61a" x={420} />
      </>;
    }
    case 2: {
      const L = pr(st, 0, [-0.04, 0, -0.3]), R = pr(st, 0, [-0.04, 0, 0.3]), V = pr(st, 0, [0, 0.12, 0]);
      const lab = (p: [number, number], dx: number, dy: number, txt: string, t0: number) => <>
        <Leader from={[p[0] + dx, p[1] + dy]} to={p} o={fade(t, t0)} />
        <Chip x={p[0] + dx} y={p[1] + dy} text={txt} o={fade(t, t0)} size={40} />
      </>;
      return <>
        {lab(L, -260, 120, "esquerdo", 27.6)}
        {lab(R, 260, 120, "direito", 28.4)}
        {lab(V, 0, -230, "vertical", 30.45)}
      </>;
    }
    case 3: return <>
      <Chip x={WD / 2 - 470} y={130} text="3 deslocamentos" o={fade(t, 36.8)} size={46} />
      <Chip x={WD / 2} y={130} text="+ 3 giros" o={fade(t, 38.45)} size={46} />
      <Chip x={WD / 2 + 470} y={130} text="= 6 graus de liberdade" o={fade(t, 40.45)} size={46} color="#ffc61a" />
    </>;
    case 4: {
      const p = st.rovs[0].p, th = st.rovs[0].th[0];
      const a = proj(st, [p[0] - 0.25, 0.36, 0]), b = proj(st, [p[0] + 0.25, 0.36, 0]);
      return <>
        <Arrow a={th >= 0 ? a : b} b={th >= 0 ? b : a} o={clamp(Math.abs(th) * 1.5)} color={th >= 0 ? GREEN : ORANGE} />
        <Chip x={(a[0] + b[0]) / 2} y={a[1] - 70} text={th >= 0 ? "frente" : "ré"} o={clamp(Math.abs(th) * 1.5)} size={36} />
        <Title text="surge: frente e ré" o={fade(t, 51.35)} />
      </>;
    }
    case 5: {
      const p = st.rovs[0].p, v = st.rovs[0].th[2];
      const r0 = proj(st, [p[0] + 0.55, p[1] - 0.25, 0]), r1 = proj(st, [p[0] + 0.55, p[1] + 0.25, 0]);
      const w0 = proj(st, [p[0], p[1] - 0.2, 0]), w1 = proj(st, [p[0], p[1] - 0.6, 0]);
      const o = clamp(Math.abs(v) * 1.5);
      return <>
        <Arrow a={v >= 0 ? r0 : r1} b={v >= 0 ? r1 : r0} o={o} color={v >= 0 ? GREEN : ORANGE} />
        <Chip x={r0[0] + 130} y={(r0[1] + r1[1]) / 2} text={v >= 0 ? "robô sobe" : "robô desce"} o={o} size={34} anchor="start" />
        <Arrow a={v >= 0 ? w0 : w1} b={v >= 0 ? w1 : w0} o={o * 0.95} color="#7fe3ff" w={8} />
        <Chip x={w1[0] - 120} y={(w0[1] + w1[1]) / 2} text="água" o={o} size={30} anchor="end" />
        <Title text="heave: sobe e desce" o={fade(t, 61.1)} />
      </>;
    }
    case 6: {
      const o = fade(t, 65.8, 70.3);
      const la = pr(st, 0, [-0.26, 0, -0.5]), lb = pr(st, 0, [0.24, 0, -0.5]);
      const ra = pr(st, 0, [0.24, 0, 0.5]), rb = pr(st, 0, [-0.26, 0, 0.5]);
      return <>
        <Arrow a={la} b={lb} o={o} color={GREEN} w={11} />
        <Arrow a={ra} b={rb} o={o} color={ORANGE} w={11} />
        <Chip x={lb[0] + (lb[0] - la[0]) * 0.35} y={lb[1] + (lb[1] - la[1]) * 0.35} text="esquerdo: frente" o={o} size={34} color={GREEN} />
        <Chip x={rb[0] + (rb[0] - ra[0]) * 0.35} y={rb[1] + (rb[1] - ra[1]) * 0.35} text="direito: trás" o={o} size={34} color={ORANGE} />
        <Title text="yaw: guinada" o={fade(t, 69.35)} />
      </>;
    }
    case 7: {
      const o = fade(t, 74.8);
      const la = pr(st, 0, [-0.25, 0, -0.45]), lb = pr(st, 0, [0.45, 0, -0.45]);
      const ra = pr(st, 0, [-0.25, 0, 0.45]), rb = pr(st, 0, [0.07, 0, 0.45]);
      return <>
        <Arrow a={la} b={lb} o={o} color={GREEN} w={15} />
        <Arrow a={ra} b={rb} o={o} color={GREEN} w={6} />
        <Chip x={330} y={180} text="esquerdo: mais força" o={fade(t, 74.9)} size={36} />
        <Chip x={330} y={260} text="direito: menos força" o={fade(t, 75.3)} size={36} />
        <Title text="curva para a direita" o={fade(t, 79.5)} y={110} size={58} />
      </>;
    }
    case 8: {
      const r0 = pr(st, 0, [0, 0, 0.42]), r1 = pr(st, 0, [0, 0, 1.15]);
      const xo = fade(t, 84.0, 88.0);
      const steps: [string, number][] = [["1. virar", 88.3], ["2. avançar", 89.35], ["3. virar", 90.5]];
      return <>
        <Arrow a={r0} b={r1} o={xo} color={RED} dash w={10} />
        {xo > 0 && <g opacity={xo} stroke={RED} strokeWidth={12} strokeLinecap="round"><line x1={(r0[0] + r1[0]) / 2 - 40} y1={r0[1] - 40} x2={(r0[0] + r1[0]) / 2 + 40} y2={r0[1] + 40} /><line x1={(r0[0] + r1[0]) / 2 + 40} y1={r0[1] - 40} x2={(r0[0] + r1[0]) / 2 - 40} y2={r0[1] + 40} /></g>}
        <Title text="sway: sem motor para isso" o={fade(t, 83.7, 88.0)} />
        <Title text="virar, avançar, virar" o={fade(t, 88.25)} />
        {steps.map(([s, t0], i) => <Chip key={s} x={1560} y={360 + i * 100} text={s} o={fade(t, t0)} size={40} color={t >= t0 && (i === 2 || t < steps[i + 1][1]) ? "#ffc61a" : "#fff"} />)}
      </>;
    }
    case 9: {
      const sum = fade(t, 101.9);
      return <>
        <Chip x={WD / 2 - 260} y={130} text="roll: tomba" o={fade(t, 94.6, 101.6)} size={46} />
        <Chip x={WD / 2 + 260} y={130} text="pitch: inclina" o={fade(t, 96.7, 101.6)} size={46} />
        {sum > 0 && <g opacity={sum}>
          <rect x={WD / 2 - 560} y={330} width={1120} height={330} rx={36} fill="rgba(3,22,44,0.86)" stroke="#ffc61a" strokeWidth={4} />
          <text x={WD / 2} y={450} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={56} fill={GREEN}>controla: surge, heave, yaw</text>
          <text x={WD / 2} y={570} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={56} fill={RED}>não controla: sway, roll, pitch</text>
        </g>}
      </>;
    }
    case 10: {
      const { v } = s11(t), on = s11On(t), o = fade(t, 106.3);
      return <>
        <Chip x={WD / 2 - 270} y={130} text="arranca aos poucos" o={fade(t, 107.1)} size={44} />
        <Chip x={WD / 2 + 270} y={130} text="a água freia" o={fade(t, 109.3)} size={44} />
        <Chip x={WD / 2} y={230} text="desliga antes de chegar" o={fade(t, 113.3)} size={38} color="#ffc61a" />
        {o > 0 && <g opacity={o} fontFamily={FONT} fontWeight={800}>
          <rect x={70} y={780} width={520} height={150} rx={24} fill="rgba(3,22,44,0.8)" stroke="#ffc61a" strokeWidth={3} />
          <text x={100} y={830} fontSize={32} fill="#fff">motor:</text>
          <text x={210} y={830} fontSize={32} fill={on > 0.5 ? GREEN : "#8aa0b5"}>{on > 0.5 ? "LIGADO" : "DESLIGADO"}</text>
          <text x={100} y={895} fontSize={32} fill="#fff">velocidade</text>
          <rect x={280} y={872} width={280} height={28} rx={14} fill="rgba(255,255,255,0.15)" />
          <rect x={280} y={872} width={Math.max(0, 280 * v / 0.9)} height={28} rx={14} fill="#ffc61a" />
        </g>}
      </>;
    }
    case 11: {
      const steps: [string, number][] = [["pergunta", 118.6], ["teste", 122.3], ["correção", 126.2], ["novo teste", 127.1]];
      const cur = steps.reduce((c, [, t0], i) => (t >= t0 ? i : c), -1);
      const A = pr(st, 0, [-0.55, 0, 0]), Bp = pr(st, 1, [-0.55, 0, 0]);
      return <>
        <line x1={WD / 2} y1={0} x2={WD / 2} y2={HT} stroke="#22e5ff" strokeWidth={4} opacity={0.8} />
        <text x={40} y={60} fontFamily="Consolas, monospace" fontSize={30} fill="#22e5ff" opacity={0.9}>SIMULADOR · t = {(t - B[11]).toFixed(2)} s</text>
        <Chip x={A[0]} y={A[1] + 70} text="sem o cálculo do giro" o={fade(t, 122.3)} size={34} color={RED} />
        <Chip x={Bp[0]} y={Bp[1] + 70} text="com a correção" o={fade(t, 126.2)} size={34} color={GREEN} />
        {steps.map(([s, t0], i) => <Chip key={s} x={WD / 2 + (i - 1.5) * 330} y={120} text={s} o={fade(t, t0)} size={36} color={i === cur ? "#ffc61a" : "#fff"} />)}
        {steps.slice(1).map(([, t0], i) => <text key={i} x={WD / 2 + (i - 1) * 330} y={133} textAnchor="middle" fontSize={40} fill="#fff" opacity={fade(t, t0)} fontFamily={FONT} fontWeight={900}>›</text>)}
      </>;
    }
    case 12: return <>
      <Chip x={WD / 2 - 420} y={130} text="inspeção" o={fade(t, 132.9)} size={46} />
      <Chip x={WD / 2} y={130} text="meio ambiente" o={fade(t, 135.5)} size={46} />
      <Chip x={WD / 2 + 420} y={130} text="segurança" o={fade(t, 137.8)} size={46} />
    </>;
    default: {
      const fpv = 1 - smooth((t - 143.0) / 0.8);
      const q = fade(t, 142.1, 155.9), cd = 148.2, ans = fade(t, 151.3, 155.9), cred = fade(t, 156.2);
      const n = 3 - Math.floor(t - cd);
      return <>
        {fpv > 0 && <g opacity={fpv} stroke="#fff" strokeWidth={6} fill="none">
          {[[60, 60, 1, 1], [WD - 60, 60, -1, 1], [60, HT - 60, 1, -1], [WD - 60, HT - 60, -1, -1]].map(([x, y, sx, sy], i) => <path key={i} d={`M${x},${y + sy * 80} L${x},${y} L${x + sx * 80},${y}`} />)}
          <circle cx={110} cy={115} r={14} fill="#ff3b3b" stroke="none" opacity={Math.floor(t * 2) % 2 ? 1 : 0.3} />
          <text x={140} y={127} fill="#fff" stroke="none" fontFamily="Consolas, monospace" fontSize={36}>CÂMERA DO ROV</text>
        </g>}
        {q > 0 && <g opacity={q}>
          <rect x={WD / 2 - 760} y={50} width={1520} height={180} rx={30} fill="rgba(3,22,44,0.85)" stroke="#ffc61a" strokeWidth={4} />
          <text x={WD / 2} y={128} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={50} fill="#fff">Subir e depois virar para a direita:</text>
          <text x={WD / 2} y={195} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={50} fill="#ffc61a">quais motores você ligaria?</text>
        </g>}
        {t >= cd && t < cd + 3 && <g>
          <circle cx={1640} cy={560} r={110} fill="rgba(3,22,44,0.85)" stroke="#ffc61a" strokeWidth={8} />
          <circle cx={1640} cy={560} r={110} fill="none" stroke="#fff" strokeWidth={8} strokeDasharray={`${691 * (1 - (t - cd) % 1)} 691`} transform={`rotate(-90 1640 560)`} />
          <text x={1640} y={600} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={120} fill="#fff">{n}</text>
        </g>}
        {ans > 0 && <g opacity={ans}>
          <rect x={WD / 2 - 640} y={790} width={1280} height={240} rx={30} fill="rgba(3,22,44,0.88)" stroke={GREEN} strokeWidth={4} />
          <text x={WD / 2} y={875} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={52} fill={GREEN}>1º  o do meio</text>
          <text x={WD / 2} y={965} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={46} fill="#fff">depois: esquerdo para frente e direito para trás</text>
        </g>}
        {cred > 0 && <g opacity={cred} fontFamily={FONT} textAnchor="middle">
          <rect x={0} y={0} width={WD} height={HT} fill={`rgba(2,14,30,${0.55 * cred})`} />
          <text x={WD / 2} y={470} fontWeight={900} fontSize={84} fill="#fff" stroke="#04182e" strokeWidth={12} paintOrder="stroke">Projeto PROA · ICTI/UFBA</text>
          <text x={WD / 2} y={580} fontWeight={800} fontSize={56} fill="#ffc61a" stroke="#04182e" strokeWidth={10} paintOrder="stroke">Grupo G3</text>
        </g>}
      </>;
    }
  }
};

export const ROV_FRAMES = Math.round(B[14] * FPS);
export const RovVideo: React.FC = () => {
  const f = useCurrentFrame(); const t = f / FPS;
  const st = stateAt(t);
  const dip = dipAt(t);
  return (
    <AbsoluteFill style={{ background: "#021022" }}>
      <ThreeCanvas width={WD} height={HT} shadows gl={{ antialias: true, powerPreference: "high-performance" }} camera={{ fov: 40, near: 0.03, far: 1200 }}>
        <Inner st={st} />
      </ThreeCanvas>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,10,25,0.45) 100%)" }} />
      <AbsoluteFill>
        <svg viewBox={`0 0 ${WD} ${HT}`} width="100%" height="100%">
          <Overlay st={st} />
          {st.k < 13 || t < 151.2 ? <Subtitle t={t} /> : null}
        </svg>
      </AbsoluteFill>
      {dip > 0 && <AbsoluteFill style={{ background: "#021022", opacity: dip }} />}
    </AbsoluteFill>
  );
};
void lerp;
