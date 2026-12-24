// src/utils/robloxFx.ts
//
// The browser preview of a Parts & Animations effect. The motion formulas are a port of the
// locked Roblox runtime (selfstudy_roblox/luafx/core.lua: rootMotion, partCF, look, strike,
// burst), so what plays here is what plays in Studio. Particles are an approximation of the
// ParticleEmitters core.lua builds (same rate, life, speed, spread, acceleration, colours).
// Change a formula in core.lua and change it here too.
import * as THREE from 'three';
import type { FxPreview, FxPreviewPart, FxEmitter } from '@/services/robloxFx.service';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
type M4 = THREE.Matrix4;

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
const A = (x: number, y: number, z: number) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z, 'XYZ'));
const mul = (...ms: M4[]) => ms.reduce((a, b) => a.clone().multiply(b));
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

function lookAt(p: THREE.Vector3, target: THREE.Vector3): M4 {
  const m = new THREE.Matrix4();
  if (p.distanceToSquared(target) < 1e-10) return T(p.x, p.y, p.z);
  m.lookAt(p, target, UP);
  m.setPosition(p);
  return m;
}
const posOf = (m: M4) => new THREE.Vector3().setFromMatrixPosition(m);
const rotOf = (m: M4) => { const r = m.clone(); r.setPosition(0, 0, 0); return r; };
const inv = (m: M4) => m.clone().invert();

