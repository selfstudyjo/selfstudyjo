// src/utils/robloxScene.ts
//
// Draws a Creator Kit design (see robloxKit.service.ts) with three.js, the way
// Roblox Studio would: studs as units, Y up, Orientation in degrees applied in
// Y-X-Z order (Roblox's CFrame.fromOrientation order), Cylinders along X, and a
// WedgePart whose slope runs from the back (+Z, full height) to the front (-Z).
// A part may carry a SpecialMesh (`mesh`): Sphere draws the ellipsoid filling the part's box
// (a Ball part is always a perfect sphere in Roblox, so the kit writes stretched balls this
// way), Head the rounded R6 head, Wedge and Brick their shapes. `mesh.scale` multiplies the size.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { registerStage } from '@/utils/sceneStage';
import type { KitDesign, KitPart } from '@/services/robloxKit.service';

const DEG = Math.PI / 180;

let wedgeGeo: THREE.BufferGeometry | null = null;
function wedgeGeometry(): THREE.BufferGeometry {
  if (wedgeGeo) return wedgeGeo;
  // unit wedge: x [-.5,.5], y [-.5,.5], z [-.5,.5]; top edge only at z=+.5
  const v = [
    -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, -0.5, 0.5, -0.5, -0.5, 0.5, // bottom 0-3
    -0.5, 0.5, 0.5, 0.5, 0.5, 0.5, // top back edge 4-5
  ];
  const idx = [
    0, 2, 1, 0, 3, 2, // bottom
    3, 5, 2, 3, 4, 5, // back
    0, 1, 5, 0, 5, 4, // slope
    0, 4, 3, // left
    1, 2, 5, // right
  ];
  const g = new THREE.BufferGeometry();
  const pos: number[] = [];
  for (const i of idx) pos.push(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  wedgeGeo = g;
  return g;
}

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const ballGeo = new THREE.SphereGeometry(0.5, 32, 20);
const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 32).rotateZ(Math.PI / 2); // along X like Roblox
const trussGeo = new THREE.BoxGeometry(1, 1, 1);
// the classic Head mesh: a cylinder along Y with generously rounded top and bottom edges
const headGeo = (() => {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, -0.5)];
  const r = 0.2;
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2); pts.push(new THREE.Vector2(0.5 - r + Math.cos(a) * r, -0.5 + r + Math.sin(a) * r)); }
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); pts.push(new THREE.Vector2(0.5 - r + Math.cos(a) * r, 0.5 - r + Math.sin(a) * r)); }
  pts.push(new THREE.Vector2(0, 0.5));
  return new THREE.LatheGeometry(pts, 28);
})();

export interface KitMesh { type: string; scale?: number[] }
export function meshOf(part: { mesh?: unknown; shape?: string; size?: { x: number; y: number; z: number } }): KitMesh | null {
  const m = part.mesh as KitMesh | null | undefined;
  if (m && typeof m === 'object' && typeof m.type === 'string') return m;
  return null;
}

export function geometryFor(part: Pick<KitPart, 'shape' | 'partType'> & { mesh?: unknown }): THREE.BufferGeometry {
  const m = meshOf(part);
  if (m) {
    if (m.type === 'Sphere') return ballGeo;
    if (m.type === 'Head') return headGeo;
    if (m.type === 'Wedge') return wedgeGeometry();
    if (m.type === 'Brick') return boxGeo;
  }
  if (part.shape === 'Wedge' || part.partType === 'WedgePart') return wedgeGeometry();
  if (part.shape === 'Ball') return ballGeo;
  if (part.shape === 'Cylinder') return cylGeo;
  if (part.partType === 'TrussPart') return trussGeo;
  return boxGeo;
}

const MAT_LOOK: Record<string, { rough: number; metal: number }> = {
  // modest metalness: the environment map is soft and loads late, and full metal would read black until it does
  Metal: { rough: 0.38, metal: 0.45 }, DiamondPlate: { rough: 0.45, metal: 0.4 }, CorrodedMetal: { rough: 0.8, metal: 0.3 },
  Foil: { rough: 0.25, metal: 0.55 }, Glass: { rough: 0.05, metal: 0 }, Ice: { rough: 0.15, metal: 0 },
  Marble: { rough: 0.3, metal: 0 }, SmoothPlastic: { rough: 0.45, metal: 0 }, Plastic: { rough: 0.6, metal: 0 },
};

