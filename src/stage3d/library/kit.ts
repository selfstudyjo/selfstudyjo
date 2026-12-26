/**
 * Self-Study Roblox library models, drawn in Babylon.
 *
 * `assets.json` is exported from app 31's own library by
 * `selfstudy_roblox/_export_stage_assets.py`: the real parts of real library
 * entries (desks, chairs, bookcases, trees, mountains, skyscrapers) and the R6
 * rigs of its NPCs. Nothing here invents a model; it only places them.
 *
 * Speed is the whole design:
 *  - the JSON is a dynamic import, so only the routes that draw a stage pay it;
 *  - every part goes into a {@link PartBatcher}, which turns a whole office
 *    into ONE thin-instance mesh per (shape, material class), with the part
 *    colour as a per-instance attribute. A room of ~800 parts is about a dozen
 *    draw calls, and nothing is rebuilt per frame.
 *
 * Units: the library is in studs. `STUD` converts to the metres the cast uses
 * (an R6 avatar is 5 studs tall, our people are ~1.75 m).
 */
import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Matrix } from '@babylonjs/core/Maths/math.vector';
import type * as BJS from '../babylon';

export const STUD = 0.35;

/** shape sx sy sz px py pz rx ry rz color mat alpha [rigPart] */
export type PartRow = [number, number, number, number, number, number, number, number, number, number, number, number, number, string?];

export interface LibraryAsset { id: string; name: string; parts: PartRow[] }
export interface LibraryNpc { id: string; name: string; params: Record<string, string>; parts: PartRow[] }
export interface Library {
    colors: string[];
    assets: Record<string, LibraryAsset>;
    npcs: Record<string, LibraryNpc>;
}

let cached: Promise<Library> | null = null;
/** One download per page, shared by every stage; a failure is not retried in a loop. */
export function loadLibrary(): Promise<Library> {
    if (!cached) cached = import('./assets.json').then(m => (m.default ?? m) as unknown as Library);
    return cached;
}

export interface Placement {
    x: number; y: number; z: number;
    /** Yaw in radians (Babylon, left-handed). */
    rotY?: number;
    /** Multiplier on top of STUD. */
    scale?: number;
}

const DEG = Math.PI / 180;

/** Material classes, matching the exporter's `mat` field. */
const MAT_PLASTIC = 0, MAT_GLASS = 1, MAT_NEON = 2, MAT_METAL = 3, MAT_WOOD = 4, MAT_FABRIC = 5;