export function hash(k: number, seed = 0): number {
  const x = Math.sin(k * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function readConfig(cfg: Record<string, any>) {
  const c = { ...cfg };
  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  c.Scale = clamp(num(c.Scale, 1), 0.1, 20); c.Speed = clamp(num(c.Speed, 1), 0, 10); c.Intensity = clamp(num(c.Intensity, 1), 0, 5);
  c.Radius = clamp(num(c.Radius, 40), 0, 5000); c.Height = clamp(num(c.Height, 0), -500, 3000); c.Damage = num(c.Damage, 0);
  c.Phase = num(c.Phase, 0); c.Interval = clamp(num(c.Interval, 6), 0.5, 600);
  return c;
}

function shapePoint(shape: string, a: number, R: number): THREE.Vector3 {
  const ca = Math.cos(a), sa = Math.sin(a);
  if (shape === 'ellipse') return V(R * ca, 0, R * 0.6 * sa);
  if (shape === 'figure8') return V(R * sa, 0, R * 0.5 * Math.sin(2 * a));
  if (shape === 'loop') return V(R * Math.sign(ca || 1) * Math.abs(ca) ** (1 / 3), 0, R * 0.6 * Math.sign(sa || 1) * Math.abs(sa) ** (1 / 3));
  if (shape === 'line') return V(R * sa, 0, 0);
  if (shape === 'wander') return V(R * Math.sin(a), 0, R * 0.8 * Math.sin(a * 1.618 + 1.3));
  return V(R * ca, 0, R * sa);
}

function pathAt(c: any, spec: any, t: number, lag = 0) {
  const R = Math.max(c.Radius, 2);
  const v = num(spec.speed, 12) * c.Speed;
  const a = c.Phase + (t * v - lag) / R;
  const shape = c.Path || spec.path || 'circle';
  const p = shapePoint(shape, a, R);
  const d = shapePoint(shape, a + 0.03, R).sub(p);
  const bob = num(spec.bob, 0) * c.Scale * Math.sin(t * 0.7 + c.Phase);
  return { p: p.add(V(0, c.Height + bob, 0)), d };
}

export function rootMotion(c: any, spec: any, t: number): M4 {
  const b = spec.behaviour;
  if (b === 'path' || b === 'walker') {
    let { p, d } = pathAt(c, spec, t);
    if (d.length() < 1e-4) d = V(0, 0, -1);
    let cf = lookAt(p, p.clone().add(V(d.x, 0, d.z)));
    const bank = num(spec.bank, 0);
    if (bank) {
      const d2 = pathAt(c, spec, t + 0.5).d;
      const turn = Math.atan2(d.x * d2.z - d.z * d2.x, d.x * d2.x + d.z * d2.z);
      cf = mul(cf, A(0, 0, Math.min(bank, Math.max(-bank, turn * 6))));
    }
    if (b === 'walker') cf = mul(T(0, Math.abs(Math.sin(t * num(spec.stride, 6) * c.Speed)) * 0.25 * c.Scale, 0), cf);
    return cf;
  }
  if (b === 'drift' || b === 'storm') { const { p } = pathAt(c, spec, t); return T(p.x, p.y, p.z); }
  if (b === 'tornado') {
    const s = c.Speed * num(spec.speed, 1) * 0.05, R = c.Radius;
    return T(R * Math.sin(t * s + c.Phase), c.Height, R * 0.8 * Math.sin(t * s * 1.618 + 1.3 + c.Phase));
  }
  if (b === 'bob') {
    const amp = num(spec.bobAmp, 2) * c.Scale, yaw = num(spec.yawRate, 0.2) * c.Speed;
    return mul(T(0, c.Height + amp * Math.sin(t * 0.8 * c.Speed + c.Phase), 0), A(0.04 * Math.sin(t * 0.5 + c.Phase), (t * yaw) % TAU, 0.04 * Math.cos(t * 0.6 + c.Phase)));
  }
  if (b === 'swing') return A(0, 0, num(spec.swingDeg, 60) * DEG * Math.sin(t * num(spec.rate, 1.2) * c.Speed + c.Phase));
  if (b === 'rotate') return A(0, (t * num(spec.rate, 1) * c.Speed + c.Phase) % TAU, 0);
  if (b === 'slide') {
    const axis = spec.axis === 'Y' ? V(0, 1, 0) : spec.axis === 'Z' ? V(0, 0, 1) : V(1, 0, 0);
    const u = Math.sin(t * num(spec.rate, 0.4) * c.Speed + c.Phase) * c.Radius;
    return T(axis.x * u, axis.y * u, axis.z * u);
  }
  return T(0, c.Height, 0);
}

export interface FxPartState {
  part: FxPreviewPart; off: M4; role: string; member?: number; carriage?: number; local?: M4; trans: number;
}
export interface FxState { parts: FxPartState[]; hub: M4; members: Record<number, { centre: THREE.Vector3 }> }

function partOff(p: FxPreviewPart): M4 {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((p.rotation?.x || 0) * DEG, (p.rotation?.y || 0) * DEG, (p.rotation?.z || 0) * DEG, 'YXZ'));
  m.setPosition(p.position.x, p.position.y, p.position.z);
  return m;
}
const idx = (s: string) => Number((s.match(/:(\d+)$/) || [])[1] || 0);
const nameIdx = (s: string) => Number((s.match(/(\d+)$/) || [])[1] || 0);

export function collect(pre: FxPreview): FxState {
  const parts: FxPartState[] = [];
  let hub = new THREE.Matrix4();
  const groups: Record<number, FxPartState[]> = {};
  for (const p of pre.parts) {
    const e: FxPartState = { part: p, off: partOff(p), role: p.role || '', trans: p.transparency || 0 };
    const m = e.role.match(/^member:(\d+)\/?(.*)$/);
    if (m) { e.member = Number(m[1]); e.role = m[2]; (groups[e.member] ||= []).push(e); }
    const car = e.role.match(/^carriage:(\d+)$/);
    if (car) e.carriage = Number(car[1]);
    if (p.role === 'hub') hub = e.off;
    parts.push(e);
  }
  const members: FxState['members'] = {};
  for (const [k, list] of Object.entries(groups)) {
    const centre = list.reduce((s, e) => s.add(posOf(e.off)), V(0, 0, 0)).multiplyScalar(1 / list.length);
    for (const e of list) e.local = mul(inv(T(centre.x, centre.y, centre.z)), e.off);
    members[Number(k)] = { centre };
  }
  return { parts, hub, members };
}

export function partCF(st: FxState, c: any, spec: any, e: FxPartState, M: M4, t: number): M4 {
  const r = e.role;
  const size = e.part.size;
  if (e.member !== undefined) {
    const k = e.member;
    const centre = st.members[k].centre;
    const rad = num(spec.flockRadius, 18) * c.Scale * (0.55 + 0.45 * hash(k, 3));
    const w = num(spec.flockRate, 0.6) * c.Speed * (0.7 + 0.6 * hash(k, 5));
    const a = t * w + TAU * hash(k, 7);
    const h = num(spec.flockHeight, 4) * c.Scale;
    const at = (aa: number) => centre.clone().add(V(rad * Math.cos(aa), h * Math.sin(aa * 1.7 + k), rad * 0.7 * Math.sin(aa)));
    const base = mul(M, lookAt(at(a), at(a + 0.05)), e.local!);
    if (r === 'wingL' || r === 'wingR') {
      const s = r === 'wingL' ? 1 : -1;
      const flap = Math.sin(t * num(spec.flapRate, 14) * c.Speed + k) * 0.7;
      return mul(base, T(-s * size.x / 2, 0, 0), A(0, 0, s * flap), T(s * size.x / 2, 0, 0));
    }
    return base;
  }
  if (e.carriage !== undefined) {
    const gap = num(spec.gap, 14) * c.Scale;
    let { p, d } = pathAt(c, spec, t, e.carriage * gap);
    if (d.length() < 1e-4) d = V(0, 0, -1);
    return mul(lookAt(p, p.clone().add(V(d.x, 0, d.z))), inv(T(0, 0, e.carriage * gap)), e.off);
  }
  if (r === 'spin' || r === 'cabin' || r === 'orbit') {
    const rate = num(spec.spinRate, 1) * c.Speed;
    let ang = (t * rate + c.Phase) % TAU;
    const rel = mul(inv(st.hub), e.off);
    if (r === 'orbit') ang = (t * rate * 8 / Math.sqrt(Math.max(posOf(rel).length(), 1)) + c.Phase + nameIdx(e.part.name)) % TAU;
    const ax = spec.spinAxis || 'Y';
    const rot = ax === 'X' ? A(ang, 0, 0) : ax === 'Z' ? A(0, 0, ang) : A(0, ang, 0);
    if (r === 'cabin') { const rp = posOf(rel).applyMatrix4(rot); return mul(M, st.hub, T(rp.x, rp.y, rp.z), rotOf(rel)); }
    return mul(M, st.hub, rot, rel);
  }
  if (r === 'wheel') { const v = num(spec.speed, 12) * c.Speed; return mul(M, e.off, A(-(t * v / Math.max(size.y / 2, 0.2)) % TAU, 0, 0)); }
  if (r === 'rotor') return mul(M, e.off, A(0, (t * num(spec.rotorRate, 18)) % TAU, 0));
  if (r === 'prop') return mul(M, e.off, A((t * num(spec.rotorRate, 22)) % TAU, 0, 0));
  if (r === 'ring') {
    const hgt = posOf(e.off).y;
    const sway = num(spec.sway, 3) * c.Scale, lag = hgt * num(spec.swayLag, 0.04);
    const f = hgt / Math.max(num(spec.funnelHeight, 60) * c.Scale, 1);
    const spinR = num(spec.ringRate, 3) * c.Speed * (1 + 0.15 * nameIdx(e.part.name));
    return mul(M, T(sway * Math.sin(t * 0.9 * c.Speed - lag) * f, 0, sway * Math.cos(t * 0.7 * c.Speed - lag) * f), e.off, A(0, (t * spinR) % TAU, 0));
  }
  if (r === 'puff') {
    const k = nameIdx(e.part.name);
    return mul(T(Math.sin(t * 0.21 + k) * 0.6 * c.Scale, Math.sin(t * 0.33 + k * 2) * 0.36 * c.Scale, Math.cos(t * 0.17 + k) * 0.6 * c.Scale), M, e.off);
  }
  if (r === 'sway') {
    // a plant bending in the wind (mirrors core.lua): turns about the base, more the higher the part
    const hgt = Math.max(posOf(e.off).y, 0);
    const f = Math.pow(Math.min(hgt / Math.max(num(spec.swayHeight, 20) * c.Scale, 0.5), 1.4), 1.5);
    const amp = (num(spec.swayDeg, 4) * Math.PI / 180) * c.Intensity * f, w = num(spec.swayRate, 0.9) * c.Speed;
    const gust = 0.65 + 0.35 * Math.sin(t * w * 0.23 + c.Phase);
    return mul(M, A(amp * gust * Math.sin(t * w + c.Phase), 0, amp * 0.6 * gust * Math.sin(t * w * 0.77 + 1.3 + c.Phase)), e.off);
  }
  if (r === 'armL' || r === 'armR' || r === 'legL' || r === 'legR') {
    let swing = Math.sin(t * num(spec.stride, 6) * c.Speed) * 0.7;
    if (r === 'armR' || r === 'legL') swing = -swing;
    if (r.startsWith('arm')) swing *= 0.8;
    const h = size.y / 2;
    return mul(M, e.off, T(0, h, 0), A(swing, 0, 0), T(0, -h, 0));
  }
  if (r.startsWith('seg')) {
    const i = idx(r);
    const amp = num(spec.segAmp, 1.5) * c.Scale * c.Intensity, w = num(spec.segRate, 1.5) * c.Speed, k = num(spec.segK, 0.6);
    const u = Math.sin(t * w - i * k);
    const grow = spec.segGrow ? i / Math.max(num(spec.segCount, 8), 1) : 1;
    const ax = spec.segAxis || 'Y';
    const dv = ax === 'Z' ? V(0, 0, amp * u * grow) : ax === 'X' ? V(amp * u * grow, 0, 0) : V(0, amp * u * grow, 0);
    dv.applyMatrix4(rotOf(M));
    return mul(T(dv.x, dv.y, dv.z), M, e.off);
  }
  if (r.startsWith('scroll')) {
    const L = num(spec.scrollLength, 30) * c.Scale, v = num(spec.beltSpeed, 14) * c.Speed;
    const p = posOf(e.off);
    const z = ((((p.z + L / 2 - t * v) % L) + L) % L) - L / 2;
    return mul(M, T(p.x, p.y, z), rotOf(e.off));
  }
  if (r === 'bobber') return mul(T(0, num(spec.bobAmp, 1) * c.Scale * Math.sin(t * 1.1 * c.Speed + nameIdx(e.part.name)), 0), M, e.off);
  if (r === 'beam') return mul(M, st.hub, A(0, (t * num(spec.spinRate, 0.8) * c.Speed) % TAU, 0), mul(inv(st.hub), e.off));
  if (r === 'swirl') {
    // a wall cloud: the layered cloud turns slowly round the funnel axis while each layer breathes
    const k = nameIdx(e.part.name);
    return mul(T(Math.sin(t * 0.21 + k) * 0.6 * c.Scale, Math.sin(t * 0.33 + k * 2) * 0.36 * c.Scale, Math.cos(t * 0.17 + k) * 0.6 * c.Scale),
      M, st.hub, A(0, (t * num(spec.swirlRate, 0.25) * c.Speed) % TAU, 0), mul(inv(st.hub), e.off));
  }
  return mul(M, e.off);
}

/** colour (as hex) or transparency changes over time, as core.lua Core.look */
export function look(c: any, spec: any, e: FxPartState, t: number): { color?: THREE.Color; trans?: number } {
  const r = e.role;
  if (r === 'glow') { const u = 0.5 + 0.5 * Math.sin(t * num(spec.pulseRate, 2) * c.Speed + nameIdx(e.part.name)); return { trans: Math.min(1, e.trans + (1 - e.trans) * 0.5 * (1 - u)) }; }
  if (spec.cycleColour && r.startsWith('seg')) { const h = (t * 0.03 * c.Speed + idx(r) * 0.04) % 1; return { color: new THREE.Color().setHSL((0.33 + 0.35 * Math.sin(h * TAU) * 0.5 + 0.18) % 1, 0.75, 0.6) }; }
  if (r === 'lamp') {
    const cyc = num(spec.cycle, 12) / Math.max(c.Speed, 0.05), ph = ((t + c.Phase) % cyc) / cyc, i = nameIdx(e.part.name);
    const on = (i === 1 && ph < 0.45) || (i === 2 && ph >= 0.45 && ph < 0.55) || (i === 3 && ph >= 0.55);
    return { trans: on ? 0 : 0.75 };
  }
  if (r === 'fade') { const u = 0.5 + 0.5 * Math.sin(t * num(spec.fadeRate, 0.25) * c.Speed + c.Phase); return { trans: Math.min(1, e.trans + (1 - e.trans) * (1 - u) * 0.9) }; }
  return {};
}

export function strike(c: any, spec: any, t: number) {
  const iv = c.Interval / Math.max(c.Intensity, 0.2);
  const k = Math.floor(t / iv);
  const at = k * iv + hash(k, 11) * iv * 0.6;
  const R = num(spec.strikeRadius, 30) * c.Scale + (spec.behaviour === 'lightning' ? c.Radius : 0);
  const a = hash(k, 13) * TAU, d = Math.sqrt(hash(k, 17)) * R;
  return { k, at, off: V(d * Math.cos(a), 0, d * Math.sin(a)) };
}

export function burst(c: any, spec: any, t: number): number {
  const ph = (t + c.Phase) % c.Interval, on = num(spec.burstSeconds, 3);
  return ph < on ? Math.sin(ph / on * Math.PI) : 0;
}

// ---------------------------------------------------------------------------
// Particles: one pool per emitter, drawn as soft points (or streaks for rain/water)
// ---------------------------------------------------------------------------
const FACE: Record<string, THREE.Vector3> = { Top: V(0, 1, 0), Bottom: V(0, -1, 0), Front: V(0, 0, -1), Back: V(0, 0, 1), Right: V(1, 0, 0), Left: V(-1, 0, 0) };
const MAX = 700;

function softTexture(): THREE.Texture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  // a smoke-like falloff (no hard core), so overlapping particles merge into haze the way Roblox's smoke texture does
  grd.addColorStop(0, 'rgba(255,255,255,0.95)'); grd.addColorStop(0.3, 'rgba(255,255,255,0.6)'); grd.addColorStop(0.65, 'rgba(255,255,255,0.2)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const tx = new THREE.CanvasTexture(cv);
  return tx;
}
let sharedTex: THREE.Texture | null = null;

/** transparency of a particle at age fraction f, the same curve core.lua Core.dress builds */
function transAt(em: { trans?: [number, number]; fade?: boolean }, f: number): number {
  const t0 = em.trans ? em.trans[0] : 0.2, t1 = em.trans ? em.trans[1] : 1;
  const mid = Math.min(1, (t0 + t1) / 2);
  if (em.fade) {
    if (f < 0.15) return 1 + (t0 - 1) * (f / 0.15);
    if (f < 0.7) return t0 + (mid - t0) * ((f - 0.15) / 0.55);
    return mid + (t1 - mid) * ((f - 0.7) / 0.3);
  }
  if (f < 0.7) return t0 + (mid - t0) * (f / 0.7);
  return mid + (t1 - mid) * ((f - 0.7) / 0.3);
}

export class FxEmitterView {
  em: FxEmitter; streak: boolean; obj: THREE.Points | THREE.LineSegments;
  pos = new Float32Array(MAX * 3); vel = new Float32Array(MAX * 3); age = new Float32Array(MAX); life = new Float32Array(MAX); n = 0; acc = 0;
  col0: THREE.Color; col1: THREE.Color; enabled: boolean;
  /** locked particles live in the part's own space and move with it (a drifting cloud's puffs) */
  locked: boolean;
  private tmp = new THREE.Vector3();
  private tc = new THREE.Color();
  constructor(em: FxEmitter, c: any) {
    this.em = em;
    this.enabled = em.off !== true;
    const pick = (v?: string) => new THREE.Color(v === 'A' ? c.ColorA : v === 'B' ? c.ColorB : v || '#ffffff');
    this.col0 = pick(em.color); this.col1 = em.color2 ? new THREE.Color(em.color2) : this.col0.clone();
    this.streak = em.orient === 'vel';
    this.locked = em.locked === true && !this.streak;
    const geo = new THREE.BufferGeometry();
    if (this.streak) {
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 6), 3));
      this.obj = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: this.col0, transparent: true, opacity: 0.55, depthWrite: false }));
    } else {
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX * 4), 4));   // rgba: each particle fades on its own
      sharedTex ||= softTexture();
      const s = ((em.size[0] + em.size[1]) / 2) * c.Scale;
      this.obj = new THREE.Points(geo, new THREE.PointsMaterial({
        size: Math.max(0.15, s), map: sharedTex, transparent: true, depthWrite: false, vertexColors: true,
        blending: em.light ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true,
      }));
    }
    this.obj.frustumCulled = false;
  }

  step(dt: number, partWorld: THREE.Matrix4, size: { x: number; y: number; z: number }, c: any) {
    const em = this.em, s = c.Scale;
    if (this.enabled) {
      this.acc += Math.min(em.rate * c.Intensity, 600) * dt;
      const face = (FACE[em.face || 'Top'] || FACE.Top).clone();
      const dir0 = this.locked ? face : face.transformDirection(partWorld);
      while (this.acc >= 1 && this.n < MAX) {
        this.acc -= 1;
        const i = this.n++;
        const local = em.shape === 'box' ? V((Math.random() - 0.5) * size.x, (Math.random() - 0.5) * size.y, (Math.random() - 0.5) * size.z)
          : em.shape === 'disc' ? (() => { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * size.x / 2; return V(r * Math.cos(a), 0, r * Math.sin(a)); })() : V(0, 0, 0);
        const p = this.locked ? local : local.applyMatrix4(partWorld);
        const sp = (em.spread ? em.spread[0] : 10) * DEG;
        const q = new THREE.Quaternion().setFromAxisAngle(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), Math.random() * sp);
        const d = dir0.clone().applyQuaternion(q).multiplyScalar((em.speed[0] + Math.random() * (em.speed[1] - em.speed[0])) * s);
        this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set([d.x, d.y, d.z], i * 3);
        this.age[i] = 0; this.life[i] = em.life[0] + Math.random() * (em.life[1] - em.life[0]);
      }
      if (this.acc > 1) this.acc = 0;
    }
    const ax = (em.accel?.[0] || 0) * s, ay = (em.accel?.[1] || 0) * s, az = (em.accel?.[2] || 0) * s;
    for (let i = 0; i < this.n; i++) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        const last = --this.n;
        this.pos.copyWithin(i * 3, last * 3, last * 3 + 3); this.vel.copyWithin(i * 3, last * 3, last * 3 + 3);
        this.age[i] = this.age[last]; this.life[i] = this.life[last];
        i--;
        continue;
      }
      this.vel[i * 3] += ax * dt; this.vel[i * 3 + 1] += ay * dt; this.vel[i * 3 + 2] += az * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
    }
    const attr = this.obj.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    if (this.streak) {
      for (let i = 0; i < this.n; i++) {
        arr.set([this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2],
          this.pos[i * 3] - this.vel[i * 3] * 0.04, this.pos[i * 3 + 1] - this.vel[i * 3 + 1] * 0.04, this.pos[i * 3 + 2] - this.vel[i * 3 + 2] * 0.04], i * 6);
      }
      this.obj.geometry.setDrawRange(0, this.n * 2);
    } else {
      const cattr = this.obj.geometry.getAttribute('color') as THREE.BufferAttribute;
      const carr = cattr.array as Float32Array;
      for (let i = 0; i < this.n; i++) {
        if (this.locked) {
          this.tmp.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]).applyMatrix4(partWorld);
          arr[i * 3] = this.tmp.x; arr[i * 3 + 1] = this.tmp.y; arr[i * 3 + 2] = this.tmp.z;
        } else {
          arr[i * 3] = this.pos[i * 3]; arr[i * 3 + 1] = this.pos[i * 3 + 1]; arr[i * 3 + 2] = this.pos[i * 3 + 2];
        }
        const f = Math.min(1, this.age[i] / Math.max(this.life[i], 1e-3));
        this.tc.copy(this.col0).lerp(this.col1, f);
        carr[i * 4] = this.tc.r; carr[i * 4 + 1] = this.tc.g; carr[i * 4 + 2] = this.tc.b; carr[i * 4 + 3] = 1 - transAt(em, f);
      }
      cattr.needsUpdate = true;
      this.obj.geometry.setDrawRange(0, this.n);
    }
    attr.needsUpdate = true;
  }

  /** run it for a while first, so slow soft volumes (cloud puffs, mist) are already full when the preview opens */
  prewarm(partWorld: THREE.Matrix4, size: { x: number; y: number; z: number }, c: any) {
    const seconds = Math.min(this.em.life[1] || 1, 8);
    for (let k = 0; k < Math.round(seconds * 15); k++) this.step(1 / 15, partWorld, size, c);
  }

  dispose() { this.obj.geometry.dispose(); (this.obj.material as THREE.Material).dispose(); }
}

