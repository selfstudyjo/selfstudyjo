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
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.45, 'rgba(255,255,255,0.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const tx = new THREE.CanvasTexture(cv);
  return tx;
}
let sharedTex: THREE.Texture | null = null;

export class FxEmitterView {
  em: FxEmitter; streak: boolean; obj: THREE.Points | THREE.LineSegments;
  pos = new Float32Array(MAX * 3); vel = new Float32Array(MAX * 3); age = new Float32Array(MAX); life = new Float32Array(MAX); n = 0; acc = 0;
  col0: THREE.Color; col1: THREE.Color; enabled: boolean;
  constructor(em: FxEmitter, c: any) {
    this.em = em;
    this.enabled = em.off !== true;
    const pick = (v?: string) => new THREE.Color(v === 'A' ? c.ColorA : v === 'B' ? c.ColorB : v || '#ffffff');
    this.col0 = pick(em.color); this.col1 = em.color2 ? new THREE.Color(em.color2) : this.col0.clone();
    this.streak = em.orient === 'vel';
    const geo = new THREE.BufferGeometry();
    if (this.streak) {
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 6), 3));
      this.obj = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: this.col0, transparent: true, opacity: 0.55, depthWrite: false }));
    } else {
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
      sharedTex ||= softTexture();
      const s = ((em.size[0] + em.size[1]) / 2) * c.Scale;
      this.obj = new THREE.Points(geo, new THREE.PointsMaterial({
        color: this.col0, size: Math.max(0.15, s), map: sharedTex, transparent: true, depthWrite: false,
        opacity: 1 - (em.trans ? em.trans[0] : 0.2), blending: em.light ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true,
      }));
    }
    this.obj.frustumCulled = false;
  }

  step(dt: number, partWorld: THREE.Matrix4, size: { x: number; y: number; z: number }, c: any) {
    const em = this.em, s = c.Scale;
    if (this.enabled) {
      this.acc += Math.min(em.rate * c.Intensity, 600) * dt;
      const dir0 = (FACE[em.face || 'Top'] || FACE.Top).clone().transformDirection(partWorld);
      while (this.acc >= 1 && this.n < MAX) {
        this.acc -= 1;
        const i = this.n++;
        const local = em.shape === 'box' ? V((Math.random() - 0.5) * size.x, (Math.random() - 0.5) * size.y, (Math.random() - 0.5) * size.z)
          : em.shape === 'disc' ? (() => { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * size.x / 2; return V(r * Math.cos(a), 0, r * Math.sin(a)); })() : V(0, 0, 0);
        const p = local.applyMatrix4(partWorld);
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
      arr.set(this.pos.subarray(0, this.n * 3));
      this.obj.geometry.setDrawRange(0, this.n);
    }
    attr.needsUpdate = true;
  }

  dispose() { this.obj.geometry.dispose(); (this.obj.material as THREE.Material).dispose(); }
}
