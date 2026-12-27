/**
 * The parts of a PC that move air, and the case with the openings they breathe
 * through: fans, power supplies, and cases with REAL holes (rear and top fan
 * grilles, the I/O cut-out, expansion slot covers, a bottom vent under the power
 * supply, a perforated front).
 *
 * Three facts everything here depends on:
 *
 *  - A FAN HAS A DIRECTION and it is visible. Air goes in on the open side (you
 *    see the blades and the bare hub) and leaves on the side with the struts and
 *    the motor sticker. `fan(kit, size, flow)` takes the direction the AIR moves,
 *    never a rotation, so a caller cannot mount one backwards by accident.
 *  - THE CASE LIES ON ITS SIDE: rear = -x, front = +x, top = -z, bottom = +z, and
 *    y runs from the motherboard tray (0) up to the side panel (h).
 *  - `fanSpots()` is the ONE place that says where a fan is screwed on. The scene
 *    mounts fans there and the case cuts its openings there, so an opening and
 *    its fan always line up. `fronts` matches front_positions() in app 11.
 */
import type * as THREE_NS from 'three';
import type { Kit, PartRow } from './models';

type V3 = [number, number, number];
export type Flow = '+x' | '-x' | '+y' | '-y' | '+z' | '-z';
export interface CaseDims { w: number; h: number; d: number }

const PLASTIC = 0x1c1f24;
const ALU = 0xc4c9cf;
/** Every case fan is 25 mm deep, whatever its diameter. */
export const FAN_DEPTH = 2.5;
const WALL = 0.35;

function addLabel(group: THREE_NS.Object3D, text: string, pos: V3) {
    (group.userData.labels ||= []).push({ text, pos });
}

export function flowVector(T: typeof THREE_NS, flow: Flow) {
    const s = flow[0] === '-' ? -1 : 1;
    return new T.Vector3(flow[1] === 'x' ? s : 0, flow[1] === 'y' ? s : 0, flow[1] === 'z' ? s : 0);
}

// ---------------------------------------------------------------------------
// Fans
// ---------------------------------------------------------------------------

const geos = new WeakMap<Kit, Map<string, THREE_NS.BufferGeometry>>();

function cached(k: Kit, key: string, make: () => THREE_NS.BufferGeometry) {
    let m = geos.get(k);
    if (!m) { m = new Map(); geos.set(k, m); }
    let g = m.get(key);
    if (!g) { g = make(); m.set(key, g); }
    // The scene disposes geometries when it redraws, so hand out a copy.
    return g.clone();
}

