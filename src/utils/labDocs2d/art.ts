/**
 * THE ART SHELF: 3D models from the Self-Study Roblox library and line icons, for the
 * 2D scenes. Both are downloaded once, after somebody presses play (loadArt), and a
 * scene drawn before they arrive - or without them - uses the drawn teaching objects.
 *
 * A model is the library's real parts (stage3d/library/assets.json), rasterised here
 * into a small bitmap with a depth buffer: no WebGL context and no 3D engine, a
 * millisecond or two a frame, and it turns slowly so it reads as an object.
 *
 * Plain module apart from the canvas it creates; in node `drawModel` answers false.
 */
import type { Gfx } from './explainers';

type Row = [number, number, number, number, number, number, number, number, number, number, number, number, number, string?];
export type IconNode = Array<[string, Record<string, string>]>;
interface Shelf { colors: string[]; models: Record<string, Row[]>; icons: Record<string, IconNode> }
const shelf: Shelf = { colors: [], models: {}, icons: {} };
let ready = false;
export const artReady = () => ready;
export function fillShelf(s: Partial<Shelf>) { Object.assign(shelf, s); ready = true; paths.clear(); meshes.clear(); }

/* ---- which model or icon a sentence is about ------------------------------------- */
/** Whole words, the longest first. Only words that MEAN the thing: "tree" is a data
 *  structure on this platform far more often than an oak, so it is not here. */
const MODEL_WORDS: Array<[string, string]> = [
    ['server rack|data center|data centre|datacenter|rack|on-premises|servers|server|cluster|host machine', 'server_rack'],
    ['laptop|notebook computer|workstation|developer machine|your computer|computer|pc', 'laptop'],
    ['monitor|screen|dashboard|display|user interface|web page|browser', 'monitor'],
    ['printer|print the|printed', 'printer'], ['whiteboard|diagram|plan the|planning|design|architecture', 'whiteboard'],
    ['self-driving|vehicle|cars|car|driving|traffic', 'car'], ['airplane|flight|flights|airline|aircraft|travel', 'plane'],
    ['skyscraper|enterprise|company|companies|organization|organisation|business|bank', 'tower_office'],
    ['house|houses|real estate|household', 'house'], ['library|documentation|catalog|catalogue|reference|bookcase|knowledge base', 'bookcase_oak'],
    ['archive|archives|filing|paper records|filing cabinet', 'cabinet'], ['meeting|team|teams|stakeholders|conference|sprint review|stand-up', 'conference'],
    ['customer|customers|reception|help desk|service desk|support team|front desk', 'reception'],
    ['schedule|deadline|clock|time zone|office hours', 'clock'], ['phone|telephone|call center|on-call', 'desk_phone'],
    ['school|classroom|student|students|exam', 'school_desk'], ['shop|store|kitchen|warehouse shelves', 'counter'],
    ['coffee|cafe|restaurant', 'coffee_machine'], ['light|lighting|electricity|lamp', 'desk_lamp'], ['environment|climate|weather|forest|nature', 'oak'],
    ['office|employee|employees|staff|workplace', 'cubicle'], ['fridge|cold storage|temperature|cooling', 'fridge'], ['mountain|peak load|peak', 'peak'],
    ['football|soccer|goalkeeper', 'goal'], ['street|city|region|regions', 'tower_glass'], ['bed|hotel|booking', 'bed'], ['television|video|streaming video', 'tv'],
    ['desk|office work', 'desk_graphite'], ['garden|farm|grow', 'garden_bed'],
];
const MODELS = MODEL_WORDS.map(([w, key]) => ({ key, re: new RegExp(`(^|[^\\p{L}\\p{N}])(${w})(?![\\p{L}\\p{N}])`, 'iu') }));
/** The library model a text names, avoiding ones just shown; '' when it names none. */
export function modelFor(text: string, used: readonly string[] = []): string {
    let best = '', at = Infinity;
    for (const m of MODELS) { if (used.includes(m.key)) continue; const i = text.search(m.re); if (i >= 0 && i < at) { at = i; best = m.key; } }
    return best;
}

