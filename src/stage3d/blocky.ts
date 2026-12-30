/**
 * The cast as Roblox avatars, built on the Self-Study Roblox library's own R6
 * NPC rig (`library/assets.json`, exported by selfstudy_roblox).
 *
 * Why this replaced the sculpted people in `human.ts`:
 *  - It is a few dozen boxes per person instead of a sculpted, per-vertex
 *    shaded head and two hundred meshes: far cheaper to build and to draw, so
 *    six seats animate smoothly on a phone.
 *  - Every motion comes from the same pure functions in `figures.ts`
 *    (breath, sway, blink, jaw, nods, saccades, gestures), so the timing that
 *    `check:actors` verifies is exactly what plays.
 *  - It implements the same `FigureRig` contract, so every stage, the
 *    newscast and the voice plumbing are unchanged.
 *
 * Space: +Z is the direction the person faces (the library export mirrors
 * Roblox's -Z front onto +Z). Built in STUDS and scaled to metres by `k`.
 */
import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type * as BJS from './babylon';
import type { FigureBuildOptions, FigureRig, FigureState } from './human';
import {
    blink, breath, browRaise, gesture, headEmphasis, headRollEmphasis, jawOpen, listenNod,
    mouthPress, saccade, sway, torsoTwist, type FigureSpec, type Proportions,
} from './figures';
import type { Library, PartRow } from './library/kit';

/** What a scene can make a person do. Read every frame by update(). */
export interface BlockyControls {
    /** Anchors at the hands: parent a held prop here. */
    handR: TransformNode;
    handL: TransformNode;
    /** 0..1 how much of a walk cycle, and its phase in radians (advance it with distance). */
    walk: number;
    walkPhase: number;
    /** 0..1 seated. */
    sit: number;
    /** Arm pitch override in radians (-1.4 reach forward, -2.5 hand to mouth, -2.9 raised), or null. */
    armR: number | null;
    armL: number | null;
    /** Look where the body faces (walking), not at the lookAt target. */
    lookAhead: boolean;
}
export interface BlockyRig extends FigureRig { controls: BlockyControls }

/** R6 height in studs, ground to the crown of the head. */
const R6_HEIGHT = 5.28;
/** Which library NPC rig each person is built on (accessories come with it). */
const RIG_FOR: Record<string, string> = {
    marcus: 'quest_none', anchorMale: 'quest_none', omar: 'villager_none',
};

function darken(hex: string, f: number): string {
    const n = parseInt(hex.replace('#', ''), 16);
    const c = (s: number) => Math.round(((n >> s) & 255) * f).toString(16).padStart(2, '0');
    return `#${c(16)}${c(8)}${c(0)}`;
}