/** Swept, twisted blades that push air along +y when the rotor turns about +y. */
function bladesGeometry(k: Kit, r0: number, r1: number, h: number, n: number) {
    return cached(k, `blades:${r0}:${r1}:${h}:${n}`, () => {
        const pos: number[] = [];
        const idx: number[] = [];
        const NR = 5, NC = 4;
        for (let b = 0; b < n; b++) {
            const base = (b / n) * Math.PI * 2;
            const first = pos.length / 3;
            for (let i = 0; i <= NR; i++) {
                const t = i / NR;
                const r = r0 + (r1 - r0) * t;
                const chord = ((Math.PI * 2) / n) * (0.72 + 0.16 * t);
                const amp = (h / 2) * (1 - 0.35 * t);
                for (let j = 0; j <= NC; j++) {
                    const u = j / NC;
                    const a = base - 0.42 * t * t + chord * (u - 0.5);
                    // Low at the leading edge, high at the trailing one.
                    pos.push(Math.cos(a) * r, (u - 0.5) * 2 * amp - 0.12 * h * Math.sin(Math.PI * u), Math.sin(a) * r);
                }
            }
            const row = NC + 1;
            for (let i = 0; i < NR; i++) for (let j = 0; j < NC; j++) {
                const p = first + i * row + j;
                idx.push(p, p + 1, p + row, p + 1, p + row + 1, p + row);
            }
        }
        const g = new k.T.BufferGeometry();
        g.setAttribute('position', new k.T.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        return g;
    });
}

function roundedSquare(T: typeof THREE_NS, s: number, r: number) {
    const a = s / 2;
    const p = new T.Shape();
    p.moveTo(-a + r, -a);
    p.lineTo(a - r, -a); p.absarc(a - r, -a + r, r, -Math.PI / 2, 0, false);
    p.lineTo(a, a - r); p.absarc(a - r, a - r, r, 0, Math.PI / 2, false);
    p.lineTo(-a + r, a); p.absarc(-a + r, a - r, r, Math.PI / 2, Math.PI, false);
    p.lineTo(-a, -a + r); p.absarc(-a + r, -a + r, r, Math.PI, Math.PI * 1.5, false);
    return p;
}

export interface FanLook {
    /** case = the square 25 mm frame with screw holes; bare = blades in a ring
     *  (inside a graphics card, a power supply or a stock cooler). */
    frame?: 'case' | 'bare';
    color?: number;
    blade?: number;
    rgb?: boolean;
    depth?: number;
}

/** A fan centred on the origin whose AIR moves along `flow`. */
export function fan(k: Kit, size: number, flow: Flow, look: FanLook = {}): THREE_NS.Group {
    const T = k.T;
    const inner = new T.Group();
    const frame = look.frame || 'bare';
    const color = look.color ?? PLASTIC;
    const depth = look.depth ?? (frame === 'case' ? FAN_DEPTH : Math.min(1.6, size * 0.17));
    const frameM = k.mat('fanframe', color, 0.08, 0.55);
    const R = size * 0.465;
    if (frame === 'case') {
        const body = cached(k, `fanbody:${size}:${depth}`, () => {
            const s = roundedSquare(T, size, size * 0.05);
            const hole = new T.Path();
            hole.absarc(0, 0, R, 0, Math.PI * 2, true);
            s.holes.push(hole);
            const c = size * 0.4375;   // 105 mm hole spacing on a 120 mm fan
            for (const x of [-c, c]) for (const y of [-c, c]) {
                const h = new T.Path();
                h.absarc(x, y, size * 0.018, 0, Math.PI * 2, true);
                s.holes.push(h);
            }
            const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 24 });
            g.translate(0, 0, -depth / 2);
            g.rotateX(-Math.PI / 2);
            return g;
        });
        const m = new T.Mesh(body, frameM);
        m.castShadow = true;
        inner.add(m);
    } else {
        const ring = new T.Mesh(new T.CylinderGeometry(R * 1.03, R * 1.03, depth, 40, 1, true), k.mat('fanring', color, 0.1, 0.5, { side: T.DoubleSide }));
        inner.add(ring);
    }
    const rotor = new T.Group();
    const hubR = size * 0.155;
    rotor.add(new T.Mesh(new T.CylinderGeometry(hubR, hubR, depth * 0.72, 28), k.mat('hub', 0x26292e, 0.15, 0.45)));
    rotor.add(new T.Mesh(bladesGeometry(k, hubR * 0.98, R * 0.965, depth * 0.62, frame === 'case' ? 7 : 9),
        k.mat('blade', look.blade ?? (look.rgb ? 0xdfe5ee : 0x3a3f46), 0.05, 0.42,
            { side: T.DoubleSide, ...(look.rgb ? { emissive: 0x7a2cff, emissiveIntensity: 0.55 } : {}) })));
    rotor.userData.spin = true;
    inner.add(rotor);
    // The exhaust side: struts that hold the motor, and its sticker.
    const y = depth / 2 - 0.12;
    for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2 + 0.18;
        const strut = new T.Mesh(new T.BoxGeometry(R - hubR * 0.9, 0.16, size * 0.028), frameM);
        strut.position.set(Math.cos(a) * (R + hubR) / 2, y, Math.sin(a) * (R + hubR) / 2);
        strut.rotation.y = -a;
        inner.add(strut);
    }
    const motor = new T.Mesh(new T.CylinderGeometry(hubR * 1.04, hubR * 1.04, 0.2, 28), frameM);
    motor.position.y = y;
    inner.add(motor);
    const sticker = new T.Mesh(new T.CircleGeometry(hubR * 0.86, 28), k.mat('fansticker', 0xc9ced6, 0.35, 0.4));
    sticker.rotation.x = -Math.PI / 2;
    sticker.position.y = y + 0.105;
    inner.add(sticker);
    inner.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), flowVector(T, flow));
    const g = new T.Group();
    g.add(inner);
    return g;
}

/** Blue = air coming in, red = warm air leaving. Points along local +y. */
export function airArrow(k: Kit, len: number, intake: boolean): THREE_NS.Group {
    const T = k.T;
    const g = new T.Group();
    const m = k.mat(intake ? 'air_in' : 'air_out', intake ? 0x3aa0ff : 0xff5a4d, 0, 0.4,
        { emissive: intake ? 0x0b3c80 : 0x801010, emissiveIntensity: 0.9, transparent: true, opacity: 0.85 });
    const shaft = new T.Mesh(new T.CylinderGeometry(len * 0.055, len * 0.055, len * 0.7, 12), m);
    shaft.position.y = len * 0.35;
    const tip = new T.Mesh(new T.ConeGeometry(len * 0.14, len * 0.3, 16), m);
    tip.position.y = len * 0.85;
    g.add(shaft, tip);
    g.traverse((o: any) => { o.userData.airArrow = true; });
    return g;
}