export function materialFor(part: Pick<KitPart, 'color' | 'material' | 'transparency' | 'reflectance'>): THREE.Material {
  const look = MAT_LOOK[part.material] || { rough: 0.85, metal: 0 };
  const color = new THREE.Color(part.color || '#a3a2a5');
  const transparency = Math.max(0, Math.min(1, Number(part.transparency) || 0));
  const neon = part.material === 'Neon' || part.material === 'ForceField';
  const m = new THREE.MeshStandardMaterial({
    color, roughness: look.rough, metalness: Math.min(1, look.metal + (Number(part.reflectance) || 0) * 0.5),
    emissive: neon ? color : new THREE.Color(0x000000), emissiveIntensity: neon ? 0.9 : 0,
    transparent: transparency > 0 || part.material === 'Glass' || part.material === 'ForceField',
    opacity: part.material === 'ForceField' ? Math.min(0.5, 1 - transparency) : 1 - transparency,
  });
  if (part.material === 'Glass' && transparency === 0) m.opacity = 0.75;
  return m;
}

export function partMesh(part: KitPart): THREE.Mesh {
  const mat = materialFor(part);
  // the wedge is hand-built; draw both sides so winding can never hide a face
  if (part.shape === 'Wedge' || part.partType === 'WedgePart') mat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geometryFor(part), mat);
  applyTransform(mesh, part);
  const sc = meshOf(part)?.scale;
  if (Array.isArray(sc) && sc.length === 3) mesh.scale.multiply(new THREE.Vector3(Number(sc[0]) || 1, Number(sc[1]) || 1, Number(sc[2]) || 1));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.visible = (Number(part.transparency) || 0) < 1;
  return mesh;
}

export function applyTransform(obj: THREE.Object3D, part: Pick<KitPart, 'size' | 'position' | 'rotation'>): void {
  obj.position.set(part.position.x, part.position.y, part.position.z);
  obj.rotation.set((part.rotation?.x || 0) * DEG, (part.rotation?.y || 0) * DEG, (part.rotation?.z || 0) * DEG, 'YXZ');
  obj.scale.set(Math.max(0.05, part.size.x), Math.max(0.05, part.size.y), Math.max(0.05, part.size.z));
}

export function readTransform(obj: THREE.Object3D, part: KitPart): void {
  const r = (v: number) => Math.round(v * 1000) / 1000;
  part.position = { x: r(obj.position.x), y: r(obj.position.y), z: r(obj.position.z) };
  const e = new THREE.Euler().setFromQuaternion(obj.quaternion, 'YXZ');
  part.rotation = { x: r(e.x / DEG), y: r(e.y / DEG), z: r(e.z / DEG) };
  const sc = meshOf(part)?.scale;   // the drawn size includes the SpecialMesh scale; the part's own size does not
  const k = Array.isArray(sc) && sc.length === 3 ? sc.map((v) => Number(v) || 1) : [1, 1, 1];
  part.size = { x: r(Math.abs(obj.scale.x) / k[0]), y: r(Math.abs(obj.scale.y) / k[1]), z: r(Math.abs(obj.scale.z) / k[2]) };
}

/** Every part of a design, children and nested models included (minus models `skip` says so). */
export function allParts(design: KitDesign, skip?: (m: KitDesign) => boolean): KitPart[] {
  const out: KitPart[] = [];
  const walk = (ps: KitPart[]) => { for (const p of ps) { out.push(p); if (p.children?.length) walk(p.children); } };
  walk(design.parts || []);
  for (const m of design.models || []) if (!skip?.(m)) out.push(...allParts(m, skip));
  return out;
}

let modelSeq = 0;
export function designGroup(design: KitDesign, skip?: (m: KitDesign) => boolean): THREE.Group {
  const g = new THREE.Group();
  g.name = design.name || 'Model';
  // every mesh knows the model it belongs to (a car's parts move together when it is driven)
  const add = (d: KitDesign, key: string, name: string) => {
    const walk = (ps: KitPart[]) => { for (const p of ps) { const mesh = partMesh(p); mesh.name = p.name; if (key) { mesh.userData.model = key; mesh.userData.modelName = name; } g.add(mesh); if (p.children?.length) walk(p.children); } };
    walk(d.parts || []);
    for (const m of d.models || []) if (!skip?.(m)) add(m, 'm' + (++modelSeq), m.name || '');
  };
  add(design, '', '');
  if (Array.isArray(design.meta?.areas)) g.userData.areas = design.meta.areas;   // a World Builder world's sub-maps
  return g;
}

function dispose(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(m)) m.forEach((x) => x.dispose()); else m?.dispose();
    const geo = (o as THREE.Mesh).geometry;
    if (geo && geo !== boxGeo && geo !== ballGeo && geo !== cylGeo && geo !== trussGeo && geo !== wedgeGeo && geo !== headGeo) geo.dispose();
  });
}

export interface Stage {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; controls: OrbitControls;
  setObject(obj: THREE.Object3D | null, frame?: boolean): void;
  frame(obj?: THREE.Object3D): void;
  setAutoRotate(on: boolean): void;
  hasContent(): boolean;
  /** The object shown (a world, a model), or null. */
  content(): THREE.Object3D | null;
  /** Run fn(dt) every frame (an avatar, a director shot) until the returned function is called. */
  onFrame(fn: (dt: number) => void): () => void;
  snapshot(): string;
  destroy(): void;
}

