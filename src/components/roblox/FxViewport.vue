<template>
  <div class="rk-viewport fx-viewport" :class="{ 'is-empty': !preview }">
    <div ref="host" class="rk-viewport__host" />
    <div v-if="!webgl" class="rk-viewport__fallback">{{ $t('3D preview needs WebGL, which this browser has turned off.') }}</div>
    <div v-else-if="!preview" class="rk-viewport__empty"><span class="rk-viewport__emptyIcon">🌪️</span><span>{{ $t('Pick an effect to watch it move') }}</span></div>
    <div v-if="preview && webgl" class="rk-viewport__tools">
      <button type="button" class="rk-iconbtn" :title="playing ? $t('Pause') : $t('Play')" @click="playing = !playing">{{ playing ? '⏸' : '▶' }}</button>
      <button type="button" class="rk-iconbtn" :title="$t('Fit to view')" @click="frame">⤢</button>
      <button type="button" class="rk-iconbtn" :class="{ 'is-on': spin }" :title="$t('Turntable')" @click="spin = !spin">⟳</button>
    </div>
    <div v-if="busy" class="rk-viewport__busy"><span class="rk-spinner" />{{ $t('Building…') }}</div>
  </div>
</template>

<script setup lang="ts">
// The live preview of a Parts & Animations effect: the same motion as the locked Roblox
// runtime (utils/robloxFx.ts mirrors luafx/core.lua), with its particles, flashes and bursts.
import { ref, watch, onMounted, onBeforeUnmount, shallowRef } from 'vue';
import * as THREE from 'three';
import { createStage, partMesh, hasWebGL, type Stage } from '@/utils/robloxScene';
import { collect, partCF, rootMotion, look, readConfig, strike, burst, wavePose, oceanHeight, FxEmitterView, FxVortexView, type FxState } from '@/utils/robloxFx';
import type { FxPreview } from '@/services/robloxFx.service';
import type { KitPart } from '@/services/robloxKit.service';

const props = defineProps<{ preview: FxPreview | null; values?: Record<string, any>; busy?: boolean }>();
const host = ref<HTMLElement | null>(null);
const stage = shallowRef<Stage | null>(null);
const webgl = hasWebGL();
const playing = ref(true);
const spin = ref(false);
let group: THREE.Group | null = null;
let st: FxState | null = null;
let meshes: THREE.Mesh[] = [];
let emitters: Array<{ view: FxEmitterView; index: number; warm?: boolean }> = [];
// a tornado's spiral emitter (the particles that ARE the funnel), anchored on its VortexBase part
let vortex: { view: FxVortexView; index: number; warm: boolean } | null = null;
let transient: Array<{ obj: THREE.Object3D; until: number }> = [];
let flash: THREE.PointLight | null = null;
let raf = 0, last = 0, simT = 0, lastStrike = -1;

function cfg() { return readConfig({ ...(props.preview?.config || {}), ...(props.values || {}) }); }

function clear() {
  emitters.forEach((e) => e.view.dispose());
  vortex?.view.dispose();
  vortex = null;
  emitters = []; meshes = []; transient = [];
  stage.value?.setObject(null);
  if (ocean) { ocean.geometry.dispose(); (ocean.material as THREE.Material).dispose(); }
  ocean = null; oceanBase = null;
  group = null; st = null;
}

function build() {
  clear();
  const pre = props.preview;
  if (!pre || !stage.value) return;
  const c = cfg();
  group = new THREE.Group();
  st = collect(pre);
  for (const e of st.parts) {
    const m = partMesh({ ...(e.part as unknown as KitPart), partType: e.part.partType || 'Part' } as KitPart);
    const mat = m.material as THREE.MeshStandardMaterial;
    mat.transparent = true;
    meshes.push(m);
    group.add(m);
  }
  (pre.spec.emitters || []).forEach((em) => {
    const index = st!.parts.findIndex((p) => p.part.name === em.part);
    if (index < 0) return;
    const view = new FxEmitterView(em, c);
    group!.add(view.obj);
    emitters.push({ view, index });
  });
  if (pre.spec.vortex) {
    const index = st.parts.findIndex((p) => p.part.name === 'VortexBase');
    if (index >= 0) {
      const view = new FxVortexView(pre.spec, c);
      group.add(view.obj);
      vortex = { view, index, warm: false };
    }
  }
  // the route a moving effect follows, drawn faintly so a small car's loop reads at a glance
  if (['path', 'walker', 'drift', 'storm', 'tornado'].includes(pre.spec.behaviour) && c.Radius > 0) {
    const pts: THREE.Vector3[] = [];
    const v = (Number(pre.spec.speed) || 12) * Math.max(c.Speed, 0.05);
    const period = pre.spec.behaviour === 'tornado' ? (2 * Math.PI) / Math.max(0.05 * (Number(pre.spec.speed) || 1) * c.Speed, 0.01) : (2 * Math.PI * Math.max(c.Radius, 2)) / v;
    for (let i = 0; i <= 120; i++) {
      const p = new THREE.Vector3().setFromMatrixPosition(rootMotion(c, pre.spec, 1000 + (period * i) / 120));
      pts.push(new THREE.Vector3(p.x, c.Height > 3 ? p.y : 0.15, p.z));
    }
    const route = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 3, gapSize: 2, transparent: true, opacity: 0.55 }));
    route.computeLineDistances();
    group.add(route);
  }
  // V4: tsunamis and shore waves are drawn on the MESH OCEAN (as in Roblox): one subdivided, see-through plane
  if (pre.spec.wave || pre.spec.shore) {
    const geo = new THREE.PlaneGeometry(360, 360, 110, 110);
    geo.rotateX(-Math.PI / 2);
    const n = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    ocean = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.62, roughness: 0.25, metalness: 0.05, side: THREE.DoubleSide }));
    oceanBase = Float32Array.from(geo.attributes.position.array as Float32Array);
    group.add(ocean);
  }
  flash = new THREE.PointLight(0xdde8ff, 0, 400);
  group.add(flash);
  stage.value.setObject(group);
  simT = 1000 + (c.Phase || 0);
  step(0);
  frame();
}

