/**
 * src/utils/robloxAvatar.ts - a player you can walk around a Roblox Creator Studio world with:
 * a blocky avatar spawned on the world's ground (or its SpawnLocation), moved with W A S D /
 * the arrow keys, Space to jump, Shift to run, with gravity, steps and walls, and a camera that
 * follows it. The same avatar is what the SelfStudyJo Video Editor films a story with (see
 * sceneStage.ts): walkTo, enter a building, ride its elevator to a floor, and aerial / follow /
 * interior shots.
 *
 * Collision is against the parts' axis-aligned boxes in a spatial grid (a 14,000-part world is
 * one hash lookup per step, not 14,000 ray tests); a rotated part counts as its bounding box.
 */
import * as THREE from 'three';
import type { Stage } from './robloxScene';

export type CameraMode = 'follow' | 'aerial' | 'interior' | 'orbit' | 'side' | 'pov' | 'wide';
export interface Avatar {
  readonly group: THREE.Group;
  position(): THREE.Vector3;
  teleport(x: number, z: number, y?: number): void;
  walkTo(x: number, z: number, opts?: { run?: boolean; through?: boolean }): Promise<boolean>;
  /** Walk to the nearest part whose name matches (a door, a car, a tree). */
  walkToward(name: string | RegExp, opts?: { run?: boolean; through?: boolean; cut?: boolean; tall?: boolean }): Promise<boolean>;
  /** Closer (k < 1) or farther (k > 1) shots, 1 = normal. */
  zoom(k: number): void;
  /** Walk in through the nearest building's door. */
  enterBuilding(tall?: boolean): Promise<boolean>;
  /** Ride the nearest building's elevator to a floor (1 = ground floor). */
  elevator(floor: number): Promise<boolean>;
  camera(mode: CameraMode): void;
  /** Get into the nearest vehicle (car, boat, plane, helicopter; or the kind named). */
  getIn(kind?: string, opts?: { near?: number }): Promise<boolean>;
  getOut(): void;
  /** Drive (sail, fly) the vehicle being used to a point or to a sub-map of the world by its label. */
  drive(to: { x: number; z: number } | string, opts?: { fast?: boolean }): Promise<boolean>;
  /** The world's sub-maps (World Builder): label and centre. */
  areas(): Array<{ label: string; x: number; z: number; w: number; l: number }>;
  /** Film an event at a point: the camera stands back and up, the hero in the foreground. */
  watch(at: { x: number; z: number }, radius?: number): void;
  /** A journey still under way ends at once at its destination (the next beat of a story starts there). */
  finishTravel(): void;
  /** Put the avatar on open ground in sub-map n (0 = the first place the story names). */
  toArea(n: number): void;
  /** Out onto the roof of the building the avatar is in. */
  roof(): void;
  setKeys(on: boolean): void;
  /** Re-read the world's parts (after it changed). */
  refresh(): void;
  destroy(): void;
}

const HEIGHT = 5;          // studs, an R6 character
const RADIUS = 0.9;
const STEP = 2.2;          // what can be walked up without a jump
const WALK = 16;           // studs/s, Roblox's WalkSpeed
const RUN = 28;
const GRAVITY = 196.2;     // Roblox's workspace gravity
const JUMP = 50;
const CELL = 8;
const PASSABLE = /^(SlideL|SlideR|Door|FrontDoor|BackDoor|HallDoor|CarDoor|Entrance|Gate|DoorL|DoorR)/i;
const NAV = 2.5;           // studs per cell of the walking map
const LIFT = 22;           // studs/s an elevator rises

interface Solid { box: THREE.Box3; name: string; mesh: THREE.Mesh }

/** Spatial grid over the world's part boxes. */
class World {
  solids: Solid[] = [];
  big: number[] = [];
  cells = new Map<string, number[]>();
  ignore: (m: THREE.Mesh) => boolean = () => false;
  constructor(roots: THREE.Object3D[], skip: THREE.Object3D, ignore?: (m: THREE.Mesh) => boolean) { if (ignore) this.ignore = ignore; this.build(roots, skip); }
  build(roots: THREE.Object3D[], skip: THREE.Object3D) {
    this.solids = []; this.big = []; this.cells.clear();
    for (const root of roots) {
      root.updateMatrixWorld(true);
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.visible || o.name === '__grid' || this.ignore(m)) return;
        for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === skip) return;
        const mat = m.material as THREE.Material & { opacity?: number };
        if (mat && !Array.isArray(mat) && mat.transparent && (mat.opacity ?? 1) < 0.05) return;   // an invisible zone
        const box = new THREE.Box3().setFromObject(m);
        if (box.isEmpty()) return;
        this.add({ box, name: m.name || '', mesh: m });
      });
    }
  }
  add(s: Solid) {
    const i = this.solids.push(s) - 1;
    const x0 = Math.floor(s.box.min.x / CELL), x1 = Math.floor(s.box.max.x / CELL);
    const z0 = Math.floor(s.box.min.z / CELL), z1 = Math.floor(s.box.max.z / CELL);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > 256) { this.big.push(i); return; }
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const k = `${x},${z}`;
      const c = this.cells.get(k);
      if (c) c.push(i); else this.cells.set(k, [i]);
    }
  }
  near(x: number, z: number, r: number): Solid[] {
    const out = new Set<number>(this.big);
    for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) {
      for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) for (const i of this.cells.get(`${cx},${cz}`) || []) out.add(i);
    }
    return [...out].map((i) => this.solids[i]!);
  }
  /** The top the feet can stand on at (x, z), from a height (steps up to STEP). */
  floorAt(x: number, z: number, y: number, r = RADIUS * 0.6): number {
    let f = -Infinity;
    for (const s of this.near(x, z, r)) {
      const b = s.box;
      if (x + r < b.min.x || x - r > b.max.x || z + r < b.min.z || z - r > b.max.z) continue;
      if (b.max.y <= y + STEP && b.max.y > f) f = b.max.y;
    }
    return f;
  }
  /** Does a body standing at (x, y, z) overlap a wall? (A door is not a wall: it opens.) */
  blocked(x: number, z: number, y: number): boolean {
    for (const s of this.near(x, z, RADIUS)) {
      if (PASSABLE.test(s.name)) continue;
      const b = s.box;
      if (x + RADIUS <= b.min.x || x - RADIUS >= b.max.x || z + RADIUS <= b.min.z || z - RADIUS >= b.max.z) continue;
      if (b.max.y > y + STEP && b.min.y < y + HEIGHT - 0.3) return true;
    }
    return false;
  }
  /** Something just above the head (a ceiling)? */
  ceiling(x: number, z: number, top: number, rise: number): number | null {
    for (const s of this.near(x, z, RADIUS * 0.5)) {
      const b = s.box;
      if (x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z) continue;
      if (b.min.y >= top - 0.05 && b.min.y <= top + rise) return b.min.y;
    }
    return null;
  }
}