export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

/** A lit, shadowed preview stage with a Roblox-style baseplate. */
export function createStage(host: HTMLElement, opts: { baseplate?: number; sky?: boolean; autoRotate?: boolean } = {}): Stage {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9ecbff);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color(0x5ca8ff) }, bottom: { value: new THREE.Color(0xe8f3ff) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ gl_FragColor = vec4(mix(bottom, top, clamp(vP.y*1.6+0.2,0.0,1.0)),1.0); }',
  }));
  if (opts.sky !== false) scene.add(sky);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 9000);
  camera.position.set(18, 14, 22);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  host.appendChild(renderer.domElement);

  // reflections for the kit's polished metals and glass (the 2050 finish); loaded lazily so
  // a failed chunk only costs the reflections, never the preview
  import('three/examples/jsm/environments/RoomEnvironment.js').then(({ RoomEnvironment }) => {
    try {
      const pm = new THREE.PMREMGenerator(renderer);
      scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.45;
      pm.dispose();
    } catch { /* reflections are a nicety */ }
  }).catch(() => undefined);
  scene.add(new THREE.HemisphereLight(0xdbeaff, 0x4a4030, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(60, 120, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera as THREE.OrthographicCamera;
  sc.left = sc.bottom = -120; sc.right = sc.top = 120; sc.far = 600;
  scene.add(sun);

  const size = opts.baseplate ?? 512;
  if (size > 0) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(size, 1, size), new THREE.MeshStandardMaterial({ color: 0x6b6f75, roughness: 0.95 }));
    plate.position.y = -0.5;
    plate.receiveShadow = true;
    plate.name = '__baseplate';
    scene.add(plate);
    const grid = new THREE.GridHelper(size, size / 4, 0x8a8f96, 0x7b8087);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.35;
    grid.position.y = 0.01;
    grid.name = '__grid';
    scene.add(grid);
  }

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.autoRotate = !!opts.autoRotate;
  controls.autoRotateSpeed = 1.2;

  let current: THREE.Object3D | null = null;
  let raf = 0;
  let visible = true;
  const resize = () => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  const io = new IntersectionObserver((e) => { visible = e[0]?.isIntersecting ?? true; });
  io.observe(host);
  resize();
  const clock = new THREE.Clock();
  const ticks = new Set<(dt: number) => void>();
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const dt = clock.getDelta();
    if (!visible || document.hidden) return;
    for (const t of ticks) { try { t(Math.min(0.1, dt)); } catch (e) { console.warn('[stage] frame', e); } }
    (current?.userData?.mixer as THREE.AnimationMixer | undefined)?.update(Math.min(0.1, dt));   // a rigged Blender model's clip
    controls.update();
    renderer.render(scene, camera);
  };
  loop();

  const stage: Stage = {
    scene, camera, renderer, controls,
    setObject(obj, frame = true) {
      if (current) { scene.remove(current); dispose(current); }
      current = obj;
      if (obj) { scene.add(obj); if (frame) stage.frame(obj); }
    },
    frame(obj) {
      const target = obj || current;
      if (!target) return;
      const box = new THREE.Box3().setFromObject(target);
      if (box.isEmpty()) return;
      const c = box.getCenter(new THREE.Vector3());
      const r = Math.max(2, box.getSize(new THREE.Vector3()).length() / 2);
      const dist = r / Math.sin((camera.fov * DEG) / 2) * 0.95;
      const dir = new THREE.Vector3(0.75, 0.55, 0.9).normalize();
      camera.position.copy(c.clone().add(dir.multiplyScalar(dist)));
      camera.near = Math.max(0.05, dist / 500);
      camera.far = Math.max(2000, dist * 20);
      camera.updateProjectionMatrix();
      controls.target.copy(c);
      controls.update();
    },
    setAutoRotate(on) { controls.autoRotate = on; },
    hasContent() { return !!current; },
    content() { return current; },
    onFrame(fn) { ticks.add(fn); return () => { ticks.delete(fn); }; },
    snapshot() { renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); },
    destroy() {
      cancelAnimationFrame(raf);
      ticks.clear();
      ro.disconnect(); io.disconnect();
      if (current) dispose(current);
      scene.environment?.dispose();
      controls.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
  registerStage(stage, (speed: number) => { controls.autoRotateSpeed = speed; }, () => import('./robloxAvatar').then((m) => m.spawnAvatar(stage)),
    () => import('./robloxEvents').then((m) => m.worldEvents(stage)));
  return stage;
}

/** Count triangles of an object (for the UGC triangle budget). */
export function triangleCount(obj: THREE.Object3D): number {
  let n = 0;
  obj.traverse((o) => {
    const g = (o as THREE.Mesh).geometry;
    if (!g) return;
    n += g.index ? g.index.count / 3 : (g.attributes.position?.count || 0) / 3;
  });
  return Math.round(n);
}