function frame() {
  if (!stage.value || !group || !props.preview) return;
  // frame the parts (particles fly far) over the whole route, so a car or a plane stays in view
  const box = new THREE.Box3();
  meshes.forEach((m) => { if (m.visible) box.expandByObject(m); });
  if (box.isEmpty()) return;
  const c = cfg();
  const spec = props.preview.spec;
  const b = spec.behaviour;
  const v = (Number(spec.speed) || 12) * Math.max(c.Speed, 0.05);
  const period = ['path', 'walker', 'drift', 'storm'].includes(b) ? Math.min(600, (2 * Math.PI * Math.max(c.Radius, 2)) / v)
    : b === 'tornado' ? Math.min(600, (2 * Math.PI) / Math.max(0.05 * (Number(spec.speed) || 1) * c.Speed, 0.01)) : 0;
  if (period > 0) {
    const p0 = new THREE.Vector3().setFromMatrixPosition(rootMotion(c, spec, simT));
    const base = box.clone();
    for (let i = 1; i <= 24; i++) {
      const d = new THREE.Vector3().setFromMatrixPosition(rootMotion(c, spec, simT + (period * i) / 24)).sub(p0);
      box.union(base.clone().translate(d));
    }
  }
  const tmp = new THREE.Group();
  const helper = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  helper.position.copy(box.getCenter(new THREE.Vector3()));
  helper.scale.copy(box.getSize(new THREE.Vector3()).multiplyScalar(1.15));
  tmp.add(helper);
  stage.value.frame(tmp);
  helper.geometry.dispose();
}

