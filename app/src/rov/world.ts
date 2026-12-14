// three.js world for the ROV video: the robot (built to the group's description), water, seabed, reef, hull, sim grid.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { B, FPS, State, RovS, V3, TRAILS, S11_STOP, hash, clamp, stateAt, sceneAt } from "./story";

// ---------------- robot ----------------
export const THRUSTERS: { pos: V3; axis: V3 }[] = [
  { pos: [-0.04, 0, -0.3], axis: [1, 0, 0] }, // left, faces forward
  { pos: [-0.04, 0, 0.3], axis: [1, 0, 0] }, // right, faces forward
  { pos: [0, 0.05, 0], axis: [0, 1, 0] }, // centre, faces up
];
const L = 0.62, H = 0.32, W = 0.44;

type RovObj = { root: THREE.Group; blades: THREE.Group[]; discs: THREE.Mesh[]; spots: THREE.SpotLight[]; glow: THREE.Mesh[] };

function thruster(black: THREE.Material, hubMat: THREE.Material, discMat: THREE.Material) {
  // built along +y, rotated into place by the caller
  const g = new THREE.Group();
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.1, 40, 1, true), black);
  const lip1 = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.008, 10, 40), black); lip1.rotation.x = Math.PI / 2; lip1.position.y = 0.05;
  const lip2 = lip1.clone(); lip2.position.y = -0.05;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.11, 20), hubMat);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), hubMat); nose.position.y = 0.055;
  const struts = new THREE.Group();
  for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.012, 0.075), black); s.position.y = -0.04; s.rotation.y = (i * Math.PI * 2) / 3; s.translateZ(0.05); struts.add(s); }
  const blades = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.004, 0.052), black);
    const arm = new THREE.Group(); arm.rotation.y = (i * Math.PI * 2) / 3;
    b.position.z = 0.046; b.rotation.z = 0.55; arm.add(b); blades.add(arm);
  }
  blades.position.y = 0.012;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.072, 40), discMat.clone()); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.012;
  g.add(shroud, lip1, lip2, hub, nose, struts, blades, disc);
  g.traverse((o) => { (o as THREE.Mesh).castShadow = true; });
  disc.castShadow = false;
  return { g, blades, disc };
}

