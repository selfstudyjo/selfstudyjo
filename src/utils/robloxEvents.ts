/**
 * src/utils/robloxEvents.ts - things that HAPPEN in a Roblox Creator Studio world while it is
 * played or filmed: a nuclear missile flying in from the horizon and exploding over the city,
 * a tornado crossing the streets and tearing parts away, an earthquake shaking buildings down,
 * a storm, and people walking in the streets. Everything acts on the world's own parts (they
 * are flung, darkened, toppled), so the event is IN the city, not beside it in an empty square.
 * Nothing is saved: Stop / a rebuild puts the world back.
 */
import * as THREE from 'three';
import type { Stage } from './robloxScene';
import { buildFigure } from './robloxAvatar';

export type EventKind = 'missile' | 'tornado' | 'earthquake' | 'storm' | 'fire';
interface Body { m: THREE.Object3D; v: THREE.Vector3; spin: THREE.Vector3; t: number }

const SKIP = /^(__|Spawn)/;

export interface WorldEvents {
  /** Start an event at a point (default: in front of the camera's target). Resolves when it is over. */
  play(kind: EventKind, opts?: { at?: { x: number; z: number }; seconds?: number; radius?: number; heading?: number }): Promise<void>;
  /** People walking in the streets around a point. */
  crowd(n: number, around: { x: number; z: number }, radius?: number): void;
  shake(seconds: number, strength?: number): void;
  reset(): void;
  destroy(): void;
}