// ---------------------------------------------------------------------------
// The tornado's spiral emitter: a port of Core.newVortex / Core.vortexHead / Vortex:step in
// luafx/core.lua. Each layer's heads climb helices round the funnel axis (hashed radius, climb
// and angular velocity, so no two share a path) and emit the particles they have earned; each
// particle fades in and out along the layer's transparency curve and blends between its colours.
// ---------------------------------------------------------------------------
type VLayer = {
  heads: number; rate: number; life: number[]; size: number[]; trans: number[]; spin: number[]; climb: number[]; kick: number[];
  lift?: number; drag?: number; spread?: number; pitch?: number; out?: number; from?: number; to?: number; color?: string; color2?: string;
};
type VHead = { L: VLayer; th0: number; w: number; v: number; u0: number; rf: number; acc: number };
const VORDER = ['core', 'air', 'skirt', 'chips'];
const VMAX = 2400;

/** the preset for this size: Large is its own set of layers, not the Small one scaled up */
export function vortexPreset(spec: any, c: any): Record<string, any> | null {
  const v = spec?.vortex;
  if (!v) return null;
  const key = c.Scale >= 1.3 ? 'large' : c.Scale <= 0.7 ? 'small' : 'medium';
  return v[key] || v.medium || null;
}

/** where a head is at time t (in the VortexBase part's space) and the way it travels */
export function vortexHead(c: any, spec: any, h: VHead, t: number): { pos: THREE.Vector3; dir: THREE.Vector3 } {
  const L = h.L;
  const Hs = num(spec.funnelHeight, 64), H = Hs * c.Scale;
  const u = (((h.u0 + (t * h.v * c.Speed) / Hs) % 1) + 1) % 1;
  const from = num(L.from, 0), to = num(L.to, 1);
  const uh = from + u * (to - from);
  const y = uh * H;
  const r = ((3.5 + Math.pow(uh, 1.7) * 34) / 2) * c.Scale * h.rf;
  const th = h.th0 + t * h.w * c.Speed * (1 + 0.5 * (1 - uh));
  const sway = num(spec.sway, 3) * c.Scale, lag = y * num(spec.swayLag, 0.04);
  const pos = V(Math.cos(th) * r + sway * Math.sin(t * 0.9 * c.Speed - lag) * uh, y, -Math.sin(th) * r + sway * Math.cos(t * 0.7 * c.Speed - lag) * uh);
  return { pos, dir: V(-Math.sin(th), num(L.pitch, 0.3), -Math.cos(th)).normalize() };
}