export function buildRov(): RovObj {
  const root = new THREE.Group(); root.rotation.order = "YZX";
  const yellow = new THREE.MeshStandardMaterial({ color: "#ffc61a", roughness: 0.42, metalness: 0.05 });
  const black = new THREE.MeshStandardMaterial({ color: "#121316", roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide });
  const hubMat = new THREE.MeshStandardMaterial({ color: "#2b2e33", roughness: 0.35, metalness: 0.6 });
  const discMat = new THREE.MeshBasicMaterial({ color: "#1a1c20", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const tube = (a: V3, b: V3, r = 0.019) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 14), yellow);
    m.position.copy(va.clone().add(vb).multiplyScalar(0.5)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.castShadow = true; root.add(m);
  };
  const x0 = -L / 2, x1 = L / 2, y0 = -H / 2, y1 = H / 2, z0 = -W / 2, z1 = W / 2;
  for (const y of [y0, y1]) for (const z of [z0, z1]) tube([x0, y, z], [x1, y, z]);
  for (const x of [x0, x1]) for (const z of [z0, z1]) tube([x, y0, z], [x, y1, z]);
  for (const x of [x0, x1]) for (const y of [y0, y1]) tube([x, y, z0], [x, y, z1]);
  for (const x of [-0.11, 0.11]) tube([x, y1, z0], [x, y1, z1], 0.014); // bars holding the vertical thruster
  tube([-0.11, y1, 0], [0.11, y1, 0], 0.012);
  for (const s of [-1, 1]) { tube([-0.04, 0, s * (W / 2)], [-0.04, 0, s * 0.222], 0.012); tube([-0.04, y1, s * W / 2], [-0.04, 0.07, s * 0.3], 0.01); tube([-0.04, y0, s * W / 2], [-0.04, -0.07, s * 0.3], 0.01); }
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 10), yellow); c.position.set(x, y, z); c.castShadow = true; root.add(c); }
  // electronics canister along the bottom, camera dome and two lights at the front
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.5, 28), new THREE.MeshStandardMaterial({ color: "#596069", roughness: 0.3, metalness: 0.7 }));
  can.rotation.z = Math.PI / 2; can.position.set(0.02, -0.085, 0); can.castShadow = true; root.add(can);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.03, 28), black); cap.rotation.z = Math.PI / 2; cap.position.set(-0.235, -0.085, 0); root.add(cap);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.01, 10, 28), black); ring.rotation.y = Math.PI / 2; ring.position.set(0.27, -0.085, 0); root.add(ring);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.058, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#0b1622", roughness: 0.05, metalness: 0.9 }));
  dome.rotation.z = -Math.PI / 2; dome.position.set(0.27, -0.085, 0); root.add(dome);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.02, 20), new THREE.MeshBasicMaterial({ color: "#3a9bd8" })); lens.rotation.y = Math.PI / 2; lens.position.set(0.329, -0.085, 0); root.add(lens);
  const spots: THREE.SpotLight[] = [], glow: THREE.Mesh[] = [];
  const glowTex = radialTex();
  for (const z of [-0.13, 0.13]) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.05, 18), black); body.rotation.z = Math.PI / 2; body.position.set(0.3, 0.07, z); root.add(body);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.02, 18), new THREE.MeshBasicMaterial({ color: "#ffffff" })); face.rotation.y = Math.PI / 2; face.position.set(0.326, 0.07, z); root.add(face);
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 0.02), yellow); mount.position.set(0.3, 0.12, z); root.add(mount);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 }));
    g.position.set(0.335, 0.07, z); glow.push(g); root.add(g);
    const sp = new THREE.SpotLight("#eaf6ff", 0, 9, 0.45, 0.6, 1.2); sp.position.set(0.33, 0.07, z);
    const tg = new THREE.Object3D(); tg.position.set(2, -0.3, z * 3); root.add(tg); sp.target = tg; root.add(sp); spots.push(sp);
  }
  const blades: THREE.Group[] = [], discs: THREE.Mesh[] = [];
  for (const t of THRUSTERS) {
    const { g, blades: b, disc } = thruster(black, hubMat, discMat);
    g.position.set(...t.pos);
    if (t.axis[0] === 1) g.rotation.z = -Math.PI / 2; // +y -> +x
    root.add(g); blades.push(b); discs.push(disc);
  }
  return { root, blades, discs, spots, glow };
}

