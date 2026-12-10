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
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; }
    });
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

/** Switch a loaded rigged model to another clip (e.g. 'Walk'); false when it has none. */
export function playClip(root: THREE.Object3D | null, name: string): boolean {
  const mixer = root?.userData?.mixer as THREE.AnimationMixer | undefined;
  const clips = root?.userData?.clips as THREE.AnimationClip[] | undefined;
  const c = clips?.find((a) => a.name === name);
  if (!mixer || !c) return false;
  mixer.stopAllAction();
  mixer.clipAction(c).play();
  return true;
}