export function arrowAlong(k: Kit, len: number, flow: Flow, intake: boolean, from: V3): THREE_NS.Group {
    const a = airArrow(k, len, intake);
    a.quaternion.setFromUnitVectors(new k.T.Vector3(0, 1, 0), flowVector(k.T, flow));
    a.position.set(from[0], from[1], from[2]);
    return a;
}

/** A case fan, its air moving along `flow`, with the moulded arrow of a real frame. */
export function caseFanModel(k: Kit, part: PartRow, intake = true, flow: Flow = '+y'): THREE_NS.Group {
    const T = k.T;
    const g = new T.Group();
    const size = (part.spec.size || 120) / 10;
    const noctua = String(part.brand).includes('Noctua');
    const inner = new T.Group();
    inner.add(fan(k, size, '+y', {
        frame: 'case', rgb: !!part.spec.rgb,
        color: part.spec.rgb ? 0x202329 : noctua ? 0xd9c3a0 : PLASTIC,
        blade: part.spec.rgb ? undefined : noctua ? 0x6b3f2b : 0x3a3f46,
    }));
    // Rubber corner pads and the two arrows moulded into the frame: airflow and rotation.
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
        inner.add(k.box(size * 0.1, FAN_DEPTH + 0.12, size * 0.1, k.mat('fanpad', noctua ? 0x7a4a35 : 0x30343a, 0, 0.9), x * size * 0.44, -FAN_DEPTH / 2 - 0.06, z * size * 0.44));
    }
    const mark = k.mat('fan_mark', 0xeef2f6, 0, 0.5);
    inner.add(k.box(0.14, 1.2, 0.06, mark, size * 0.25, -0.7, size * 0.5));
    const head = new T.Mesh(new T.ConeGeometry(0.26, 0.45, 4), mark);
    head.position.set(size * 0.25, 0.72, size * 0.5);
    inner.add(head);
    const a = airArrow(k, size * 0.8, intake);
    a.position.y = FAN_DEPTH / 2 + 0.2;
    inner.add(a);
    inner.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), flowVector(T, flow));
    g.add(inner);
    addLabel(g, `${part.name} - ${part.spec.rpm} rpm, ${part.spec.conn} header`, [0, size * 0.6, 0]);
    addLabel(g, intake ? 'Open side: air goes IN here' : 'Struts and sticker: air comes OUT here', [0, -size * 0.45, 0]);
    return g;
}

// ---------------------------------------------------------------------------
// Perforated metal
// ---------------------------------------------------------------------------

/** A sheet of honeycomb holes you can really see through (alpha-tested). */
export function perforated(k: Kit, w: number, h: number, color: number, cell = 0.62): THREE_NS.Mesh {
    const T = k.T;
    const hex = '#' + color.toString(16).padStart(6, '0');
    const tex = k.tex(`perf:${color}`, 128, 222, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        g.fillStyle = hex;
        g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'destination-out';
        const r = W * 0.43;
        const at = (cx: number, cy: number) => {
            g.beginPath();
            for (let i = 0; i < 6; i++) {
                const a = Math.PI / 6 + (i * Math.PI) / 3;
                g.lineTo(cx + Math.cos(a) * r * 1.06, cy + Math.sin(a) * r * 1.06);
            }
            g.closePath();
            g.fill();
        };
        for (const x of [0, W]) for (const y of [0, H]) at(x, y);
        at(W / 2, H / 2);
        g.globalCompositeOperation = 'source-over';
    });
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    const geo = new T.PlaneGeometry(w, h);
    const uv = geo.attributes.uv as THREE_NS.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / cell, (uv.getY(i) * h) / (cell * 1.732));
    let m = perfMats.get(tex);
    if (!m) {
        m = new T.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: T.DoubleSide, metalness: 0.5, roughness: 0.5 });
        perfMats.set(tex, m);
    }
    return new T.Mesh(geo, m);
}
const perfMats = new WeakMap<object, THREE_NS.Material>();

/** The round honeycomb grille behind a fan opening. */
function grille(k: Kit, r: number, color: number): THREE_NS.Mesh {
    const sheet = perforated(k, r * 2, r * 2, color);
    const T = k.T;
    const geo = new T.CircleGeometry(r, 40);
    const uv = geo.attributes.uv as THREE_NS.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * r * 2) / 0.62, (uv.getY(i) * r * 2) / (0.62 * 1.732));
    sheet.geometry.dispose();
    sheet.geometry = geo;
    return sheet;
}