// ---------------- textures ----------------
function radialTex() {
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(220,240,255,0.5)"); g.addColorStop(1, "rgba(200,230,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function causticTex() {
  const N = 256, c = document.createElement("canvas"); c.width = c.height = N; const x = c.getContext("2d")!; const img = x.createImageData(N, N);
  const pts: [number, number][] = Array.from({ length: 26 }, (_, i) => [hash(i * 3.1) * N, hash(i * 7.7 + 2) * N]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let d1 = 1e9, d2 = 1e9;
    for (const [px, py] of pts) for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      const dx = i - (px + ox * N), dy = j - (py + oy * N), d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const v = Math.pow(clamp(1 - (d2 - d1) / 9), 2.2) * 255, o = (j * N + i) * 4;
    img.data[o] = img.data[o + 1] = img.data[o + 2] = v; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function hullTex() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const x = c.getContext("2d")!;
  const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, "#1c1c1f"); g.addColorStop(0.18, "#1c1c1f"); g.addColorStop(0.2, "#6e2418"); g.addColorStop(1, "#4a1a12");
  x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
  x.strokeStyle = "rgba(0,0,0,0.45)"; x.lineWidth = 3;
  for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(0, 100 + i * 100); x.lineTo(1024, 100 + i * 100); x.stroke(); }
  for (let r = 0; r < 5; r++) for (let i = 0; i < 4; i++) { const xx = (i * 256 + (r % 2) * 128) % 1024; x.beginPath(); x.moveTo(xx, r * 100); x.lineTo(xx, r * 100 + 100); x.stroke(); }
  for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(150,80,40,${0.15 + 0.2 * hash(i)})`; x.fillRect(hash(i * 5) * 1024, 100 + hash(i * 9) * 300, 3 + hash(i * 2) * 5, 40 + hash(i * 4) * 120); }
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(200,200,180,${0.25 + 0.3 * hash(i * 1.3)})`; x.beginPath(); x.arc(hash(i * 2.1) * 1024, 330 + hash(i * 3.3) * 182, 1 + hash(i * 4.4) * 3, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(6, 1); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------------- terrain ----------------
const vnoise = (x: number, z: number) => {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const h = (a: number, b: number) => hash(a * 157.1 + b * 311.7);
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return (h(xi, zi) * (1 - u) + h(xi + 1, zi) * u) * (1 - v) + (h(xi, zi + 1) * (1 - u) + h(xi + 1, zi + 1) * u) * v;
};
export const groundY = (x: number, z: number) => -3 + 0.45 * (vnoise(x * 0.18, z * 0.18) - 0.5) + 0.12 * (vnoise(x * 0.9, z * 0.9) - 0.5);

const PAL: Record<string, { top: string; mid: string; bot: string; fog: string; dens: number; hemi: number; sun: number; rays: number; snow: number }> = {
  sea: { top: "#7fd3ef", mid: "#1d7fb3", bot: "#05284a", fog: "#1a6c9c", dens: 0.07, hemi: 1.5, sun: 2.4, rays: 1, snow: 0.6 },
  void: { top: "#123067", mid: "#0a1c40", bot: "#030a1a", fog: "#081633", dens: 0.0, hemi: 1.2, sun: 2.0, rays: 0, snow: 0.25 },
  sim: { top: "#0a1a30", mid: "#06101f", bot: "#02060e", fog: "#050c18", dens: 0.04, hemi: 1.3, sun: 2.0, rays: 0, snow: 0 },
  hull: { top: "#4aa6cc", mid: "#15628c", bot: "#03203a", fog: "#145a82", dens: 0.08, hemi: 1.5, sun: 1.8, rays: 0.6, snow: 0.8 },
  reef: { top: "#8fe6f2", mid: "#22a3c4", bot: "#08476a", fog: "#1d88aa", dens: 0.065, hemi: 1.7, sun: 2.6, rays: 1, snow: 0.5 },
};

export class World {
  root = new THREE.Group();
  rovs = [buildRov(), buildRov()];
  bg: THREE.Mesh; bgU: { top: { value: THREE.Color }; mid: { value: THREE.Color }; bot: { value: THREE.Color } };
  fog = new THREE.FogExp2("#1a6c9c", 0.07);
  hemi = new THREE.HemisphereLight("#cdefff", "#0a3550", 1.5);
  sun = new THREE.DirectionalLight("#f2fbff", 2.4);
  floor: THREE.Group = new THREE.Group(); floorMat: THREE.MeshStandardMaterial;
  rays: THREE.Mesh[] = []; snow: THREE.Points; snowBase: Float32Array;
  bubbles: THREE.InstancedMesh; fish: THREE.InstancedMesh;
  axes = new THREE.Group(); axesMats: THREE.Material[] = [];
  grid = new THREE.Group(); hull = new THREE.Group(); reef = new THREE.Group();
  trails: THREE.Mesh[] = []; marker: THREE.Mesh;
  m = new THREE.Matrix4(); q = new THREE.Quaternion(); v = new THREE.Vector3(); s = new THREE.Vector3(); e = new THREE.Euler(0, 0, 0, "YZX");

  constructor() {
    // sky dome with a vertical gradient
    this.bgU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() } };
    this.bg = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({
      uniforms: this.bgU, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float y=vP.y; vec3 c = y>0. ? mix(mid, top, pow(y,0.8)) : mix(mid, bot, pow(-y,0.6)); gl_FragColor = vec4(c,1.);\n#include <colorspace_fragment>\n}",
    }));
    this.bg.renderOrder = -1; this.root.add(this.bg);
    this.root.add(this.hemi, this.sun, this.sun.target, new THREE.AmbientLight("#9fd6ff", 0.25));
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -5; sc.right = sc.top = 5; sc.near = 1; sc.far = 40; this.sun.shadow.bias = -0.0005;
    for (const r of this.rovs) this.root.add(r.root);

    // seabed with caustics
    const geo = new THREE.PlaneGeometry(140, 140, 220, 220); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute; const col = new Float32Array(pos.count * 3);
    const sandA = new THREE.Color("#d6c294"), sandB = new THREE.Color("#9c8a62"), tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i); pos.setY(i, groundY(x, z) + 0.025 * Math.sin(x * 4 + vnoise(x, z) * 3));
      tmp.copy(sandA).lerp(sandB, vnoise(x * 0.6 + 9, z * 0.6) * 0.8); col.set([tmp.r, tmp.g, tmp.b], i * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    const ct = causticTex(); ct.repeat.set(45, 45);
    this.floorMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: "#8fe3ff", emissiveIntensity: 0.32, emissiveMap: ct });
    const floor = new THREE.Mesh(geo, this.floorMat); floor.receiveShadow = true; this.floor.add(floor);
    const rockMat = new THREE.MeshStandardMaterial({ color: "#7d7868", roughness: 0.95 });
    for (let i = 0; i < 60; i++) {
      const g = new THREE.IcosahedronGeometry(1, 3); const p = g.attributes.position as THREE.BufferAttribute;
      for (let j = 0; j < p.count; j++) { const vx = p.getX(j), vy = p.getY(j), vz = p.getZ(j); const f = 0.8 + 0.35 * vnoise(vx * 1.7 + i * 3, vz * 1.7 + vy * 2.1); p.setXYZ(j, p.getX(j) * f, p.getY(j) * f, p.getZ(j) * f); }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, rockMat); const x = (hash(i * 1.7) - 0.5) * 26, z = (hash(i * 2.9) - 0.5) * 22 - 1;
      const s = 0.12 + 0.45 * hash(i * 4.1); m.scale.set(s * (1 + hash(i)), s * (0.35 + 0.5 * hash(i * 5.5)), s); m.position.set(x, groundY(x, z) - 0.05, z); m.rotation.y = hash(i * 8) * 6;
      m.castShadow = m.receiveShadow = true; this.floor.add(m);
    }
    this.root.add(this.floor);
    // rock column where the robot of scene 11 must stop
    const cg = new THREE.IcosahedronGeometry(1, 2); const cp = cg.attributes.position as THREE.BufferAttribute;
    for (let j = 0; j < cp.count; j++) { const f = 0.85 + 0.3 * hash(j * 0.71); cp.setXYZ(j, cp.getX(j) * f, cp.getY(j) * f, cp.getZ(j) * f); } cg.computeVertexNormals();
    this.marker = new THREE.Mesh(cg, rockMat); this.marker.scale.set(0.5, 1.5, 0.6); this.marker.position.set(S11_STOP + 0.85, groundY(S11_STOP + 0.85, 0) - 0.1, 0);
    this.marker.castShadow = this.marker.receiveShadow = true; this.root.add(this.marker);

    // light rays
    const rayMat = new THREE.ShaderMaterial({
      uniforms: { op: { value: 0.2 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      vertexShader: "varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "uniform float op; varying vec2 vU; void main(){ float s = smoothstep(0.,0.5,vU.x)*smoothstep(1.,0.5,vU.x); gl_FragColor = vec4(0.75,0.93,1.0, op*s*pow(vU.y,1.6)); }",
    });
    for (let i = 0; i < 9; i++) { const r = new THREE.Mesh(new THREE.PlaneGeometry(0.6 + hash(i * 3) * 1.4, 26), rayMat.clone()); this.rays.push(r); this.root.add(r); }

    // marine snow
    const N = 2600; this.snowBase = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) this.snowBase.set([hash(i * 1.1) * 16, hash(i * 2.3) * 9, hash(i * 3.7) * 16], i * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.snow = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.028, map: radialTex(), transparent: true, depthWrite: false, color: "#d8f0ff", opacity: 0.6 }));
    this.snow.frustumCulled = false; this.root.add(this.snow);

    // bubbles
    this.bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#a8e6ff", emissiveIntensity: 0.35, roughness: 0.1, transparent: true, opacity: 0.75 }), 900);
    this.bubbles.frustumCulled = false; this.root.add(this.bubbles);

    // 6-DOF axes
    const axCol = ["#ff5d5d", "#63f59a", "#5fb4ff"]; const dirs: V3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    dirs.forEach((d, i) => {
      const mat = new THREE.MeshBasicMaterial({ color: axCol[i], transparent: true, opacity: 0, depthWrite: false }); this.axesMats.push(mat);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.6, 10), mat);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 16), mat); tip.position.y = 1.36;
      const tip2 = tip.clone(); tip2.position.y = -1.36; tip2.rotation.x = Math.PI;
      const ringM = new THREE.MeshBasicMaterial({ color: axCol[i], transparent: true, opacity: 0, depthWrite: false }); this.axesMats.push(ringM);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.008, 8, 64, Math.PI * 1.6), ringM); ring.rotation.x = Math.PI / 2;
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 12), ringM); head.position.set(0.55 * Math.cos(Math.PI * 1.6), 0, -0.55 * Math.sin(Math.PI * 1.6)); head.rotation.set(0, -Math.PI * 1.6, Math.PI);
      const g = new THREE.Group(); g.add(rod, tip, tip2, ring, head);
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d)); this.axes.add(g);
    });
    this.root.add(this.axes);

    // simulator grid
    const g1 = new THREE.GridHelper(60, 120, "#22e5ff", "#0d6a85"); g1.position.y = -0.35; (g1.material as THREE.Material).transparent = true; (g1.material as THREE.LineBasicMaterial).opacity = 0.55;
    const g2 = new THREE.GridHelper(60, 24, "#3ff0ff", "#3ff0ff"); g2.position.y = -0.349; (g2.material as THREE.LineBasicMaterial).transparent = true; (g2.material as THREE.LineBasicMaterial).opacity = 0.35;
    this.grid.add(g1, g2); this.root.add(this.grid);

    // ship hull along the robot's path (scene 13a)
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 12), (() => { const ht = hullTex(); return new THREE.MeshStandardMaterial({ map: ht, emissiveMap: ht, emissive: "#ffffff", emissiveIntensity: 0.35, roughness: 0.8, metalness: 0.2 }); })());
    wall.position.set(0, 2.2, -0.85); wall.receiveShadow = true; this.hull.add(wall);
    const keel = new THREE.Mesh(new THREE.PlaneGeometry(60, 8), new THREE.MeshStandardMaterial({ color: "#3d150e", roughness: 0.9 }));
    keel.rotation.x = Math.PI / 2; keel.position.set(0, 8, -4.8); this.hull.add(keel); this.root.add(this.hull);

    // coral reef (scenes 13b and 14)
    this.buildReef();
    const body = new THREE.SphereGeometry(1, 14, 10).scale(0.07, 0.035, 0.018); const tail = new THREE.ConeGeometry(0.03, 0.05, 4).rotateZ(Math.PI / 2).scale(1, 1, 0.3).translate(-0.085, 0, 0);
    this.fish = new THREE.InstancedMesh(mergeGeometries([body.toNonIndexed(), tail.toNonIndexed()])!, new THREE.MeshStandardMaterial({ roughness: 0.5 }), 60);
    const fc = ["#ffd54a", "#3fa9ff", "#ff7b39", "#ffffff", "#7a5cff"];
    for (let i = 0; i < 60; i++) this.fish.setColorAt(i, new THREE.Color(fc[i % 5]));
    this.fish.frustumCulled = false; this.root.add(this.fish);

    // light trails for the top-down paths
    for (const pts of TRAILS) {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], -0.22, p[2])));
      const tg = new THREE.TubeGeometry(curve, 240, 0.035, 8, false);
      const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: "#fff38a", transparent: true, opacity: 0.9, fog: false }));
      this.trails.push(m); this.root.add(m);
    }
  }

  buildReef() {
    const mats = ["#ff7f6b", "#ffb3c7", "#b48cff", "#ffd166", "#ff9f43", "#7bd389", "#e05a8a", "#4fd1c5"].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
    for (let i = 0; i < 230; i++) {
      const x = (hash(i * 1.37) - 0.5) * 18, z = (hash(i * 2.71) - 0.5) * 12 - 1.5;
      if (Math.abs(z - 0.1) < 0.9 && x > -3 && x < 3.5 && hash(i * 9.1) < 0.6) continue; // keep the robot's lane lower
      const y = groundY(x, z), kind = Math.floor(hash(i * 5.3) * 5), mat = mats[Math.floor(hash(i * 6.1) * mats.length)];
      const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = hash(i * 7) * 6;
      const s = 0.6 + 0.7 * hash(i * 8.8);
      if (kind === 0) { // brain coral
        const geo = new THREE.SphereGeometry(0.3, 18, 12); const p = geo.attributes.position as THREE.BufferAttribute;
        for (let j = 0; j < p.count; j++) { const f = 1 + 0.08 * Math.sin(p.getX(j) * 40) * Math.sin(p.getZ(j) * 40); p.setXYZ(j, p.getX(j) * f, p.getY(j) * f * 0.65, p.getZ(j) * f); }
        geo.computeVertexNormals(); g.add(new THREE.Mesh(geo, mat));
      } else if (kind === 1) { // branching
        for (let b = 0; b < 6; b++) { const h = 0.3 + 0.35 * hash(i * 3 + b); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, h, 7), mat); c.position.y = h / 2; c.rotation.set((hash(b * 3.3 + i) - 0.5) * 1.1, 0, (hash(b * 4.4 + i) - 0.5) * 1.1); c.translateY(0.02); g.add(c); }
      } else if (kind === 2) { // fan
        const f = new THREE.Mesh(new THREE.CircleGeometry(0.4, 20, 0, Math.PI), new THREE.MeshStandardMaterial({ color: mat.color, roughness: 0.9, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })); g.add(f);
      } else if (kind === 3) { // tube sponges
        for (let b = 0; b < 3; b++) { const h = 0.25 + 0.4 * hash(i + b * 2); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, h, 12, 1, true), new THREE.MeshStandardMaterial({ color: mat.color, side: THREE.DoubleSide, roughness: 0.9 })); c.position.set((b - 1) * 0.09, h / 2, (hash(b + i) - 0.5) * 0.1); g.add(c); }
      } else { // anemone
        for (let b = 0; b < 10; b++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.22, 5), mat); c.position.y = 0.1; c.rotation.set((hash(b + i * 2) - 0.5) * 1.4, 0, (hash(b * 2 + i) - 0.5) * 1.4); g.add(c); }
      }
      g.scale.setScalar(s); g.traverse((o) => { o.castShadow = true; o.receiveShadow = true; }); this.reef.add(g);
    }
    this.root.add(this.reef);
  }

  /** pose everything for time t */
  update(st: State, camera: THREE.PerspectiveCamera) {
    const pal = PAL[st.env], t = st.t;
    this.bgU.top.value.set(pal.top); this.bgU.mid.value.set(pal.mid); this.bgU.bot.value.set(pal.bot);
    this.fog.color.set(pal.fog); this.fog.density = pal.dens;
    this.hemi.intensity = pal.hemi; this.sun.intensity = pal.sun;
    const look = new THREE.Vector3(...st.cam.look);
    this.sun.position.set(look.x + 3, look.y + 12, look.z + 2.5); this.sun.target.position.copy(look);
    this.bg.position.copy(camera.position);

    const underwater = st.env !== "void" && st.env !== "sim";
    this.floor.visible = underwater; this.marker.visible = !!st.marker;
    this.grid.visible = st.env === "sim"; this.hull.visible = st.env === "hull"; this.reef.visible = this.fish.visible = st.env === "reef";
    (this.floorMat.emissiveMap as THREE.Texture).offset.set(t * 0.011, t * 0.007);
    this.floorMat.emissiveIntensity = 0.22 + 0.08 * Math.sin(t * 1.7);

    // rays: billboards around the look point
    this.rays.forEach((r, i) => {
      r.visible = pal.rays > 0;
      const ox = (hash(i * 4.4) - 0.5) * 12, oz = (hash(i * 5.5) - 0.5) * 8 - 2;
      r.position.set(look.x + ox + Math.sin(t * 0.2 + i) * 0.4, look.y + 9, look.z + oz);
      r.rotation.set(0, Math.atan2(camera.position.x - r.position.x, camera.position.z - r.position.z), 0.18);
      (r.material as THREE.ShaderMaterial).uniforms.op.value = pal.rays * (0.07 + 0.06 * hash(i * 9)) * (0.75 + 0.25 * Math.sin(t * 0.6 + i * 2));
    });

    // marine snow, wrapped into a box around the look point
    const sp = this.snow.geometry.attributes.position as THREE.BufferAttribute; const a = sp.array as Float32Array;
    this.snow.visible = pal.snow > 0; (this.snow.material as THREE.PointsMaterial).opacity = pal.snow;
    for (let i = 0; i < a.length; i += 3) {
      const w = (v: number, c: number, size: number) => c - size / 2 + ((((v - (c - size / 2)) % size) + size) % size);
      a[i] = w(this.snowBase[i] + t * 0.05, look.x, 16); a[i + 1] = w(this.snowBase[i + 1] - t * 0.03, look.y, 9); a[i + 2] = w(this.snowBase[i + 2] + t * 0.02, look.z, 16);
    }
    sp.needsUpdate = true;

    // robots
    this.rovs.forEach((r, i) => {
      const s = st.rovs[i]; r.root.visible = !!s;
      if (!s) return;
      r.root.position.set(...s.p); r.root.rotation.set(s.roll, s.yaw, s.pitch, "YZX");
      const ang = spinAngles(t, i);
      r.blades.forEach((b, j) => { b.rotation.y = ang[j]; const sp = Math.abs((s.spin ?? s.th)[j]); (r.discs[j].material as THREE.MeshBasicMaterial).opacity = clamp(sp * 1.4) * 0.55; });
      r.spots.forEach((l) => (l.intensity = s.lamps * 14));
      r.glow.forEach((g) => { g.visible = true; (g.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.55 * s.lamps; g.quaternion.copy(camera.quaternion); });
    });

    // axes follow robot 0 (world-aligned)
    const ao = st.axes ?? 0; this.axes.visible = ao > 0.01;
    if (st.rovs[0]) this.axes.position.set(...st.rovs[0].p);
    this.axesMats.forEach((m, i) => ((m as THREE.MeshBasicMaterial).opacity = ao * (i % 2 ? 0.55 : 0.95)));

    // trails
    this.trails.forEach((m, i) => {
      m.visible = st.trail?.id === i && st.trail.prog > 0;
      const idx = m.geometry.index!.count; m.geometry.setDrawRange(0, Math.floor((st.trail?.prog ?? 0) * idx / 6) * 6);
    });

    this.updateBubbles(st);
    this.updateFish(t);
  }

  updateBubbles(st: State) {
    const DT = 1 / 30, NS = 44, PER = 3; let n = 0;
    const t = st.t, k0 = sceneAt(t);
    if (st.bubbles) {
      const tg = Math.floor(t * FPS) / FPS;
      for (let sl = 0; sl < NS; sl++) {
        const te = tg - sl * DT; if (te < B[k0] || sceneAt(te) !== k0) break;
        const se = stateAt(te); if (!se.bubbles) continue;
        const age = t - te;
        se.rovs.forEach((r, ri) => {
          this.e.set(r.roll, r.yaw, r.pitch, "YZX"); this.q.setFromEuler(this.e);
          THRUSTERS.forEach((th, j) => {
            const f = r.th[j]; if (Math.abs(f) < 0.12) return;
            const axis = new THREE.Vector3(...th.axis).applyQuaternion(this.q);
            const jet = axis.clone().multiplyScalar(-Math.sign(f));
            const o = new THREE.Vector3(...th.pos).applyQuaternion(this.q).add(new THREE.Vector3(...r.p)).addScaledVector(jet, 0.05);
            for (let b = 0; b < PER; b++) {
              const seed = Math.round(te * 300) * 7 + ri * 101 + j * 13 + b;
              if (hash(seed * 1.9) > Math.abs(f) * 1.1) continue;
              const reach = 0.9 * Math.abs(f) * 0.45 * (1 - Math.exp(-age / 0.45));
              this.v.copy(o).addScaledVector(jet, reach * (0.7 + 0.6 * hash(seed)));
              const spread = 0.02 + 0.09 * age;
              this.v.x += (hash(seed * 2.3) - 0.5) * spread; this.v.y += (hash(seed * 3.1) - 0.5) * spread + 0.16 * age * age; this.v.z += (hash(seed * 4.7) - 0.5) * spread;
              const sc = (0.006 + 0.01 * hash(seed * 5.3)) * (1 + 0.8 * age) * (age > 1.25 ? clamp((1.47 - age) / 0.22) : 1);
              this.s.setScalar(Math.max(sc, 0.0001)); this.m.compose(this.v, this.q.identity(), this.s);
              if (n < 900) this.bubbles.setMatrixAt(n++, this.m);
              this.q.setFromEuler(this.e);
            }
          });
        });
      }
    }
    this.bubbles.count = n; this.bubbles.instanceMatrix.needsUpdate = true;
  }

  updateFish(t: number) {
    for (let i = 0; i < 60; i++) {
      const school = i % 4, cx = [-3, 3.5, 1.0, 5][school], cz = [-3.5, -4.2, -2.6, -1.5][school], cy = -2.0 + school * 0.15;
      const R = 0.8 + 0.5 * hash(i * 3.3), w = (0.25 + 0.1 * hash(school)) * (school % 2 ? 1 : -1), ph = hash(i * 7.1) * 6.28;
      const a = t * w + ph * 0.15 + (i % 15) * 0.08;
      this.v.set(cx + R * Math.cos(a) + (hash(i) - 0.5) * 0.4, cy + 0.15 * Math.sin(t * 0.8 + i) + (hash(i * 2) - 0.5) * 0.3, cz + R * Math.sin(a) + (hash(i * 5) - 0.5) * 0.4);
      const heading = Math.atan2(-Math.cos(a) * Math.sign(w), -Math.sin(a) * Math.sign(w));
      this.e.set(0, heading + Math.sin(t * 9 + i) * 0.15, 0, "YZX"); this.q.setFromEuler(this.e);
      this.s.set(0.8 + 0.6 * hash(i * 9), 1, 0.6); this.m.compose(this.v, this.q, this.s); this.fish.setMatrixAt(i, this.m);
    }
    this.fish.instanceMatrix.needsUpdate = true;
  }
}

/** propeller angles = integral of the commanded spin since the scene began */
const spinCache = new Map<number, number[]>();
export function spinAngles(t: number, ri: number): V3 {
  const k = sceneAt(t), f = Math.floor(t * FPS);
  const out: V3 = [0, 0, 0];
  for (let i = Math.ceil(B[k] * FPS); i <= f; i++) {
    const key = i * 2 + ri; let v = spinCache.get(key);
    if (!v) { const s = stateAt(i / FPS).rovs[ri]; v = s ? [...(s.spin ?? s.th)] : [0, 0, 0]; spinCache.set(key, v); }
    for (let j = 0; j < 3; j++) out[j] += v[j] * 26 / FPS;
  }
  return out;
}