let words: Array<[string, RegExp]> = [];
/** The icon ids and their meanings (teachLesson TEACH_ICONS), given once. */
export function setIconWords(map: Record<string, string>) {
    words = Object.entries(map).filter(([id]) => !/^(arrow-|x$|plus|minus|type|check|info|help|wand|hash|anchor|link|star|flame)/.test(id)).map(([id, kw]) => [id, new RegExp(`(^|[^\\p{L}\\p{N}])(${kw.split(/\s+/).filter((w) => w.length > 2 && !['next', 'then', 'open', 'work', 'fast', 'best', 'top', 'text', 'new', 'day', 'up', 'down', 'tool', 'app', 'store', 'yes', 'no', 'start', 'stop', 'point', 'way', 'two-way', 'account', 'watch', 'fix', 'run', 'important', 'connect', 'join', 'write', 'read', 'open', 'move'].includes(w)).join('|')})(s|es|d|ed|ing)?(?![\\p{L}\\p{N}])`, 'iu')] as [string, RegExp]);
}
export function iconFor(text: string): string {
    let best = '', at = Infinity;
    for (const [id, re] of words) { const i = text.search(re); if (i >= 0 && i < at) { at = i; best = id; } }
    return best;
}

/* ---- icons ------------------------------------------------------------------------ */
const paths = new Map<string, Path2D[]>();
function pathsOf(id: string): Path2D[] | null {
    const hit = paths.get(id); if (hit) return hit;
    const node = shelf.icons[id];
    if (!node || typeof Path2D === 'undefined') return null;
    const n = (v?: string) => Number(v || 0);
    const out = node.map(([tag, a]) => {
        if (tag === 'path') return new Path2D(a.d || '');
        const p = new Path2D();
        if (tag === 'circle') p.arc(n(a.cx), n(a.cy), n(a.r), 0, 7);
        else if (tag === 'ellipse') p.ellipse(n(a.cx), n(a.cy), n(a.rx), n(a.ry), 0, 0, 7);
        else if (tag === 'line') { p.moveTo(n(a.x1), n(a.y1)); p.lineTo(n(a.x2), n(a.y2)); }
        else if (tag === 'rect') { const r = n(a.rx || a.ry), x = n(a.x), y = n(a.y), w = n(a.width), h = n(a.height); p.moveTo(x + r, y); p.arcTo(x + w, y, x + w, y + h, r); p.arcTo(x + w, y + h, x, y + h, r); p.arcTo(x, y + h, x, y, r); p.arcTo(x, y, x + w, y, r); p.closePath(); }
        else if (tag === 'polyline' || tag === 'polygon') { const v = (a.points || '').trim().split(/[\s,]+/).map(Number); for (let i = 0; i + 1 < v.length; i += 2) (i ? p.lineTo(v[i]!, v[i + 1]!) : p.moveTo(v[i]!, v[i + 1]!)); if (tag === 'polygon') p.closePath(); }
        return p;
    });
    paths.set(id, out); return out;
}
/** Centred on (x, y), `size` px. False when the icon is not there (yet). */
export function drawIcon(g: Gfx, id: string, x: number, y: number, size: number, color: string): boolean {
    const p = id && pathsOf(id); if (!p) return false;
    const { ctx } = g; const s = size / 24;
    ctx.save(); ctx.translate(x - size / 2, y - size / 2); ctx.scale(s, s);
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    p.forEach((q) => ctx.stroke(q)); ctx.restore();
    return true;
}

/* ---- models ----------------------------------------------------------------------- */
interface Mesh { tri: Float32Array; rgb: Uint8Array; glass: Uint8Array; n: number; scale: number; cx: number; cy: number; cz: number }
const meshes = new Map<string, Mesh | null>();