type Hole = { x: number; y: number; r: number } | { x: number; y: number; w: number; h: number };

/** A steel sheet with holes, in the local XY plane (x across, y up from 0). */
function sheet(k: Kit, w: number, h: number, holes: Hole[], m: THREE_NS.Material, t = WALL): THREE_NS.Mesh {
    const T = k.T;
    const s = new T.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
    for (const o of holes) {
        const p = new T.Path();
        if ('r' in o) p.absarc(o.x, o.y, o.r, 0, Math.PI * 2, true);
        else {
            const x0 = Math.max(-w / 2 + 0.15, o.x - o.w / 2), x1 = Math.min(w / 2 - 0.15, o.x + o.w / 2);
            const y0 = Math.max(0.12, o.y - o.h / 2), y1 = Math.min(h - 0.12, o.y + o.h / 2);
            if (x1 <= x0 || y1 <= y0) continue;
            p.moveTo(x0, y0); p.lineTo(x0, y1); p.lineTo(x1, y1); p.lineTo(x1, y0); p.closePath();
        }
        s.holes.push(p);
    }
    const g = new T.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 28 });
    g.translate(0, 0, -t / 2);
    const mesh = new T.Mesh(g, m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}

// ---------------------------------------------------------------------------
// Power supply
// ---------------------------------------------------------------------------

/**
 * A power supply on the desk, fan up. Local -z is the end that shows at the back
 * of the PC (grille, mains inlet, switch), local +z the end the cables leave from,
 * +y the fan. `outward` = the fan faces its vent (see psuPose in the scene).
 */
