/**
 * A distinct office for every bot, built from Self-Study Roblox library models.
 *
 * Each set sits behind a person standing at the origin and facing +Z (the
 * camera side): a desk in front, a chair, shelves and a plant beside them, and
 * a wall with a full-width window onto a VIEW — a city of library skyscrapers,
 * a forest of library trees, snow-capped library mountains, a suburb of library
 * houses. Everything goes through one `PartBatcher`, so a whole office (often
 * 1,500+ parts) costs about a dozen draw calls and is never rebuilt per frame.
 *
 * `officeFor(id)` is deterministic, so a bot always appears in the same room.
 */
import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type * as BJS from './babylon';
import { PartBatcher, type Library } from './library/kit';

export type OfficeView = 'city' | 'dusk_city' | 'forest' | 'mountains' | 'suburb' | 'garden' | 'classroom' | 'harbour_night';

export interface OfficeSpec {
    view: OfficeView;
    /** Wall colour of the room. */
    wall: string;
    floor: string;
    desk: string;   // library key
    chair: string;
    shelf: string;
    /** Sky gradient, top -> horizon. */
    sky: [string, string];
    label: string;
}

const O: Record<string, OfficeSpec> = {
    corporate: { view: 'city', wall: '#f3f4f6', floor: '#3d4450', desk: 'desk_white', chair: 'chair_white', shelf: 'bookcase_white', sky: ['#3a78c2', '#dbeaf7'], label: 'Corporate interview room' },
    skyline:   { view: 'city', wall: '#d9dee6', floor: '#5b5f66', desk: 'desk_graphite', chair: 'chair_graphite', shelf: 'bookcase_white', sky: ['#4f86c6', '#cfe4f7'], label: 'Glass office over the city' },
    dusk:      { view: 'dusk_city', wall: '#2c2f3a', floor: '#3a3532', desk: 'desk_oak', chair: 'chair_oak', shelf: 'bookcase_oak', sky: ['#2b2f6b', '#f39a5b'], label: 'Penthouse at dusk' },
    forest:    { view: 'forest', wall: '#e9e1d3', floor: '#7a5a3c', desk: 'desk_oak', chair: 'chair_oak', shelf: 'bookcase_oak', sky: ['#7fb4e6', '#e6f2fb'], label: 'Cabin office in the forest' },
    alps:      { view: 'mountains', wall: '#f2f0ec', floor: '#8c7a66', desk: 'desk_white', chair: 'chair_white', shelf: 'bookcase_white', sky: ['#5e9bd8', '#e8f1fa'], label: 'Mountain lodge study' },
    suburb:    { view: 'suburb', wall: '#e6ecef', floor: '#9b8b78', desk: 'desk_white', chair: 'chair_white', shelf: 'bookshelf_classic', sky: ['#6aa8e0', '#f1f6fb'], label: 'Home office' },
    garden:    { view: 'garden', wall: '#eef3ea', floor: '#a08a6e', desk: 'desk_oak', chair: 'chair_white', shelf: 'bookcase_white', sky: ['#78b6e8', '#f4f9fd'], label: 'Studio by the garden' },
    harbour:   { view: 'harbour_night', wall: '#1f2430', floor: '#2a2a30', desk: 'desk_graphite', chair: 'chair_graphite', shelf: 'bookcase_white', sky: ['#060a1a', '#1c2850'], label: 'Night office, neon skyline' },
    classroom: { view: 'classroom', wall: '#f4efe2', floor: '#b38b5d', desk: 'desk_oak', chair: 'school_chair', shelf: 'bookshelf_classic', sky: ['#82bdf0', '#f2f8fd'], label: 'Language school classroom' },
};

/** Who sits where. Every bot has its own room. */
const FOR: Record<string, string> = {
    // Toastmasters seats
    marcus: 'skyline', sara: 'forest', david: 'alps', emma: 'garden', sophia: 'dusk', james: 'suburb',
    // assistants
    noor: 'forest', omar: 'skyline',
};

export function officeFor(id: string, override?: string): OfficeSpec {
    return O[override ?? ''] ?? O[FOR[id] ?? ''] ?? O.skyline!;
}

export function officeNames(): string[] { return Object.keys(O); }

function skyTexture(B: typeof BJS, scene: Scene, top: string, bottom: string, stars: boolean, name: string) {
    const tex = new B.DynamicTexture(name, { width: 8, height: 256 }, scene, false);
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 8, 256);
    if (stars) { ctx.fillStyle = '#ffffff'; for (let i = 0; i < 14; i++) ctx.fillRect((i * 5) % 8, (i * 37) % 140, 1, 1); }
    tex.update(false);
    return tex;
}

