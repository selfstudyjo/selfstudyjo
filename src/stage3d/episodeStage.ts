/**
 * The set an educational episode is filmed on: two Roblox-avatar actors
 * (`blocky.ts`) in a place built from Self-Study Roblox library models
 * (`library/kit.ts`), a screen in the set that shows each new word with its
 * picture, and three cameras (wide, and a close-up on each actor).
 *
 * Built once per episode; per frame it only moves the actors and cuts the
 * camera. 30 fps while somebody speaks, 15 when nobody does.
 */
import type { Scene } from '@babylonjs/core/scene';
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import type { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type * as BJS from './babylon';
import { buildBlockyFigure } from './blocky';
import { figureById } from './figures';
import { loadBabylon, pickQuality, pixelRatio, reducedMotion } from './loader';
import { loadLibrary, PartBatcher, type Library } from './library/kit';
import type { EpisodeSet, Shot } from '@/utils/episode';

export interface EpisodeStage {
    /** Who is talking (A or B), and how loudly (0..1). */
    setSpeaking(who: 'A' | 'B' | null, energy: number): void;
    cut(shot: Shot): void;
    /** Put a word on the set's screen; null clears it to the episode title. */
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

function skyTexture(B: typeof BJS, scene: Scene, top: string, bottom: string): DynamicTexture {
    const tex = new B.DynamicTexture('ep-sky', { width: 8, height: 256 }, scene, false);
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 8, 256);
    tex.update(false);
    return tex;
}

/** The place, from library models. Actors stand at x = -/+0.6, z = 0, facing the camera (+Z). */
function buildSet(B: typeof BJS, scene: Scene, lib: Library, set: EpisodeSet, lite: boolean): { screenAt: BJS.Vector3; screenW: number } {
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
    let screenAt = new B.Vector3(0, 2.05, -2.85);
    let screenW = 1.7;

    if (!look.outdoor) {
        box(12, 0.1, 9, 0, -0.05, -0.5, look.floor);
        box(12, 4.2, 0.2, 0, 2.1, -3.0, look.wall);
        box(0.2, 4.2, 9, -5.5, 2.1, -0.5, look.wall);
        box(0.2, 4.2, 9, 5.5, 2.1, -0.5, look.wall);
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
            P('dining', 3.2, -0.6, Math.PI / 2, 0.85); P('fruit_bowl', 3.2, -0.6, 0, 1, 0.9); P('teapot', 2.5, -2.4, 0, 1, 1.05);
            if (!lite) P('plant_pot', 4.4, -2.2, 0, 1.3);
            screenAt = new B.Vector3(0, 2.4, -2.88); break;
        case 'cafe':
            P('cafe_table', -3, -1.2); P('cafe_table', 3, -1.2); P('counter', 0, -2.4); P('teapot', 0, -2.4, 0, 1, 1.05);
            P('plant_pot', -4.4, -2.2, 0, 1.3); P('plant_pot', 4.4, -2.2, 0, 1.3);
            break;
        case 'techoffice':
            P('desk_graphite', -2.8, -1.8); P('laptop', -2.8, -1.8, Math.PI, 1, 1.06); P('server_rack', 4, -2.4); P('server_rack', 4.8, -2.4);
            P('printer', -4.4, -2.3); P('chair_graphite', -2.8, -1.0, Math.PI); P('cubicle', 2.3, -1.9); P('plant_pot', -1.2, -2.4, 0, 1.2);
            break;
        case 'livingroom':
            P('sofa_classic', 0, -2.0); P('tv', -3.4, -2.4); P('bookshelf_classic', 3.6, -2.5); P('floor_lamp', 2.2, -2.3);
            P('plant_pot', -4.6, -2.2, 0, 1.3); if (!lite) P('clock', 0, -2.85, 0, 1, 2.8);
            screenAt = new B.Vector3(0, 2.6, -2.88); screenW = 1.4; break;
        case 'meeting':
            P('conference', 0, -1.2, 0, 0.9); P('whiteboard', -3.2, -2.6); P('chair_white', -1.6, -1.7, 0); P('chair_white', 1.6, -1.7, 0);
            P('water_cooler', 4.4, -2.4); P('plant_pot', -4.6, -2.2, 0, 1.3);
            break;
        case 'clinic':
            P('reception_white', -2.6, -1.9); P('water_cooler', 4.3, -2.4); P('chair_white', 2.4, -2.3, 0); P('chair_white', 3.2, -2.3, 0);
            P('plant_pot', -4.6, -2.2, 0, 1.3); P('cabinet', 0.8, -2.5); if (!lite) P('clock', 0, -2.85, 0, 1, 3.2);
            break;
        case 'classroom':
            P('whiteboard', -3.2, -2.6); P('bookshelf_classic', 4, -2.5); P('desk_oak', 2.2, -1.6, Math.PI, 0.85);
            P('desk_white', -2.6, 1.3, Math.PI, 0.75); P('desk_white', 2.6, 1.3, Math.PI, 0.75); P('school_chair', -2.6, 1.9, Math.PI); P('school_chair', 2.6, 1.9, Math.PI);
            P('clock', 2.2, -2.85, 0, 1, 3.1);
            break;
        case 'street':
            P('house', -9, -16, Math.PI); P('cottage', 6, -15, Math.PI); P('house', 16, -24, Math.PI);
            P('car', 7.5, -7, Math.PI / 2); P('street_lamp', -3.4, -3); P('street_lamp', 4.6, -3); P('bench', -2.2, -2.4);
            for (let i = 0; i < (lite ? 3 : 6); i++) P(i % 2 ? 'oak' : 'cherry', -12 + i * 5, -9, i, 0.8);
            screenAt = new B.Vector3(-2.6, 2.3, -2.6); screenW = 1.5; break;
        case 'park':
            P('goal', 0, -16, 0, 1.4); P('ball', 0.9, 1.2, 0, 1.4); P('bleachers', -9, -8, Math.PI / 2); P('team_bench', 4, -3);
            for (let i = 0; i < (lite ? 3 : 7); i++) P(i % 2 ? 'oak' : 'pine', -15 + i * 5, -22, i, 0.9);
            screenAt = new B.Vector3(3.2, 2.2, -2.6); screenW = 1.5; break;
        case 'forest':
            for (let i = 0; i < (lite ? 10 : 20); i++) P(['pine', 'oak', 'birch', 'pine_giant'][i % 4]!, ((i * 47) % 30) - 15, -5 - ((i * 29) % 25), i, 0.85);
            P('picnic', -2.6, -1.6); P('bush', 2.5, -2.2); P('bush', -4, -3);
            screenAt = new B.Vector3(2.8, 2.2, -2.6); screenW = 1.5; break;
    }
    b.finish();
    return { screenAt, screenW };
}

export async function createEpisodeStage(canvas: HTMLCanvasElement, opts: {
    set: EpisodeSet; cast: [string, string]; hostEl: HTMLElement;
}): Promise<EpisodeStage> {
    const [B, lib] = await Promise.all([loadBabylon(), loadLibrary()]);
    const quality = pickQuality();
    const lite = quality === 'low';
    const motion = reducedMotion() ? 0.35 : 1;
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

    const { screenAt, screenW } = buildSet(B, scene, lib, opts.set, lite);

    /* Actors, turned toward each other and opened to the camera. */
    const actors = opts.cast.map((id, i) => {
        const spec = figureById(id);
        const rig = buildBlockyFigure(B, scene, spec, lib, quality);
        rig.root.position.set(i === 0 ? -0.85 : 0.85, 0, 0);
        rig.root.rotation.y = i === 0 ? 0.55 : -0.55;
        return { rig, startedAt: -999 };
    });
    const headY = actors[0]!.rig.proportions.headY;

    /* The vocabulary screen. */
    const screenH = screenW * 9 / 16;
    const frame = B.CreateBox('ep-screen-frame', { width: screenW + 0.08, height: screenH + 0.08, depth: 0.06 }, scene);
    frame.position.copyFrom(screenAt);
    const fm = new B.PBRMaterial('ep-frame-m', scene); fm.albedoColor = B.Color3.FromHexString('#1c1f26'); fm.metallic = 0.3; fm.roughness = 0.4;
    frame.material = fm;
    const screen = B.CreatePlane('ep-screen', { width: screenW, height: screenH }, scene);
    // A plane's front faces -Z; the camera looks from +Z, so turn it round (else it reads mirrored).
    screen.rotation.y = Math.PI;
    screen.position.set(screenAt.x, screenAt.y, screenAt.z + 0.035);
    const tex = new B.DynamicTexture('ep-screen-tex', { width: 640, height: 360 }, scene, true);
    const sm = new B.StandardMaterial('ep-screen-m', scene);
    sm.disableLighting = true; sm.emissiveTexture = tex; sm.diffuseTexture = tex;
    screen.material = sm;
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    function paint(big: string, line1: string, line2: string) {
        const g = ctx.createLinearGradient(0, 0, 0, 360);
        g.addColorStop(0, '#16224a'); g.addColorStop(1, '#0b1226');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 640, 360);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (big) { ctx.font = '150px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; ctx.fillText(big, 320, 135); }
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${big ? 50 : 46}px "Segoe UI","Noto Sans","Noto Sans Arabic","Noto Sans CJK SC",sans-serif`;
        ctx.fillText(line1.slice(0, 32), 320, big ? 262 : 160, 600);
        ctx.fillStyle = '#9fb7ff';
        ctx.font = '32px "Segoe UI","Noto Sans","Noto Sans Arabic","Noto Sans CJK SC",sans-serif';
        ctx.fillText(line2.slice(0, 40), 320, big ? 318 : 230, 600);
        tex.update();
    }
    paint('🎬', 'Self Study', '');

    /* Cameras: wide two-shot, and a close-up on each actor from the far side. */
    const aspect = () => engine.getRenderWidth() / Math.max(1, engine.getRenderHeight());
    const cam: UniversalCamera = new B.UniversalCamera('ep-cam', new B.Vector3(0, headY - 0.1, 4.4), scene);
    cam.minZ = 0.1; cam.maxZ = 600; cam.inputs.clear();
    const shots: Record<Shot, { pos: BJS.Vector3; target: BJS.Vector3; fov: number }> = {
        wide: { pos: new B.Vector3(0, headY - 0.05, 4.6), target: new B.Vector3(0, headY - 0.45, 0), fov: 0.8 },
        a: { pos: new B.Vector3(1.1, headY + 0.02, 2.1), target: new B.Vector3(-0.85, headY - 0.18, 0), fov: 0.6 },
        b: { pos: new B.Vector3(-1.1, headY + 0.02, 2.1), target: new B.Vector3(0.85, headY - 0.18, 0), fov: 0.6 },
    };
    let shot: Shot = 'wide';
    let blend = 1;
    const from = { pos: shots.wide.pos.clone(), target: shots.wide.target.clone(), fov: 0.8 };
    function applyCam(k: number) {
        const s = shots[shot];
        const e = k * k * (3 - 2 * k);
        cam.position = B.Vector3.Lerp(from.pos, s.pos, e);
        cam.setTarget(B.Vector3.Lerp(from.target, s.target, e));
        // Keep the horizontal framing on narrow (phone) screens.
        const f = from.fov + (s.fov - from.fov) * e;
        cam.fov = aspect() < 1 ? Math.min(1.25, f * (1.15 / Math.max(0.55, aspect()))) : f;
    }
    applyCam(1);

    let speaking: 'A' | 'B' | null = null;
    let energy = 0;
    let clock = 0, last = 0, visible = true;
    engine.runRenderLoop(() => {
        const now = performance.now();
        if (!visible) return;
        const frameMs = (lite ? 1000 / 24 : 1000 / 30) * (speaking ? 1 : 2);
        if (now - last < frameMs - 1) return;
        const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
        last = now; clock += dt;
        if (blend < 1) { blend = Math.min(1, blend + dt / 0.7); applyCam(blend); }
        actors.forEach((a, i) => {
            const me = i === 0 ? 'A' : 'B';
            const other = actors[1 - i]!.rig.root.position;
            const talking = speaking === me;
            if (talking && a.startedAt < 0) a.startedAt = clock;
            if (!talking) a.startedAt = -999;
            // Speakers look at their partner, now and then at the audience; listeners watch the speaker.
            const toCamera = talking && Math.sin(clock * 0.45 + i) > 0.55;
            a.rig.update({
                time: clock, energy: talking ? energy : 0, since: talking ? clock - a.startedAt : 0,
                lookAt: toCamera ? cam.position : new B.Vector3(other.x, headY, other.z),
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
        cut(next) {
            if (next === shot) return;
            from.pos = cam.position.clone(); from.target = shots[shot].target.clone(); from.fov = shots[shot].fov;
            shot = next; blend = reducedMotion() ? 1 : 0; applyCam(blend);
        },
        showWord(emoji, word, translation) { paint(emoji, word, translation); },
        showTitle(title) { paint('🎬', title, 'Self Study'); },
        resize() { engine.resize(); applyCam(blend); },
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