const BOX = [[0, 2, 1, 0, 3, 2], [4, 5, 6, 4, 6, 7], [0, 1, 5, 0, 5, 4], [2, 3, 7, 2, 7, 6], [1, 2, 6, 1, 6, 5], [3, 0, 4, 3, 4, 7]].flat();
const CORNER = [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]].map((v) => v.map((x) => x / 2));
/** Triangles of a unit shape: 0 box, 1 ball, 2 cylinder along X, 3 wedge, 4 head (upright cylinder). */
function unit(shape: number): number[][] {
    if (shape === 0) return BOX.map((i) => CORNER[i]!);
    if (shape === 3) { const p = [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [0.5, 0.5, 0.5]]; return [0, 2, 1, 0, 3, 2, 3, 4, 5, 3, 5, 2, 0, 1, 5, 0, 5, 4, 0, 4, 3, 1, 2, 5].map((i) => p[i]!); }
    const out: number[][] = [];
    if (shape === 1) {
        const at = (i: number, j: number) => { const a = (i / 10) * Math.PI * 2, b = (j / 6) * Math.PI; return [Math.cos(a) * Math.sin(b) / 2, Math.cos(b) / 2, Math.sin(a) * Math.sin(b) / 2]; };
        for (let i = 0; i < 10; i += 1) for (let j = 0; j < 6; j += 1) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1); out.push(a, b, c, a, c, d); }
        return out;
    }
    const ring = (i: number, y: number) => { const a = (i / 14) * Math.PI * 2, u = Math.cos(a) / 2, v = Math.sin(a) / 2; return shape === 2 ? [y, u, v] : [u, y, v]; };
    const mid = (y: number) => (shape === 2 ? [y, 0, 0] : [0, y, 0]);
    for (let i = 0; i < 14; i += 1) { const a = ring(i, -0.5), b = ring(i + 1, -0.5), c = ring(i + 1, 0.5), d = ring(i, 0.5); out.push(a, b, c, a, c, d, mid(-0.5), b, a, mid(0.5), d, c); }
    return out;
}

function meshOf(key: string): Mesh | null {
    if (meshes.has(key)) return meshes.get(key)!;
    const rows = shelf.models[key];
    if (!rows?.length) { return null; }
    const pts: number[] = [], rgb: number[] = [], glass: number[] = []; const D = Math.PI / 180;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const [shape, sx, sy, sz, px, py, pz, rx, ry, rz, ci, mat, alpha] of rows) {
        const cX = Math.cos(rx * D), sX = Math.sin(rx * D), cY = Math.cos(ry * D), sY = Math.sin(ry * D), cZ = Math.cos(rz * D), sZ = Math.sin(rz * D);
        const n = parseInt((shelf.colors[ci] || '#888888').slice(1), 16);
        const tris = unit(shape);
        for (let i = 0; i < tris.length; i += 1) {
            let [x = 0, y = 0, z = 0] = tris[i]!; x *= Math.max(sx, 0.05); y *= Math.max(sy, 0.05); z *= Math.max(sz, 0.05);
            [x, y] = [x * cZ - y * sZ, x * sZ + y * cZ];            // roll, pitch, yaw: Babylon's order
            [y, z] = [y * cX - z * sX, y * sX + z * cX];
            [x, z] = [x * cY + z * sY, -x * sY + z * cY];
            x += px; y += py; z += pz; pts.push(x, y, z);
            [x, y, z].forEach((v, a) => { if (v < lo[a]!) lo[a] = v; if (v > hi[a]!) hi[a] = v; });
            if (i % 3 === 0) { rgb.push((n >> 16) & 255, (n >> 8) & 255, n & 255); glass.push(mat === 1 || alpha > 0.3 ? 1 : 0); }
        }
    }
    const w = Math.hypot(hi[0]! - lo[0]!, hi[2]! - lo[2]!), h = hi[1]! - lo[1]! + w * 0.3;
    const mesh = { tri: Float32Array.from(pts), rgb: Uint8Array.from(rgb), glass: Uint8Array.from(glass), n: glass.length, scale: 0.92 / Math.max(w, h, 0.1), cx: (lo[0]! + hi[0]!) / 2, cy: (lo[1]! + hi[1]!) / 2, cz: (lo[2]! + hi[2]!) / 2 };
    meshes.set(key, mesh); return mesh;
}

const SIZE = 300;
interface Slot { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; img: ImageData; yaw: number; used: number }
const slots = new Map<string, Slot>();
let zbuf: Float32Array | null = null, clock = 0;