export function worldEvents(stage: Stage, opts: { world?: THREE.Object3D | null } = {}): WorldEvents {
  const { scene, camera } = stage;
  const root = () => opts.world || stage.content();
  const fx = new THREE.Group(); fx.name = '__events'; scene.add(fx);
  const bodies: Body[] = [];
  const moved = new Map<THREE.Object3D, { p: THREE.Vector3; q: THREE.Quaternion; vis: boolean; mat: THREE.Material | THREE.Material[] }>();
  const people: Array<{ g: THREE.Group; limbs: Record<string, THREE.Object3D>; dir: number; t: number; phase: number; home: THREE.Vector3; r: number }> = [];
  let shakeLeft = 0; let shakeAmp = 0;
  const charred = new THREE.MeshStandardMaterial({ color: 0x2a2522, roughness: 1 });

  const meshes = (): THREE.Mesh[] => {
    const out: THREE.Mesh[] = [];
    root()?.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible && !SKIP.test(m.name)) out.push(m); });
    return out;
  };
  const remember = (m: THREE.Object3D) => { if (!moved.has(m)) moved.set(m, { p: m.position.clone(), q: m.quaternion.clone(), vis: m.visible, mat: (m as THREE.Mesh).material }); };
  const centreOf = (m: THREE.Mesh) => new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
  /** Throw a part: it keeps flying, spinning and falling until it lands. */
  const fling = (m: THREE.Mesh, v: THREE.Vector3, burn = false) => {
    if (bodies.some((b) => b.m === m)) return;
    remember(m);
    if (burn) m.material = charred;
    bodies.push({ m, v, spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(6), t: 0 });
  };
  const ahead = () => { const t = stage.controls.target; return { x: t.x, z: t.z }; };

  // ---- the frame loop: debris, people, camera shake
  const off = stage.onFrame((dt) => {
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i]!;
      b.t += dt;
      b.v.y -= 120 * dt;
      b.m.position.addScaledVector(b.v, dt);
      b.m.rotation.x += b.spin.x * dt; b.m.rotation.y += b.spin.y * dt; b.m.rotation.z += b.spin.z * dt;
      if (b.m.position.y < 0.5 && b.v.y < 0) { b.m.position.y = 0.5; b.v.multiplyScalar(0.3); b.v.y = 0; b.spin.multiplyScalar(0.4); if (b.v.length() < 1 || b.t > 8) bodies.splice(i, 1); }
    }
    for (const p of people) {
      p.t -= dt;
      if (p.t <= 0) { p.dir = Math.random() * Math.PI * 2; p.t = 2 + Math.random() * 4; }
      const nx = p.g.position.x + Math.sin(p.dir) * 6 * dt, nz = p.g.position.z + Math.cos(p.dir) * 6 * dt;
      if (Math.hypot(nx - p.home.x, nz - p.home.z) > p.r) p.dir += Math.PI; else { p.g.position.x = nx; p.g.position.z = nz; }
      p.g.rotation.y = p.dir;
      const s = Math.sin((p.phase += dt * 8)) * 0.7;
      p.limbs.la!.rotation.x = s; p.limbs.ra!.rotation.x = -s; p.limbs.ll!.rotation.x = -s; p.limbs.rl!.rotation.x = s;
    }
    if (shakeLeft > 0) {
      shakeLeft -= dt;
      const k = shakeAmp * Math.min(1, shakeLeft);
      camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k * 0.6; camera.position.z += (Math.random() - 0.5) * k;
    }
  });

  const wait = (s: number) => new Promise<void>((r) => setTimeout(r, s * 1000));
  /** A function of time drawn every frame for `secs`, then removed. */
  const animate = (secs: number, fn: (k: number, dt: number) => void) => new Promise<void>((resolve) => {
    let t = 0;
    const stop = stage.onFrame((dt) => { t = Math.min(secs, t + dt); fn(t / secs, dt); if (t >= secs) { stop(); resolve(); } });
  });
  const glow = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });

  // ---- a nuclear missile: seen coming from far away, then the blast takes the city apart
  async function missile(at: { x: number; z: number }, seconds: number, radius: number, heading: number) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 14, 12), new THREE.MeshStandardMaterial({ color: 0xdedede, metalness: 0.4, roughness: 0.4 }));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.2, 4, 12), new THREE.MeshStandardMaterial({ color: 0xc62828 })); nose.position.y = 9;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(1.1, 6, 10), glow(0xffa000)); flame.position.y = -10; flame.rotation.x = Math.PI;
    g.add(body, nose, flame); fx.add(g);
    const from = new THREE.Vector3(at.x - Math.sin(heading) * 900, 420, at.z - Math.cos(heading) * 900);
    const to = new THREE.Vector3(at.x, 4, at.z);
    const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(0, 220, 0));
    const pos = (k: number) => from.clone().multiplyScalar((1 - k) ** 2).add(mid.clone().multiplyScalar(2 * k * (1 - k))).add(to.clone().multiplyScalar(k * k));
    const trail: THREE.Mesh[] = [];
    const smoke = new THREE.MeshBasicMaterial({ color: 0xbdbdbd, transparent: true, opacity: 0.55, depthWrite: false });
    let puff = 0;
    await animate(Math.max(3, seconds * 0.45), (k, dt) => {
      const p = pos(k), q = pos(Math.min(1, k + 0.01));
      g.position.copy(p);
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize());
      if ((puff += dt) > 0.05) { puff = 0; const s = new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 6), smoke); s.position.copy(p); fx.add(s); trail.push(s); }
      for (const s of trail) s.scale.multiplyScalar(1 + dt * 0.6);
    });
    fx.remove(g);
    // the blast: a flash, a fireball, a shock ring, the mushroom cloud; everything near is thrown and burnt
    const light = new THREE.PointLight(0xffe0a0, 60, radius * 6); light.position.set(at.x, 40, at.z); fx.add(light);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), glow(0xffcc66, 0.95)); ball.position.set(at.x, 6, at.z); fx.add(ball);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.6, 8, 48), glow(0xffffff, 0.7)); ring.rotation.x = Math.PI / 2; ring.position.set(at.x, 2, at.z); fx.add(ring);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1, 1, 16), glow(0x8d6e63, 0.85)); stem.position.set(at.x, 0, at.z); fx.add(stem);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), glow(0xff8f00, 0.9)); cap.position.set(at.x, 10, at.z); cap.scale.set(1, 0.6, 1); fx.add(cap);
    shake(4, 3);
    const all = meshes();
    const thrown = new Set<THREE.Mesh>();
    await animate(Math.max(3, seconds * 0.55), (k) => {
      const r = radius * Math.min(1, k * 2.2);
      ball.scale.setScalar(Math.max(1, radius * 0.45 * Math.sin(Math.min(1, k * 2) * Math.PI / 2)));
      (ball.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.95 - k * 1.1);
      ring.scale.setScalar(r); (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.7 - k);
      stem.scale.set(radius * 0.12, radius * 1.4 * k, radius * 0.12); stem.position.y = radius * 0.7 * k;
      cap.position.y = radius * 1.4 * k + 8; cap.scale.set(radius * 0.5 * k + 1, radius * 0.3 * k + 1, radius * 0.5 * k + 1);
      cap.material && ((cap.material as THREE.MeshBasicMaterial).color.setHSL(0.08 - k * 0.06, 1, 0.55 - k * 0.3));
      light.intensity = 60 * (1 - k);
      let n = 0;
      for (const m of all) {
        if (thrown.has(m) || n > 160) continue;
        const c = centreOf(m); const d = Math.hypot(c.x - at.x, c.z - at.z);
        if (d > r) continue;
        thrown.add(m); n++;
        const out = new THREE.Vector3(c.x - at.x, 0, c.z - at.z).normalize().multiplyScalar(60 * (1 - d / radius) + 15);
        fling(m, out.add(new THREE.Vector3(0, 30 + Math.random() * 40, 0)), true);
      }
    });
    for (const s of trail) fx.remove(s);
    fx.remove(light, ball, ring);
  }

  // ---- a tornado: a turning funnel crossing the city, pulling parts up and throwing them out
  async function tornado(at: { x: number; z: number }, seconds: number, radius: number, heading: number) {
    const g = new THREE.Group(); fx.add(g);
    const grey = (o: number) => new THREE.MeshStandardMaterial({ color: 0x6d6d6d, transparent: true, opacity: o, depthWrite: false, roughness: 1, side: THREE.DoubleSide });
    const rings: THREE.Mesh[] = [];
    for (let i = 0; i < 9; i++) { const r = 2 + i * i * 0.55; const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r, 9, 20, 1, true), grey(0.32)); m.position.y = 4.5 + i * 8.5; g.add(m); rings.push(m); }
    const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 1800 }, (_, i) => { const h = (i % 600) / 600 * 80; const r = 3 + h * 0.4; const a = i * 2.4; return i % 3 === 0 ? Math.cos(a) * r : i % 3 === 1 ? h : Math.sin(a) * r; }), 3)),
      new THREE.PointsMaterial({ color: 0x5d4037, size: 0.9, transparent: true, opacity: 0.8 }));
    g.add(dust);
    const len = radius * 3;
    const start = new THREE.Vector3(at.x - Math.sin(heading) * len / 2, 0, at.z - Math.cos(heading) * len / 2);
    const end = new THREE.Vector3(at.x + Math.sin(heading) * len / 2, 0, at.z + Math.cos(heading) * len / 2);
    const all = meshes();
    const taken = new Set<THREE.Mesh>();
    let t = 0;
    shake(seconds, 0.4);
    await animate(seconds, (k, dt) => {
      t += dt;
      g.position.copy(start).lerp(end, k);
      g.position.x += Math.sin(t * 1.3) * 3;
      g.rotation.y += dt * 4;
      rings.forEach((r, i) => { r.rotation.y -= dt * (2 + i * 0.3); r.position.x = Math.sin(t * 2 + i) * 1.2; });
      let n = 0;
      for (const m of all) {
        if (taken.has(m) || n > 25) continue;
        const c = centreOf(m);
        const dx = c.x - g.position.x, dz = c.z - g.position.z; const d = Math.hypot(dx, dz);
        if (d > 18 || c.y > 60) continue;
        taken.add(m); n++;
        const tang = new THREE.Vector3(-dz, 0, dx).normalize().multiplyScalar(45);
        fling(m, tang.add(new THREE.Vector3(dx, 0, dz).normalize().multiplyScalar(15)).add(new THREE.Vector3(0, 55 + Math.random() * 30, 0)));
      }
    });
    fx.remove(g);
  }

  // ---- an earthquake: the ground shakes, then the tall buildings near it come down
  async function earthquake(at: { x: number; z: number }, seconds: number, radius: number) {
    shake(seconds, 2.2);
    const all = meshes().filter((m) => { const c = centreOf(m); return Math.hypot(c.x - at.x, c.z - at.z) < radius; });
    const tall = all.filter((m) => centreOf(m).y > 8);
    await animate(seconds * 0.4, (k) => { for (const m of tall) { remember(m); m.position.x = moved.get(m)!.p.x + Math.sin(k * 60 + m.id) * 0.4; } });
    // the upper parts first, falling outwards
    tall.sort((a, b) => centreOf(b).y - centreOf(a).y);
    const step = Math.max(1, Math.floor(tall.length / 40));
    for (let i = 0; i < tall.length; i += step) {
      for (const m of tall.slice(i, i + step)) { const c = centreOf(m); fling(m, new THREE.Vector3((c.x - at.x) * 0.15 + (Math.random() - 0.5) * 8, 2, (c.z - at.z) * 0.15 + (Math.random() - 0.5) * 8)); }
      await wait((seconds * 0.6) / 40);
    }
  }

  // ---- a storm: dark sky, rain, lightning
  async function storm(at: { x: number; z: number }, seconds: number) {
    const bg = scene.background as THREE.Color | null; const old = bg ? bg.clone() : null;
    const rain = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 9000 }, (_, i) => (i % 3 === 1 ? Math.random() * 120 : (Math.random() - 0.5) * 300) + (i % 3 === 0 ? at.x : i % 3 === 2 ? at.z : 0)), 3)),
      new THREE.PointsMaterial({ color: 0x9fb3c8, size: 0.35, transparent: true, opacity: 0.7 }));
    fx.add(rain);
    const flash = new THREE.PointLight(0xffffff, 0, 900); flash.position.set(at.x, 150, at.z); fx.add(flash);
    await animate(seconds, (_k, dt) => {
      if (bg) bg.lerp(new THREE.Color(0x37474f), 0.05);
      const p = rain.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 1; i < p.count * 3; i += 3) { let y = (p.array as Float32Array)[i]! - 90 * dt; if (y < 0) y += 120; (p.array as Float32Array)[i] = y; }
      p.needsUpdate = true;
      flash.intensity = Math.random() < 0.015 ? 80 : flash.intensity * 0.8;
    });
    fx.remove(rain, flash);
    if (bg && old) bg.copy(old);
  }

  function shake(seconds: number, strength = 1) { shakeLeft = Math.max(shakeLeft, seconds); shakeAmp = Math.max(shakeAmp, strength); }

  return {
    async play(kind, o = {}) {
      const at = o.at || ahead();
      const secs = Math.max(2, o.seconds || 8);
      const radius = o.radius || (kind === 'missile' ? 120 : kind === 'earthquake' ? 140 : 60);
      const heading = o.heading ?? Math.random() * Math.PI * 2;
      if (kind === 'missile') await missile(at, secs, radius, heading);
      else if (kind === 'tornado') await tornado(at, secs, radius, heading);
      else if (kind === 'earthquake') await earthquake(at, secs, radius);
      else if (kind === 'storm') await storm(at, secs);
      else if (kind === 'fire') await missile(at, secs, Math.min(radius, 40), heading);
      shakeAmp = 0;
    },
    crowd(n, around, radius = 40) {
      const shirts = [0xe53935, 0x1e88e5, 0x43a047, 0xfdd835, 0x8e24aa, 0xfb8c00, 0x6d4c41, 0x00897b];
      for (let i = 0; i < Math.min(40, n); i++) {
        const f = buildFigure();
        f.group.name = '__npc';
        f.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.MeshStandardMaterial).color?.getHex() === 0x1fa3a3) { m.material = (m.material as THREE.Material).clone(); (m.material as THREE.MeshStandardMaterial).color.setHex(shirts[i % shirts.length]!); } });
        const a = Math.random() * Math.PI * 2, r = Math.random() * radius;
        f.group.position.set(around.x + Math.cos(a) * r, 0.2, around.z + Math.sin(a) * r);
        fx.add(f.group);
        people.push({ g: f.group, limbs: f.limbs, dir: Math.random() * 6, t: Math.random() * 3, phase: Math.random() * 6, home: f.group.position.clone(), r: radius });
      }
    },
    shake,
    reset() {
      bodies.length = 0;
      for (const [m, s] of moved) { m.position.copy(s.p); m.quaternion.copy(s.q); m.visible = s.vis; (m as THREE.Mesh).material = s.mat; }
      moved.clear();
      for (const p of people) fx.remove(p.g);
      people.length = 0;
    },
    destroy() { this.reset(); off(); scene.remove(fx); },
  };
}
