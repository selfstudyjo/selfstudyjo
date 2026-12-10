// Blender-remastered library models (selfstudy_roblox/blender/build_assets.py).
//
// Every library asset has a Draco-compressed GLB in public/roblox/models/<id>.glb, built in
// Blender from the asset's own blueprint parts: bevelled, smooth-shaded, one mesh per
// material, PBR metal/roughness values, characters rigged with Idle and Walk clips.
// The manifest says which ids exist, so an asset added since the last Blender run (or a
// user-created one) silently falls back to the part-built preview - never a blank stage.
//
// three's GLTFLoader and DRACOLoader are loaded on first use (working rule 47): the kit's
// part preview does not need them and most routes never open the Roblox tool.
import * as THREE from 'three';

export interface ModelInfo { tris: number[]; clips: string[]; bytes: number; category: string; rarity?: string }
interface Manifest { version: string; count: number; items: Record<string, ModelInfo> }

const BASE = `${import.meta.env.BASE_URL || '/'}roblox/models/`;
let manifestP: Promise<Manifest | null> | null = null;
let loaderP: Promise<{ load(url: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> }> | null = null;

export function modelManifest(): Promise<Manifest | null> {
  if (!manifestP) {
    manifestP = fetch(BASE + 'manifest.json', { cache: 'force-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  return manifestP;
}

export async function modelInfo(id: string | undefined | null): Promise<ModelInfo | null> {
  if (!id) return null;
  const m = await modelManifest();
  return m?.items?.[id] ?? null;
}

function loader() {
  if (!loaderP) {
    loaderP = Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/loaders/DRACOLoader.js'),
    ]).then(([{ GLTFLoader }, { DRACOLoader }]) => {
      const draco = new DRACOLoader();
      draco.setDecoderPath(`${import.meta.env.BASE_URL || '/'}roblox/draco/`);
      const gl = new GLTFLoader();
      gl.setDRACOLoader(draco);
      return { load: (url: string) => gl.loadAsync(url) as Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> };
    });
    loaderP.catch(() => { loaderP = null; });
  }
  return loaderP;
}

// ---- the shared CC0 texture library (selfstudy_roblox/blender/fetch_textures.py, ambientCG)
// One set per Roblox material family, shared by every model: the DETAIL map is the photo's
// luminance (0.62..1), so multiplied by the part's own colour a purple brick wall stays purple.
const TEX = `${import.meta.env.BASE_URL || '/'}roblox/textures/`;
let famP: Promise<Record<string, string>> | null = null;
const texCache = new Map<string, Promise<THREE.Texture | null>>();

function textureFamilies(): Promise<Record<string, string>> {
  if (!famP) famP = fetch(TEX + 'textures.json', { cache: 'force-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return famP;
}

function tex(file: string, srgb: boolean): Promise<THREE.Texture | null> {
  let p = texCache.get(file);
  if (!p) {
    p = new THREE.TextureLoader().loadAsync(TEX + file).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 4;
      return t;
    }).catch(() => null);
    texCache.set(file, p);
  }
  return p;
}

async function applyTexture(mat: THREE.MeshStandardMaterial, fam: string): Promise<void> {
  const [detail, normal, rough] = await Promise.all([tex(fam + '_detail.jpg', true), tex(fam + '_normal.jpg', false), tex(fam + '_roughness.jpg', false)]);
  if (detail) mat.map = detail;
  if (normal) { mat.normalMap = normal; mat.normalScale.set(0.8, 0.8); }
  if (rough) mat.roughnessMap = rough;
  mat.needsUpdate = true;
}

/**
 * The remastered model for a library id, or null when there is none (or it failed to load).
 * A rigged model starts its Idle clip; the stage advances `userData.mixer` every frame.
 */
export async function loadLibraryModel(id: string | undefined | null, clip = 'Idle'): Promise<THREE.Object3D | null> {
  const info = await modelInfo(id);
  if (!info || !id) return null;
  try {
    const l = await loader();
    const gltf = await l.load(BASE + encodeURIComponent(id) + '.glb?v=' + encodeURIComponent((await modelManifest())?.version || '1'));
    const root = gltf.scene;
    root.name = id;
    const fams = await textureFamilies();
    const jobs: Promise<void>[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true;
      const mat = m.material as THREE.MeshStandardMaterial;
      const fam = fams[(mat?.name || '').split('_')[0]];
      if (fam && mat?.isMeshStandardMaterial) jobs.push(applyTexture(mat, fam));
    });
    await Promise.all(jobs);
    if (gltf.animations?.length) {
      const mixer = new THREE.AnimationMixer(root);
      const pick = gltf.animations.find((a) => a.name === clip) || gltf.animations[0];
      mixer.clipAction(pick).play();
      root.userData.mixer = mixer;
      root.userData.clips = gltf.animations;
    }
    root.userData.remastered = true;
    return root;
  } catch {
    return null;
  }
}

/** The clip names a loaded model carries (Idle, Walk, Drive, Fire, Timeline...). */
export function clipNames(root: THREE.Object3D | null): string[] {
  return ((root?.userData?.clips as THREE.AnimationClip[] | undefined) || []).map((c) => c.name);
}

/** Switch a loaded model to another clip (e.g. 'Walk'); false when it has none. */
export function playClip(root: THREE.Object3D | null, name: string): boolean {
  const mixer = root?.userData?.mixer as THREE.AnimationMixer | undefined;
  const clips = root?.userData?.clips as THREE.AnimationClip[] | undefined;
  const c = clips?.find((a) => a.name === name);
  if (!mixer || !c) return false;
  mixer.stopAllAction();
  mixer.clipAction(c).play();
  return true;
}

// ---- maps and worlds: every placed library asset drawn as its Blender model
// robloxmaps.Layout.put stamps each placed copy with meta.library_id and meta.placed {x, y, z, yaw}
// (kept in step when the world builder moves a whole sub-map), in the asset's own coordinate space -
// the same space its GLB was exported in - so a placement is one translate plus one Y rotation.
export interface Placement { id: string; x: number; y: number; z: number; yaw: number }
interface Placed { meta?: { library_id?: unknown; placed?: { x: number; y: number; z: number; yaw: number } }; models?: Placed[] }

export async function remasteredPlacements(design: Placed | null | undefined): Promise<{ list: Placement[]; models: Set<unknown> }> {
  const list: Placement[] = [];
  const models = new Set<unknown>();
  const m = await modelManifest();
  if (!design || !m) return { list, models };
  const walk = (d: Placed) => {
    for (const c of d.models || []) {
      const id = typeof c.meta?.library_id === 'string' ? c.meta.library_id : '';
      if (id && c.meta?.placed && m.items[id]) {
        list.push({ id, ...c.meta.placed });
        models.add(c);
      } else walk(c);
    }
  };
  walk(design);
  return { list, models };
}

let skelP: Promise<{ clone: (o: THREE.Object3D) => THREE.Object3D }> | null = null;
const protoCache = new Map<string, Promise<THREE.Object3D | null>>();

/** A group holding every placement, each a clone of its (once-loaded) remastered model. */
export async function placementGroup(list: Placement[], onProgress?: (done: number, total: number) => void): Promise<THREE.Group> {
  if (!skelP) skelP = import('three/examples/jsm/utils/SkeletonUtils.js').then((mod) => ({ clone: mod.clone }));
  const skel = await skelP;
  const g = new THREE.Group();
  g.name = '__remastered';
  const ids = [...new Set(list.map((p) => p.id))];
  let done = 0;
  await Promise.all(ids.map(async (id) => {
    let p = protoCache.get(id);
    if (!p) { p = loadLibraryModel(id); protoCache.set(id, p); }
    const proto = await p;
    done += 1;
    onProgress?.(done, ids.length);
    if (!proto) return;
    for (const pl of list) {
      if (pl.id !== id) continue;
      const o = skel.clone(proto);
      o.userData = {};          // no mixers in a map: a still scene of hundreds of props
      o.position.set(pl.x, pl.y, pl.z);
      o.rotation.set(0, (pl.yaw * Math.PI) / 180, 0);
      g.add(o);
    }
  }));
  return g;
}