export function psu(k: Kit, part: PartRow): THREE_NS.Group {
    const T = k.T;
    const s = part.spec;
    const g = new T.Group();
    const sfx = s.form === 'SFX';
    const [w, h, d] = sfx ? [12.5, 6.35, 10] : [15, 8.6, 14];
    const paint = k.mat('psu', 0x1a1c20, 0.6, 0.45);
    const lbl = k.label(part.id, [`${s.watts} W`, part.brand, `80 PLUS ${String(s.rating).toUpperCase()}${s.atx3 ? '  ATX 3.1' : ''}`], '#16181c', '#f2f2f2');
    // Five steel sides; the sixth (the fan side) has a round opening.
    g.add(k.box(w, 0.12, d, paint, 0, 0, 0));
    g.add(k.box(0.12, h, d, paint, -w / 2 + 0.06, 0, 0));
    g.add(k.box(0.12, h, d, paint, w / 2 - 0.06, 0, 0));
    g.add(k.box(w, h, 0.12, paint, 0, 0, d / 2 - 0.06));
    const label = new T.Mesh(new T.PlaneGeometry(d * 0.86, h * 0.8), new T.MeshStandardMaterial({ map: lbl, roughness: 0.5, metalness: 0.3 }));
    // The right way up when the supply stands in a case and you look down at it.
    label.rotation.set(0, Math.PI / 2, Math.PI, 'YXZ');
    label.position.set(w / 2 + 0.01, h / 2, 0);
    g.add(label);
    const fs = Math.min(sfx ? 9 : 12.5, d - 1.2);
    const lid = sheet(k, w, d, [{ x: 0, y: d / 2, r: fs * 0.47 }], paint, 0.12);
    lid.rotation.x = -Math.PI / 2;
    lid.position.set(0, h - 0.06, d / 2);
    g.add(lid);
    // The fan pulls air INTO the supply.
    const f = fan(k, fs, '-y', { depth: 1.8 });
    f.position.y = h - 1.1;
    g.add(f);
    const wire = k.mat('guard', 0x9aa1a9, 0.9, 0.3);
    for (let i = 1; i <= 5; i++) {
        const ring = new T.Mesh(new T.TorusGeometry((fs * 0.46 * i) / 5, 0.055, 6, 40), wire);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = h + 0.03;
        g.add(ring);
    }
    for (const a of [Math.PI / 4, -Math.PI / 4]) {
        const bar = k.box(fs * 0.98, 0.08, 0.1, wire, 0, h - 0.01, 0);
        bar.rotation.y = a;
        g.add(bar);
    }
    // Rear: honeycomb exhaust, C14 mains inlet and the rocker switch.
    const back = perforated(k, w - 0.2, h - 0.2, 0x202328);
    back.position.set(0, h / 2, -d / 2 + 0.02);
    g.add(back);
    for (const [x, y, bw, bh] of [[0, 0, w, 0.3], [0, h - 0.3, w, 0.3], [-w / 2 + 0.15, 0, 0.3, h], [w / 2 - 0.15, 0, 0.3, h]]) {
        g.add(k.box(bw, bh, 0.1, paint, x, y, -d / 2));
    }
    const ix = w / 2 - 2.5;
    g.add(k.box(3.4, h * 0.86, 0.14, paint, ix, h * 0.07, -d / 2 - 0.02));
    g.add(k.box(2.6, 1.9, 0.22, k.mat('inlet', 0x0c0d0f, 0.1, 0.8), ix, h * 0.52, -d / 2 - 0.06));
    for (const x of [-0.65, 0, 0.65]) g.add(k.box(0.14, 0.7, 0.12, k.mat('prong', 0xd9dde2, 0.95, 0.25), ix + x, h * 0.52 + (x ? 0.45 : 0.85), -d / 2 - 0.15));
    g.add(k.box(1.3, 1.7, 0.2, k.mat('rockerf', 0x0c0d0f, 0.1, 0.8), ix, h * 0.16, -d / 2 - 0.06));
    const rocker = k.box(1.0, 1.4, 0.24, k.mat('rocker', 0xb3262a, 0.1, 0.45), ix, h * 0.18, -d / 2 - 0.14);
    rocker.rotation.x = 0.12;
    g.add(rocker);
    // Front: modular sockets, or the fixed bundle of cables.
    const black = k.mat('psusock', 0x0c0d0f, 0.1, 0.7);
    if (s.modular === 'full') {
        for (let r = 0; r < (sfx ? 2 : 3); r++) for (let c = 0; c < 4; c++) {
            g.add(k.box(2.4, 1.1, 0.18, black, -w / 2 + 2.2 + c * (w - 4.4) / 3, 1 + r * 2.2, d / 2 + 0.05));
        }
    } else {
        const grommet = new T.Mesh(new T.TorusGeometry(1.5, 0.3, 10, 24), black);
        grommet.position.set(-w / 2 + 3.2, h * 0.6, d / 2);
        g.add(grommet);
        for (let i = 0; i < 6; i++) {
            const c = k.cyl(0.42, 2.4, k.mat('sleeve', 0x15171a, 0.1, 0.8), 0, 0, 0, 10);
            c.rotation.x = Math.PI / 2;
            c.position.set(-w / 2 + 2.4 + (i % 3) * 0.85, h * 0.6 - 0.45 + Math.floor(i / 3) * 0.9, d / 2 + 1);
            g.add(c);
        }
    }
    addLabel(g, 'Rear: mains inlet and rocker switch (I = on, O = off)', [ix, h * 0.7, -d / 2 - 0.3]);
    addLabel(g, 'Honeycomb exhaust: warm air leaves the PC here', [-w / 4, h / 2, -d / 2 - 0.2]);
    addLabel(g, `${s.modular === 'full' ? 'Fully modular' : 'Fixed'} cables: 24-pin, EPS, PCIe${s.hpwr ? ', 12VHPWR' : ''}, SATA`, [0, h / 2, d / 2 + 0.6]);
    addLabel(g, 'Fan side: pulls cool air in - face it to the vent', [0, h + 0.6, 0]);
    return g;
}

// ---------------------------------------------------------------------------
// Case
// ---------------------------------------------------------------------------

/** Same rule as front_positions() in app 11's hardware engine. */
export function frontPositions(depth: number): number {
    return Math.max(1, Math.min(3, Math.floor((depth - 1.5) / 13)));
}

export interface FanSpot { pos: V3; face: 'front' | 'rear' | 'top' }

/** Where each fan is screwed on, inside a case of these dimensions. */
export function fanSpots(c: CaseDims, builtin = 0): Record<string, FanSpot> {
    const out: Record<string, FanSpot> = {};
    const half = FAN_DEPTH / 2 + 0.05;
    const n = Math.max(frontPositions(c.d), Math.min(3, builtin));
    const pitch = Math.min(14.2, (c.d - 1.5) / n);
    for (let i = 0; i < n; i++) out[`fan_front${i + 1}`] = { pos: [c.w / 2 - half, c.h / 2, -c.d / 2 + 0.75 + pitch * (i + 0.5)], face: 'front' };
    // Beside the I/O ports, not over them: that is why it sits toward the side panel.
    const ry = Math.min(c.h - 6.8, Math.max(c.h / 2, 11.9));
    out.fan_rear1 = { pos: [-c.w / 2 + half, ry, -c.d / 2 + 9.3], face: 'rear' };
    // Clear of the memory and the board edge for the same reason.
    const ty = Math.max(c.h / 2, c.h - 7.2);
    for (let i = 0; i < 2; i++) out[`fan_top${i + 1}`] = { pos: [-c.w / 2 + 11 + i * 14, ty, -c.d / 2 + half], face: 'top' };
    return out;
}