/**
 * Build one office around (ox, 0, 0). `figureHeight` sizes the desk and the
 * window to the person, so a tall and a short bot both sit right.
 */
export function buildOffice(
    B: typeof BJS, scene: Scene, lib: Library, spec: OfficeSpec, ox: number, prefix: string,
    quality: 'high' | 'low' = 'high',
): Mesh[] {
    const b = new PartBatcher(B, scene, lib, `${prefix}-lib`);
    const meshes: Mesh[] = [];
    const lite = quality === 'low';
    const WALL_Z = -2.3;

    /* ---- the room ---- */
    const plain = (name: string, w: number, h: number, d: number, x: number, y: number, z: number, hex: string, emissive = 0) => {
        const m = B.CreateBox(`${prefix}-${name}`, { width: w, height: h, depth: d }, scene);
        m.position.set(ox + x, y, z);
        const mat = new B.PBRMaterial(`${prefix}-${name}-m`, scene);
        mat.albedoColor = B.Color3.FromHexString(hex); mat.metallic = 0; mat.roughness = 0.85;
        if (emissive) mat.emissiveColor = B.Color3.FromHexString(hex).scale(emissive);
        m.material = mat; m.isPickable = false; m.freezeWorldMatrix(); mat.freeze();
        meshes.push(m); return m;
    };
    // Floor and the window wall: sill, header, and two piers around a wide opening.
    plain('floor', 9, 0.1, 6, 0, -0.05, 0, spec.floor);
    const winW = 4.2, sill = 0.55, top = 3.0;
    if (spec.view === 'classroom') {
        plain('wall', 9, 4, 0.2, 0, 2, WALL_Z, spec.wall);
        // A window off to one side so the class still sees outside.
        plain('wallWin', 1.6, 1.6, 0.05, 2.6, 1.9, WALL_Z + 0.11, '#9fd3f5', 0.5);
        b.add('whiteboard', { x: ox - 0.2, y: 0.9, z: WALL_Z + 0.25, scale: 1.25 });
        b.add('clock', { x: ox + 1.1, y: 2.5, z: WALL_Z + 0.15 });
        b.add('bookshelf_classic', { x: ox - 2.6, y: 0, z: WALL_Z + 0.4 });
        // Student desks in the foreground corners, framing the teacher.
        for (const [x, z] of [[-1.9, 1.0], [1.9, 1.0]] as const) {
            b.add('desk_white', { x: ox + x, y: 0, z, rotY: Math.PI, scale: 0.8 });
            b.add('school_chair', { x: ox + x, y: 0, z: z + 0.6, rotY: Math.PI });
        }
    } else {
        plain('sill', 9, sill, 0.25, 0, sill / 2, WALL_Z, spec.wall);
        plain('header', 9, 1.2, 0.25, 0, top + 0.6, WALL_Z, spec.wall);
        plain('pierL', (9 - winW) / 2, top - sill, 0.25, -(winW / 2 + (9 - winW) / 4), (top + sill) / 2, WALL_Z, spec.wall);
        plain('pierR', (9 - winW) / 2, top - sill, 0.25, (winW / 2 + (9 - winW) / 4), (top + sill) / 2, WALL_Z, spec.wall);
        // Mullions: a thin metal frame reads as a real curtain wall.
        const frame = spec.view === 'forest' || spec.view === 'garden' ? '#5a4632' : '#2b3038';
        for (const x of [-winW / 2, -winW / 6, winW / 6, winW / 2]) plain(`mull${x}`, 0.06, top - sill, 0.08, x, (top + sill) / 2, WALL_Z + 0.06, frame);
        plain('transom', winW, 0.06, 0.08, 0, top - 0.02, WALL_Z + 0.06, frame);
        plain('sillTop', winW + 0.1, 0.05, 0.3, 0, sill, WALL_Z + 0.05, frame);
    }

    /* ---- furniture from the library ---- */
    b.add(spec.chair, { x: ox, y: 0, z: -0.55, rotY: Math.PI });
    b.add(spec.shelf, { x: ox - 3.0, y: 0, z: WALL_Z + 0.6, rotY: Math.PI / 2 * 0 });
    b.add('plant_pot', { x: ox + 2.6, y: 0, z: WALL_Z + 0.55, scale: 1.3 });
    if (!lite) b.add('floor_lamp', { x: ox - 3.1, y: 0, z: -1.2 });
    // Desk in front, with a monitor and a cup off to the sides so the face is clear.
    b.add(spec.desk, { x: ox, y: 0, z: 0.65 });
    if (spec.view !== 'classroom') {
        b.add('cup', { x: ox + 0.9, y: 1.06, z: 0.8 });
        b.add('desk_lamp', { x: ox + 1.25, y: 1.06, z: 0.45, rotY: Math.PI });
    } else {
        b.add('laptop', { x: ox - 1.0, y: 1.06, z: 0.75, rotY: Math.PI - 0.5, scale: 0.8 });
    }

    /* ---- the view ---- */
    const far = (key: string, x: number, z: number, scale = 1, rotY = 0) => b.add(key, { x: ox + x, y: 0, z, scale, rotY });
    let night = false;
    let ground = '#5f8f45';
    switch (spec.view) {
        case 'city': case 'dusk_city': case 'harbour_night': {
            night = spec.view === 'harbour_night';
            ground = night ? '#14161e' : '#6c7078';
            const towers = night
                ? ['tower_neon', 'tower_glass', 'tower_neon', 'tower_obsidian', 'tower_spire', 'tower_neon', 'tower_glass']
                : ['tower_glass', 'tower_spire', 'tower_office', 'tower_classic', 'tower_emerald', 'tower_obsidian', 'tower_office', 'tower_glass', 'tower_spire'];
            const n = lite ? 5 : towers.length;
            for (let i = 0; i < n; i++) {
                const x = (i - (n - 1) / 2) * 28 + ((i * 37) % 11) - 5;
                const z = -55 - ((i * 53) % 4) * 22;
                far(towers[i % towers.length]!, x, z, 1, (i % 4) * Math.PI / 2);
            }
            if (!lite) for (let i = 0; i < 6; i++) far('street_lamp', -18 + i * 7, -18);
            break;
        }
        case 'forest': {
            const kinds = ['pine', 'oak', 'birch', 'pine_giant', 'pine', 'oak'];
            const n = lite ? 10 : 22;
            for (let i = 0; i < n; i++) {
                const x = ((i * 47) % 40) - 20, z = -6 - ((i * 29) % 30);
                far(kinds[i % kinds.length]!, x, z, 0.9 + ((i * 13) % 5) * 0.08, i);
            }
            if (!lite) for (let i = 0; i < 5; i++) far('bush', -8 + i * 4, -4.2);
            far('hill', 10, -70, 1.2);
            break;
        }
        case 'mountains': {
            far('peak', -15, -120, 1.4); far('highland', 30, -95, 1.3); far('peak', 45, -150, 1.1);
            far('hill', -30, -55, 1);
            for (let i = 0; i < (lite ? 5 : 10); i++) far(i % 2 ? 'pine' : 'pine_giant', -16 + i * 3.6, -12 - (i % 3) * 5, 0.85);
            break;
        }
        case 'suburb': {
            far('house', -9, -22, 1, Math.PI); far('cottage', 6, -20, 1, Math.PI); far('house', 18, -30, 1, Math.PI);
            for (let i = 0; i < (lite ? 4 : 8); i++) far(i % 2 ? 'oak' : 'cherry', -14 + i * 4, -12, 0.8, i);
            if (!lite) for (let i = 0; i < 4; i++) far('hedge', -6 + i * 4, -7);
            break;
        }
        case 'garden': {
            for (let i = 0; i < (lite ? 4 : 9); i++) far('flowers', -10 + i * 2.5, -5 - (i % 2) * 2);
            for (let i = 0; i < (lite ? 4 : 8); i++) far(i % 3 ? 'cherry' : 'palm', -12 + i * 3.4, -12 - (i % 3) * 3, 0.8, i);
            far('hill', -5, -60, 1);
            break;
        }
        case 'classroom': break;
    }

    if (spec.view !== 'classroom') {
        // Ground outside and the sky behind everything.
        const g = B.CreateGround(`${prefix}-ground`, { width: 500, height: 400 }, scene);
        g.position.set(ox, -0.02, -200);
        const gm = new B.PBRMaterial(`${prefix}-ground-m`, scene);
        gm.albedoColor = B.Color3.FromHexString(ground); gm.metallic = 0; gm.roughness = 1;
        g.material = gm; g.isPickable = false; g.freezeWorldMatrix(); meshes.push(g);
        const sky = B.CreatePlane(`${prefix}-sky`, { width: 600, height: 260 }, scene);
        sky.position.set(ox, 100, -260);
        const sm = new B.StandardMaterial(`${prefix}-sky-m`, scene);
        sm.disableLighting = true;
        sm.emissiveTexture = skyTexture(B, scene, spec.sky[0], spec.sky[1], night, `${prefix}-skytex`);
        sky.material = sm; sky.isPickable = false; sky.freezeWorldMatrix(); meshes.push(sky);
    }

    meshes.push(...b.finish());
    return meshes;
}