function raster(mesh: Mesh, slot: Slot, yaw: number) {
    const d = slot.img.data; d.fill(0);
    zbuf ||= new Float32Array(SIZE * SIZE); zbuf.fill(-Infinity);
    const c = Math.cos(yaw), s = Math.sin(yaw), ct = Math.cos(0.42), st = Math.sin(0.42), k = mesh.scale * SIZE, v = new Float32Array(9), z = zbuf;
    for (let pass = 0; pass < 2; pass += 1) for (let t = 0; t < mesh.n; t += 1) {
        if (mesh.glass[t] !== pass) continue;
        for (let i = 0; i < 3; i += 1) {
            const o = t * 9 + i * 3, x0 = mesh.tri[o]! - mesh.cx, y0 = mesh.tri[o + 1]! - mesh.cy, z0 = mesh.tri[o + 2]! - mesh.cz;
            const x = x0 * c + z0 * s, zz = -x0 * s + z0 * c;      // turned, then seen from above; the front is -Z
            v[i * 3] = SIZE / 2 + x * k; v[i * 3 + 1] = SIZE / 2 - (y0 * ct + zz * st) * k; v[i * 3 + 2] = y0 * st - zz * ct;
        }
        const ax = v[3]! - v[0]!, ay = v[4]! - v[1]!, bx = v[6]! - v[0]!, by = v[7]! - v[1]!, area = ax * by - ay * bx;
        if (Math.abs(area) < 0.4) continue;
        const az = (v[5]! - v[2]!) * k, bz = (v[8]! - v[2]!) * k;
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const nl = Math.hypot(nx, ny, nz) || 1;
        if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const lit = Math.min(1.12, 0.56 + 0.5 * Math.max(0, (-nx * 0.35 - ny * 0.72 + nz * 0.6) / nl));
        const r = mesh.rgb[t * 3]! * lit + 6, g = mesh.rgb[t * 3 + 1]! * lit + 6, b = mesh.rgb[t * 3 + 2]! * lit + 6;
        const x0 = Math.max(0, Math.floor(Math.min(v[0]!, v[3]!, v[6]!))), x1 = Math.min(SIZE - 1, Math.ceil(Math.max(v[0]!, v[3]!, v[6]!)));
        const y0 = Math.max(0, Math.floor(Math.min(v[1]!, v[4]!, v[7]!))), y1 = Math.min(SIZE - 1, Math.ceil(Math.max(v[1]!, v[4]!, v[7]!)));
        for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
            const px = x + 0.5 - v[0]!, py = y + 0.5 - v[1]!, u = (px * by - py * bx) / area, w = (ax * py - ay * px) / area;
            if (u < -0.001 || w < -0.001 || u + w > 1.001) continue;
            const depth = v[2]! + u * (v[5]! - v[2]!) + w * (v[8]! - v[2]!), i = y * SIZE + x;
            if (depth < z[i]!) continue;
            const o = i * 4;
            if (pass) { const a = d[o + 3]! ? 0.45 : 1; d[o] = d[o]! * (1 - a) + r * a; d[o + 1] = d[o + 1]! * (1 - a) + g * a; d[o + 2] = d[o + 2]! * (1 - a) + b * a; d[o + 3] = Math.max(d[o + 3]!, 150); } else { z[i] = depth; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255; }
        }
    }
    slot.ctx.putImageData(slot.img, 0, 0); slot.yaw = yaw;
}

/** A library model standing at (x, y = its middle), `size` px tall. False when it cannot be drawn. */
export function drawModel(g: Gfx, key: string, x: number, y: number, size: number, t: number): boolean {
    if (!key || typeof document === 'undefined') return false;
    const mesh = meshOf(key); if (!mesh) return false;
    let slot = slots.get(key);
    if (!slot) {
        if (slots.size >= 6) { const old = [...slots.entries()].sort((a, b) => a[1].used - b[1].used)[0]!; slots.delete(old[0]); }
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = SIZE;
        const ctx = canvas.getContext('2d'); if (!ctx) return false;
        slot = { canvas, ctx, img: ctx.createImageData(SIZE, SIZE), yaw: 99, used: 0 }; slots.set(key, slot);
    }
    slot.used = ++clock;
    const yaw = Math.PI + 0.55 + 0.3 * Math.sin(t * 0.45);
    if (Math.abs(yaw - slot.yaw) > 0.012) raster(mesh, slot, yaw);
    const { ctx } = g;
    ctx.save(); ctx.fillStyle = g.dark ? 'rgba(0,0,0,0.35)' : 'rgba(30,41,59,0.14)'; ctx.beginPath(); ctx.ellipse(x, y + size * 0.4, size * 0.36, size * 0.08, 0, 0, 7); ctx.fill(); ctx.restore();
    ctx.drawImage(slot.canvas, x - size / 2, y - size / 2, size, size);
    return true;
}