const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
let ocean: THREE.Mesh | null = null;
let oceanBase: Float32Array | null = null;
const deepC = new THREE.Color('#0a4654'), shallowC = new THREE.Color('#2fa3b0'), crestC = new THREE.Color('#e2f6f8'), tmpC = new THREE.Color();
function stepOcean(c: any, spec: any, t: number) {
  if (!ocean || !oceanBase) return;
  const g = ocean.geometry as THREE.BufferGeometry;
  const p = g.attributes.position as THREE.BufferAttribute, col = g.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = oceanBase[i * 3], z = oceanBase[i * 3 + 2];
    const h = oceanHeight(c, spec, x, z, t);
    p.setXYZ(i, x + h.ox, h.y, z + h.oz);
    tmpC.copy(deepC).lerp(shallowC, Math.min(1, Math.max(0, h.y / 12))).lerp(crestC, Math.max(h.crest * 0.8, Math.min(1, Math.max(0, (h.y - 0.7) / 0.6)) * 0.5));
    col.setXYZ(i, tmpC.r, tmpC.g, tmpC.b);
  }
  p.needsUpdate = true;
  col.needsUpdate = true;
  g.computeVertexNormals();
}
function step(dt: number) {
  const pre = props.preview;
  if (!pre || !st || !group) return;
  const c = cfg();
  const spec = pre.spec;
  const t = simT;
  const M = rootMotion(c, spec, t);
  const cfs: THREE.Matrix4[] = [];
  st.parts.forEach((e, i) => {
    const wp = wavePose(c, spec, e, t);              // tsunami and shoreline pieces change size every frame
    const cf = wp ? wp.cf : partCF(st!, c, spec, e, M, t);
    cfs.push(cf);
    const m = meshes[i];
    cf.decompose(pos, quat, scl);
    m.position.copy(pos);
    m.quaternion.copy(quat);
    const sz = wp ? wp.size : e.part.size;
    m.scale.set(Math.max(0.05, sz.x), Math.max(0.05, sz.y), Math.max(0.05, sz.z));
    const lk = look(c, spec, e, t);
    const mat = m.material as THREE.MeshStandardMaterial;
    // on the mesh ocean the part-built wall body and flood box are not drawn (the ocean IS the water)
    const oceanBody = ocean && (e.role === 'flood' || /^crest:(back|shell|body|face|lip)/.test(e.role));
    const tr = oceanBody ? 1 : wp ? wp.trans : (lk.trans ?? e.trans);
    mat.opacity = 1 - tr;
    m.visible = tr < 0.99;
    if (e.part.tint === 'A' && c.ColorA) mat.color.set(c.ColorA);
    else if (e.part.tint === 'B' && c.ColorB) mat.color.set(c.ColorB);
    if (lk.color) mat.color.copy(lk.color);
  });
  stepOcean(c, spec, t);
  for (const e of emitters) {
    const { view, index } = e;
    if (spec.behaviour === 'geyser' && view.em.name === 'Burst') view.enabled = burst(c, spec, t) > 0.05;
    if (spec.toggle) view.enabled = true;
    if (!e.warm) { e.warm = true; if (view.enabled) view.prewarm(cfs[index], st.parts[index].part.size, c); }
    view.step(dt, cfs[index], st.parts[index].part.size, c);
  }
  if (vortex) {
    const base = cfs[vortex.index];
    if (!vortex.warm) { vortex.view.prewarm(t, base, c, spec); vortex.warm = true; }
    vortex.view.step(dt, t, base, c, spec);
  }
  const now = performance.now() / 1000;
  if (spec.behaviour === 'storm' || spec.behaviour === 'lightning' || spec.behaviour === 'meteors' || spec.behaviour === 'fireworks' || spec.strikes) {
    const s = strike(c, spec, t);
    if (s.k !== lastStrike && t >= s.at) {
      lastStrike = s.k;
      const sky = new THREE.Vector3().setFromMatrixPosition(M).add(s.off);
      if (spec.behaviour === 'fireworks') sky.y = c.Height;
      if (spec.strikeFrom) sky.y += Number(spec.strikeFrom) * c.Scale;   // a severe tornado strikes from its wall cloud
      oneShot(spec.strikes ? 'storm' : spec.behaviour, sky, c, s.k, now);
    }
  }
  if (flash) flash.intensity = Math.max(0, flash.intensity - dt * 400);
  transient = transient.filter((x) => { if (now > x.until) { group!.remove(x.obj); disposeObj(x.obj); return false; } return true; });
}

function disposeObj(o: THREE.Object3D) {
  o.traverse((x) => { (x as THREE.Mesh).geometry?.dispose(); const m = (x as THREE.Mesh).material as THREE.Material | undefined; m?.dispose(); });
}

function oneShot(kind: string, sky: THREE.Vector3, c: any, k: number, now: number) {
  if (!group) return;
  if (kind === 'storm' || kind === 'lightning') {
    const pts: THREE.Vector3[] = [sky.clone()];
    const ground = new THREE.Vector3(sky.x, 0, sky.z);
    for (let i = 1; i < 7; i++) { const p = sky.clone().lerp(ground, i / 7); p.x += (Math.random() - 0.5) * sky.y * 0.08; p.z += (Math.random() - 0.5) * sky.y * 0.08; pts.push(p); }
    pts.push(ground);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: new THREE.Color(props.preview?.spec?.boltColor || c.ColorB || '#e3f2fd') }));
    group.add(line);
    transient.push({ obj: line, until: now + 0.22 });
    if (flash) { flash.position.copy(sky); flash.intensity = 120; }
  } else if (kind === 'meteors') {
    const dir = new THREE.Vector3(1, -0.45, 0.3).normalize();
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([sky, sky.clone().addScaledVector(dir, 40 * c.Scale)]),
      new THREE.LineBasicMaterial({ color: new THREE.Color(c.ColorA || '#ffffff') }));
    group.add(line);
    transient.push({ obj: line, until: now + 0.7 });
  } else {
    const n = 90, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const d = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(18 * c.Scale * (0.6 + Math.random() * 0.4));
      arr.set([sky.x + d.x, sky.y + d.y, sky.z + d.z], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const hue = (k * 0.137) % 1;
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color().setHSL(hue, 0.85, 0.6), size: 1.4 * c.Scale, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    group.add(pts);
    transient.push({ obj: pts, until: now + 1.2 });
  }
}

function loop(ts: number) {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0);
  last = ts;
  if (!playing.value || document.hidden) return;
  simT += dt;
  step(dt);
}

onMounted(() => {
  if (!webgl || !host.value) return;
  stage.value = createStage(host.value, { baseplate: 400 });
  build();
  raf = requestAnimationFrame(loop);
});
onBeforeUnmount(() => { cancelAnimationFrame(raf); clear(); stage.value?.destroy(); });
watch(() => props.preview, build);
watch(spin, (v) => stage.value?.setAutoRotate(v));
</script>