function vTrans(tr: number[], f: number): number {
  const t0 = tr[0], t1 = tr[1], t2 = tr[2] ?? 1;
  if (f < 0.12) return 1 + (t0 - 1) * (f / 0.12);
  if (f < 0.65) return t0 + (t1 - t0) * ((f - 0.12) / 0.53);
  return t1 + (t2 - t1) * ((f - 0.65) / 0.35);
}

type VPool = {
  L: VLayer; pts: THREE.Points; pos: Float32Array; vel: Float32Array; age: Float32Array; life: Float32Array; n: number;
  c0: THREE.Color; c1: THREE.Color; heads: VHead[];
};

export class FxVortexView {
  obj = new THREE.Group();
  private pools: VPool[] = [];
  private tc = new THREE.Color();
  constructor(spec: any, c: any) {
    const pre = vortexPreset(spec, c);
    if (!pre) return;
    sharedTex ||= softTexture();
    const pick = (v?: string) => new THREE.Color(v === 'A' ? c.ColorA : v === 'B' ? c.ColorB : v || '#ffffff');
    let seed = 0;
    for (const name of VORDER) {
      const L = pre[name] as VLayer | undefined;
      if (!L || typeof L !== 'object') continue;
      const heads: VHead[] = [];
      for (let j = 0; j < Math.floor(num(L.heads, 0)); j++) {
        seed += 1;
        heads.push({ L, th0: TAU * hash(seed, 31), w: L.spin[0] + (L.spin[1] - L.spin[0]) * hash(seed, 37),
          v: L.climb[0] + (L.climb[1] - L.climb[0]) * hash(seed, 41), u0: hash(seed, 43), rf: (0.75 + 0.4 * hash(seed, 47)) * num(L.out, 1), acc: 0 });
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(VMAX * 3), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(VMAX * 4), 4));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({
        size: Math.max(0.2, L.size[1] * c.Scale), map: sharedTex, transparent: true, depthWrite: false, vertexColors: true, sizeAttenuation: true,
      }));
      pts.frustumCulled = false;
      this.obj.add(pts);
      this.pools.push({ L, pts, pos: new Float32Array(VMAX * 3), vel: new Float32Array(VMAX * 3), age: new Float32Array(VMAX),
        life: new Float32Array(VMAX), n: 0, c0: pick(L.color), c1: pick(L.color2 || L.color), heads });
    }
  }

  step(dt: number, t: number, base: THREE.Matrix4, c: any, spec: any) {
    const s = c.Scale;
    for (const pl of this.pools) {
      const L = pl.L;
      for (const h of pl.heads) {             // every head emits what it has earned this frame
        h.acc += L.rate * c.Intensity * dt;
        let k = Math.floor(h.acc);
        h.acc -= k;
        k = Math.min(k, 8);
        if (k <= 0) continue;
        const { pos, dir } = vortexHead(c, spec, h, t);
        pos.applyMatrix4(base);
        dir.transformDirection(base);
        const sp = num(L.spread, 18) * DEG;
        for (; k > 0 && pl.n < VMAX; k--) {
          const i = pl.n++;
          const q = new THREE.Quaternion().setFromAxisAngle(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), Math.random() * sp);
          const vv = dir.clone().applyQuaternion(q).multiplyScalar((L.kick[0] + Math.random() * (L.kick[1] - L.kick[0])) * s);
          pl.pos[i * 3] = pos.x; pl.pos[i * 3 + 1] = pos.y; pl.pos[i * 3 + 2] = pos.z;
          pl.vel[i * 3] = vv.x; pl.vel[i * 3 + 1] = vv.y; pl.vel[i * 3 + 2] = vv.z;
          pl.age[i] = 0; pl.life[i] = L.life[0] + Math.random() * (L.life[1] - L.life[0]);
        }
      }
      const lift = num(L.lift, 4) * s, keep = Math.exp(-num(L.drag, 1) * dt);
      const arr = (pl.pts.geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
      const carr = (pl.pts.geometry.getAttribute('color') as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < pl.n; i++) {
        pl.age[i] += dt;
        if (pl.age[i] >= pl.life[i]) {
          const last = --pl.n;
          pl.pos.copyWithin(i * 3, last * 3, last * 3 + 3); pl.vel.copyWithin(i * 3, last * 3, last * 3 + 3);
          pl.age[i] = pl.age[last]; pl.life[i] = pl.life[last];
          i--;
          continue;
        }
        pl.vel[i * 3] *= keep; pl.vel[i * 3 + 1] = pl.vel[i * 3 + 1] * keep + lift * dt; pl.vel[i * 3 + 2] *= keep;
        pl.pos[i * 3] += pl.vel[i * 3] * dt; pl.pos[i * 3 + 1] += pl.vel[i * 3 + 1] * dt; pl.pos[i * 3 + 2] += pl.vel[i * 3 + 2] * dt;
        arr[i * 3] = pl.pos[i * 3]; arr[i * 3 + 1] = pl.pos[i * 3 + 1]; arr[i * 3 + 2] = pl.pos[i * 3 + 2];
        const f = Math.min(1, pl.age[i] / Math.max(pl.life[i], 1e-3));
        this.tc.copy(pl.c0).lerp(pl.c1, f);
        carr[i * 4] = this.tc.r; carr[i * 4 + 1] = this.tc.g; carr[i * 4 + 2] = this.tc.b; carr[i * 4 + 3] = 1 - vTrans(L.trans, f);
      }
      pl.pts.geometry.setDrawRange(0, pl.n);
      (pl.pts.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (pl.pts.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  /** run the system for a moment first, so the funnel is already full when the preview opens */
  prewarm(t: number, base: THREE.Matrix4, c: any, spec: any, seconds = 1.6) {
    const n = Math.round(seconds * 30);
    for (let k = 0; k < n; k++) this.step(1 / 30, t - seconds + k / 30, base, c, spec);
  }

  /** how many particles are alive (the preview harness checks the funnel is really there) */
  count(): number { return this.pools.reduce((a, p) => a + p.n, 0); }

  dispose() {
    for (const p of this.pools) { p.pts.geometry.dispose(); (p.pts.material as THREE.Material).dispose(); }
    this.pools = [];
  }
}

// ---------------------------------------------------------------------------
// TSUNAMI + SHORELINE WAVES (port of core.lua Core.waveState / placeWave / placeShore, 2026.12.6).
// The preview loops the whole lifecycle - approach, rise, peak, recede, dry - every ActiveSeconds.
// Wave pieces change SIZE every frame, so wavePose returns the size too.
// ---------------------------------------------------------------------------
const TSU_PRESETS: Record<string, any> = {
  Light: { reach: 0.32, height: 0.7, force: 0.6, depth: 0.45, taper: 0.55, debris: 0.4, rise: 0.24, peak: 0.16, recede: 0.48 },
  Medium: { reach: 0.56, height: 1.0, force: 1.0, depth: 0.6, taper: 0.4, debris: 0.7, rise: 0.26, peak: 0.24, recede: 0.38 },
  Severe: { reach: 1.0, height: 1.3, force: 1.6, depth: 0.8, taper: 0.12, debris: 1, rise: 0.28, peak: 0.3, recede: 0.3 },
};
const WAVE_PIECES: Record<string, { f: number; y: number; d: number; h: number; tilt: number }> = {
  back: { f: -1.25, y: 0.22, d: 2.3, h: 0.44, tilt: 9 }, shell: { f: -0.35, y: 0.46, d: 1.7, h: 1.08, tilt: 0 },
  body: { f: -0.42, y: 0.4, d: 0.95, h: 0.82, tilt: 0 }, face: { f: 0.02, y: 0.52, d: 0.32, h: 0.94, tilt: -16 },
  lip: { f: 0.26, y: 0.9, d: 0.44, h: 0.44, tilt: 0 }, foam: { f: 0.3, y: 1, d: 0.58, h: 0.14, tilt: 0 },
  wash: { f: 0.58, y: 0.06, d: 1, h: 0.12, tilt: 0 }, debris: { f: 0, y: 0, d: 1, h: 1, tilt: 0 },
};
const clampN = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
function waveArea(c: any) {
  const W = Math.max(c.Radius, 20) * Math.max(c.Scale, 0.1);
  const half = num(c.Length, 0) > 0 ? num(c.Length, 0) * Math.max(c.Scale, 0.1) / 2 : W;
  return { L: W, half: Math.max(half, 10) };
}
export function waveState(c: any, spec: any, t: number) {
  const H0 = Math.max(c.Height, 0) * Math.max(c.Scale, 0.1);
  if (H0 <= 0 || spec.behaviour !== 'tsunami' && !(spec.quake && spec.wave)) return null;
  const dur = Math.max(num(c.ActiveSeconds, 90), 3);
  const u = (((t + c.Phase * 7) % dur) + dur) % dur / dur;
  const named = ['Light', 'Medium', 'Severe'].includes(c.Preset);
  const key = named ? c.Preset : c.Scale >= 1.3 ? 'Severe' : c.Scale <= 0.7 ? 'Light' : 'Medium';
  const pre = TSU_PRESETS[key];
  const sized = named || c.Scale >= 1.3 || c.Scale <= 0.7;
  const H = H0 * (named ? pre.height : 1);
  const { L, half } = waveArea(c);
  const far = Math.max(half * 1.2, 160);
  const frac = sized ? pre.reach : clampN(0.3 + 0.45 * c.Intensity * Math.min(1.2, H / 16), 0.25, 1);
  const reach = 2 * half * frac, stopAt = -half + reach;
  let r = num(c.RiseSeconds, 0), p = num(c.PeakSeconds, 0), d = num(c.RecedeSeconds, 0);
  if (r <= 0 || p < 0 || d <= 0) { r = pre.rise; p = pre.peak; d = pre.recede; }
  // V3 (core.lua): 0-6% the sea draws down, to 16% the wave approaches and the sea swells back
  const DRAW = 0.06;
  const k = 0.84 / Math.max(r + p + d, 0.001), a1 = 0.16, a2 = a1 + r * k, a3 = a2 + p * k;
  const peak = H * clampN(pre.depth + 0.15 * (c.Intensity - 1), 0.3, 0.95);
  const final = clampN(num(c.FinalLevel, 0), 0, 1);
  const dd = Math.min(0.2 * H, 5), surge = 0.22 * peak;
  const sm = (x: number) => { x = clampN(x, 0, 1); return x * x * (3 - 2 * x); };
  let front: number, crest: number, level: number, phase: string, sea: number;
  if (u < DRAW) { front = -half - far; crest = 0; level = 0; phase = 'drawdown'; sea = -dd * sm(u / DRAW); }
  else if (u < a1) { const q = (u - DRAW) / (a1 - DRAW); front = -half - far * (1 - q); crest = H * (0.55 + 0.45 * q); level = 0; phase = 'approach'; sea = -dd + (dd + surge) * sm(q) ** 1.5; }
  else if (u < a2) { const q = (u - a1) / (a2 - a1); front = -half + reach * q; crest = H * (1 - 0.45 * q); level = peak * (0.6 + 0.4 * q); phase = 'rise'; sea = surge + (peak - surge) * Math.min(1, q * 3); }
  else if (u < a3) { const q = (u - a2) / Math.max(a3 - a2, 0.001); front = stopAt; crest = H * 0.55 * clampN(1 - q * 4, 0, 1); level = peak; phase = 'peak'; sea = peak; }
  else { const q = clampN((u - a3) / Math.max(1 - a3, 0.001) / 0.9, 0, 1); front = stopAt; crest = 0; level = peak * (final + (1 - final) * (1 - q) ** 1.3); phase = q >= 1 ? 'dry' : 'recede'; sea = peak * (1 - q) ** 1.3; }
  return { u, phase, front, crest, level, sea, L, half, reach, stopAt, from: -half, to: clampN(front, -half, stopAt), taper: sized ? pre.taper : 0.45, debrisK: pre.debris, t, preset: key };
}
function levelAt(ws: any, s: number) {
  if (s < ws.from - 2 || s > ws.to) return 0;
  return ws.level;   // V2: one flat SeaLevel over the flood (core.lua Core.seaLevel)
}
/** the pose of a tsunami (crest/flood) or shoreline piece, or null for any other part. dir = +X in the preview. */
export function wavePose(c: any, spec: any, e: FxPartState, t: number): { cf: M4; size: THREE.Vector3; trans: number } | null {
  const m = e.role.match(/^(crest|shore):(\w+):(\d+):(\d+)$/);
  if (!m && e.role !== 'flood') return null;
  const dir = V(1, 0, 0), across = V(0, 0, 1);
  const hidden = { cf: T(0, -500, 0), size: V(1, 1, 1), trans: 1 };
  if (m && m[1] === 'shore') {
    const kk = clampN(num(c.ShoreWaves, 1), 0, 3);
    if (kk <= 0) return hidden;
    const { L, half } = waveArea(c);
    // V3 breakers (core.lua Core.placeShore): roll in 27 studs, break, run up the beach; they peel along the coast
    const n = Number(m[4]), i = Number(m[3]), w = (2 * L) / n, x = -L + w * (i + 0.5);
    const amp = 0.9 * kk * Math.max(c.Scale, 0.3), per = 7.5 / (0.8 + 0.25 * kk);
    const coast = dir.clone().multiplyScalar(-half).add(across.clone().multiplyScalar(x));
    const u = (((t / per + coast.x * 0.011 + coast.z * 0.017) % 1) + 1) % 1;
    let dist: number, hgt: number, fade: number;
    if (u < 0.7) { const q = u / 0.7; dist = 26 * (1 - q) + 1; hgt = amp * (0.35 + 0.65 * q ** 1.3); fade = 0; }
    else if (u < 0.82) { const q = (u - 0.7) / 0.12; dist = 1 - 3 * q; hgt = amp * (1 - 0.75 * q); fade = 0.15 * q; }
    else { const q = (u - 0.82) / 0.18; dist = -2; hgt = amp * 0.25 * (1 - q); fade = 0.15 + 0.6 * q; }
    if (m[2] === 'foam') {
      const run = u >= 0.7 ? (2.5 + 2.5 * kk) * Math.sin(Math.PI * Math.min(1, (u - 0.7) / 0.3)) : 0;
      const pos = coast.clone().add(dir.clone().multiplyScalar(run / 2)).add(V(0, 0.1 + run * 0.12, 0));
      return { cf: lookAt(pos, pos.clone().add(dir)), size: V(w, 0.2, Math.max(run, 0.5) + 1.5), trans: u >= 0.7 ? clampN(0.6 + 0.35 * (1 - run / (2.5 + 2.5 * kk)), 0.55, 0.97) : 0.95 };
    }
    if (m[2] === 'lip') {
      const pos = coast.clone().sub(dir.clone().multiplyScalar(dist + 0.4)).add(V(0, hgt, 0));
      return { cf: lookAt(pos, pos.clone().add(dir)), size: V(w, 0.4, 1), trans: 1 };
    }
    const depth = 5 + 4 * kk + hgt * 2, h = Math.max(hgt, 0.3);
    const pos = coast.clone().sub(dir.clone().multiplyScalar(dist + depth / 2)).add(V(0, h / 2 - 0.15, 0));
    return { cf: lookAt(pos, pos.clone().sub(dir)), size: V(w * 1.12, h, depth), trans: clampN(e.trans + 0.1 * (1 - hgt / Math.max(amp, 0.01)) + fade, 0.35, 0.97) };
  }
  const ws = waveState(c, spec, t);
  if (!ws) return hidden;
  if (e.role === 'flood') {
    if (ws.level < 0.1) return hidden;
    const len = Math.max(ws.to - ws.from, 1), pos = dir.clone().multiplyScalar((ws.from + ws.to) / 2).add(V(0, ws.level / 2, 0));
    return { cf: lookAt(pos, pos.clone().add(dir)), size: V(ws.L * 2, Math.max(ws.level, 0.2), len), trans: e.trans };
  }
  if (ws.crest < 0.5) return hidden;
  const piece = m![2], pc = WAVE_PIECES[piece] || WAVE_PIECES.face;
  const n = Number(m![4]), i = Number(m![3]), w = (2 * ws.L) / n, x = -ws.L + w * (i + 0.5);
  const edge = 1 - 0.35 * (Math.abs(x) / ws.L) ** 4;
  const h = ws.crest * (0.84 + 0.16 * Math.sin(t * 0.9 + i * 1.7)) * edge;
  const lv = levelAt(ws, Math.min(ws.front, ws.to));
  if (piece === 'debris') {
    const hx = hash(i, 7);
    const pos = dir.clone().multiplyScalar(ws.front + h * (-0.3 + 0.35 * hx)).add(across.clone().multiplyScalar(x + w * (hash(i, 9) - 0.5) * 0.6))
      .add(V(0, lv + h * (0.15 + 0.55 * hash(i, 11)) + Math.sin(t * 2.1 + i) * h * 0.06, 0));
    return { cf: mul(T(pos.x, pos.y, pos.z), A(t * (1.1 + hx), t * (0.7 + hash(i, 13)), i)), size: V(e.part.size.x, e.part.size.y, e.part.size.z), trans: hash(i, 17) < ws.debrisK ? e.trans : 1 };
  }
  const f = ws.front + h * (pc.f + 0.12 * Math.sin(t * 0.7 + i * 2.3));
  const pos = dir.clone().multiplyScalar(f).add(across.clone().multiplyScalar(x)).add(V(0, lv + h * pc.y, 0));
  const size = piece === 'lip' ? V(w * 1.1, Math.max(h * pc.h, 0.4), Math.max(h * pc.h, 0.4)) : V(w * 1.25, Math.max(h * pc.h, 0.4), Math.max(h * pc.d, 0.4));
  const ripple = ['back', 'shell', 'body', 'face', 'lip'].indexOf(piece);
  const trans = ripple >= 0 && e.trans < 1 ? clampN(e.trans + 0.06 * Math.sin(t * 2.7 + i * 1.3 + ripple + 1), 0.3, 0.95) : e.trans;
  return { cf: mul(lookAt(pos, pos.clone().add(dir)), A(pc.tilt * DEG, 0, 0)), size, trans };
}

// ---------------------------------------------------------------------------------------------------------------
// V4 THE MESH OCEAN (mirrors luafx/core.lua Core.swell / Core.surfaceAt): Gerstner swell + the one sea level +
// the tsunami's flood and wall. The preview draws it as one subdivided plane (dir = +X, no landmass survey).
// ---------------------------------------------------------------------------------------------------------------
const GERSTNER = [
  { amp: 0.55, len: 64, dir: 20, steep: 0.55 }, { amp: 0.34, len: 37, dir: 75, steep: 0.5 },
  { amp: 0.22, len: 21, dir: -40, steep: 0.45 }, { amp: 0.14, len: 24, dir: 140, steep: 0.4 },
].map((w) => { const k = (2 * Math.PI) / w.len, a = (w.dir * Math.PI) / 180; return { a: w.amp, k, dx: Math.cos(a), dz: Math.sin(a), om: Math.sqrt(35 * k), q: w.steep }; });
export function swell(x: number, z: number, t: number, k = 1) {
  let y = 0, ox = 0, oz = 0;
  for (const w of GERSTNER) {
    const ph = w.k * (w.dx * x + w.dz * z) - w.om * t, amp = w.a * k;
    y += amp * Math.sin(ph);
    const c = w.q * amp * Math.cos(ph);
    ox += c * w.dx; oz += c * w.dz;
  }
  return { y, ox, oz };
}
/** the water surface height (relative to the normal sea) at (x, z): the ocean the preview draws */
export function oceanHeight(c: any, spec: any, x: number, z: number, t: number) {
  const ws: any = waveState(c, spec, t);
  if (!ws) return { ...swell(x, z, t, 1), crest: 0 };
  const s = x, a = Math.abs(z);
  let depth = 0;
  if (a <= ws.L + 1 && s >= ws.from - 2 && s <= ws.half + 2) {
    const wash = Math.max(0, ws.sea ?? 0) * clampN(1 - (s - ws.from) / 30, 0, 1);
    depth = s <= ws.to ? Math.max(ws.level, wash) : wash;
  } else if (s < ws.from) depth = ws.sea ?? 0;
  const foot = ws.front <= ws.from ? (ws.sea ?? 0) : Math.max(levelAt(ws, Math.min(ws.front, ws.to)), 0);
  const back = Math.max(12, ws.crest * 2.5);
  let wall = 0;
  if (ws.crest > 0.5 && s > ws.front - back && s < ws.front + 4) wall = foot + ws.crest * clampN((s - (ws.front - back)) / back, 0, 1) ** 1.5;
  const onLand = a <= ws.L && s >= ws.from && s <= ws.half;
  const sw = swell(x, z, t, onLand ? 0.25 : 1);
  return { y: Math.max(depth, wall) + sw.y, ox: sw.ox, oz: sw.oz, crest: wall > depth ? clampN((wall - depth) / Math.max(ws.crest, 1), 0, 1) : 0 };
}