/** The way air must move through a fan at this spot. */
export function flowAt(face: FanSpot['face'], intake: boolean): Flow {
    if (face === 'front') return intake ? '-x' : '+x';
    if (face === 'rear') return intake ? '+x' : '-x';
    return intake ? '+z' : '-z';
}

export interface CaseContent {
    closed?: boolean;
    /** An AIO radiator stands behind the front openings. */
    frontRad?: boolean;
    /** Slots with a card in them: [z of the slot, slots it covers]. */
    cards?: [number, number][];
    /** z of the first expansion slot, from the board. */
    firstSlot?: number;
    /** Height of the board above the tray. */
    boardY?: number;
}

/**
 * The case LYING ON ITS SIDE (how a technician builds), interior box
 * x in [-w/2, w/2], y in [0, h], z in [-d/2, d/2]. Every part the scene places
 * is kept inside this box. `closed` fits the side panel on top.
 */
export function caseModel(k: Kit, part: PartRow, inner: CaseDims, what: CaseContent = {}): THREE_NS.Group {
    const T = k.T;
    const s = part.spec || {};
    const g = new T.Group();
    const color = String(s.color || (part.year < 2010 ? 'beige' : 'black'));
    const base = ({ black: 0x1b1e23, white: 0xe9ebee, beige: 0xd8d2c0, silver: 0xb9bec5, walnut: 0x1f2124 } as Record<string, number>)[color] ?? 0x1b1e23;
    const mesh = ({ black: 0x24282e, white: 0xd4d8dd, beige: 0xc3bca8, silver: 0x8f959d, walnut: 0x24282e } as Record<string, number>)[color] ?? 0x24282e;
    const trim = color === 'white' ? 0xd5d8dc : color === 'beige' ? 0xc8c1ad : 0x2b2f35;
    const steel = k.mat('case_steel_' + color, base, 0.55, 0.45);
    const W = inner.w, H = inner.h, D = inner.d, t = WALL;
    const panel = String(s.panel || 'steel');
    const open = panel === 'open';
    const builtin = Math.min(3, Number(s.fans || 0));
    const spots = fanSpots(inner, builtin);
    const hole = 5.75;

    // Motherboard tray (the floor while lying) with cable grommets and standoffs.
    // Its inner face stands just above the desk: level with it the two flicker.
    g.add(k.rbox(W + 2 * t, t, D + 2 * t, 0.15, steel, 0, -t + 0.12, 0));
    for (let i = 0; i < 3; i++) g.add(k.box(1.4, 0.06, 5.2, k.mat('grommet', 0x0d0e10, 0.1, 0.95), W / 2 - 9.5, 0.12, -D / 2 + 8 + i * 9));

    if (!open) {
        // ---- rear: I/O cut-out, fan grille, slot covers, power supply opening
        const rear: Hole[] = [];
        const Z = (z: number) => -z;    // the sheet is turned so its x runs along -z
        const by = what.boardY ?? 1.2;
        rear.push({ x: Z(-D / 2 + 10.4), y: by + 2.1, w: 15.8, h: 4.5 });
        const rs = spots.fan_rear1.pos;
        rear.push({ x: Z(rs[2]), y: rs[1], r: Math.min(hole, H - rs[1] - 0.4) });
        const first = what.firstSlot ?? -D / 2 + 20.5;
        const psuTop = D / 2 - 9.1;
        const count = Math.max(1, Math.min(7, Math.floor((psuTop - first + 0.9) / 2.03)));
        const slotH = Math.min(11.4, H - by - 1.6);
        rear.push({ x: Z(first - 0.95 + (count * 2.03) / 2), y: by + 0.5 + slotH / 2, w: count * 2.03, h: slotH });
        rear.push({ x: Z(D / 2 - 4.5), y: 7.9, w: 8.4, h: Math.min(14.6, H - 1) });
        const wall = sheet(k, D, H, rear, steel);
        wall.rotation.y = Math.PI / 2;
        wall.position.x = -W / 2 - t / 2;
        g.add(wall);
        const gr = grille(k, Math.min(hole, H - rs[1] - 0.4), mesh);
        gr.rotation.y = Math.PI / 2;
        gr.position.set(-W / 2 - t / 2, rs[1], rs[2]);
        g.add(gr);
        const cover = k.mat('slotcover', color === 'white' ? 0xdfe2e6 : 0x3a3f46, 0.8, 0.4);
        for (let i = 0; i < count; i++) {
            const z = first - 0.95 + (i + 0.5) * 2.03;
            if ((what.cards || []).some(([cz, n]) => z > cz - 1.1 && z < cz - 1.0 + n * 2.03)) continue;
            g.add(k.box(0.12, slotH, 1.8, cover, -W / 2 - t / 2, by + 0.5, z));
            for (let q = 0; q < 5; q++) g.add(k.box(0.14, slotH * 0.12, 0.7, k.mat('slotvent', 0x08090b, 0, 1), -W / 2 - t / 2, by + 1.2 + q * slotH * 0.18, z));
        }
        // ---- top: two fan openings under a magnetic dust filter
        const tops = [spots.fan_top1, spots.fan_top2].filter(p => p.pos[0] + hole < W / 2);
        const topWall = sheet(k, W, H, tops.map(p => ({ x: p.pos[0], y: p.pos[1], r: Math.min(hole, H - p.pos[1] - 0.4) })), steel);
        topWall.position.z = -D / 2 - t / 2;
        g.add(topWall);
        for (const p of tops) {
            const m = grille(k, Math.min(hole, H - p.pos[1] - 0.4), mesh);
            m.position.set(p.pos[0], p.pos[1], -D / 2 - t / 2);
            g.add(m);
        }
        // ---- bottom: the vent the power supply breathes through, and the feet
        const vr = Math.min(5.9, H / 2 - 1);
        const bottom = sheet(k, W, H, [{ x: -W / 2 + 7.3, y: 7.9, r: vr }], steel);
        bottom.position.z = D / 2 + t / 2;
        g.add(bottom);
        const bg = grille(k, vr, mesh);
        bg.position.set(-W / 2 + 7.3, 7.9, D / 2 + t / 2);
        g.add(bg);
        for (const x of [-W / 2 + 3.5, W / 2 - 3.5]) for (const y of [2.2, H - 2.2]) {
            const foot = k.cyl(1.5, 1.1, k.mat('foot', 0x0f1114, 0.1, 0.95), 0, 0, 0, 24);
            foot.rotation.x = Math.PI / 2;
            foot.position.set(x, y, D / 2 + t + 0.55);
            g.add(foot);
        }
        // ---- front: the steel frame the fans screw to, then the panel people see
        const fronts = Object.entries(spots).filter(([id]) => id.startsWith('fan_front')).map(([, v]) => v.pos);
        const fr = Math.min(hole, H / 2 - 0.6);
        const frame = sheet(k, D, H, fronts.map(p => ({ x: Z(p[2]), y: p[1], r: fr })), steel);
        frame.rotation.y = Math.PI / 2;
        frame.position.x = W / 2 + t / 2;
        g.add(frame);
        frontPanel(k, g, color, base, mesh, W / 2 + t, H, D, fronts, fr);
        addLabel(g, 'Front: cool air is drawn in through these openings', [W / 2 + 1.6, H * 0.55, 0]);
        addLabel(g, 'Rear I/O cut-out', [-W / 2 - 0.5, 4, -D / 2 + 10.4]);
        addLabel(g, 'Rear fan opening: warm air leaves here', [-W / 2 - 0.5, rs[1], rs[2]]);
        addLabel(g, 'Top fan openings: exhaust', [tops[0]?.pos[0] ?? 0, H * 0.7, -D / 2 - 0.5]);
        addLabel(g, 'Expansion slot covers', [-W / 2 - 0.5, 8, first + count]);
        addLabel(g, 'Bottom vent: the power supply breathes here', [-W / 2 + 7.3, 8, D / 2 + 1]);
    } else {
        g.add(k.box(t, 4, D, steel, -W / 2 - t / 2, 0, 0));
        addLabel(g, 'Open-frame case: no walls, a glass display window', [0, H, 0]);
    }

    // The fans the case came with, screwed to the front frame, pulling air in.
    if (builtin && !what.frontRad && !open) {
        for (let i = 0; i < builtin; i++) {
            const spot = spots[`fan_front${i + 1}`];
            if (!spot) continue;
            const f = fan(k, Math.min(12, H - 1.5), '-x', { frame: 'case', color: color === 'white' ? 0xe6e8eb : PLASTIC, blade: color === 'white' ? 0xf4f6f8 : 0x3a3f46 });
            f.position.set(...spot.pos);
            g.add(f);
            g.add(arrowAlong(k, 8, '-x', true, [spot.pos[0] - FAN_DEPTH / 2 - 0.2, spot.pos[1], spot.pos[2]]));
        }
        addLabel(g, `${builtin} front intake fan${builtin > 1 ? 's' : ''} (came with the case)`, [W / 2 - 1.6, H, -D / 2 + 12]);
    }

    const edges = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(W + 2 * t, H, D + 2 * t)), new T.LineBasicMaterial({ color: trim }));
    edges.position.y = H / 2;
    g.add(edges);

    // The side panel (on top while lying): glass, mesh or steel.
    if (what.closed || open) {
        let p: THREE_NS.Mesh;
        if (panel === 'mesh') {
            p = perforated(k, W + 2 * t, D + 2 * t, mesh);
            p.rotation.x = -Math.PI / 2;
            p.position.y = H + 0.2;
        } else {
            const glass = panel === 'glass' || open;
            p = k.rbox(W + 2 * t, 0.4, D + 2 * t, 0.15, glass
                ? new T.MeshPhysicalMaterial({ color: 0x9fb7c9, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false })
                : steel, 0, H, 0);
        }
        p.userData.panel = true;
        g.add(p);
        for (const z of [-D / 2 + 2, D / 2 - 2]) g.add(k.cyl(0.55, 0.45, k.mat('thumb', 0x15171a, 0.7, 0.4), -W / 2 + 0.8, H + 0.4, z, 16));
        addLabel(g, panel === 'glass' || open ? 'Tempered-glass side panel' : panel === 'mesh' ? 'Mesh side panel' : 'Steel side panel', [0, H + 0.5, 0]);
    }
    return g;
}