/** The blocky character: origin at the feet, facing +Z. */
export function buildFigure(): { group: THREE.Group; limbs: Record<'la' | 'ra' | 'll' | 'rl', THREE.Object3D> } {
  const g = new THREE.Group();
  g.name = '__avatar';
  const mat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 });
  const skin = mat(0xf2c38f), shirt = mat(0x1fa3a3), pants = mat(0x2b3550), shoe = mat(0x1c1c1c);
  const box = (w: number, h: number, d: number, m: THREE.Material) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.castShadow = true; return b; };
  const torso = box(2, 2, 1, shirt); torso.position.y = 3; g.add(torso);
  const head = box(1.25, 1.2, 1.25, skin); head.position.y = 4.62; g.add(head);
  const eye = (x: number) => { const e = box(0.16, 0.24, 0.05, shoe); e.position.set(x, 4.72, 0.64); g.add(e); };
  eye(-0.26); eye(0.26);
  const smile = box(0.5, 0.08, 0.05, shoe); smile.position.set(0, 4.38, 0.64); g.add(smile);
  const limb = (x: number, y: number, m: THREE.Material, foot?: THREE.Material) => {
    const pivot = new THREE.Object3D(); pivot.position.set(x, y, 0);
    const l = box(1, 2, 1, m); l.position.y = -1; pivot.add(l);
    if (foot) { const f = box(1.02, 0.35, 1.08, foot); f.position.set(0, -1.83, 0.04); pivot.add(f); }
    g.add(pivot); return pivot;
  };
  return { group: g, limbs: { la: limb(-1.5, 4, skin), ra: limb(1.5, 4, skin), ll: limb(-0.5, 2, pants, shoe), rl: limb(0.5, 2, pants, shoe) } };
}

const TYPING = (t: EventTarget | null) => { const el = t as HTMLElement | null; return !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable); };

