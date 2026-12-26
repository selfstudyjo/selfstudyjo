/**
 * The set an educational episode is filmed on, and the actors' ACTIONS in it.
 *
 * Two Roblox-avatar actors (`blocky.ts`) in a place built from Self-Study
 * Roblox library models (`library/kit.ts`). Each line of the script carries
 * beats (`utils/episode.ts`): walk to the fridge and take out a sandwich, make
 * a coffee and drink it, hand an object over, sit on the sofa, answer the
 * phone, kick the ball, drive off in the car while a plane crosses the sky.
 * The vocabulary word of a line is the object the speaker fetches and shows,
 * and the screen in the set names it.
 *
 * The camera is not a switch between two fixed shots: every frame it eases
 * toward a framing computed from where the actors actually are (both of them,
 * the speaker, or the car), so a walk is followed and a cut is a camera move.
 *
 * 30 fps while anybody speaks or moves, 15 when the scene is still.
 */
import type { Scene } from '@babylonjs/core/scene';
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type * as BJS from './babylon';
import { buildBlockyFigure, type BlockyRig } from './blocky';
import { figureById } from './figures';
import { loadBabylon, pickQuality, pixelRatio, reducedMotion } from './loader';
import { loadLibrary, PartBatcher, STUD, type Library, type PartRow } from './library/kit';
import type { Beat, EpisodeSet, Shot } from '@/utils/episode';

export interface EpisodeStage {
    /** Who is talking (A or B), and how loudly (0..1). */
    setSpeaking(who: 'A' | 'B' | null, energy: number): void;
    cut(shot: Shot): void;
    /** Act out a line's beats. Resolves when the movement part is done; held poses stay. */
    perform(beats: Beat[]): Promise<void>;
    /** Put a word on the set's screen. */
    showWord(emoji: string, word: string, translation: string): void;
    showTitle(title: string): void;
    resize(): void;
    dispose(): void;
}

interface SetLook { wall: string; floor: string; outdoor: boolean; sky: [string, string]; ground: string }
const LOOK: Record<EpisodeSet, SetLook> = {
    kitchen:    { wall: '#f3ead8', floor: '#c8b08a', outdoor: false, sky: ['#7fb4e6', '#eaf4fd'], ground: '#6f9b4c' },
    cafe:       { wall: '#e9d9c4', floor: '#7d5b3f', outdoor: false, sky: ['#7fb4e6', '#eaf4fd'], ground: '#6f9b4c' },
    techoffice: { wall: '#dfe5ee', floor: '#4b5361', outdoor: false, sky: ['#4f86c6', '#cfe4f7'], ground: '#6c7078' },
    livingroom: { wall: '#efe6dc', floor: '#9b7a58', outdoor: false, sky: ['#7fb4e6', '#eaf4fd'], ground: '#6f9b4c' },
    meeting:    { wall: '#eef0f3', floor: '#3d4450', outdoor: false, sky: ['#3a78c2', '#dbeaf7'], ground: '#6c7078' },
    clinic:     { wall: '#eef6f7', floor: '#c9d3d6', outdoor: false, sky: ['#7fb4e6', '#eaf4fd'], ground: '#6f9b4c' },
    classroom:  { wall: '#f4efe2', floor: '#b38b5d', outdoor: false, sky: ['#82bdf0', '#f2f8fd'], ground: '#6f9b4c' },
    street:     { wall: '#000', floor: '#8a8d93', outdoor: true, sky: ['#5e9bd8', '#e8f1fa'], ground: '#7b7f86' },
    park:       { wall: '#000', floor: '#5f9a45', outdoor: true, sky: ['#6aa8e0', '#f1f6fb'], ground: '#5f9a45' },
    forest:     { wall: '#000', floor: '#58803f', outdoor: true, sky: ['#7fb4e6', '#e6f2fb'], ground: '#58803f' },
};

/** A named place in the set: where to stand (x, z) and which way to face (yaw). */
interface Station { x: number; z: number; face: number; seats?: [number, number, number][] }
const HOME: [number, number][] = [[-0.85, 0], [0.85, 0]];
const PI = Math.PI;

function skyTexture(B: typeof BJS, scene: Scene, top: string, bottom: string): DynamicTexture {
    const tex = new B.DynamicTexture('ep-sky', { width: 8, height: 256 }, scene, false);
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 8, 256);
    tex.update();
    return tex;
}

/** Where the side-wall doors are (z), and where an actor waits outside one. */
const DOOR_Z = 1.0, DOOR_W = 1.2, DOOR_H = 2.3, WALL_X = 5.5;

interface Built {
    screenAt: BJS.Vector3; screenW: number;
    /** Hinged door leaves in the left and right walls (indoor sets only). */
    doors: { L: TransformNode | null; R: TransformNode | null };
    stations: Record<string, Station>;
    car: TransformNode | null; ball: TransformNode | null; plane: TransformNode | null;
}