export function buildBlockyFigure(
    B: typeof BJS, scene: Scene, spec: FigureSpec, lib: Library, quality: 'high' | 'low' = 'high',
    options: FigureBuildOptions = {},
): BlockyRig {
    const k = spec.height / R6_HEIGHT;
    const wide = 0.94 + spec.build * 0.12;
    const female = spec.gender === 'female';
    const meshes: Mesh[] = [];
    const mats: PBRMaterial[] = [];
    const seg = quality === 'high' ? 1 : 0.6;

    const matCache = new Map<string, PBRMaterial>();
    function mat(hex: string, rough = 0.62, emissive = 0): PBRMaterial {
        const key = `${hex}|${rough}|${emissive}`;
        let m = matCache.get(key);
        if (!m) {
            m = new B.PBRMaterial(`bf-${spec.id}-${matCache.size}`, scene);
            m.albedoColor = B.Color3.FromHexString(hex);
            m.metallic = 0; m.roughness = rough;
            if (emissive) m.emissiveColor = B.Color3.FromHexString(hex).scale(emissive);
            matCache.set(key, m); mats.push(m);
        }
        return m;
    }

    const root = new B.TransformNode(`bfig-${spec.id}`, scene);
    const body = new B.TransformNode(`bfig-${spec.id}-body`, scene);
    body.parent = root;
    body.scaling.set(k * wide, k, k);

    function box(name: string, parent: TransformNode, w: number, h: number, d: number, x: number, y: number, z: number, hex: string, rough = 0.62): Mesh {
        const m = B.CreateBox(`${spec.id}-${name}`, { width: w, height: h, depth: d }, scene);
        m.parent = parent; m.position.set(x, y, z); m.material = mat(hex, rough); m.isPickable = false;
        meshes.push(m); return m;
    }
    function ball(name: string, parent: TransformNode, sx: number, sy: number, sz: number, x: number, y: number, z: number, hex: string, rough = 0.5): Mesh {
        const m = B.CreateSphere(`${spec.id}-${name}`, { diameter: 1, segments: Math.max(6, Math.round(12 * seg)) }, scene);
        m.parent = parent; m.position.set(x, y, z); m.scaling.set(sx, sy, sz); m.material = mat(hex, rough); m.isPickable = false;
        meshes.push(m); return m;
    }
    function node(name: string, parent: TransformNode, x: number, y: number, z: number): TransformNode {
        const n = new B.TransformNode(`${spec.id}-${name}`, scene);
        n.parent = parent; n.position.set(x, y, z); return n;
    }

    const skin = spec.skin;
    const jacket = spec.outfit.jacket;
    const trousers = darken(jacket, 0.62);

    /* ---- the rig: R6 joints ------------------------------------------- */
    const waist = node('waist', body, 0, 2, 0);          // torso pivots here
    const neck = node('neck', waist, 0, 2, 0);           // y = 4 studs
    const head = node('head', neck, 0, 0.65, 0);         // head centre y = 4.65
    const shoulderL = node('shL', waist, -1.5, 1.5, 0);
    const shoulderR = node('shR', waist, 1.5, 1.5, 0);
    const hipL = node('hipL', body, -0.5, 2, 0);
    const hipR = node('hipR', body, 0.5, 2, 0);

    /* Library rig rows, parented by rig part and re-coloured for this person. */
    const rigKey = RIG_FOR[spec.id] ?? 'villager_none';
    const npc = lib.npcs[rigKey] ?? lib.npcs.villager_none;
    const mainSeen = new Set<string>();
    const torsoMeshes: Mesh[] = [];
    for (const r of (npc?.parts ?? []) as PartRow[]) {
        const [shape, sx, sy, sz, px, py, pz, , , , ci, , alpha] = r;
        const part = r[13] ?? '';
        if (alpha > 0.9) continue;
        const isMain = !mainSeen.has(part) && ['Torso', 'Head', 'Left Arm', 'Right Arm', 'Left Leg', 'Right Leg'].includes(part);
        if (isMain) mainSeen.add(part);
        let parent: TransformNode; let ox = 0, oy = 0;
        switch (part) {
            case 'Torso': parent = waist; oy = 2; break;
            case 'Head': parent = head; oy = 4.65; break;
            case 'Left Arm': parent = shoulderL; ox = -1.5; oy = 3.5; break;
            case 'Right Arm': parent = shoulderR; ox = 1.5; oy = 3.5; break;
            case 'Left Leg': parent = hipL; ox = -0.5; oy = 2; break;
            case 'Right Leg': parent = hipR; ox = 0.5; oy = 2; break;
            default: continue;
        }
        const x = px - ox, y = py - oy, z = pz;
        if (isMain) {
            if (part === 'Head') continue; // built below, the Roblox "Head" mesh
            if (part === 'Torso') { torsoMeshes.push(box('torso', parent, sx, sy, sz, x, y, z, jacket, 0.72)); continue; }
            if (part.endsWith('Arm')) {
                // Sleeve plus a skin-coloured hand, the way a Roblox shirt reads.
                // Inset 2-3 cm from the torso's top and side faces: flush, the two
                // coplanar faces z-fight and the shoulders flicker as the arm sways.
                const out = part === 'Left Arm' ? -0.03 : 0.03;
                box(`${part}-sleeve`, parent, sx * 0.97, sy * 0.77, sz * 0.97, x + out, y + sy * 0.105, z, jacket, 0.72);
                box(`${part}-hand`, parent, sx * 0.96, sy * 0.22, sz * 0.96, x, y - sy * 0.39, z, skin, 0.5);
                continue;
            }
            box(part, parent, sx, sy, sz, x, y, z, trousers, 0.8);
            continue;
        }
        // Accessories from the library rig keep their colour, except the scarf,
        // which takes this person's accent: it is their one saturated colour.
        const lib0 = lib.colors[ci] ?? '#444444';
        const isScarf = part === 'Torso' && sy < 0.5 && py > 3.5;
        const hex = isScarf ? spec.outfit.accent : lib0;
        const m = shape === 1
            ? ball(`${part}-acc`, parent, sx, sy, sz, x, y, z, hex)
            : box(`${part}-acc`, parent, sx, sy, sz, x, y, z, hex);
        if (part === 'Torso') torsoMeshes.push(m);
    }

    /* Shirt and tie (or a necklace pendant) on the chest. */
    box('shirt', waist, 0.62, 0.95, 0.04, 0, 1.45, 0.515, spec.outfit.shirt, 0.6);
    if (!female) box('tie', waist, 0.2, 0.82, 0.05, 0, 1.36, 0.545, spec.outfit.accent, 0.5);
    else ball('pendant', waist, 0.16, 0.16, 0.08, 0, 1.38, 0.545, '#e8c169', 0.3);

    /* ---- the head: Roblox's rounded cylinder ---------------------------- */
    const cyl = B.CreateCylinder(`${spec.id}-headc`, { diameter: 1.2, height: 0.85, tessellation: Math.round(24 * seg) }, scene);
    const capT = B.CreateSphere(`${spec.id}-headt`, { diameter: 1.2, segments: Math.round(14 * seg) }, scene);
    capT.scaling.y = 0.42; capT.position.y = 0.42;
    const capB = capT.clone(`${spec.id}-headb`); capB.position.y = -0.42;
    const headMesh = B.Mesh.MergeMeshes([cyl, capT, capB], true, true) as Mesh;
    headMesh.parent = head; headMesh.material = mat(skin, 0.5); headMesh.isPickable = false;
    meshes.push(headMesh);
    // The neck, so the head never floats when it nods.
    box('neckblock', neck, 0.55, 0.3, 0.5, 0, 0.1, 0, skin, 0.5);

    /* Face: Roblox classic — dark oval eyes with a catchlight, brows, a mouth. */
    const eyes = node('eyes', head, 0, 0, 0);
    const eyeL = ball('eyeL', eyes, 0.15, 0.24, 0.06, -0.2, 0.08, 0.585, '#121212', 0.2);
    const eyeR = ball('eyeR', eyes, 0.15, 0.24, 0.06, 0.2, 0.08, 0.585, '#121212', 0.2);
    for (const e of [eyeL, eyeR]) {
        const glint = ball(`${e.name}-glint`, e, 0.35, 0.25, 0.5, 0.18, 0.25, 0.45, '#ffffff', 0.1);
        glint.material = mat('#ffffff', 0.1, 0.6);
    }
    const browL = box('browL', head, 0.24, 0.06, 0.05, -0.2, 0.3, 0.585, spec.hair, 0.7);
    const browR = box('browR', head, 0.24, 0.06, 0.05, 0.2, 0.3, 0.585, spec.hair, 0.7);
    // raised on the inside: a friendly face. The other way round everybody looked angry
    browL.rotation.z = 0.1; browR.rotation.z = -0.1;
    const mouth = ball('mouth', head, 0.32, 0.06, 0.06, 0, -0.24, 0.585, '#3a1010', 0.4);
    const smile = box('smile', head, 0.3, 0.035, 0.04, 0, -0.21, 0.6, darken(skin, 0.55), 0.6);

    /* Hair, as a Roblox hair accessory would sit. */
    const hair = node('hair', head, 0, 0, 0);
    const hc = spec.hair;
    box('hairTop', hair, 1.28, 0.34, 1.28, 0, 0.56, -0.02, hc, 0.8);
    box('hairBack', hair, 1.28, female ? 0.9 : 0.6, 0.3, 0, female ? 0.08 : 0.25, -0.5, hc, 0.8);
    box('hairFringe', hair, 1.1, 0.16, 0.2, 0, 0.5, 0.52, hc, 0.8);
    if (female) {
        const s = spec.hairStyle;
        if (s === 'long') {
            box('hairL', hair, 0.18, 1.5, 0.9, -0.62, -0.25, -0.12, hc, 0.8);
            box('hairR', hair, 0.18, 1.5, 0.9, 0.62, -0.25, -0.12, hc, 0.8);
            box('hairLong', hair, 1.28, 1.4, 0.26, 0, -0.45, -0.52, hc, 0.8);
        } else if (s === 'bob') {
            box('hairL', hair, 0.18, 0.9, 0.9, -0.62, 0.05, -0.1, hc, 0.8);
            box('hairR', hair, 0.18, 0.9, 0.9, 0.62, 0.05, -0.1, hc, 0.8);
        } else if (s === 'bun') {
            ball('bun', hair, 0.62, 0.62, 0.62, 0, 0.62, -0.5, hc, 0.8);
        }
    } else if (spec.hairStyle === 'wave') {
        box('quiff', hair, 0.9, 0.22, 0.5, 0.05, 0.72, 0.25, hc, 0.8);
    }

    /* ---- pose ------------------------------------------------------------ */
    const desk = options.pose === 'desk';
    // Arms rest forward on a desk, or hang with a slight bend.
    const restPitchL = desk ? -0.2 : -0.08;
    const restPitchR = desk ? -0.2 : -0.08;
    shoulderL.rotation.set(restPitchL, 0, 0.05);
    shoulderR.rotation.set(restPitchR, 0, -0.05);

    /* ---- what the stages read -------------------------------------------- */
    const headY = 4.65 * k;
    const proportions: Proportions = {
        headRadius: 0.62 * k, headY,
        neckRadius: 0.27 * k, neckY: 4.05 * k,
        shoulderY: 3.85 * k, shoulderHalfWidth: 1.0 * k * wide,
        chestDepth: 0.5 * k, waistY: 2.6 * k, waistHalfWidth: 1.0 * k * wide,
        hipY: 2.0 * k, upperArm: 1.0 * k, foreArm: 1.0 * k, armRadius: 0.5 * k,
        handLength: 0.45 * k, palmWidth: 0.5 * k, fingerLength: 0.2 * k,
    };
    const handRest = desk ? { y: options.handY ?? 1.0, z: options.handZ ?? 0.35 } : null;

    /* Merge every static part that shares a joint and a material into ONE mesh:
       ~45 boxes become ~12 draw calls per person. Animated parts stay separate. */
    const animated = new Set<Mesh>([eyeL, eyeR, browL, browR, mouth, smile, ...meshes.filter(x => x.parent === eyeL || x.parent === eyeR)]);
    const groups = new Map<string, Mesh[]>();
    for (const mm of meshes) {
        if (animated.has(mm) || !mm.parent || !mm.material) continue;
        const key = `${mm.parent.uniqueId}|${mm.material.uniqueId}`;
        (groups.get(key) ?? groups.set(key, []).get(key)!).push(mm);
    }
    for (const list of groups.values()) {
        if (list.length < 2) continue;
        const parent = list[0]!.parent;
        // Detach first: MergeMeshes bakes WORLD transforms, and we want the
        // parts in their joint's own space so the joint still moves them.
        for (const old of list) old.parent = null;
        const merged = B.Mesh.MergeMeshes(list, true, true);
        if (!merged) continue;
        merged.parent = parent; merged.isPickable = false;
        for (const old of list) meshes.splice(meshes.indexOf(old), 1);
        meshes.push(merged);
    }
    void torsoMeshes;

    /* Hand anchors: a prop parented here moves with the arm. */
    const handR = node('handR', shoulderR, 0, -1.6, 0.05);
    const handL = node('handL', shoulderL, 0, -1.6, 0.05);
    const controls: BlockyControls = { handR, handL, walk: 0, walkPhase: 0, sit: 0, armR: null, armL: null, lookAhead: false };

    const tmpInv = new B.Matrix();
    let lastT = -1, yawS = 0, pitchS = 0, armRS = restPitchR, armLS = restPitchL, sitS = 0;
    function update(state: FigureState): void {
        const t = state.time, m = state.motion, energy = state.energy, ph = spec.phase;
        const dt = lastT < 0 ? 0.016 : Math.max(0, Math.min(0.1, t - lastT)); lastT = t;
        const ease = (rate: number) => 1 - Math.exp(-rate * dt);
        const s = sway(t, ph);
        const br = breath(t, ph);
        waist.scaling.x = 1 + 0.012 * br * m;
        body.position.x = s.lean * m;
        body.rotation.y = torsoTwist(t, ph) * m * (1 - controls.walk);
        const g = gesture(t, ph, energy, state.since) * m * (1 - controls.walk);
        waist.rotation.x = 0.05 * g;               // lean in while speaking

        /* Legs: a walk cycle, or seated (R6 sits with the legs straight forward). */
        sitS += (controls.sit - sitS) * ease(6);
        const swing = Math.sin(controls.walkPhase) * 0.65 * controls.walk;
        hipL.rotation.x = swing - sitS * 1.5;
        hipR.rotation.x = -swing - sitS * 1.5;
        body.position.y = -sitS * 0.62 * k + Math.abs(Math.cos(controls.walkPhase)) * 0.025 * controls.walk;

        /*
          THE HEAD AIMS FROM ITS PARENT'S SPACE, NOT ITS OWN.
          Measured in the neck's own frame, the target already includes last
          frame's head turn, so each frame corrected the previous correction and
          the head flipped side to side every frame while anyone was speaking.
          The aim is also eased, so a change of target turns the head rather
          than snapping it.
        */
        let yawT = s.headYaw * m, pitchT = 0, eyeYaw = 0, eyePitch = 0;
        if (state.lookAt && !controls.lookAhead) {
            const parent = neck.parent as TransformNode;
            parent.computeWorldMatrix(true).invertToRef(tmpInv);
            const local = B.Vector3.TransformCoordinates(state.lookAt, tmpInv).subtract(neck.position);
            const flat = Math.sqrt(local.x * local.x + local.z * local.z) || 1e-3;
            const want = Math.atan2(local.x, local.z);
            const wantP = -Math.atan2(local.y - 0.65, flat);
            const hy = Math.max(-0.8, Math.min(0.8, want)) * 0.85;
            const hp = Math.max(-0.3, Math.min(0.3, wantP)) * 0.7;
            yawT += hy; pitchT = hp;
            eyeYaw = Math.max(-0.25, Math.min(0.25, want - hy));
            eyePitch = Math.max(-0.15, Math.min(0.15, wantP - hp));
        }
        yawS += (yawT - yawS) * ease(5);
        pitchS += (pitchT - pitchS) * ease(5);
        const pitch = pitchS + s.headPitch * m + headEmphasis(t, ph, energy) * m + listenNod(t, ph, state.attention ?? 0) * m;
        const roll = s.headRoll * m + headRollEmphasis(t, ph, energy) * m * 0.6;
        neck.rotation.set(pitch, yawS, roll);
        const sc = saccade(t, ph);
        eyes.position.x = Math.sin(eyeYaw + sc.yaw * m) * 0.16;
        eyes.position.y = -Math.sin(eyePitch + sc.pitch * m) * 0.12;

        // Blink: the dark ovals close vertically.
        const lid = 1 - blink(t, ph);
        eyeL.scaling.y = eyeR.scaling.y = 0.24 * Math.max(0.08, lid);
        // Brows lift on stressed words.
        const bl = browRaise(t, ph, energy) * m;
        browL.position.y = browR.position.y = 0.3 + 0.05 * bl;
        // Mouth: opens on the real speech energy; a pressed smile while listening.
        const jaw = jawOpen(t, ph, energy);
        const open = jaw > 0.02;
        mouth.isVisible = open;
        smile.isVisible = !open;
        mouth.scaling.y = 0.05 + 0.24 * jaw;
        mouth.scaling.x = 0.3 - 0.06 * jaw;
        smile.scaling.x = 1 - 0.25 * mouthPress(t, ph, energy);

        /* Arms: a scene action (reach, hold, drink, wave) overrides the gesture; else they swing on a walk or gesture on stress. */
        const walkSwing = -Math.sin(controls.walkPhase) * 0.5 * controls.walk;
        const rT = controls.armR ?? (desk ? restPitchR - 0.35 * g : restPitchR - 0.75 * g + walkSwing);
        const lT = controls.armL ?? (desk ? restPitchL - 0.18 * g * Math.sin(t * 1.7 + ph) : restPitchL - 0.3 * g * (0.5 + 0.5 * Math.sin(t * 1.3 + ph)) - walkSwing);
        armRS += (rT - armRS) * ease(controls.armR !== null ? 7 : 10);
        armLS += (lT - armLS) * ease(controls.armL !== null ? 7 : 10);
        shoulderR.rotation.x = armRS;
        shoulderL.rotation.x = armLS;
        shoulderR.rotation.z = controls.armR !== null ? -0.05 : -0.05 - 0.25 * g;
    }

    return {
        root, headHeight: headY, proportions, meshes, handRest, update, controls,
        dispose() {
            root.dispose(false, false);
            for (const mm of mats) mm.dispose();
        },
    };
}