export function spawnAvatar(stage: Stage, opts: { world?: THREE.Object3D | null; keys?: boolean } = {}): Avatar {
  const { scene, camera, controls } = stage;
  const fig = buildFigure();
  const group = fig.group;
  const roots = () => [opts.world || stage.content(), scene.getObjectByName('__baseplate')].filter(Boolean) as THREE.Object3D[];
  // ---- vehicles: a model with a DriverSeat (the kit builds every car, boat, plane and helicopter so)
  interface Vehicle { key: string; name: string; kind: 'car' | 'boat' | 'plane' | 'heli'; meshes: THREE.Mesh[]; orig: THREE.Matrix4[]; seat: THREE.Mesh;
    pos0: THREE.Vector3; yaw0: number; pos: THREE.Vector3; yaw: number; speed: number; lift: number; len: number }
  const vehicles: Vehicle[] = [];
  {
    const byKey = new Map<string, THREE.Mesh[]>();
    for (const r of roots()) r.traverse((o) => { const m = o as THREE.Mesh; const k = m.isMesh && m.userData.model; if (k) { const l = byKey.get(k); if (l) l.push(m); else byKey.set(k, [m]); } });
    for (const [key, meshes] of byKey) {
      const seat = meshes.find((m) => /^(DriverSeat|VehicleSeat)$/i.test(m.name));
      if (!seat) continue;
      const name = String(meshes[0].userData.modelName || '');
      const kind = /boat|ship|yacht|jet ?ski|warship|ferry|speedboat|canoe/i.test(name) ? 'boat' : /heli|chopper/i.test(name) ? 'heli' : /plane|jet|fighter|airliner|biplane|aircraft/i.test(name) ? 'plane' : 'car';
      const root = meshes.find((m) => m.name === 'Root') || seat;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3(); for (const m of meshes) { m.updateMatrixWorld(true); box.expandByObject(m); }
      const c = box.getCenter(new THREE.Vector3());
      const yaw0 = new THREE.Euler().setFromQuaternion(root.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y;
      const size = box.getSize(new THREE.Vector3());
      vehicles.push({ key, name, kind, meshes, orig: meshes.map((m) => m.matrixWorld.clone()), seat, pos0: new THREE.Vector3(c.x, box.min.y, c.z), yaw0,
        pos: new THREE.Vector3(c.x, box.min.y, c.z), yaw: yaw0, speed: 0, lift: 0, len: Math.max(size.x, size.z) });
    }
  }
  const vehicleKeys = new Set(vehicles.map((v) => v.key));
  const world = new World(roots(), group, (m) => vehicleKeys.has(m.userData.model));
  let driving: Vehicle | null = null;
  // ---- the walking map: a grid over the ground level (streets, sidewalks, squares, lobbies through
  // their doors), each cell walkable or not and its height; A* on it, then the corners that a
  // straight line can skip are dropped (string pulling). Built once per world, on the first walk.
  let nav: null | { x0: number; z0: number; nx: number; nz: number; cell: number; ok: Uint8Array; h: Float32Array } = null;
  const navGrid = () => {
    if (nav) return nav;
    const all = new THREE.Box3();
    for (const sd of world.solids) { const b = sd.box; if (sd.mesh.name !== '__baseplate' && (b.max.x - b.min.x) < 1500 && (b.max.z - b.min.z) < 1500) all.union(b); }
    if (all.isEmpty()) all.set(new THREE.Vector3(-100, 0, -100), new THREE.Vector3(100, 1, 100));
    let cell = NAV;
    const span = Math.max(all.max.x - all.min.x, all.max.z - all.min.z) + 40;
    if (span / cell > 600) cell = span / 600;   // big worlds: a coarser map, same speed
    const x0 = all.min.x - 20, z0 = all.min.z - 20;
    const nx = Math.ceil((all.max.x - all.min.x + 40) / cell), nz = Math.ceil((all.max.z - all.min.z + 40) / cell);
    const ok = new Uint8Array(nx * nz), h = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * cell, z = z0 + j * cell;
      const y = world.floorAt(x, z, 4, 0.4);
      if (y === -Infinity || y > 6.5) continue;
      if (world.blocked(x, z, y)) continue;
      ok[j * nx + i] = 1; h[j * nx + i] = y;
    }
    nav = { x0, z0, nx, nz, cell, ok, h };
    return nav;
  };
  const navPath = (fx: number, fz: number, tx: number, tz: number): Array<{ x: number; z: number }> | null => {
    const g = navGrid(); const { nx, nz, cell } = g;
    const idx = (x: number, z: number) => [Math.round((x - g.x0) / cell), Math.round((z - g.z0) / cell)] as const;
    const snap = (x: number, z: number): number => {
      const [ci, cj] = idx(x, z);
      for (let r = 0; r < 14; r++) for (let di = -r; di <= r; di++) for (const dj of r ? [-r, r] : [0]) for (const [i, j] of [[ci + di, cj + dj], [ci + dj, cj + di]] as const) {
        if (i >= 0 && j >= 0 && i < nx && j < nz && g.ok[j * nx + i]) return j * nx + i;
      }
      return -1;
    };
    const a = snap(fx, fz), b = snap(tx, tz);
    if (a < 0 || b < 0) return null;
    const bx = b % nx, bz = (b / nx) | 0;
    const cost = new Float32Array(nx * nz).fill(Infinity); const from = new Int32Array(nx * nz).fill(-1);
    const heap: number[] = []; const pri: number[] = [];
    const push = (k: number, p: number) => { heap.push(k); pri.push(p); let i = heap.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (pri[q]! <= pri[i]!) break; [heap[q], heap[i]] = [heap[i]!, heap[q]!]; [pri[q], pri[i]] = [pri[i]!, pri[q]!]; i = q; } };
    const pop = () => { const top = heap[0]!; const lk = heap.pop()!, lp = pri.pop()!; if (heap.length) { heap[0] = lk; pri[0] = lp; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && pri[l]! < pri[m]!) m = l; if (r < heap.length && pri[r]! < pri[m]!) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i]!, heap[m]!]; [pri[m], pri[i]] = [pri[i]!, pri[m]!]; i = m; } } return top; };
    cost[a] = 0; push(a, 0);
    let n = 0;
    while (heap.length && n++ < 600000) {
      const k = pop(); if (k === b) break;
      const i = k % nx, j = (k / nx) | 0;
      for (const [di, dj, w] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]] as const) {
        const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
        const nk = nj * nx + ni; if (!g.ok[nk]) continue;
        if (di && dj && (!g.ok[j * nx + ni] || !g.ok[nj * nx + i])) continue;   // no corner cutting past a wall
        if (Math.abs(g.h[nk]! - g.h[k]!) > STEP) continue;                     // a wall top, not a step
        const c = cost[k]! + w;
        if (c < cost[nk]!) { cost[nk] = c; from[nk] = k; const ddx = Math.abs(bx - ni), ddz = Math.abs(bz - nj); push(nk, c + Math.max(ddx, ddz) + 0.414 * Math.min(ddx, ddz)); }
      }
    }
    if (a !== b && from[b]! < 0) return null;
    const cells: number[] = []; for (let k = b; k >= 0; k = from[k]!) { cells.push(k); if (k === a) break; }
    cells.reverse();
    const pt = (k: number) => ({ x: g.x0 + (k % nx) * cell, z: g.z0 + ((k / nx) | 0) * cell });
    // string pulling: from each kept point, the farthest point a straight walk reaches
    const clear = (p: { x: number; z: number }, q: { x: number; z: number }) => {
      const d = Math.hypot(q.x - p.x, q.z - p.z); const steps = Math.ceil(d / (cell * 0.5));
      for (let t = 1; t < steps; t++) { const [i, j] = idx(p.x + (q.x - p.x) * t / steps, p.z + (q.z - p.z) * t / steps); if (i < 0 || j < 0 || i >= nx || j >= nz || !g.ok[j * nx + i]) return false; }
      return true;
    };
    const out: Array<{ x: number; z: number }> = [];
    let i = 0;
    while (i < cells.length - 1) {
      let j = cells.length - 1;
      while (j > i + 1 && !clear(pt(cells[i]!), pt(cells[j]!))) j = Math.max(i + 1, Math.floor((i + j) / 2) === j ? j - 1 : j - Math.max(1, Math.floor((j - i) / 4)));
      out.push(pt(cells[j]!)); i = j;
    }
    out.push({ x: tx, z: tz });
    return out;
  };
  // ---- roads: a 4-stud grid over the map's road parts (Road*, Link*, Bridge*, Ramp*, Runway*), and A* on it,
  // so a car follows the streets and the roads that join one city to the next instead of driving through walls
  const RC = 4;
  let roads: null | { x0: number; z0: number; nx: number; nz: number; on: Uint8Array } = null;
  const roadGrid = () => {
    if (roads) return roads;
    const boxes = world.solids.filter((sd) => /^(Road|Link|Bridge|Ramp|Runway|Taxi|Street|Lane|Highway|Crossing)/i.test(sd.name) && sd.box.max.y - sd.box.min.y < 4).map((sd) => sd.box);
    const all = new THREE.Box3(); for (const b of boxes) all.union(b);
    if (!boxes.length) { roads = { x0: 0, z0: 0, nx: 0, nz: 0, on: new Uint8Array(0) }; return roads; }
    const x0 = all.min.x, z0 = all.min.z, nx = Math.ceil((all.max.x - x0) / RC) + 1, nz = Math.ceil((all.max.z - z0) / RC) + 1;
    const on = new Uint8Array(nx * nz);
    for (const b of boxes) {
      for (let i = Math.ceil((b.min.x - x0) / RC); i <= Math.floor((b.max.x - x0) / RC); i++) for (let j = Math.ceil((b.min.z - z0) / RC); j <= Math.floor((b.max.z - z0) / RC); j++) if (i >= 0 && j >= 0 && i < nx && j < nz) on[j * nx + i] = 1;
    }
    roads = { x0, z0, nx, nz, on };
    return roads;
  };
  const roadPath = (fx: number, fz: number, tx: number, tz: number): Array<{ x: number; z: number }> | null => {
    const g = roadGrid();
    if (!g.nx) return null;
    const cell = (x: number, z: number) => [Math.round((x - g.x0) / RC), Math.round((z - g.z0) / RC)];
    const snap = (x: number, z: number): number => {   // the nearest road cell
      const [ci, cj] = cell(x, z);
      for (let r = 0; r < 60; r++) for (let di = -r; di <= r; di++) for (const dj of [-r, r]) for (const [i, j] of [[ci + di, cj + dj], [ci + dj, cj + di]]) {
        if (i! >= 0 && j! >= 0 && i! < g.nx && j! < g.nz && g.on[j! * g.nx + i!]) return j! * g.nx + i!;
      }
      return -1;
    };
    const a = snap(fx, fz), b = snap(tx, tz);
    if (a < 0 || b < 0) return null;
    const bx = b % g.nx, bz = Math.floor(b / g.nx);
    const cost = new Float32Array(g.nx * g.nz).fill(Infinity); const from = new Int32Array(g.nx * g.nz).fill(-1);
    const heap: Array<[number, number]> = [];
    const push = (k: number, p: number) => { heap.push([p, k]); let i = heap.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (heap[q]![0] <= heap[i]![0]) break; [heap[q], heap[i]] = [heap[i]!, heap[q]!]; i = q; } };
    const pop = () => { const top = heap[0]!; const last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l]![0] < heap[m]![0]) m = l; if (r < heap.length && heap[r]![0] < heap[m]![0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i]!, heap[m]!]; i = m; } } return top[1]; };
    cost[a] = 0; push(a, 0);
    let n = 0;
    while (heap.length && n++ < 400000) {
      const k = pop(); if (k === b) break;
      const i = k % g.nx, j = Math.floor(k / g.nx);
      for (const [di, dj, w] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]] as const) {
        const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= g.nx || nj >= g.nz) continue;
        const nk = nj * g.nx + ni; if (!g.on[nk]) continue;
        const c = cost[k]! + w;
        if (c < cost[nk]!) { cost[nk] = c; from[nk] = k; push(nk, c + Math.hypot(bx - ni, bz - nj)); }
      }
    }
    if (from[b] < 0 && a !== b) return null;
    const cells: number[] = []; for (let k = b; k >= 0; k = from[k]!) { cells.push(k); if (k === a) break; }
    cells.reverse();
    // keep the corners (and a point every 10 cells): smooth driving between them
    const pts: Array<{ x: number; z: number }> = [];
    for (let q = 0; q < cells.length; q++) {
      const k = cells[q]!, prev = cells[q - 1], next = cells[q + 1];
      const turn = prev != null && next != null && (k - prev !== next - k);
      if (q === cells.length - 1 || q % 10 === 0 || turn) pts.push({ x: g.x0 + (k % g.nx) * RC, z: g.z0 + Math.floor(k / g.nx) * RC });
    }
    return pts;
  };
  const vForward = (v: Vehicle) => new THREE.Vector3(-Math.sin(v.yaw), 0, -Math.cos(v.yaw));   // the kit builds vehicles facing -Z
  const placeVehicle = (v: Vehicle) => {
    const M = new THREE.Matrix4().makeTranslation(v.pos.x, v.pos.y, v.pos.z)
      .multiply(new THREE.Matrix4().makeRotationY(v.yaw - v.yaw0))
      .multiply(new THREE.Matrix4().makeTranslation(-v.pos0.x, -v.pos0.y, -v.pos0.z));
    v.meshes.forEach((m, i) => {
      const w = M.clone().multiply(v.orig[i]);
      const local = m.parent ? new THREE.Matrix4().copy(m.parent.matrixWorld).invert().multiply(w) : w;
      local.decompose(m.position, m.quaternion, m.scale);
    });
  };
  const seatPoint = (v: Vehicle) => { v.seat.updateMatrixWorld(true); return new THREE.Box3().setFromObject(v.seat).getCenter(new THREE.Vector3()); };
  scene.add(group);

  // ---- spawn: the SpawnLocation, else the middle of the world, on its ground
  const spawnAt = (): THREE.Vector3 => {
    const sp = world.solids.find((s) => /spawn/i.test(s.name));
    if (sp) return new THREE.Vector3((sp.box.min.x + sp.box.max.x) / 2, sp.box.max.y, (sp.box.min.z + sp.box.max.z) / 2);
    const all = new THREE.Box3();
    for (const s of world.solids) if (s.mesh.name !== '__baseplate') all.union(s.box);
    const c = all.isEmpty() ? new THREE.Vector3() : all.getCenter(new THREE.Vector3());
    // the open ground nearest the centre (not inside a building)
    for (let r = 0; r < 200; r += 6) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
        const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        const y = world.floorAt(x, z, 1);
        if (y > -Infinity && !world.blocked(x, z, y) && world.floorAt(x, z, 999) <= y + STEP) return new THREE.Vector3(x, y, z);
        if (r === 0) break;
      }
    }
    return new THREE.Vector3(c.x, Math.max(0, world.floorAt(c.x, c.z, 999)), c.z);
  };
  const pos = spawnAt();
  let vy = 0; let grounded = true; let yaw = 0; let phase = 0;
  let riding = false;
  group.position.copy(pos);

  // ---- input
  const keys = new Set<string>();
  let keysOn = opts.keys !== false;
  const down = (e: KeyboardEvent) => {
    if (!keysOn || TYPING(e.target)) return;
    const k = e.key.toLowerCase();
    if (k === 'e' && !e.repeat) { if (driving) avatar.getOut(); else void avatar.getIn(undefined, { near: 14 }); return; }
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'shift', 'r', 'f'].includes(k)) {
      keys.add(k); auto = null;
      if (k.startsWith('arrow') || k === ' ') e.preventDefault();
    }
  };
  const up = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  const blur = () => keys.clear();
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);

  // ---- automatic walking (the video director)
  let auto: null | { x: number; z: number; run: boolean; through: boolean; done: (ok: boolean) => void; best: number; since: number; detour?: { x: number; z: number; t: number }; route?: Array<{ x: number; z: number }> } = null;
  /** A free direction around an obstacle: the first angle off the goal with 7 clear studs. */
  const detourFrom = (gx: number, gz: number): { x: number; z: number } | null => {
    const p = group.position;
    const base = Math.atan2(gx - p.x, gz - p.z);
    for (const a of [0.55, -0.55, 1.1, -1.1, 1.65, -1.65, 2.3, -2.3, 3.1]) {
      const dx = Math.sin(base + a), dz = Math.cos(base + a);
      let ok = true;
      for (let k = 1; k <= 7 && ok; k++) ok = !world.blocked(p.x + dx * k, p.z + dz * k, p.y);
      if (ok) return { x: p.x + dx * 7, z: p.z + dz * 7 };
    }
    return null;
  };

  // ---- camera
  let mode: CameraMode | 'watch' = 'follow';
  let watching = { x: 0, z: 0, r: 60 };
  let zoomK = 1;
  const saved = { min: controls.minDistance, max: controls.maxDistance, rot: controls.autoRotate, pan: controls.enablePan };
  const head = () => new THREE.Vector3(group.position.x, group.position.y + 4.4, group.position.z);
  const forward = () => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  controls.minDistance = 4; controls.maxDistance = 220; controls.enablePan = false; controls.autoRotate = false;
  let lastHead = head();
  controls.target.copy(lastHead);
  camera.position.copy(lastHead).add(forward().multiplyScalar(-15)).add(new THREE.Vector3(0, 6, 0));
  camera.near = 0.1; camera.updateProjectionMatrix();

  // whatever stands between the camera and the avatar (a wall, a lift shaft, a floor above)
  // fades out while it is in the way, as in a game's camera
  const faded = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const ghost = new THREE.MeshStandardMaterial({ color: 0xdfe8f2, transparent: true, opacity: 0.14, depthWrite: false, roughness: 1 });
  let fadeClock = 0;
  const fadeOccluders = () => {
    const from = camera.position.clone();
    const to = head().add(new THREE.Vector3(0, -1.2, 0));
    const len = from.distanceTo(to);
    const ray = new THREE.Ray(from, to.clone().sub(from).normalize());
    const hit = new Set<THREE.Mesh>();
    const seen = new Set<Solid>();
    const tmp = new THREE.Vector3();
    for (let d = 0; d <= len; d += CELL / 2) {
      const q = from.clone().add(ray.direction.clone().multiplyScalar(d));
      for (const sd of world.near(q.x, q.z, 2)) {
        if (seen.has(sd) || sd.mesh.name === '__baseplate') continue;
        seen.add(sd);
        if (ray.intersectBox(sd.box, tmp) && from.distanceTo(tmp) < len - 0.8 && !sd.box.containsPoint(to)) hit.add(sd.mesh);
      }
    }
    for (const [m, mat] of faded) if (!hit.has(m)) { m.material = mat; faded.delete(m); }
    for (const m of hit) if (!faded.has(m)) { faded.set(m, m.material); m.material = ghost; }
  };
  const cameraStep = (dt: number) => {
    if ((fadeClock += dt) > 0.12) { fadeClock = 0; fadeOccluders(); }
    const h = head();
    if (mode === 'follow' && driving && auto === null && (driveTo || !keysOn)) {
      // a chase camera behind the vehicle being driven by the director
      const v = driving; const fw = vForward(v);
      const want = h.clone().add(fw.clone().multiplyScalar(-(v.len + 12) * zoomK)).add(new THREE.Vector3(0, (v.kind === 'car' ? 6 : 10) * zoomK, 0));
      camera.position.lerp(want, 1 - Math.exp(-dt * 2.5));
      controls.target.lerp(h.clone().add(fw.multiplyScalar(8)), 1 - Math.exp(-dt * 4));
    } else if (mode === 'follow') {
      camera.position.add(h.clone().sub(lastHead));   // keeps the angle the player chose
      controls.target.copy(h);
    } else {
      const k = 1 - Math.exp(-dt * 3);
      let want: THREE.Vector3; let look = h;
      if (mode === 'aerial') want = h.clone().add(forward().multiplyScalar(-26)).add(new THREE.Vector3(14, 62, 0));
      else if (mode === 'watch') {
        // from behind the hero, up high, looking at what happens (the event fills the frame)
        const away = new THREE.Vector3(h.x - watching.x, 0, h.z - watching.z); if (away.lengthSq() < 1) away.set(1, 0, 1); away.normalize();
        want = new THREE.Vector3(watching.x, 0, watching.z).add(away.multiplyScalar(watching.r * 3.4 + 40)).add(new THREE.Vector3(0, watching.r * 1.1 + 40, 0));   // outside the blast and the cloud
        look = new THREE.Vector3(watching.x, watching.r * 0.35, watching.z);
      }
      else if (mode === 'side') { want = h.clone().add(new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(driving ? driving.len + 10 : 14)).add(new THREE.Vector3(0, 2, 0)); }
      else if (mode === 'pov') { want = h.clone().add(forward().multiplyScalar(0.8)); look = h.clone().add(forward().multiplyScalar(25)).add(new THREE.Vector3(0, -2, 0)); }
      else if (mode === 'wide') { want = h.clone().add(forward().multiplyScalar(-70)).add(new THREE.Vector3(30, 45, 0)); }
      else if (mode === 'interior') { want = h.clone().add(forward().multiplyScalar(-9)).add(new THREE.Vector3(1.6, 2.6, 0)); look = h.clone().add(forward().multiplyScalar(8)).add(new THREE.Vector3(0, -1.2, 0)); }
      else want = camera.position.clone();
      if (mode !== 'pov' && mode !== 'watch') want = h.clone().add(want.clone().sub(h).multiplyScalar(zoomK));
      else if (mode === 'watch') want = look.clone().add(want.clone().sub(look).multiplyScalar(zoomK));
      if (mode !== 'orbit') camera.position.lerp(want, k);
      controls.target.lerp(look, k);
    }
    lastHead = h;
  };

  // ---- physics
  let driveTo: null | { x: number; z: number; fast: boolean; done: (ok: boolean) => void; best: number; since: number; route: Array<{ x: number; z: number }> } = null;
  const driveStep = (dt: number) => {
    const v = driving!;
    const max = v.kind === 'plane' ? 110 : v.kind === 'heli' ? 55 : v.kind === 'boat' ? 45 : 60;
    let throttle = 0; let steer = 0; let climb = 0;
    if (driveTo) {
      // the next waypoint of the route (the last one is the destination)
      while (driveTo.route.length > 1 && Math.hypot(driveTo.route[0]!.x - v.pos.x, driveTo.route[0]!.z - v.pos.z) < Math.max(6, v.len * 0.6)) { driveTo.route.shift(); driveTo.best = Infinity; driveTo.since = 0; }
      const wp = driveTo.route[0] || driveTo;
      const dx = wp.x - v.pos.x, dz = wp.z - v.pos.z; const d = Math.hypot(dx, dz);
      const left = driveTo.route.length <= 1 ? d : d + 50;
      if (left < Math.max(8, v.len)) { const r = driveTo; driveTo = null; v.speed *= 0.3; r.done(true); }
      else {
        const want = Math.atan2(-dx, -dz);
        let a = want - v.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
        steer = Math.max(-1, Math.min(1, a * 2));
        throttle = Math.abs(a) > 1.2 ? 0.35 : (driveTo.fast ? 1 : 0.75) * Math.min(1, left / 40 + 0.3) * (Math.abs(a) > 0.5 ? 0.6 : 1);
        if ((v.kind === 'plane' || v.kind === 'heli')) climb = v.lift < Math.min(60, d * 0.3) ? 1 : d < 60 ? -1 : 0;
        if (d < driveTo.best - 0.5) { driveTo.best = d; driveTo.since = 0; } else if ((driveTo.since += dt) > 6) { const r = driveTo; driveTo = null; r.done(false); }
      }
    } else {
      if (keys.has('w') || keys.has('arrowup')) throttle = 1;
      if (keys.has('s') || keys.has('arrowdown')) throttle = -0.5;
      if (keys.has('a') || keys.has('arrowleft')) steer = 1;
      if (keys.has('d') || keys.has('arrowright')) steer = -1;
      if (keys.has('r') || keys.has(' ')) climb = 1;
      if (keys.has('f')) climb = -1;
    }
    v.speed += (throttle * max - v.speed) * Math.min(1, dt * (throttle ? 0.9 : 1.6));
    const turn = v.kind === 'heli' ? 1.4 : 1.6 * Math.min(1, Math.abs(v.speed) / 12);
    v.yaw += steer * turn * dt * (v.speed < 0 ? -1 : 1);
    const fw = vForward(v);
    const nx = v.pos.x + fw.x * v.speed * dt, nz = v.pos.z + fw.z * v.speed * dt;
    const airborne = v.kind === 'heli' || (v.kind === 'plane' && (v.lift > 0.5 || Math.abs(v.speed) > 40));
    if (airborne) v.lift = Math.max(0, Math.min(180, v.lift + climb * 24 * dt));
    else v.lift = 0;
    const ground = v.kind === 'boat' ? v.pos0.y : Math.max(world.floorAt(nx, nz, v.pos.y + v.lift + 3, 1.5), v.kind === 'car' ? -Infinity : v.pos0.y);
    // a car stops at a wall; aircraft fly over what is below them
    const front = { x: nx + fw.x * v.len * 0.45, z: nz + fw.z * v.len * 0.45 };
    if (!airborne && v.kind !== 'boat' && world.blocked(front.x, front.z, (ground > -Infinity ? ground : v.pos.y))) v.speed = 0;
    else { v.pos.x = nx; v.pos.z = nz; }
    const base = ground > -Infinity ? ground : v.pos.y;
    v.pos.y += ((airborne ? Math.max(base, v.pos0.y) + v.lift : base) - v.pos.y) * Math.min(1, dt * 8);
    placeVehicle(v);
    const sp = seatPoint(v);
    group.position.set(sp.x, sp.y - 2.1, sp.z);
    yaw = v.yaw + Math.PI;
    group.rotation.y = yaw;
    fig.limbs.ll.rotation.x = fig.limbs.rl.rotation.x = -1.4;
    fig.limbs.la.rotation.x = fig.limbs.ra.rotation.x = -0.9;
    cameraStep(dt);
  };
  const tick = (dt: number) => {
    if (riding) { cameraStep(dt); return; }
    if (driving) { driveStep(dt); return; }
    let mx = 0, mz = 0; let run = keys.has('shift');
    if (auto) {
      // the route's next point (the walking map's path), the goal itself at the end
      while (auto.route && auto.route.length > 1 && Math.hypot(auto.route[0]!.x - group.position.x, auto.route[0]!.z - group.position.z) < 1.4) { auto.route.shift(); auto.best = Infinity; auto.since = 0; }
      const goal = auto.route && auto.route.length ? auto.route[0]! : auto;
      const last = !auto.route || auto.route.length <= 1;
      const dx = goal.x - group.position.x, dz = goal.z - group.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.8 && last) { const a = auto; auto = null; a.done(true); }
      else {
        run = auto.run;
        if (auto.detour) {
          const ex = auto.detour.x - group.position.x, ez = auto.detour.z - group.position.z;
          const e = Math.hypot(ex, ez);
          if (e < 0.8 || (auto.detour.t -= dt) <= 0) auto.detour = undefined;
          else { mx = ex / e; mz = ez / e; }
        }
        if (!auto.detour) { mx = dx / d; mz = dz / d; }
        if (d < auto.best - 0.3) { auto.best = d; auto.since = 0; }
        else if ((auto.since += dt) > 0.6 && !auto.detour && !auto.through) { const o = detourFrom(goal.x, goal.z); if (o) auto.detour = { ...o, t: 1.2 }; }
        if (auto && auto.since > 5) { const a = auto; auto = null; a.done(false); mx = mz = 0; }
      }
    } else {
      const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; if (f.lengthSq() < 1e-6) f.set(0, 0, -1); f.normalize();
      const r = new THREE.Vector3(-f.z, 0, f.x);
      const v = new THREE.Vector3();
      if (keys.has('w') || keys.has('arrowup')) v.add(f);
      if (keys.has('s') || keys.has('arrowdown')) v.sub(f);
      if (keys.has('d') || keys.has('arrowright')) v.add(r);
      if (keys.has('a') || keys.has('arrowleft')) v.sub(r);
      if (v.lengthSq() > 0) { v.normalize(); mx = v.x; mz = v.z; }
      if (keys.has(' ') && grounded) { vy = JUMP; grounded = false; }
    }
    const moving = mx !== 0 || mz !== 0;
    const speed = (run ? RUN : WALK) * dt;
    const p = group.position;
    const through = !!(auto && auto.through);
    if (moving) {
      const tryMove = (nx: number, nz: number) => {
        if (through || !world.blocked(nx, nz, p.y)) { p.x = nx; p.z = nz; return true; }
        return false;
      };
      if (!tryMove(p.x + mx * speed, p.z + mz * speed)) {
        // slide along the wall; the director walks round what is in the way
        if (!tryMove(p.x + mx * speed, p.z) && !tryMove(p.x, p.z + mz * speed) && auto && !auto.detour) {
          const o = detourFrom(auto.x, auto.z);
          if (o) auto.detour = { ...o, t: 1.2 };
        }
      }
      const target = Math.atan2(mx, mz);
      let d = target - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      yaw += d * Math.min(1, dt * 12);
    }
    // gravity, steps, ceilings
    const floor = world.floorAt(p.x, p.z, p.y);
    if (grounded && floor > p.y - STEP && floor <= p.y + STEP) { p.y = floor; vy = 0; }
    else {
      grounded = false;
      vy -= GRAVITY * dt;
      if (vy > 0) { const c = world.ceiling(p.x, p.z, p.y + HEIGHT, vy * dt); if (c != null) vy = 0; }
      p.y += vy * dt;
      if (p.y <= floor) { p.y = floor; vy = 0; grounded = true; }
      if (p.y < -200) { group.position.copy(spawnAt()); vy = 0; grounded = true; }
    }
    group.rotation.y = yaw;
    // walk cycle
    const swing = moving && grounded ? Math.sin((phase += dt * (run ? 13 : 9))) * (run ? 1.0 : 0.75) : 0;
    const ease = (o: THREE.Object3D, v: number) => { o.rotation.x += (v - o.rotation.x) * Math.min(1, dt * 14); };
    ease(fig.limbs.la, grounded ? swing : -2.6); ease(fig.limbs.ra, grounded ? -swing : -2.6);
    ease(fig.limbs.ll, -swing); ease(fig.limbs.rl, swing);
    cameraStep(dt);
  };
  const stopTick = stage.onFrame(tick);

  /** A door of a tall building (a skyscraper, a tower): something over 40 studs high stands next to it. */
  const isTall = (sd: Solid) => { const c = sd.box.getCenter(new THREE.Vector3()); return world.near(c.x, c.z, 16).some((o) => o.box.max.y > 40 && Math.abs(o.box.getCenter(new THREE.Vector3()).x - c.x) < 30 && Math.abs(o.box.getCenter(new THREE.Vector3()).z - c.z) < 30); };
  const nearest = (re: RegExp, filter: (s: Solid) => boolean = () => true): Solid | null => {
    let best: Solid | null = null; let bd = Infinity;
    const p = group.position;
    for (const s of world.solids) {
      if (!re.test(s.name) || !filter(s)) continue;
      const c = s.box.getCenter(new THREE.Vector3());
      const d = Math.hypot(c.x - p.x, c.z - p.z) + Math.abs(c.y - p.y) * 0.5;
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  };

  const avatar: Avatar = {
    group,
    position: () => group.position.clone(),
    teleport(x, z, y) { group.position.set(x, y ?? Math.max(world.floorAt(x, z, 999), 0), z); vy = 0; grounded = true; lastHead = head(); },
    walkTo(x, z, o = {}) {
      if (auto) auto.done(false);
      // on the ground: the walking map's route (streets, sidewalks, doorways), never through a wall
      const p = group.position;
      const route = !o.through && p.y < 6.5 && Math.hypot(x - p.x, z - p.z) > 3 ? navPath(p.x, p.z, x, z) : null;
      return new Promise((done) => { auto = { x, z, run: !!o.run, through: !!o.through, done, best: Infinity, since: 0, ...(route ? { route } : {}) }; });
    },
    zoom(k) {
      const nk = Math.max(0.3, Math.min(3, k));
      const h = head();
      if (mode === 'follow') camera.position.copy(h.clone().add(camera.position.clone().sub(h).multiplyScalar(nk / zoomK)));
      zoomK = nk;
    },
    async walkToward(name, o = {}) {
      const re = typeof name === 'string' ? new RegExp(name, 'i') : name;
      const s = nearest(re, o.tall ? isTall : undefined);
      if (!s) return false;
      const c = s.box.getCenter(new THREE.Vector3());
      const p = group.position;
      const d = Math.hypot(c.x - p.x, c.z - p.z) || 1;
      const stopAt = Math.max(1.5, Math.max(s.box.max.x - s.box.min.x, s.box.max.z - s.box.min.z) / 2 + 1.5);
      const x = c.x - ((c.x - p.x) / d) * stopAt, z = c.z - ((c.z - p.z) / d) * stopAt;
      const ok = await avatar.walkTo(x, z, o);
      // a film cannot wait for a walk that got stuck: cut to where it was going
      if (!ok && o.cut) { avatar.teleport(x, z, Math.max(world.floorAt(x, z, p.y + 1), 0)); return true; }
      return ok;
    },
    async enterBuilding(tall = false) {
      const door = nearest(/^(SlideL|SlideR|Door|FrontDoor|Entrance)/i, (s) => s.box.min.y < group.position.y + STEP + 1 && (!tall || isTall(s)));
      const core = nearest(/^(ElevatorCar|ColumnCore|Lobby|Slab)/i);
      if (!door) return core ? avatar.walkToward(/^(ElevatorCar|ColumnCore)/i, { through: true }) : false;
      const dc = door.box.getCenter(new THREE.Vector3());
      const inner = core ? core.box.getCenter(new THREE.Vector3()) : dc;
      const out = new THREE.Vector3(dc.x - inner.x, 0, dc.z - inner.z);
      if (out.lengthSq() < 1e-6) out.set(0, 0, 1);
      out.normalize();
      if (!(await avatar.walkTo(dc.x + out.x * 4, dc.z + out.z * 4))) avatar.teleport(dc.x + out.x * 4, dc.z + out.z * 4);
      const ix = dc.x - out.x * 3, iz = dc.z - out.z * 3;
      if (!(await avatar.walkTo(ix, iz)) || Math.hypot(group.position.x - ix, group.position.z - iz) > 2.5) avatar.teleport(ix, iz, Math.max(world.floorAt(ix, iz, group.position.y + 1), 0));
      return true;
    },
    async elevator(floor) {
      const car = nearest(/^ElevatorCar/i);
      const p = group.position;
      const cx = car ? car.box.getCenter(new THREE.Vector3()) : p.clone();
      // the floors are the building's slabs around the shaft
      const levels = [Math.max(0, world.floorAt(cx.x, cx.z, p.y))];
      for (const s of world.solids) {
        if (!/^Slab/i.test(s.name)) continue;
        if (cx.x < s.box.min.x - 30 || cx.x > s.box.max.x + 30 || cx.z < s.box.min.z - 30 || cx.z > s.box.max.z + 30) continue;
        const t = Math.round(s.box.max.y * 10) / 10;
        if (t > levels[0]! + 1 && !levels.some((l) => Math.abs(l - t) < 1)) levels.push(t);
      }
      levels.sort((a, b) => a - b);
      const to = levels[Math.max(0, Math.min(levels.length - 1, Math.round(floor) - 1))] ?? levels[0]!;
      if (car) {
        await avatar.walkTo(cx.x, cx.z, { through: true });
        if (Math.hypot(group.position.x - cx.x, group.position.z - cx.z) > 2) avatar.teleport(cx.x, cx.z, levels[0]);
      }
      // the car and whoever is in it rise together
      const carParts = car ? world.solids.filter((s) => /^(ElevatorCar|Car[A-Z])/.test(s.name) && Math.abs(s.box.getCenter(new THREE.Vector3()).x - cx.x) < 8 && Math.abs(s.box.getCenter(new THREE.Vector3()).z - cx.z) < 8) : [];
      const from = group.position.y;
      const secs = Math.max(1.2, Math.abs(to - from) / LIFT);
      riding = true;
      await new Promise<void>((resolve) => {
        let t = 0;
        const off = stage.onFrame((dt) => {
          t = Math.min(secs, t + dt);
          const k = t / secs; const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          const y = from + (to - from) * e;
          const dy = y - group.position.y;
          group.position.y = y;
          for (const s of carParts) { s.mesh.position.y += dy; s.box.min.y += dy; s.box.max.y += dy; }
          for (const o of Object.values(fig.limbs)) o.rotation.x *= 0.9;
          if (t >= secs) { off(); resolve(); }
        });
      });
      riding = false; vy = 0; grounded = true;
      // out onto the landing: toward that floor's lift door, only where there is floor to stand on
      // (the stairwell next to the shaft is a hole down to the lobby)
      const y0 = group.position.y;
      const hall = nearest(/^HallDoor/i, (s) => Math.abs(s.box.min.y - y0) < 3);
      const first = hall ? Math.atan2(hall.box.getCenter(new THREE.Vector3()).x - group.position.x, hall.box.getCenter(new THREE.Vector3()).z - group.position.z) : yaw;
      for (const a of [0, 0.5, -0.5, 1.2, -1.2, Math.PI / 2, -Math.PI / 2, Math.PI]) {
        const dx = Math.sin(first + a), dz = Math.cos(first + a);
        let ok = true;
        for (let k = 1; k <= 6 && ok; k++) ok = Math.abs(world.floorAt(group.position.x + dx * k, group.position.z + dz * k, y0 + 0.5) - y0) < 0.8;
        if (ok) { yaw = first + a; await avatar.walkTo(group.position.x + dx * 6, group.position.z + dz * 6, { through: true }); break; }
      }
      return true;
    },
    async getIn(kind, o = {}) {
      if (driving) return true;
      const p = group.position;
      const pool = vehicles.filter((v) => !kind || v.kind === kind || new RegExp(kind, 'i').test(v.name));
      let v: Vehicle | null = null; let bd = Infinity;
      for (const x of pool) { const d = x.pos.distanceTo(p); if (d < bd) { bd = d; v = x; } }
      if (!v || (o.near && bd > Math.max(o.near, v.len * 0.7))) return false;
      const sp = seatPoint(v);
      const side = new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw)).multiplyScalar(Math.max(3, v.len * 0.18));
      if (bd > Math.max(10, v.len)) {   // walk up to the driver's door first (cut when it is far or blocked)
        const ok = bd < 120 ? await avatar.walkTo(sp.x + side.x, sp.z + side.z) : false;
        if (!ok) avatar.teleport(sp.x + side.x, sp.z + side.z);
      }
      driving = v; auto = null;
      return true;
    },
    getOut() {
      const v = driving; if (!v) return;
      driving = null; driveTo = null;
      const sp = seatPoint(v);
      const side = new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw)).multiplyScalar(Math.max(3, v.len * 0.25));
      const x = sp.x + side.x, z = sp.z + side.z;
      group.position.set(x, Math.max(world.floorAt(x, z, v.pos.y + 2), v.kind === 'boat' ? v.pos.y + 1 : -Infinity), z);
      if (!Number.isFinite(group.position.y)) group.position.y = v.pos.y;
      vy = 0; grounded = true;
      for (const l of Object.values(fig.limbs)) l.rotation.x = 0;
    },
    async drive(to, o = {}) {
      if (!driving && !(await avatar.getIn())) return false;
      let x: number, z: number;
      if (typeof to === 'string' && /^#\d+$/.test(to)) { const a = avatar.areas()[Number(to.slice(1))]; to = a ? { x: a.x, z: a.z } : to; }
      if (typeof to === 'string') {
        const a = avatar.areas().find((r) => r.label.toLowerCase().includes(to.toLowerCase()) || to.toLowerCase().includes(r.label.toLowerCase()));
        // not a sub-map by that name: the farthest sub-map (a journey), else straight on down the road
        const far = a || avatar.areas().slice().sort((p, q) => Math.hypot(q.x - group.position.x, q.z - group.position.z) - Math.hypot(p.x - group.position.x, p.z - group.position.z))[0];
        if (far) { x = far.x; z = far.z; } else { const fw = vForward(driving!); x = driving!.pos.x + fw.x * 160; z = driving!.pos.z + fw.z * 160; }
      } else ({ x, z } = to);
      if (driveTo) driveTo.done(false);
      const v = driving!;
      const route = v.kind === 'car' ? (roadPath(v.pos.x, v.pos.z, x, z) || [{ x, z }]) : [{ x, z }];
      return new Promise((done) => { driveTo = { x, z, fast: !!o.fast, done, best: Infinity, since: 0, route }; });
    },
    areas() {
      for (const r of roots()) { const a = r.userData && r.userData.areas; if (Array.isArray(a) && a.length) return a; }
      return [];
    },
    watch(at, radius = 60) { watching = { x: at.x, z: at.z, r: radius }; mode = 'watch'; controls.autoRotate = false; },
    finishTravel() {
      if (!driving || !driveTo) return;
      const v = driving; const r = driveTo; driveTo = null;
      const last = r.route[r.route.length - 2] || r.route[0] || r;
      const dx = r.x - last.x, dz = r.z - last.z;
      v.yaw = Math.abs(dx) + Math.abs(dz) > 0.1 ? Math.atan2(-dx, -dz) : v.yaw;
      v.pos.x = last.x; v.pos.z = last.z; v.speed = 0;
      const g = world.floorAt(v.pos.x, v.pos.z, 999, 1.5); if (g > -Infinity && v.kind !== 'boat') v.pos.y = g;
      placeVehicle(v);
      r.done(true);
    },
    toArea(n) {
      const a = avatar.areas()[n];
      if (!a) return;
      for (let r = 0; r < 160; r += 5) for (let k = 0; k < 12; k++) {
        const x = a.x + Math.cos(k * 0.52) * r, z = a.z + Math.sin(k * 0.52) * r;
        const y = world.floorAt(x, z, 2);
        if (y > -Infinity && !world.blocked(x, z, y) && world.floorAt(x, z, 999) <= y + STEP) { avatar.teleport(x, z, y); return; }
      }
      avatar.teleport(a.x, a.z);
    },
    roof() {
      const p = group.position;
      let top: Solid | null = null;
      for (const sd of world.near(p.x, p.z, 16)) {
        const b = sd.box;
        if (p.x < b.min.x - 16 || p.x > b.max.x + 16 || p.z < b.min.z - 16 || p.z > b.max.z + 16 || b.max.y < p.y) continue;
        if (b.max.x - b.min.x < 6 || b.max.z - b.min.z < 6) continue;   // a slab or a roof, not an antenna
        if (!top || b.max.y > top.box.max.y) top = sd;
      }
      if (top) { const c = top.box.getCenter(new THREE.Vector3()); avatar.teleport(c.x, c.z, top.box.max.y); }
    },
    camera(m) {
      group.visible = m !== 'pov';
      mode = m;
      controls.autoRotate = m === 'orbit';
      if (m === 'orbit') { controls.autoRotateSpeed = 1.4; controls.target.copy(head()); }
    },
    setKeys(on) { keysOn = on; if (!on) keys.clear(); },
    refresh() { world.build(roots(), group); },
    // (vehicles keep where they were driven to until the world is rebuilt)
    destroy() {
      stopTick();
      driving = null; if (driveTo) { const r = driveTo; driveTo = null; r.done(false); }
      for (const v of vehicles) { v.pos.copy(v.pos0); v.yaw = v.yaw0; placeVehicle(v); }   // the world as it was before Play
      if (auto) { const a = auto; auto = null; a.done(false); }
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      for (const [m, mat] of faded) m.material = mat;
      faded.clear(); ghost.dispose();
      scene.remove(group);
      group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
      Object.assign(controls, { minDistance: saved.min, maxDistance: saved.max, autoRotate: saved.rot, enablePan: saved.pan });
    },
  };
  return avatar;
}