/** The outer front: mesh, walnut slats, or the plastic face of an old tower. */
function frontPanel(k: Kit, g: THREE_NS.Group, color: string, base: number, mesh: number, x: number, H: number, D: number, fronts: V3[], fr: number) {
    const T = k.T;
    const t = 1.5;
    const skin = k.mat('front_' + color, color === 'walnut' ? 0x1f2124 : base, color === 'beige' ? 0 : 0.35, 0.55);
    if (color === 'beige') {
        // Drive bay covers at the top, a slotted grille low down where the fan is.
        const holes: Hole[] = [];
        const zs = fronts[fronts.length - 1]?.[2] ?? D / 4;
        for (let i = 0; i < 7; i++) holes.push({ x: -zs - fr + 1 + (i * (fr * 2 - 2)) / 6, y: H / 2, w: 0.7, h: Math.min(12, H - 5) });
        const face = sheet(k, D, H, holes, skin, t);
        face.rotation.y = Math.PI / 2;
        face.position.x = x + t / 2;
        g.add(face);
        for (let i = 0; i < 3; i++) {
            g.add(k.box(0.14, Math.min(14.8, H - 2), 4.0, k.mat('bay', 0xcac3ae, 0, 0.6), x + t, (H - Math.min(14.8, H - 2)) / 2, -D / 2 + 4 + i * 4.3));
        }
    } else {
        // A frame around an opening nearly as big as the front, then what fills it.
        const face = sheet(k, D, H, [{ x: 0, y: H / 2, w: D - 2.4, h: H - 2.4 }], skin, t);
        face.rotation.y = Math.PI / 2;
        face.position.x = x + t / 2;
        g.add(face);
        const net = perforated(k, D - 2.2, H - 2.2, mesh, 0.5);
        net.rotation.y = Math.PI / 2;
        net.position.set(x + (color === 'walnut' ? 0.4 : t - 0.15), H / 2, 0);
        g.add(net);
        if (color === 'walnut') {
            const wood = k.mat('walnut', 0x6b4423, 0, 0.65);
            const n = Math.floor((H - 2.6) / 1.5);
            for (let i = 0; i < n; i++) g.add(k.box(0.9, 0.85, D - 2.4, wood, x + t - 0.35, 1.5 + (i * (H - 3.6)) / Math.max(1, n - 1), 0));
        }
    }
    // Power button and ports on the top edge of the front.
    const btn = new T.Mesh(new T.CylinderGeometry(0.55, 0.55, 0.25, 24), k.mat('pwrbtn', 0xd9dde2, 0.9, 0.3));
    btn.rotation.z = Math.PI / 2;
    btn.position.set(x + t + 0.08, H - 1.1, -D / 2 + 3);
    g.add(btn);
    for (let i = 0; i < 2; i++) g.add(k.box(0.1, 0.5, 1.3, k.mat('usbport', 0x0c0d0f, 0.3, 0.6), x + t, H - 1.35, -D / 2 + 5.6 + i * 1.9));
    addLabel(g, 'Power button, USB', [x + t, H - 1, -D / 2 + 4.5]);
}

export { ALU };