function rgb(hex: string): [number, number, number] {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** A unit wedge (Roblox WedgePart): slope rising from front-bottom to back-top. */
function wedgeMesh(B: typeof BJS, scene: Scene, name: string): Mesh {
    // Roblox wedge: full height at the back (-Z in Roblox = +Z here after mirroring), zero at the front.
    const p = [
        -0.5, -0.5, -0.5,  0.5, -0.5, -0.5,  0.5, -0.5, 0.5,  -0.5, -0.5, 0.5, // bottom
        -0.5, 0.5, 0.5,  0.5, 0.5, 0.5, // top back edge
    ];
    const idx = [
        0, 2, 1, 0, 3, 2,          // bottom
        3, 4, 5, 3, 5, 2,          // back face
        0, 1, 5, 0, 5, 4,          // slope
        0, 4, 3,                   // left
        1, 2, 5,                   // right
    ];
    const vd = new B.VertexData();
    // Flat shading: unshare vertices so each face keeps its own normal.
    const pos: number[] = []; const ind: number[] = [];
    for (let i = 0; i < idx.length; i++) { const k = idx[i]! * 3; pos.push(p[k]!, p[k + 1]!, p[k + 2]!); ind.push(i); }
    const normals: number[] = [];
    B.VertexData.ComputeNormals(pos, ind, normals);
    vd.positions = pos; vd.indices = ind; vd.normals = normals;
    const mesh = new B.Mesh(name, scene);
    vd.applyToMesh(mesh);
    return mesh;
}

interface Bucket { shape: number; mat: number; matrices: number[]; colors: number[] }

/**
 * Collects parts from any number of assets and builds them as thin instances.
 * Call `add*` while building a scene, then `finish()` once.
 */
export class PartBatcher {
    private buckets = new Map<string, Bucket>();
    readonly meshes: Mesh[] = [];
    private tmpS: BJS.Vector3; private tmpQ: BJS.Quaternion; private tmpT: BJS.Vector3; private tmpM: Matrix;

    constructor(private B: typeof BJS, private scene: Scene, private lib: Library, private prefix = 'lib') {
        this.tmpS = new B.Vector3(); this.tmpQ = new B.Quaternion(); this.tmpT = new B.Vector3(); this.tmpM = new B.Matrix();
    }

    /** Place one library asset by key. Unknown keys are skipped (an old export). */
    add(key: string, at: Placement, tint?: (row: PartRow) => string | null): void {
        const asset = this.lib.assets[key];
        if (!asset) return;
        this.addRows(asset.parts, at, tint);
    }

    addRows(rows: readonly PartRow[], at: Placement, tint?: (row: PartRow) => string | null): void {
        const B = this.B;
        const k = STUD * (at.scale ?? 1);
        const world = B.Matrix.RotationYawPitchRoll(at.rotY ?? 0, 0, 0)
            .multiply(B.Matrix.Translation(at.x, at.y, at.z));
        for (const r of rows) {
            const [shape, sx, sy, sz, px, py, pz, rx, ry, rz, ci, mat, alpha] = r;
            const glass = mat === MAT_GLASS || alpha > 0.3;
            const key = `${shape}|${glass ? MAT_GLASS : mat}`;
            let b = this.buckets.get(key);
            if (!b) { b = { shape, mat: glass ? MAT_GLASS : mat, matrices: [], colors: [] }; this.buckets.set(key, b); }
            this.tmpS.set(Math.max(sx, 0.05) * k, Math.max(sy, 0.05) * k, Math.max(sz, 0.05) * k);
            B.Quaternion.RotationYawPitchRollToRef(ry * DEG, rx * DEG, rz * DEG, this.tmpQ);
            this.tmpT.set(px * k, py * k, pz * k);
            B.Matrix.ComposeToRef(this.tmpS, this.tmpQ, this.tmpT, this.tmpM);
            const m = this.tmpM.multiply(world);
            const arr = m.toArray();
            for (let i = 0; i < 16; i++) b.matrices.push(arr[i]!);
            const hex = (tint && tint(r)) || this.lib.colors[ci] || '#888888';
            const [cr, cg, cb] = rgb(hex);
            b.colors.push(cr, cg, cb, glass ? Math.min(0.55, Math.max(0.22, 1 - alpha)) : 1);
        }
    }

    /** Build the meshes. With a `parent`, the parts move with it (a car, a ball, a plane). */
    finish(parent?: TransformNode): Mesh[] {
        const B = this.B, scene = this.scene;
        let n = 0;
        for (const b of this.buckets.values()) {
            const name = `${this.prefix}-${n++}`;
            let mesh: Mesh;
            if (b.shape === 1) mesh = B.CreateSphere(name, { diameter: 1, segments: 10 }, scene);
            else if (b.shape === 2) {
                // Roblox cylinders lie along X.
                mesh = B.CreateCylinder(name, { diameter: 1, height: 1, tessellation: 16 }, scene);
                mesh.rotation.z = Math.PI / 2; mesh.bakeCurrentTransformIntoVertices();
            } else if (b.shape === 4) mesh = B.CreateCylinder(name, { diameter: 1, height: 1, tessellation: 18 }, scene);
            else if (b.shape === 3) mesh = wedgeMesh(B, scene, name);
            else mesh = B.CreateBox(name, { size: 1 }, scene);
            const mat = new B.PBRMaterial(`${name}-m`, scene);
            mat.albedoColor = B.Color3.White();
            mat.metallic = b.mat === MAT_METAL ? 0.65 : 0;
            mat.roughness = b.mat === MAT_METAL ? 0.38 : b.mat === MAT_GLASS ? 0.08 : b.mat === MAT_WOOD ? 0.62 : b.mat === MAT_FABRIC ? 0.9 : 0.55;
            if (b.mat === MAT_NEON) { mat.emissiveColor = new B.Color3(0.9, 0.9, 0.9); mat.disableLighting = true; }
            if (b.mat === MAT_GLASS) { mat.alpha = 0.99; mat.transparencyMode = 2; mat.backFaceCulling = false; }
            mesh.material = mat;
            mesh.isPickable = false;
            mesh.thinInstanceSetBuffer('matrix', new Float32Array(b.matrices), 16, true);
            mesh.thinInstanceSetBuffer('color', new Float32Array(b.colors), 4, true);
            if (parent) mesh.parent = parent; else mesh.freezeWorldMatrix();
            mat.freeze();
            this.meshes.push(mesh);
        }
        this.buckets.clear();
        return this.meshes;
    }
}