/** The place, from library models. Actors' home marks are x = -/+0.85, z = 0, facing the camera (+Z). */
function buildSet(B: typeof BJS, scene: Scene, lib: Library, set: EpisodeSet, lite: boolean): Built {
    const look = LOOK[set];
    const b = new PartBatcher(B, scene, lib, 'ep-lib');
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: string) => {
        const m = B.CreateBox('ep-box', { width: w, height: h, depth: d }, scene);
        m.position.set(x, y, z);
        const mat = new B.PBRMaterial('ep-box-m', scene);
        mat.albedoColor = B.Color3.FromHexString(hex); mat.metallic = 0; mat.roughness = 0.85;
        m.material = mat; m.isPickable = false; m.freezeWorldMatrix(); mat.freeze();
        return m;
    };
    const P = (key: string, x: number, z: number, rotY = 0, scale = 1, y = 0) => b.add(key, { x, y, z, rotY, scale });
    /** A library model that moves: built at the origin under its own node. */
    const movable = (key: string, x: number, z: number, rotY = 0, scale = 1, y = 0): TransformNode => {
        const node = new B.TransformNode(`ep-${key}`, scene);
        node.position.set(x, y, z); node.rotation.y = rotY;
        const mb = new PartBatcher(B, scene, lib, `ep-${key}-lib`);
        mb.add(key, { x: 0, y: 0, z: 0, scale });
        mb.finish(node);
        return node;
    };
    let screenAt = new B.Vector3(0, 2.05, -2.85);
    let screenW = 1.7;
    const st: Record<string, Station> = {};
    let car: TransformNode | null = null, ball: TransformNode | null = null, plane: TransformNode | null = null;

    const doors: Built['doors'] = { L: null, R: null };
    if (!look.outdoor) {
        box(12, 0.1, 9, 0, -0.05, -0.5, look.floor);
        box(12, 4.2, 0.2, 0, 2.1, -3.0, look.wall);
        // Side walls with a real door each: actors come IN through it, never through the wall.
        const z0 = DOOR_Z - DOOR_W / 2, z1 = DOOR_Z + DOOR_W / 2, back = -5, front = 4;
        for (const side of [-1, 1] as const) {
            const x = side * WALL_X;
            box(0.2, 4.2, z0 - back, x, 2.1, (back + z0) / 2, look.wall);
            box(0.2, 4.2, front - z1, x, 2.1, (z1 + front) / 2, look.wall);
            box(0.2, 4.2 - DOOR_H, DOOR_W, x, DOOR_H + (4.2 - DOOR_H) / 2, DOOR_Z, look.wall);
            // Frame trim, inside face.
            box(0.24, 0.09, DOOR_W + 0.18, x, DOOR_H + 0.045, DOOR_Z, '#5b4636');
            box(0.24, DOOR_H, 0.09, x, DOOR_H / 2, z0 - 0.045, '#5b4636');
            box(0.24, DOOR_H, 0.09, x, DOOR_H / 2, z1 + 0.045, '#5b4636');
            const hinge = new B.TransformNode(`ep-door-${side}`, scene);
            hinge.position.set(x, 0, z0);
            const leaf = box(0.07, DOOR_H - 0.04, DOOR_W - 0.04, 0, (DOOR_H - 0.04) / 2, (DOOR_W - 0.04) / 2, '#8a5a3b');
            leaf.unfreezeWorldMatrix(); leaf.parent = hinge;
            const knob = B.CreateSphere('ep-knob', { diameter: 0.08, segments: 8 }, scene);
            knob.parent = hinge; knob.position.set(-side * 0.07, 1.05, DOOR_W - 0.16); knob.material = leaf.material; knob.isPickable = false;
            // A corridor behind the door, so an open door shows a hallway, not a void.
            box(2.6, 0.1, 3.2, side * (WALL_X + 1.4), -0.05, DOOR_Z, '#9c8f80');
            box(0.2, 3.0, 3.2, side * (WALL_X + 2.7), 1.5, DOOR_Z, '#d9d2c5');
            box(2.6, 3.0, 0.2, side * (WALL_X + 1.4), 1.5, DOOR_Z - 1.6, '#d9d2c5');
            box(2.6, 3.0, 0.2, side * (WALL_X + 1.4), 1.5, DOOR_Z + 1.6, '#d9d2c5');
            if (side < 0) doors.L = hinge; else doors.R = hinge;
        }
    } else {
        const g = B.CreateGround('ep-ground', { width: 400, height: 300 }, scene);
        g.position.set(0, -0.02, -120);
        const gm = new B.PBRMaterial('ep-ground-m', scene);
        gm.albedoColor = B.Color3.FromHexString(look.ground); gm.metallic = 0; gm.roughness = 1;
        g.material = gm; g.isPickable = false; g.freezeWorldMatrix();
        const sky = B.CreatePlane('ep-sky', { width: 600, height: 260, sideOrientation: 2 }, scene);
        sky.position.set(0, 100, -220);
        const sm = new B.StandardMaterial('ep-sky-m', scene);
        sm.disableLighting = true; sm.emissiveTexture = skyTexture(B, scene, look.sky[0], look.sky[1]);
        sky.material = sm; sky.isPickable = false; sky.freezeWorldMatrix();
    }

    switch (set) {
        case 'kitchen':
            P('counter', -2.6, -2.4); P('stove', -1.4, -2.4); P('sink', 1.3, -2.4); P('counter', 2.5, -2.4); P('fridge', -3.9, -2.3);
            P('coffee_machine', -2.6, -2.45, 0, 1, 1.05); P('teapot', 2.5, -2.4, 0, 1, 1.05);
            P('dining', 3.3, -0.4, PI / 2, 0.85); P('fruit_bowl', 3.3, -0.4, 0, 1, 0.9);
            if (!lite) P('plant_pot', 4.6, -2.3, 0, 1.3);
            st.fridge = { x: -3.9, z: -1.35, face: PI }; st.coffee = { x: -2.6, z: -1.5, face: PI };
            st.kettle = { x: 2.5, z: -1.5, face: PI }; st.counter = { x: 0.2, z: -1.5, face: PI };
            st.table = { x: 3.3, z: -0.4, face: 0, seats: [[2.55, -0.4, PI / 2], [4.05, -0.4, -PI / 2]] };
            screenAt = new B.Vector3(0, 2.4, -2.88); break;
        case 'cafe':
            P('cafe_table', -3, -1.0); P('counter', 0, -2.4); P('counter', 1.2, -2.4); P('coffee_machine', 0.8, -2.45, 0, 1, 1.05);
            P('teapot', -0.3, -2.4, 0, 1, 1.05); P('plant_pot', -4.6, -2.3, 0, 1.3); P('plant_pot', 4.6, -2.3, 0, 1.3); P('cafe_table', 3, -1.0);
            st.coffee = { x: 0.8, z: -1.5, face: PI }; st.counter = { x: -0.3, z: -1.5, face: PI };
            st.table = { x: -3, z: -1.0, face: 0, seats: [[-3.65, -1.0, PI / 2], [-2.35, -1.0, -PI / 2]] };
            break;
        case 'techoffice':
            P('desk_graphite', -2.8, -1.9); P('laptop', -2.8, -1.95, PI, 1, 1.06); P('desk_phone', -2.2, -1.95, PI, 1, 1.06);
            P('chair_graphite', -2.8, -1.1, PI); P('server_rack', 4, -2.4); P('server_rack', 4.8, -2.4);
            P('printer', 2.2, -2.4); P('cabinet', 2.2, -2.45); P('plant_pot', -4.6, -2.3, 0, 1.2); P('water_cooler', 3.2, -2.5);
            st.printer = { x: 2.2, z: -1.6, face: PI }; st.cooler = { x: 3.2, z: -1.7, face: PI }; st.desk = { x: -2.8, z: -1.0, face: PI, seats: [[-2.8, -1.05, PI], [-1.9, -0.9, -PI * 0.75]] };
            break;
        case 'livingroom':
            P('sofa_classic', 0, -2.1); P('tv', -3.6, -2.3, PI / 4); P('bookshelf_classic', 3.7, -2.5); P('floor_lamp', 2.3, -2.4);
            P('plant_pot', -4.7, -2.3, 0, 1.3); if (!lite) P('clock', 0, -2.85, 0, 1, 2.8);
            st.sofa = { x: 0, z: -1.7, face: 0, seats: [[-0.55, -1.75, 0], [0.55, -1.75, 0]] };
            st.tv = { x: -2.4, z: -1.2, face: -PI * 0.75 }; st.shelf = { x: 3.2, z: -1.8, face: PI };
            screenAt = new B.Vector3(0, 2.7, -2.88); screenW = 1.4; break;
        case 'meeting':
            P('conference', 0, -1.4, 0, 0.9); P('whiteboard', -3.4, -2.6); P('water_cooler', 4.5, -2.5); P('plant_pot', -4.7, -2.3, 0, 1.3);
            st.whiteboard = { x: -2.5, z: -1.9, face: -PI * 0.8 }; st.cooler = { x: 4.4, z: -1.7, face: PI };
            st.table = { x: 0, z: -0.4, face: PI, seats: [[-0.9, -0.5, PI], [0.9, -0.5, PI]] };
            break;
        case 'clinic':
            P('reception_white', -2.6, -2.0); P('water_cooler', 4.4, -2.5); P('chair_white', 2.3, -2.3); P('chair_white', 3.2, -2.3);
            P('plant_pot', -4.7, -2.3, 0, 1.3); P('cabinet', 0.9, -2.55); if (!lite) P('clock', 0, -2.85, 0, 1, 3.2);
            st.reception = { x: -2.6, z: -1.1, face: PI }; st.cooler = { x: 4.4, z: -1.7, face: PI };
            st.chairs = { x: 2.7, z: -2.0, face: 0, seats: [[2.3, -2.05, 0], [3.2, -2.05, 0]] };
            break;
        case 'classroom':
            P('whiteboard', -3.2, -2.6); P('bookshelf_classic', 4, -2.5); P('desk_oak', 2.2, -1.6, PI, 0.85);
            P('desk_white', -2.6, 1.6, PI, 0.75); P('desk_white', 2.6, 1.6, PI, 0.75); P('school_chair', -2.6, 2.2, PI); P('school_chair', 2.6, 2.2, PI);
            P('clock', 2.2, -2.85, 0, 1, 3.1);
            st.whiteboard = { x: -2.3, z: -1.9, face: -PI * 0.85 }; st.shelf = { x: 3.4, z: -1.8, face: PI };
            st.desk = { x: 2.2, z: -0.9, face: PI, seats: [[2.2, -0.85, PI], [1.2, -0.7, -PI * 0.75]] };
            break;
        case 'street':
            P('house', -9, -16, PI); P('cottage', 6, -15, PI); P('house', 16, -24, PI);
            P('street_lamp', -3.6, -3); P('street_lamp', 4.8, -3.4); P('bench', -2.4, -2.4);
            for (let i = 0; i < (lite ? 3 : 6); i++) P(i % 2 ? 'oak' : 'cherry', -12 + i * 5, -9, i, 0.8);
            car = movable('car', 4.6, -1.6, PI / 2);
            plane = movable('plane', -90, -60, PI / 2, 1.2, 28);
            st.car = { x: 3.4, z: -0.6, face: PI / 2 }; st.houses = { x: -1, z: -0.8, face: PI };
            st.bench = { x: -2.4, z: -2.0, face: 0, seats: [[-2.85, -2.05, 0], [-1.95, -2.05, 0]] };
            screenAt = new B.Vector3(-4.2, 2.3, -2.6); screenW = 1.5; break;
        case 'park':
            P('goal', 0, -16, 0, 1.4); P('bleachers', -9, -8, PI / 2); P('team_bench', 4, -3);
            for (let i = 0; i < (lite ? 3 : 7); i++) P(i % 2 ? 'oak' : 'pine', -15 + i * 5, -22, i, 0.9);
            ball = movable('ball', 0, 0.9, 0, 1.4);
            st.ball = { x: 0, z: 1.5, face: PI }; st.bench = { x: 4, z: -2.6, face: 0, seats: [[3.5, -2.75, 0], [4.5, -2.75, 0]] };
            screenAt = new B.Vector3(3.6, 2.2, -2.6); screenW = 1.5; break;
        case 'forest':
            for (let i = 0; i < (lite ? 10 : 20); i++) P(['pine', 'oak', 'birch', 'pine_giant'][i % 4]!, ((i * 47) % 30) - 15, -5 - ((i * 29) % 25), i, 0.85);
            P('picnic', -2.6, -1.6); P('bush', 2.5, -2.2); P('bush', -4, -3);
            st.trees = { x: 1.2, z: -0.8, face: PI }; st.picnic = { x: -2.6, z: -1.2, face: 0, seats: [[-3.1, -1.25, 0.3], [-2.1, -1.25, -0.3]] };
            screenAt = new B.Vector3(3.2, 2.2, -2.6); screenW = 1.5; break;
    }
    b.finish();
    return { screenAt, screenW, doors, stations: st, car, ball, plane };
}

/** One emoji texture per object, shared. */
function emojiMaterial(B: typeof BJS, scene: Scene, cache: Map<string, StandardMaterial>, emoji: string): StandardMaterial {
    let m = cache.get(emoji);
    if (m) return m;
    const tex = new B.DynamicTexture(`ep-emoji-${cache.size}`, { width: 128, height: 128 }, scene, true);
    tex.hasAlpha = true;
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 128, 128);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '104px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    ctx.fillText(emoji, 64, 70);
    tex.update();
    m = new B.StandardMaterial(`ep-emoji-m-${cache.size}`, scene);
    m.diffuseTexture = tex; m.emissiveTexture = tex; m.useAlphaFromDiffuseTexture = true; m.disableLighting = true; m.backFaceCulling = false;
    cache.set(emoji, m);
    return m;
}

export async function createEpisodeStage(canvas: HTMLCanvasElement, opts: {
    set: EpisodeSet; cast: [string, string]; hostEl: HTMLElement;
    /** Actors whose first beat is 'enter': they start outside (behind the door), not on their mark. */
    entering?: ('A' | 'B')[];
    /** A sound from the episode sound set (door, ...), played by the player. */
    onSound?: (name: string) => void;
}): Promise<EpisodeStage> {
    const [B, lib] = await Promise.all([loadBabylon(), loadLibrary()]);
    const quality = pickQuality();
    const lite = quality === 'low';
    const calm = reducedMotion();
    const motion = calm ? 0.35 : 1;
    const engine: Engine = new B.Engine(canvas, !lite, { preserveDrawingBuffer: false, stencil: false, antialias: !lite }, false);
    engine.setHardwareScalingLevel(1 / pixelRatio(quality));
    const scene = new B.Scene(engine);
    scene.clearColor = new B.Color4(0.07, 0.09, 0.14, 1);
    scene.detachControl();
    scene.skipPointerMovePicking = true;
    const ip = scene.imageProcessingConfiguration;
    ip.toneMappingEnabled = true; ip.toneMappingType = 1; ip.exposure = 1.1; ip.contrast = 1.1;

    const hemi = new B.HemisphericLight('ep-hemi', new B.Vector3(0, 1, 0), scene);
    hemi.intensity = 0.75; hemi.groundColor = B.Color3.FromHexString('#5a5048');
    const key = new B.DirectionalLight('ep-key', new B.Vector3(-0.45, -0.75, -0.5), scene);
    key.intensity = 1.6; key.diffuse = B.Color3.FromHexString('#fff2e0');
    const fill = new B.DirectionalLight('ep-fill', new B.Vector3(0.6, -0.3, -0.5), scene);
    fill.intensity = 0.7; fill.diffuse = B.Color3.FromHexString('#cfe0ff');

    const set = buildSet(B, scene, lib, opts.set, lite);
    const stations = set.stations;
    const emojiCache = new Map<string, StandardMaterial>();

    /* ---- actors ---- */
    interface Actor { rig: BlockyRig; startedAt: number; prop: TransformNode | null; hidden: boolean }
    const actors: Actor[] = opts.cast.map((id, i) => {
        const rig = buildBlockyFigure(B, scene, figureById(id), lib, quality);
        rig.root.position.set(HOME[i]![0], 0, HOME[i]![1]);
        rig.root.rotation.y = i === 0 ? 0.55 : -0.55;
        return { rig, startedAt: -999, prop: null, hidden: false };
    });
    const indoor = !LOOK[opts.set].outdoor;
    /** Outside the room: in the corridor behind the door (indoors), off to the side (outdoors). */
    const outside = (i: number): [number, number] => indoor ? [(i === 0 ? -1 : 1) * (WALL_X + 1.0), DOOR_Z] : [(i === 0 ? -1 : 1) * 7.5, 1.2];
    for (const who of opts.entering ?? []) {
        const i = who === 'A' ? 0 : 1; const [x, z] = outside(i);
        actors[i]!.rig.root.position.set(x, 0, z); actors[i]!.rig.root.rotation.y = i === 0 ? PI / 2 : -PI / 2;
    }
    const headY = actors[0]!.rig.proportions.headY;
    const k = actors[0]!.rig.proportions.headRadius / 0.62;   // metres per stud
    const of = (who: 'A' | 'B') => actors[who === 'A' ? 0 : 1]!;

    /* ---- the vocabulary screen ---- */
    const screenH = set.screenW * 9 / 16;
    const frame = B.CreateBox('ep-screen-frame', { width: set.screenW + 0.08, height: screenH + 0.08, depth: 0.06 }, scene);
    frame.position.copyFrom(set.screenAt);
    const fm = new B.PBRMaterial('ep-frame-m', scene); fm.albedoColor = B.Color3.FromHexString('#1c1f26'); fm.metallic = 0.3; fm.roughness = 0.4;
    frame.material = fm;
    // Outdoors a screen cannot hang in the air: it is a freestanding sign on two
    // posts (a wooden notice board in the forest and the park, a metal one in town).
    const outdoor = LOOK[opts.set].outdoor;
    const rustic = opts.set === 'forest' || opts.set === 'park';
    if (outdoor) {
        if (rustic) { fm.albedoColor = B.Color3.FromHexString('#6b4a2e'); fm.metallic = 0; fm.roughness = 0.9; }
        const bottom = set.screenAt.y - screenH / 2 - 0.04;
        const pm = new B.PBRMaterial('ep-post-m', scene);
        pm.albedoColor = B.Color3.FromHexString(rustic ? '#5a3d24' : '#5d636e'); pm.metallic = rustic ? 0 : 0.6; pm.roughness = rustic ? 0.95 : 0.45;
        for (const s of [-1, 1]) {
            const post = B.CreateBox('ep-post', { width: 0.1, height: bottom + 0.1, depth: 0.1 }, scene);
            post.position.set(set.screenAt.x + s * (set.screenW / 2 - 0.12), (bottom + 0.1) / 2 - 0.05, set.screenAt.z - 0.05);
            post.material = pm; post.isPickable = false; post.freezeWorldMatrix();
        }
        if (rustic) {
            const roof = B.CreateBox('ep-sign-roof', { width: set.screenW + 0.4, height: 0.07, depth: 0.32 }, scene);
            roof.position.set(set.screenAt.x, set.screenAt.y + screenH / 2 + 0.12, set.screenAt.z + 0.05);
            roof.rotation.x = -0.18; roof.material = pm; roof.isPickable = false; roof.freezeWorldMatrix();
        }
    }
    const screen = B.CreatePlane('ep-screen', { width: set.screenW, height: screenH }, scene);
    // A plane's front faces -Z; the camera looks from +Z, so turn it round (else it reads mirrored).
    screen.rotation.y = PI;
    screen.position.set(set.screenAt.x, set.screenAt.y, set.screenAt.z + 0.035);
    const tex = new B.DynamicTexture('ep-screen-tex', { width: 640, height: 360 }, scene, true);
    const sm = new B.StandardMaterial('ep-screen-m', scene);
    sm.disableLighting = true; sm.emissiveTexture = tex; sm.diffuseTexture = tex;
    screen.material = sm;
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    function paint(big: string, line1: string, line2: string) {
        const g = ctx.createLinearGradient(0, 0, 0, 360);
        // A notice board is paper, not a lit monitor.
        if (rustic) { g.addColorStop(0, '#f4e7c8'); g.addColorStop(1, '#e6d3a8'); }
        else { g.addColorStop(0, '#16224a'); g.addColorStop(1, '#0b1226'); }
        ctx.fillStyle = g; ctx.fillRect(0, 0, 640, 360);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (big) { ctx.font = '150px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; ctx.fillText(big, 320, 135); }
        ctx.fillStyle = rustic ? '#2f2416' : '#ffffff';
        ctx.font = `bold ${big ? 50 : 46}px "Segoe UI","Noto Sans","Noto Sans Arabic","Noto Sans CJK SC",sans-serif`;
        ctx.fillText(line1.slice(0, 32), 320, big ? 262 : 160, 600);
        ctx.fillStyle = rustic ? '#6b4a2e' : '#9fb7ff';
        ctx.font = '32px "Segoe UI","Noto Sans","Noto Sans Arabic","Noto Sans CJK SC",sans-serif';
        ctx.fillText(line2.slice(0, 40), 320, big ? 318 : 230, 600);
        tex.update();
    }
    paint('🎬', 'Self Study', '');

    /* ---- time: everything that moves is a task stepped by the render loop ---- */
    type Task = (dt: number) => boolean;           // true = finished
    const tasks: Task[] = [];
    const run = (task: Task) => new Promise<void>(resolve => { tasks.push(dt => { const done = task(dt); if (done) resolve(); return done; }); });
    const wait = (sec: number) => { let t = 0; return run(dt => (t += dt) >= sec); };
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

    function turnTo(a: Actor, yaw: number, sec = 0.45): Promise<void> {
        const start = a.rig.root.rotation.y; const d = wrap(yaw - start); let t = 0;
        if (Math.abs(d) < 0.02 || calm) { a.rig.root.rotation.y = yaw; return Promise.resolve(); }
        return run(dt => { t = Math.min(1, t + dt / sec); a.rig.root.rotation.y = start + d * (t * t * (3 - 2 * t)); return t >= 1; });
    }
    /** Bodies never overlap: closer than this, actors step round each other. */
    const PERSONAL = 0.75;
    function walkTo(a: Actor, x: number, z: number): Promise<void> {
        const c = a.rig.controls;
        const speed = 1.35;
        const others = () => actors.filter(o => o !== a && !o.hidden).map(o => o.rig.root.position);
        // A spot somebody is standing on is taken: stop beside it instead.
        for (const o of others()) {
            const d = Math.hypot(x - o.x, z - o.z);
            if (d < PERSONAL) { const s = Math.sign(x - o.x) || (a === actors[0] ? -1 : 1); x = o.x + s * PERSONAL; }
        }
        let stuck = 0;
        return run(dt => {
            const p = a.rig.root.position;
            const dx = x - p.x, dz = z - p.z, dist = Math.hypot(dx, dz);
            if (dist < 0.03 || stuck > 4) { c.walk = 0; c.lookAhead = false; return true; }
            let vx = dx / dist, vz = dz / dist;
            for (const o of others()) {
                const ox = p.x - o.x, oz = p.z - o.z, od = Math.hypot(ox, oz);
                if (od < PERSONAL * 1.6 && od > 1e-3) {
                    // Push away and slide sideways round them (always the same side, so no dithering).
                    const w = (PERSONAL * 1.6 - od) / (PERSONAL * 1.6);
                    vx += (ox / od) * w * 1.4 + (-oz / od) * w * 0.8;
                    vz += (oz / od) * w * 1.4 + (ox / od) * w * 0.8;
                }
            }
            const vl = Math.hypot(vx, vz) || 1; vx /= vl; vz /= vl;
            const step = Math.min(dist, speed * dt);
            const nx = p.x + vx * step, nz = p.z + vz * step;
            // Never step INTO somebody, even if the steering above lost the argument.
            if (others().some(o => Math.hypot(nx - o.x, nz - o.z) < PERSONAL * 0.8)) { stuck += dt; c.walk = Math.max(0, c.walk - dt * 5); return false; }
            p.x = nx; p.z = nz;
            const want = Math.atan2(dx, dz);
            a.rig.root.rotation.y += wrap(want - a.rig.root.rotation.y) * Math.min(1, dt * 10);
            c.walk = Math.min(1, c.walk + dt * 5); c.lookAhead = true;
            c.walkPhase += step / k * 1.6;
            return false;
        });
    }
    function swingDoor(hinge: TransformNode, to: number, sec = 0.6): Promise<void> {
        const from = hinge.rotation.y; let t = 0;
        if (calm) { hinge.rotation.y = to; return Promise.resolve(); }
        return run(dt => { t = Math.min(1, t + dt / sec); hinge.rotation.y = from + (to - from) * (t * t * (3 - 2 * t)); return t >= 1; });
    }
    const faceEachOther = () => Promise.all(actors.map((a, i) => turnTo(a, i === 0 ? 0.55 : -0.55)));
    async function goHome(a: Actor) { const i = actors.indexOf(a); await walkTo(a, HOME[i]![0], HOME[i]![1]); await turnTo(a, i === 0 ? 0.55 : -0.55); }
    async function armTo(a: Actor, side: 'R' | 'L', pitch: number | null, hold = 0) {
        if (side === 'R') a.rig.controls.armR = pitch; else a.rig.controls.armL = pitch;
        if (hold) await wait(hold);
    }
    /** The resting arm: forward a little when holding something, else free. */
    const restArm = (a: Actor) => { a.rig.controls.armR = a.prop ? -0.75 : null; a.rig.controls.armL = null; };

    /*
      HAND PROPS ARE 3D OBJECTS, in Roblox proportions to match the avatars:
      drinks are served in the library's drinking glass or mug with the right
      liquid in it (water blue, juice orange, milk white, coffee, tea); a laptop
      or a ball is the library model; a sandwich, bread, cake, phone, book or
      paper is modelled; any other object (a vocabulary word) is its Fluent 3D
      picture, the same art the lessons use. Built in the hand's own space
      (studs), so it moves with the arm.
    */
    const LIQUID: Record<string, string> = { water: '#4fa3e8', juice: '#f5a623', milk: '#f6f4ec', coffee: '#4e342e', tea: '#a9672e' };
    const FLUENT: Record<string, string> = { key: 'Key', ticket: 'Ticket', map: 'World map', medicine: 'Pill', card: 'Credit card', pen: 'Pen' };
    const fluentUrl = (name: string) => `https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/${encodeURIComponent(name)}/3D/${name.toLowerCase().replace(/ /g, '_')}_3d.png`;
    const propMats = new Map<string, BJS.PBRMaterial>();
    const pmat = (hex: string, emissive = 0) => {
        const k2 = hex + emissive;
        let m = propMats.get(k2);
        if (!m) { m = new B.PBRMaterial('ep-pm', scene); m.albedoColor = B.Color3.FromHexString(hex); m.metallic = 0; m.roughness = 0.55;
            if (emissive) m.emissiveColor = B.Color3.FromHexString(hex).scale(emissive); propMats.set(k2, m); }
        return m;
    };
    function giveProp(a: Actor, emoji: string, id = '', image = '') {
        dropProp(a);
        const root = new B.TransformNode('ep-prop', scene);
        root.parent = a.rig.controls.handR;
        root.position.set(0, -0.55, 0.42);
        root.rotation.x = 0.75;               // upright in the usual holding pose
        const blk = (w: number, h: number, d: number, x: number, y: number, z: number, hex: string, emissive = 0) => {
            const m = B.CreateBox('ep-pp', { width: w, height: h, depth: d }, scene);
            m.parent = root; m.position.set(x, y, z); m.material = pmat(hex, emissive); m.isPickable = false;
        };
        const lib3d = (key: string, tint?: (r: PartRow) => string | null) => {
            const mb = new PartBatcher(B, scene, lib, 'ep-prop');
            mb.add(key, { x: 0, y: -0.35, z: 0, scale: 1 / STUD }, tint);
            mb.finish(root);
        };
        if (id === 'water' || id === 'juice' || id === 'milk') lib3d('glass', r => (lib.colors[r[10]] === '#1e88e5' ? LIQUID[id]! : null));
        else if (id === 'coffee' || id === 'tea') lib3d('mug', r => (lib.colors[r[10]] === '#4e342e' ? LIQUID[id]! : null));
        else if (id === 'laptop') lib3d('laptop');
        else if (id === 'ball') lib3d('ball');
        else if (id === 'sandwich') {
            blk(1.0, 0.16, 0.8, 0, -0.1, 0, '#e3b778'); blk(1.04, 0.07, 0.84, 0, 0.02, 0, '#5cb85c');
            blk(0.96, 0.08, 0.76, 0, 0.1, 0, '#d9534f'); blk(1.0, 0.16, 0.8, 0, 0.22, 0, '#e3b778');
        } else if (id === 'bread') { blk(1.1, 0.5, 0.6, 0, 0, 0, '#d39a5b'); blk(1.0, 0.08, 0.5, 0, 0.28, 0, '#a86a2c'); }
        else if (id === 'cake') { blk(0.7, 0.42, 0.6, 0, 0, 0, '#f5deb3'); blk(0.72, 0.08, 0.62, 0, 0.25, 0, '#f48fb1'); blk(0.16, 0.16, 0.16, 0, 0.37, 0, '#d32f2f'); }
        else if (id === 'phone') { blk(0.45, 0.85, 0.06, 0, 0.1, 0, '#1f2328'); blk(0.38, 0.7, 0.01, 0, 0.12, 0.035, '#4fc3f7', 0.9); }
        else if (id === 'book') { blk(0.72, 0.95, 0.2, 0, 0.1, 0, '#1565c0'); blk(0.66, 0.9, 0.17, 0.04, 0.1, 0, '#fafafa'); }
        else if (id === 'paper') { blk(0.75, 1.0, 0.02, 0, 0.15, 0, '#fdfdfd'); blk(0.55, 0.04, 0.025, 0, 0.4, 0, '#9e9e9e'); blk(0.55, 0.04, 0.025, 0, 0.28, 0, '#9e9e9e'); }
        else {
            // A vocabulary object: its Fluent 3D picture (the lesson's own art), else its emoji.
            const plane = B.CreatePlane('ep-pic', { size: 1.0 }, scene);
            plane.parent = root; plane.position.y = 0.2; plane.billboardMode = 7; plane.isPickable = false;
            const url = image || (FLUENT[id] ? fluentUrl(FLUENT[id]!) : '');
            plane.material = emojiMaterial(B, scene, emojiCache, emoji);
            if (url) {
                const tex = new B.Texture(url, scene, true, true, undefined, () => {
                    const m = new B.StandardMaterial('ep-pic-m', scene);
                    m.diffuseTexture = tex; m.emissiveTexture = tex; tex.hasAlpha = true; m.useAlphaFromDiffuseTexture = true;
                    m.disableLighting = true; m.backFaceCulling = false;
                    if (!plane.isDisposed()) plane.material = m;
                }, () => { /* keep the emoji */ });
            }
        }
        a.prop = root;
    }
    function dropProp(a: Actor) { a.prop?.dispose(false, false); a.prop = null; }
    function moveProp(from: Actor, to: Actor) {
        if (!from.prop) return;
        to.prop?.dispose(false, false);
        to.prop = from.prop; from.prop = null;
        to.prop.parent = to.rig.controls.handR;
    }

    /* ---- camera: eased toward a framing of where the actors are ---- */
    const cam = new B.UniversalCamera('ep-cam', new B.Vector3(0, headY, 4.6), scene);
    cam.minZ = 0.1; cam.maxZ = 600; cam.inputs.clear();
    let shot: Shot = 'wide';
    let speaking: 'A' | 'B' | null = null;
    let energy = 0;
    const camPos = cam.position.clone();
    const camTgt = new B.Vector3(0, headY - 0.45, 0);
    let camFov = 0.8;
    const aspect = () => engine.getRenderWidth() / Math.max(1, engine.getRenderHeight());
    function framing(): { pos: BJS.Vector3; target: BJS.Vector3; fov: number } {
        const vis = actors.filter(a => !a.hidden).map(a => a.rig.root.position);
        if (shot === 'follow' && set.car) {
            const c = set.car.position;
            return { pos: new B.Vector3(c.x * 0.6, headY + 0.6, 6.5), target: new B.Vector3(c.x, 0.9, c.z), fov: 0.85 };
        }
        if ((shot === 'a' || shot === 'b') && !of(shot === 'a' ? 'A' : 'B').hidden) {
            const meA = of(shot === 'a' ? 'A' : 'B');
            const me = meA.rig.root.position;
            const other = of(shot === 'a' ? 'B' : 'A').rig.root.position;
            const side = Math.sign(other.x - me.x) || 1;
            const h = me.y + headY - 0.18 - meA.rig.controls.sit * 0.25;
            return { pos: new B.Vector3(me.x + side * 1.9, h + 0.15, me.z + 2.0), target: new B.Vector3(me.x, h, me.z), fov: 0.6 };
        }
        const pts = vis.length ? vis : [new B.Vector3(0, 0, 0)];
        const minX = Math.min(...pts.map(p => p.x)), maxX = Math.max(...pts.map(p => p.x));
        const midZ = pts.reduce((s, p) => s + p.z, 0) / pts.length;
        const mid = (minX + maxX) / 2;
        const spread = maxX - minX;
        const dist = 3.4 + spread * 0.85;
        return { pos: new B.Vector3(mid * 0.8, headY + 0.05 + spread * 0.08, midZ + dist), target: new B.Vector3(mid, headY - 0.5, midZ), fov: 0.82 };
    }
    function stepCamera(dt: number, snap = false) {
        const f = framing();
        const r = snap || calm ? 1 : 1 - Math.exp(-dt * 2.6);
        camPos.addInPlace(f.pos.subtract(camPos).scale(r));
        camTgt.addInPlace(f.target.subtract(camTgt).scale(r));
        camFov += (f.fov - camFov) * r;
        cam.position.copyFrom(camPos);
        cam.setTarget(camTgt);
        cam.fov = aspect() < 1 ? Math.min(1.3, camFov * (1.15 / Math.max(0.55, aspect()))) : camFov;
    }
    stepCamera(0, true);

    /* ---- the beats ---- */
    const station = (name?: string): Station => stations[name || ''] ?? { x: 0, z: -1.4, face: PI };
    async function beat(bt: Beat): Promise<void> {
        const a = of(bt.actor);
        const other = of(bt.actor === 'A' ? 'B' : 'A');
        const st = station(bt.station);
        switch (bt.kind) {
            case 'enter': {
                const i = actors.indexOf(a);
                const [ox, oz] = outside(i);
                if (Math.abs(a.rig.root.position.x) < Math.abs(ox) - 0.5) a.rig.root.position.set(ox, 0, oz);
                const door = i === 0 ? set.doors.L : set.doors.R;
                if (indoor && door) {
                    // Open the door, walk in through it, close it behind.
                    opts.onSound?.('door');
                    await swingDoor(door, (i === 0 ? 1 : -1) * 1.55);
                    await walkTo(a, (i === 0 ? -1 : 1) * (WALL_X - 0.8), DOOR_Z);
                    void swingDoor(door, 0);
                }
                await walkTo(a, HOME[i]![0], HOME[i]![1]); await turnTo(a, i === 0 ? 0.55 : -0.55); break;
            }
            case 'wave': await armTo(a, 'R', -2.85, 1.1); restArm(a); break;
            case 'take': case 'use': {
                await walkTo(a, st.x, st.z); await turnTo(a, st.face);
                await armTo(a, 'R', -1.35, 0.45);
                if (bt.kind === 'use') { await armTo(a, 'R', -1.1, 0.3); await armTo(a, 'R', -1.4, 0.4); }
                giveProp(a, bt.prop?.emoji || '📦', bt.prop?.id, bt.prop?.image);
                await armTo(a, 'R', -0.75, 0.2);
                await goHome(a);
                await armTo(a, 'R', -1.55, 0.2);   // show it
                break;
            }
            case 'give': {
                if (!a.prop) break;
                const mid = (a.rig.root.position.x + other.rig.root.position.x) / 2;
                const side = Math.sign(a.rig.root.position.x - mid) || 1;
                await walkTo(a, mid + side * 0.55, 0.15);
                await turnTo(a, Math.atan2(other.rig.root.position.x - a.rig.root.position.x, 0));
                await Promise.all([armTo(a, 'R', -1.4, 0.35), armTo(other, 'R', -1.4, 0.35)]);
                moveProp(a, other);
                restArm(a); restArm(other);
                await goHome(a);
                break;
            }
            case 'show': if (!a.prop && bt.prop) giveProp(a, bt.prop.emoji, bt.prop.id, bt.prop.image); await armTo(a, 'R', -1.6, 1.2); restArm(a); break;
            case 'drink': case 'eat':
                if (!a.prop) giveProp(a, bt.prop?.emoji || '🥤', bt.prop?.id || (bt.kind === 'drink' ? 'water' : 'sandwich'), bt.prop?.image);
                await armTo(a, 'R', -2.45, 1.1);
                if (bt.kind === 'eat' && a.prop) a.prop.scaling.scaleInPlace(0.7);
                await armTo(a, 'R', -0.75, 0.3);
                // Finished with it: put it down, so the hands are free for what comes next.
                await wait(0.6); dropProp(a); restArm(a);
                break;
            case 'sit': {
                const seats = st.seats ?? [[HOME[actors.indexOf(a)]![0], -1.5, 0]];
                const seat = seats[Math.min(actors.indexOf(a), seats.length - 1)]!;
                await walkTo(a, seat[0], seat[1]); await turnTo(a, seat[2]);
                a.rig.controls.sit = 1; await wait(0.5); break;
            }
            case 'stand': if (a.rig.controls.sit > 0) { a.rig.controls.sit = 0; await wait(0.45); await goHome(a); } break;
            case 'point': {
                const dx = st.x - a.rig.root.position.x, dz = st.z - a.rig.root.position.z + (st.face === PI ? -1.5 : 0);
                await turnTo(a, Math.atan2(dx, dz));
                await armTo(a, 'R', -1.65, 1.6); restArm(a); await faceEachOther(); break;
            }
            case 'phone': giveProp(a, '📱', 'phone'); a.prop!.position.set(0.1, -0.25, 0.3); a.prop!.rotation.x = 0; a.rig.controls.armR = -2.75; break;
            case 'kick': {
                if (!set.ball) break;
                await walkTo(a, st.x, st.z + 0.5); await turnTo(a, PI);
                const ball = set.ball; let t = 0;
                await run(dt => { t += dt; a.rig.controls.walkPhase = PI * 0.5 * Math.min(1, t * 3); a.rig.controls.walk = t < 0.3 ? 1 : 0; return t > 0.35; });
                a.rig.controls.walk = 0;
                const z0 = ball.position.z; let u = 0;
                run(dt => { u = Math.min(1, u + dt / 2.2); ball.position.z = z0 - u * 15; ball.position.y = Math.sin(u * PI) * 2.2; ball.rotation.x -= dt * 9; return u >= 1; })
                    .then(() => wait(1.2)).then(() => { ball.position.set(0, 0, z0); });
                await goHome(a); break;
            }
            case 'drive': {
                if (!set.car) break;
                const car = set.car;
                await walkTo(a, st.x + (actors.indexOf(a) === 0 ? -0.5 : 0.4), st.z + 0.4);
                a.hidden = true; a.rig.root.setEnabled(false);
                if (actors.every(x => x.hidden)) {
                    const x0 = car.position.x; let u = 0;
                    await run(dt => { u = Math.min(1, u + dt / 5.5); car.position.x = x0 - Math.sin(u * PI) * 14; return u >= 1; });
                    car.position.x = x0;
                    for (const x of actors) { x.hidden = false; x.rig.root.setEnabled(true); }
                    await Promise.all(actors.map(goHome));
                }
                break;
            }
            case 'fly': {
                if (!set.plane) break;
                const p = set.plane; let u = 0; p.position.x = -90;
                run(dt => { u = Math.min(1, u + dt / 9); p.position.x = -90 + u * 180; p.position.y = 28 + Math.sin(u * PI) * 6; return u >= 1; });
                break;
            }
        }
    }
    async function perform(beats: Beat[]) {
        // A held phone goes down before the next line's business.
        for (const a of actors) if (a.rig.controls.armR !== null && a.rig.controls.armR < -2.5) { dropProp(a); restArm(a); }
        // One actor's actions happen in order (stand up, then fetch, then hand over); the two actors act at once.
        const mine = (who: 'A' | 'B') => [...beats.filter(b => b.actor === who && b.kind === 'stand'), ...beats.filter(b => b.actor === who && b.kind !== 'stand')];
        await Promise.all((['A', 'B'] as const).map(async who => { for (const b of mine(who)) await beat(b); }));
    }

    /* ---- render loop ---- */
    let clock = 0, last = 0, visible = true;
    engine.runRenderLoop(() => {
        const now = performance.now();
        if (!visible) return;
        const busy = speaking || tasks.length;
        const frameMs = (lite ? 1000 / 24 : 1000 / 30) * (busy ? 1 : 2);
        if (now - last < frameMs - 1) return;
        const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
        last = now; clock += dt;
        for (let i = tasks.length - 1; i >= 0; i--) if (tasks[i]!(dt)) tasks.splice(i, 1);
        stepCamera(dt);
        actors.forEach((a, i) => {
            const me = i === 0 ? 'A' : 'B';
            const other = actors[1 - i]!;
            const talking = speaking === me;
            if (talking && a.startedAt < 0) a.startedAt = clock;
            if (!talking) a.startedAt = -999;
            // A speaker looks at their partner, now and then at the audience; a listener watches the speaker.
            const toCamera = talking && Math.sin(clock * 0.35 + i * 2) > 0.6;
            const op = other.rig.root.position;
            a.rig.update({
                time: clock, energy: talking ? energy : 0, since: talking ? clock - a.startedAt : 0,
                lookAt: toCamera ? cam.position : new B.Vector3(op.x, op.y + headY - other.rig.controls.sit * 0.2, op.z),
                attention: speaking && !talking ? 1 : 0, motion,
            });
        });
        scene.render();
        if (!(canvas as any).__sfsPainted) (canvas as any).__sfsPainted = true;
    });
    const io = typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting) && !document.hidden; })
        : null;
    io?.observe(opts.hostEl);
    const onVis = () => { visible = !document.hidden; };
    document.addEventListener('visibilitychange', onVis);

    return {
        setSpeaking(who, level) { speaking = who; energy = Math.max(0, Math.min(1, level)); },
        cut(next) { shot = next; },
        perform,
        showWord(emoji, word, translation) { paint(emoji, word, translation); },
        showTitle(title) { paint('🎬', title, 'Self Study'); },
        resize() { engine.resize(); stepCamera(0, true); },
        dispose() {
            document.removeEventListener('visibilitychange', onVis);
            io?.disconnect();
            engine.stopRenderLoop();
            for (const a of actors) a.rig.dispose();
            scene.dispose();
            engine.dispose();
        },
    };
}
