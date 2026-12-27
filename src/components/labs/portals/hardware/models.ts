/**
 * Procedural 3D models of computer, laptop and phone components, and the slot
 * layouts that say where each part sits.
 *
 * Units are CENTIMETRES; Y is up and the bench mat is y = 0. A motherboard lies
 * flat with its rear I/O on the left edge (-x) and its top edge away from the
 * viewer (-z) - the way a technician builds, with the case laid on its side.
 *
 * Built from primitives on purpose: no network requests (portal rule), nothing
 * to download, and every model scales to the part's real dimensions from the
 * catalogue spec (a 336 mm card is visibly longer than a 242 mm one, an ITX
 * board is smaller than an ATX one, DDR5 sticks wear heat spreaders).
 *
 * Every builder returns a Group whose `userData.labels` lists annotated
 * features ({ text, pos }) shown in inspect mode - the explanatory half.
 */
import type * as THREE_NS from 'three';
import { arrowAlong, caseFanModel, caseModel, fan, perforated, psu } from './chassis';

type T3 = typeof THREE_NS;
type V3 = [number, number, number];

export interface PartRow {
    id: string;
    cat: string;
    name: string;
    brand: string;
    year: number;
    spec: Record<string, any>;
}

export interface Anchor {
    pos: V3;
    rotY?: number;
    /** Size of the drop target box. */
    size: V3;
}

export class Kit {
    private mats = new Map<string, THREE_NS.Material>();
    private texs = new Map<string, THREE_NS.Texture>();
    /** RoundedBoxGeometry, handed in by the scene once it has loaded it. */
    RB: any = null;
    constructor(public T: T3) {}

    /** A box with rounded edges (falls back to a plain box). */
    rbox(w: number, h: number, d: number, r: number, m: THREE_NS.Material | THREE_NS.Material[], x = 0, y = 0, z = 0): THREE_NS.Mesh {
        const geo = this.RB ? new this.RB(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2) * 0.999) : new this.T.BoxGeometry(w, h, d);
        const mesh = new this.T.Mesh(geo, m as any);
        mesh.position.set(x, y + h / 2, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        return mesh;
    }

    mat(key: string, color: number, metal = 0, rough = 0.6, extra: Record<string, any> = {}) {
        const k = `${key}:${color}:${metal}:${rough}:${JSON.stringify(extra)}`;
        let m = this.mats.get(k);
        if (!m) {
            m = new this.T.MeshStandardMaterial({ color, metalness: metal, roughness: rough, ...extra });
            this.mats.set(k, m);
        }
        return m;
    }

    box(w: number, h: number, d: number, m: THREE_NS.Material, x = 0, y = 0, z = 0): THREE_NS.Mesh {
        const mesh = new this.T.Mesh(new this.T.BoxGeometry(w, h, d), m);
        mesh.position.set(x, y + h / 2, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        return mesh;
    }

    cyl(r: number, h: number, m: THREE_NS.Material, x = 0, y = 0, z = 0, seg = 24): THREE_NS.Mesh {
        const mesh = new this.T.Mesh(new this.T.CylinderGeometry(r, r, h, seg), m);
        mesh.position.set(x, y + h / 2, z);
        mesh.castShadow = true;
        return mesh;
    }

    /** A canvas texture, cached by key. `draw` paints on a w x h canvas. */
    tex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
        let t = this.texs.get(key);
        if (t) return t;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d')!;
        draw(g, w, h);
        t = new this.T.CanvasTexture(c);
        (t as any).colorSpace = (this.T as any).SRGBColorSpace;
        t.anisotropy = 8;
        this.texs.set(key, t);
        return t;
    }

    label(key: string, lines: string[], bg = '#f4f4f2', fg = '#1a1a1a', w = 512, h = 256) {
        return this.tex('lbl:' + key, w, h, (g) => {
            g.fillStyle = bg;
            g.fillRect(0, 0, w, h);
            g.fillStyle = fg;
            let y = 26;
            lines.forEach((line, i) => {
                const size = i === 0 ? Math.round(h / 5.5) : Math.round(h / 9);
                g.font = `${i === 0 ? 700 : 500} ${size}px Arial, sans-serif`;
                y += size * 1.15;
                g.fillText(line, 20, y, w - 40);
            });
        });
    }

    dispose() {
        this.mats.forEach(m => m.dispose());
        this.texs.forEach(t => t.dispose());
    }
}

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------

const GREEN = 0x1d5a2c;
const BLACK_PCB = 0x15191f;
const GOLD = 0xd8b04a;
const ALU = 0xc4c9cf;
const STEEL = 0x8b9198;
const COPPER = 0xc27a46;
const PLASTIC = 0x1c1f24;
const WHITE = 0xe8e8e4;

function brandColor(brand: string): number {
    const b = brand.toLowerCase();
    if (b.includes('nvidia')) return 0x2a2d31;
    if (b.includes('amd') || b.includes('ati')) return 0x2b1416;
    if (b.includes('intel')) return 0x1d2733;
    return 0x24272c;
}

function addLabel(group: THREE_NS.Object3D, text: string, pos: V3) {
    (group.userData.labels ||= []).push({ text, pos });
}

// ---------------------------------------------------------------------------
// Motherboard and its layout
// ---------------------------------------------------------------------------

export function boardSize(spec: Record<string, any>): [number, number] {
    switch (spec.form) {
        case 'E-ATX': return [33, 30.5];
        case 'mATX': return [24.4, 24.4];
        case 'ITX': return [17, 17];
        default: return [24.4, 30.5];
    }
}

const SOCKET_SIZE: Record<string, [number, number]> = {
    LGA1700: [4.5, 3.75], LGA1851: [4.5, 3.75], LGA1200: [3.75, 3.75], LGA1151: [3.75, 3.75],
    LGA1150: [3.75, 3.75], LGA1155: [3.75, 3.75], LGA775: [3.75, 3.75], AM5: [4, 4], AM4: [4, 4],
    AM3: [4, 4], AM2: [4, 4], 'FM2+': [4, 4], 'Socket A': [4.9, 4.9],
};

/**
 * Board-local anchors (origin at the board centre, top surface y = 0).
 * Shared by the board model (to draw the slots) and the scene (to place parts).
 */
export function boardAnchors(spec: Record<string, any>): Record<string, Anchor> {
    const [W, D] = boardSize(spec);
    const L = (x: number, z: number): [number, number] => [x - W / 2, z - D / 2];
    const out: Record<string, Anchor> = {};
    const small = spec.form === 'ITX';
    const sock = small ? L(6.5, 6) : L(9.5, 8);
    out.cpu = { pos: [sock[0], 0.6, sock[1]], size: [5, 1, 5] };
    out.cooler = { pos: [sock[0], 1.0, sock[1]], size: [9, 6, 9] };
    const dimmX = small ? 12.6 : 15.6;
    for (let i = 0; i < (spec.dimms || 0); i++) {
        const [x, z] = L(dimmX + i * 0.9, small ? 8 : 9.2);
        out[`ram${i + 1}`] = { pos: [x, 0.3, z], size: [0.8, 3.5, 13.6] };
    }
    const pcieZ0 = small ? 13.5 : 18.5;
    const x16 = spec.x16 || 0;
    let row = 0;
    for (let i = 0; i < (spec.agp || 0); i++, row++) {
        const [x, z] = L(6.5, pcieZ0 + row * 3.5);
        out[`agp${i + 1}`] = { pos: [x, 0.3, z], size: [9, 3, 1.4] };
    }
    for (let i = 0; i < x16; i++, row++) {
        const [x, z] = L(6.5, pcieZ0 + row * (small ? 0 : 4));
        out[`pcie${i + 1}`] = { pos: [x, 0.3, z], size: [9.5, 3, 1.4] };
    }
    if (spec.pcie) {
        for (let i = 0; i < 2; i++) {
            const [x, z] = L(3.5, (small ? 15.5 : pcieZ0 + 2) + i * 4);
            if (z + D / 2 < D - 1.5) out[`pciex1_${i + 1}`] = { pos: [x, 0.3, z], size: [3, 2.5, 1.2] };
        }
    }
    for (let i = 0; i < (spec.pci || 0); i++, row++) {
        const [x, z] = L(6.0, pcieZ0 + row * 2.4);
        if (z + D / 2 < D - 1) out[`pci${i + 1}`] = { pos: [x, 0.3, z], size: [9, 2.5, 1.2] };
    }
    (spec.m2 || []).forEach((_m: any, i: number) => {
        const [x, z] = small ? L(8, 11 + i * 2.8) : L(11, 16.2 + i * 4);
        out[`m2_${i + 1}`] = { pos: [x, 0.25, z], size: [8.5, 1, 2.6] };
    });
    return out;
}

export function motherboard(k: Kit, part: PartRow): THREE_NS.Group {
    const T = k.T;
    const s = part.spec;
    const g = new T.Group();
    const [W, D] = boardSize(s);
    const modern = part.year >= 2015;
    const pcbColor = modern ? BLACK_PCB : GREEN;
    const traces = k.tex(`pcb:${pcbColor}:${part.id}`, 1024, 1024, (c, w, h) => {
        c.fillStyle = modern ? '#14181d' : '#1e5c2d';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = modern ? 'rgba(90,110,130,0.35)' : 'rgba(150,210,120,0.35)';
        c.lineWidth = 2;
        let seed = 7;
        const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        for (let i = 0; i < 260; i++) {
            const x = rnd() * w, y = rnd() * h;
            c.beginPath();
            c.moveTo(x, y);
            const hor = rnd() > 0.5;
            const len = 40 + rnd() * 220;
            c.lineTo(hor ? x + len : x, hor ? y : y + len);
            c.lineTo(hor ? x + len + 20 : x + 20, hor ? y + 20 : y + len + 20);
            c.stroke();
        }
        c.fillStyle = 'rgba(240,240,240,0.85)';
        c.font = 'bold 30px Arial';
        c.fillText(part.name.toUpperCase().slice(0, 34), 40, h - 50);
        c.font = '22px Arial';
        c.fillText(`${s.chipset}  ${s.form}  ${s.mem}`, 40, h - 20);
    });
    const pcb = new T.Mesh(new T.BoxGeometry(W, 0.16, D), [
        k.mat('pcbside', pcbColor), k.mat('pcbside', pcbColor),
        new T.MeshStandardMaterial({ map: traces, roughness: 0.55, metalness: 0.15 }),
        k.mat('pcbside', pcbColor), k.mat('pcbside', pcbColor), k.mat('pcbside', pcbColor),
    ]);
    pcb.position.y = -0.08;
    pcb.receiveShadow = true;
    g.add(pcb);
    addLabel(g, 'PCB - printed circuit board (copper traces)', [W / 2 - 3, 0.1, D / 2 - 2]);

    const L = (x: number, z: number): [number, number] => [x - W / 2, z - D / 2];
    const anchors = boardAnchors(s);

    // Mounting holes (standoff positions)
    const holeM = k.mat('hole', 0xb9a46a, 0.9, 0.3);
    for (const [x, z] of [[0.6, 0.6], [W - 0.6, 0.6], [0.6, D - 0.6], [W - 0.6, D - 0.6], [W / 2, D / 2]]) {
        const [px, pz] = L(x, z);
        const ring = new T.Mesh(new T.TorusGeometry(0.28, 0.07, 8, 16), holeM);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(px, 0.02, pz);
        g.add(ring);
    }

    // Socket
    const cpuA = anchors.cpu.pos;
    const [sw, sd] = SOCKET_SIZE[s.socket] || [4, 4];
    const lga = String(s.socket).startsWith('LGA');
    if (lga) {
        g.add(k.box(sw + 1.6, 0.35, sd + 1.6, k.mat('ilm', STEEL, 0.85, 0.35), cpuA[0], 0, cpuA[2]));
        const pins = k.tex('lgapins', 256, 256, (c, w, h) => {
            c.fillStyle = '#2a2a28';
            c.fillRect(0, 0, w, h);
            c.fillStyle = '#c9a54a';
            for (let y = 6; y < h; y += 7) for (let x = 6; x < w; x += 7) c.fillRect(x, y, 3, 3);
        });
        const bed = new T.Mesh(new T.BoxGeometry(sw, 0.1, sd), new T.MeshStandardMaterial({ map: pins, metalness: 0.6, roughness: 0.4 }));
        bed.position.set(cpuA[0], 0.36, cpuA[2]);
        g.add(bed);
        const lever = k.cyl(0.07, sd + 1.4, k.mat('lever', STEEL, 0.9, 0.3), 0, 0, 0, 8);
        lever.rotation.x = Math.PI / 2;
        lever.position.set(cpuA[0] + sw / 2 + 1.0, 0.25, cpuA[2]);
        g.add(lever);
        addLabel(g, `${s.socket} socket (land grid array: pins in the socket)`, [cpuA[0], 0.5, cpuA[2] + sd / 2 + 0.8]);
    } else {
        g.add(k.box(sw + 0.6, 0.45, sd + 0.6, k.mat('pga', WHITE, 0, 0.5), cpuA[0], 0, cpuA[2]));
        const lever = k.box(0.25, 0.25, sd + 0.4, k.mat('pga', WHITE, 0, 0.5), cpuA[0] + sw / 2 + 0.5, 0.2, cpuA[2]);
        g.add(lever);
        addLabel(g, `${s.socket} socket (pin grid array: pins on the CPU)`, [cpuA[0], 0.5, cpuA[2] + sd / 2 + 0.6]);
    }
    // Cooler retention bracket outline
    if (!lga) {
        g.add(k.box(9, 0.5, 0.6, k.mat('bracket', PLASTIC), cpuA[0], 0, cpuA[2] - 4.4));
        g.add(k.box(9, 0.5, 0.6, k.mat('bracket', PLASTIC), cpuA[0], 0, cpuA[2] + 4.4));
    }

    // VRM heatsinks
    const vrmM = k.mat('vrm', modern ? 0x3b4048 : 0x5c87b5, 0.8, 0.35);
    const [vx, vz] = L(1.8, anchors.cpu.pos[2] + D / 2 - 3);
    const vrmL = k.box(1.6, 2.2, small(s) ? 6 : 9, vrmM, vx + 1.6, 0, vz + 2.5);
    g.add(vrmL);
    const [tx, tz] = L(anchors.cpu.pos[0] + W / 2 - 3.5, 1.6);
    g.add(k.box(small(s) ? 5 : 8, 2.0, 1.4, vrmM, tx + 2.5, 0, tz));
    for (let i = 0; i < 10; i++) {
        const choke = k.box(0.6, 0.55, 0.6, k.mat('choke', 0x3e3e42, 0.3, 0.5), vx + 3.2, 0, vz - 1 + i * 0.85);
        g.add(choke);
    }
    addLabel(g, 'VRM heatsinks - power delivery for the CPU', [vx + 1.6, 2.4, vz + 2]);

    // Rear I/O shroud
    const [ix, iz] = L(1.2, 8);
    g.add(k.box(2.2, 3.4, 14, k.mat('io', modern ? 0x2d3138 : STEEL, 0.6, 0.4), ix, 0, iz));
    // Port faces look out of the back of the case (-x).
    const px0 = ix - 1.16;
    const port = (z: number, y: number, w: number, h: number, c: number) => g.add(k.box(0.12, h, w, k.mat('ioport', c, 0.3, 0.5), px0, y, iz + z));
    const usb = modern ? 0x1f6fd0 : 0x15171a;
    for (const z of [-6, -4.3]) for (const y of [0.5, 1.5, 2.5]) port(z, y, 1.35, 0.55, usb);
    port(-2.4, 0.4, 0.95, 1.0, modern ? 0x15171a : 0x7b4fbf);
    port(-2.4, 1.9, 0.95, 1.0, modern ? 0xb3262a : 0x3c9a4a);
    port(-0.4, 0.5, 1.6, 0.6, 0x0c0d0f);
    port(-0.4, 1.7, 1.7, 0.7, modern ? 0x0c0d0f : 0x2b4fb3);
    port(1.8, 1.4, 1.5, 1.35, 0x9aa1a9);
    port(1.8, 0.4, 1.35, 0.5, usb);
    for (let i = 0; i < 3; i++) port(4.4, 0.4 + i, 0.75, 0.7, [0xe36aa8, 0x3c9a4a, 0x3a78d0][i]);
    if (modern) for (const y of [0.9, 2.1]) port(6.1, y, 0.7, 0.7, 0xd8b04a);
    addLabel(g, 'Rear I/O: USB, network, audio, video out', [ix, 3.6, iz]);

    // DIMM slots
    for (let i = 0; i < (s.dimms || 0); i++) {
        const a = anchors[`ram${i + 1}`].pos;
        const color = i % 2 ? 0x8a8f96 : 0x2a2d33;
        g.add(k.box(0.75, 0.75, 14.2, k.mat('dimm', color, 0.1, 0.5), a[0], 0, a[2]));
        g.add(k.box(0.8, 0.95, 0.5, k.mat('latch', 0xd8d8d8, 0.1, 0.4), a[0], 0, a[2] - 7.2));
        g.add(k.box(0.8, 0.95, 0.5, k.mat('latch', 0xd8d8d8, 0.1, 0.4), a[0], 0, a[2] + 7.2));
    }
    if (s.dimms) {
        const a = anchors.ram1.pos;
        addLabel(g, `${s.mem} DIMM slots (${s.dimms}) - keyed for ${s.mem} only`, [a[0] + 1, 1.2, a[2] - 7.6]);
    }

    // 24-pin and EPS
    const [ax, az] = L(W - 1.0, small(s) ? 8 : 11);
    g.add(k.box(1.3, 1.3, 5.2, k.mat('conn', 0xeaeaea, 0, 0.5), ax, 0, az));
    addLabel(g, `${s.atx}-pin ATX power`, [ax, 1.6, az]);
    const [ex, ez] = L(3, 0.9);
    g.add(k.box(2.2, 1.3, 1.1, k.mat('conn', 0xeaeaea, 0, 0.5), ex, 0, ez));
    addLabel(g, `EPS ${s.eps}-pin CPU power`, [ex, 1.6, ez]);
    // CPU fan header
    const [fx, fz] = L(anchors.cpu.pos[0] + W / 2 + 3, 1.4);
    g.add(k.box(0.9, 0.7, 0.35, k.mat('hdr', 0xf2f2f2), fx, 0, fz));
    addLabel(g, 'CPU_FAN header', [fx, 1.0, fz]);

    // PCIe / AGP / PCI slots
    for (const [id, a] of Object.entries(anchors)) {
        if (id.startsWith('pciex1')) {
            g.add(k.box(2.5, 1.1, 0.75, k.mat('slot', 0x24272b), a.pos[0], 0, a.pos[2]));
        } else if (id.startsWith('pcie')) {
            g.add(k.box(8.9, 1.15, 0.8, k.mat('slot', 0x24272b), a.pos[0], 0, a.pos[2]));
            g.add(k.box(9.1, 1.2, 0.9, k.mat('armor', 0xbfc4ca, 0.95, 0.25, { transparent: true, opacity: 0.55 }), a.pos[0], 0, a.pos[2]));
        } else if (id.startsWith('agp')) {
            g.add(k.box(7.5, 1.1, 0.8, k.mat('agp', 0x6a4022), a.pos[0], 0, a.pos[2]));
            addLabel(g, 'AGP slot (graphics, before PCIe)', [a.pos[0], 1.4, a.pos[2]]);
        } else if (id.startsWith('pci')) {
            g.add(k.box(8.5, 1.1, 0.7, k.mat('pci', WHITE), a.pos[0], 0, a.pos[2]));
        } else if (id.startsWith('m2_')) {
            g.add(k.box(0.6, 0.45, 2.3, k.mat('m2c', 0x2a2d33), a.pos[0] - 4.1, 0, a.pos[2]));
            const nut = k.cyl(0.25, 0.4, k.mat('standoff', GOLD, 0.9, 0.3), a.pos[0] + 3.9, 0, a.pos[2], 6);
            g.add(nut);
        }
    }
    const firstPcie = anchors.pcie1 || anchors.agp1;
    if (firstPcie && anchors.pcie1) addLabel(g, `PCIe x16 slot (Gen${s.pcie}) - graphics card`, [firstPcie.pos[0], 1.5, firstPcie.pos[2]]);
    if (anchors.m2_1) addLabel(g, 'M.2 slot - NVMe/SATA SSD', [anchors.m2_1.pos[0], 0.8, anchors.m2_1.pos[2]]);

    // Chipset
    const [cx, cz] = small(s) ? L(13, 13) : L(18, D - 6.5);
    g.add(k.box(4, 0.9, 4, k.mat('chipset', modern ? 0x3a3f47 : 0x4b77a8, 0.85, 0.3), cx, 0, cz));
    addLabel(g, `Chipset (${s.chipset})`, [cx, 1.2, cz]);
    // SATA ports
    for (let i = 0; i < Math.min(s.sata || 0, 8); i++) {
        const [px, pz] = L(W - 0.8, D - 7 + (i % 4) * 1.0);
        g.add(k.box(1.0, 0.6 + Math.floor(i / 4) * 0.6, 0.7, k.mat('sata', 0x2e2e33), px, 0, pz));
    }
    if (s.sata) addLabel(g, `SATA ports (${s.sata})`, [W / 2 - 1, 1, D / 2 - 6]);
    if (s.ide) {
        const [px, pz] = L(W - 1.2, D - 12);
        g.add(k.box(1.0, 0.9, 5.2, k.mat('ide', 0x2e2e33), px, 0, pz));
        addLabel(g, '40-pin IDE header (PATA)', [px, 1.2, pz]);
    }
    // Capacitors
    const capM = k.mat('cap', modern ? 0x24262a : 0x2f4a7a, 0.6, 0.4);
    const capTop = k.mat('captop', ALU, 0.9, 0.3);
    for (let i = 0; i < 12; i++) {
        const [px, pz] = L(3 + (i % 6) * 0.9, (small(s) ? 10.5 : 15) + Math.floor(i / 6) * 0.9);
        g.add(k.cyl(0.32, 1.0, capM, px, 0, pz, 14));
        g.add(k.cyl(0.3, 0.02, capTop, px, 1.0, pz, 14));
    }
    // CMOS battery
    const [bx, bz] = small(s) ? L(14, 15) : L(13.5, D - 3);
    g.add(k.cyl(1.0, 0.32, k.mat('cmos', ALU, 0.95, 0.25), bx, 0, bz, 28));
    addLabel(g, 'CMOS battery (CR2032) - keeps BIOS settings', [bx, 0.6, bz]);
    // Front-panel header
    const [hx, hz] = L(W - 3, D - 0.7);
    g.add(k.box(2.2, 0.6, 0.5, k.mat('fp', 0x2a2d33), hx, 0, hz));
    addLabel(g, 'Front-panel header (power switch, LEDs)', [hx, 0.9, hz]);
    // Debug LEDs
    const leds = new T.Group();
    leds.userData.debugLeds = true;
    ['CPU', 'DRAM', 'VGA', 'BOOT'].forEach((name, i) => {
        const led = new T.Mesh(new T.BoxGeometry(0.35, 0.2, 0.25),
            new T.MeshStandardMaterial({ color: 0x3a1010, emissive: 0x000000, emissiveIntensity: 2 }));
        led.position.set(W / 2 - 2.6, 0.1, -D / 2 + 6 + i * 0.5);
        led.userData.led = name;
        leds.add(led);
    });
    g.add(leds);
    addLabel(g, 'Debug LEDs: CPU / DRAM / VGA / BOOT', [W / 2 - 2.6, 0.5, -D / 2 + 6.8]);
    if (s.flashback) {
        addLabel(g, 'BIOS Flashback button', [ix, 0.8, iz + 7.5]);
    }
    return g;
}

function small(s: Record<string, any>) {
    return s.form === 'ITX';
}

// ---------------------------------------------------------------------------
// CPU, coolers, memory, storage, cards, PSU
// ---------------------------------------------------------------------------

export function cpu(k: Kit, part: PartRow): THREE_NS.Group {
    const T = k.T;
    const s = part.spec;
    const g = new T.Group();
    const [w, d] = SOCKET_SIZE[s.socket] || [4, 4];
    const lga = String(s.socket).startsWith('LGA');
    const sub = k.box(w, 0.12, d, k.mat('substrate', 0x1f6b3a, 0.2, 0.5), 0, 0, 0);
    g.add(sub);
    const text = k.tex(`ihs:${part.id}`, 512, 512, (c, cw, ch) => {
        const grd = c.createLinearGradient(0, 0, cw, ch);
        grd.addColorStop(0, '#d9dde2');
        grd.addColorStop(1, '#a9afb6');
        c.fillStyle = grd;
        c.fillRect(0, 0, cw, ch);
        c.fillStyle = '#4d5156';
        c.font = 'bold 44px Arial';
        c.fillText(part.brand.toUpperCase(), 40, 120);
        c.font = '34px Arial';
        c.fillText(part.name.replace(part.brand, '').trim().slice(0, 24), 40, 190);
        c.font = '26px Arial';
        c.fillText(`${s.cores}C/${s.threads}T  ${s.ghz} GHz`, 40, 250);
        c.fillText(`${part.year}  ${s.socket}`, 40, 300);
    });
    const ihsW = s.socket === 'AM5' ? w * 0.92 : w * 0.78;
    const ihs = new T.Mesh(new T.BoxGeometry(ihsW, 0.3, d * 0.78), [
        k.mat('ihs', ALU, 0.9, 0.3), k.mat('ihs', ALU, 0.9, 0.3),
        new T.MeshStandardMaterial({ map: text, metalness: 0.85, roughness: 0.32 }),
        k.mat('ihs', ALU, 0.9, 0.3), k.mat('ihs', ALU, 0.9, 0.3), k.mat('ihs', ALU, 0.9, 0.3),
    ]);
    ihs.position.y = 0.27;
    ihs.castShadow = true;
    g.add(ihs);
    const tri = new T.Mesh(new T.CircleGeometry(0.22, 3), k.mat('tri', GOLD, 1, 0.3));
    tri.rotation.x = -Math.PI / 2;
    tri.position.set(-w / 2 + 0.35, 0.125, d / 2 - 0.35);
    g.add(tri);
    // Underside: pads (LGA) or pins (PGA)
    if (lga) {
        const pads = k.tex('cpupads', 256, 256, (c, cw, ch) => {
            c.fillStyle = '#1f6b3a';
            c.fillRect(0, 0, cw, ch);
            c.fillStyle = '#d9b450';
            for (let y = 6; y < ch; y += 8) for (let x = 6; x < cw; x += 8) c.fillRect(x, y, 4, 4);
        });
        const under = new T.Mesh(new T.PlaneGeometry(w * 0.96, d * 0.96), new T.MeshStandardMaterial({ map: pads, metalness: 0.7, roughness: 0.35, side: T.DoubleSide }));
        under.rotation.x = Math.PI / 2;
        under.position.y = -0.001;
        g.add(under);
        addLabel(g, 'Gold contact pads (underside)', [0, -0.1, 0]);
    } else {
        const pinM = k.mat('pin', GOLD, 1, 0.3);
        const geo = new T.CylinderGeometry(0.02, 0.02, 0.18, 4);
        const n = 22;
        const inst = new T.InstancedMesh(geo, pinM, n * n);
        const m = new T.Matrix4();
        let i = 0;
        for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
            m.makeTranslation(-w * 0.44 + (a * w * 0.88) / (n - 1), -0.09, -d * 0.44 + (b * d * 0.88) / (n - 1));
            inst.setMatrixAt(i++, m);
        }
        g.add(inst);
        addLabel(g, 'Pins (underside) - bend easily, handle by the edges', [0, -0.2, 0]);
    }
    addLabel(g, 'IHS - integrated heat spreader', [0, 0.5, 0]);
    addLabel(g, 'Gold triangle: align with the socket marker', [-w / 2 + 0.35, 0.3, d / 2 - 0.35]);
    return g;
}

export function cooler(k: Kit, part: PartRow): THREE_NS.Group {
    const T = k.T;
    const s = part.spec;
    const g = new T.Group();
    const alu = k.mat('fin', ALU, 0.85, 0.3);
    const cop = k.mat('copper', COPPER, 0.9, 0.3);
    if (s.kind === 'stock' || s.kind === 'lowprofile') {
        const h = s.kind === 'lowprofile' ? 3.2 : 4;
        g.add(k.cyl(0.9, 0.5, cop, 0, 0, 0, 24));
        const fins = new T.Group();
        for (let i = 0; i < 28; i++) {
            const fin = k.box(0.08, h * 0.6, 4.2, alu, 0, 0.5, 0);
            fin.position.set(Math.cos((i / 28) * Math.PI * 2) * 2.3, 0.5, Math.sin((i / 28) * Math.PI * 2) * 2.3);
            fin.rotation.y = -(i / 28) * Math.PI * 2;
            fins.add(fin);
        }
        g.add(fins);
        g.add(k.cyl(4.2, 0.25, k.mat('shroud', PLASTIC), 0, h * 0.6 + 0.4, 0, 32));
        // A stock cooler blows straight DOWN through the fins onto the board.
        const f = fan(k, 8.4, '-y', { depth: 1.5 });
        f.position.y = h * 0.6 + 1.35;
        g.add(f);
        addLabel(g, 'Copper core - pre-applied paste underneath', [0, 0.4, 2]);
        g.add(arrowAlong(k, 5.5, '-y', true, [0, h * 0.6 + 8, 0]));
        addLabel(g, 'Fan blows down onto the CPU - plug into CPU_FAN', [0, h, 0]);
    } else if (s.kind === 'air') {
        const H = (s.height || 155) / 10;
        g.add(k.box(4, 0.6, 4, cop, 0, 0, 0));
        // Heatpipes: U-shaped copper rods rising from the base
        for (let i = 0; i < 4; i++) {
            const pipe = k.cyl(0.3, H - 1, cop, -1.5 + i * 1.0, 0.6, 0, 12);
            g.add(pipe);
        }
        const towers = s.tdp >= 240 ? 2 : 1;
        for (let t = 0; t < towers; t++) {
            const fins = new T.Group();
            const xo = towers === 2 ? (t ? 4.15 : -4.15) : 0;
            // A dual tower overhangs the memory, so its fins start higher.
            const y0 = towers === 2 ? 4.6 : 2.6;
            const count = Math.round((H - y0 - 0.5) / 0.22);
            const finGeo = new T.BoxGeometry(5.4, 0.05, 12.2);
            const inst = new T.InstancedMesh(finGeo, alu, count);
            const m = new T.Matrix4();
            for (let i = 0; i < count; i++) {
                m.makeTranslation(xo, y0 + i * 0.22, 0);
                inst.setMatrixAt(i, m);
            }
            inst.castShadow = true;
            fins.add(inst);
            g.add(fins);
        }
        for (const x of towers === 2 ? [-4.15, 4.15] : [0]) g.add(k.box(5.6, 0.25, 12.4, k.mat('topcap', 0x2b2e33, 0.5, 0.4), x, H - 0.3, 0));
        // The fan PUSHES air through the fins toward the rear of the case (-x), so on
        // a single tower it is clipped to the side that faces the front.
        const noctua = part.brand === 'Noctua';
        const f = fan(k, 12, '-x', { frame: 'case', color: noctua && !part.name.includes('chromax') ? 0xd9c3a0 : 0x1c1f24, blade: noctua && !part.name.includes('chromax') ? 0x6b3f2b : 0x3a3f46 });
        const fx = towers === 2 ? 0 : 2.7 + 1.3;
        f.position.set(fx, H - 6.3, 0);
        g.add(f);
        const clip = k.mat('clip', 0xc9ced4, 0.95, 0.25);
        for (const z of [-6.15, 6.15]) {
            const wire = k.cyl(0.06, 9, clip, 0, 0, 0, 6);
            wire.position.set(fx - 1.2, H - 6.3, z);
            g.add(wire);
        }
        // Bolted down, not resting there: the crossbar and its two spring screws.
        g.add(k.box(1.1, 0.35, 8.2, k.mat('crossbar', 0x9aa1a9, 0.9, 0.35), 0, 0.6, 0));
        for (const z of [-3.8, 3.8]) g.add(k.cyl(0.38, 1.1, k.mat('screw', 0xd0d5da, 0.95, 0.25), 0, 0.2, z, 12));
        g.add(arrowAlong(k, 7, '-x', true, [fx + (towers === 2 ? 15.5 : 9.5), H - 6.3, 0]));
        addLabel(g, 'Fan: pushes air through the fins', [fx + 1.4, H - 2, 3]);
        addLabel(g, `Fin stack (${towers === 2 ? 'dual tower' : 'single tower'}) - air flows between the fins`, [0, H * 0.7, 6.2]);
        addLabel(g, 'Heatpipes - move heat from the base to the fins', [-1.5, 1.6, 0.4]);
        addLabel(g, 'Copper base - sits on the CPU with paste', [0, 0.3, 2.1]);
    } else {
        // AIO: pump block; radiator is drawn by the scene
        g.add(k.cyl(2.7, 1.8, k.mat('pump', 0x1e2126, 0.4, 0.4), 0, 0, 0, 32));
        const glow = new T.Mesh(new T.CircleGeometry(2.2, 32), new T.MeshStandardMaterial({ color: 0x223344, emissive: 0x2a7fff, emissiveIntensity: 0.6 }));
        glow.rotation.x = -Math.PI / 2;
        glow.position.y = 1.81;
        g.add(glow);
        for (const z of [-1.2, 1.2]) {
            const tube = k.cyl(0.5, 8, k.mat('tube', 0x15171a, 0.1, 0.7), 0, 0, 0, 12);
            tube.rotation.z = Math.PI / 2;
            tube.position.set(-5.5, 1.1, z);
            g.add(tube);
        }
        addLabel(g, 'Pump block - cold plate on the CPU', [0, 2.2, 0]);
        addLabel(g, `Tubes to the ${s.rad} mm radiator`, [-6, 1.6, 1.2]);
        const rad = radiator(k, s.rad || 240);
        rad.position.set(-16, 0, 0);
        rad.userData.radiator = true;
        g.add(rad);
    }
    return g;
}

function radiator(k: Kit, mm: number): THREE_NS.Group {
    const T = k.T;
    const g = new T.Group();
    const len = mm / 10 + 3;
    // Aluminium frame around a core of fine fins and flat water channels.
    const frameM = k.mat('rad', 0x1f2226, 0.6, 0.45);
    for (const x of [-5.85, 5.85]) g.add(k.box(0.3, 2.8, len, frameM, x, 0, 0));
    for (const z of [-len / 2 + 0.7, len / 2 - 0.7]) g.add(k.box(12, 2.8, 1.4, frameM, 0, 0, z));
    g.add(k.box(11.4, 1.6, len - 2.8, k.mat('radcore', 0x0d0f12, 0.4, 0.8), 0, 0.6, 0));
    const chan = new T.InstancedMesh(new T.BoxGeometry(0.16, 2.5, len - 2.8), k.mat('radchan', 0x3a3f46, 0.8, 0.35), 12);
    const mm4 = new T.Matrix4();
    for (let i = 0; i < 12; i++) { mm4.makeTranslation(-5.5 + i, 1.4, 0); chan.setMatrixAt(i, mm4); }
    g.add(chan);
    const n = Math.round(mm / 120);
    for (let i = 0; i < n; i++) {
        // Behind the front openings these pull outside air through the fins.
        const f = fan(k, 12, '+y', { frame: 'case' });
        f.position.set(0, 2.8 + 1.27, -len / 2 + 1.5 + 6 + i * 12);
        g.add(f);
    }
    addLabel(g, 'Radiator + fans - where the heat leaves', [0, 4, 0]);
    return g;
}

export function ram(k: Kit, part: PartRow): THREE_NS.Group {
    const T = k.T;
    const s = part.spec;
    const g = new T.Group();
    const so = s.form === 'SO-DIMM';
    const len = so ? 6.96 : 13.33;
    const h = so ? 3.0 : 3.1;
    const pcb = k.box(0.12, h, len, k.mat('rampcb', 0x1f5d34, 0.2, 0.5), 0, 0, 0);
    g.add(pcb);
    g.add(k.box(0.14, 0.32, len - 0.4, k.mat('fingers', GOLD, 1, 0.3), 0, 0, 0));
    const notchPos: Record<string, number> = { SDR: -0.25, DDR: 0.1, DDR2: 0.0, DDR3: -0.12, DDR4: 0.03, DDR5: 0.0 };
    const notch = k.box(0.2, 0.36, 0.25, k.mat('notch', 0x0b0b0b), 0, 0, (notchPos[s.mtype] ?? 0) * len);
    g.add(notch);
    const spreader = !so && part.year >= 2017;
    if (spreader) {
        const lbl = k.label(part.id, [part.brand.split(' ')[0], `${s.mtype}-${s.mts}`, `${s.gb} GB  ${s.volts} V`], '#22252b', '#e9edf2');
        for (const x of [-0.13, 0.13]) {
            const side = new T.Mesh(new T.BoxGeometry(0.1, h + 0.9, len), [
                new T.MeshStandardMaterial({ map: lbl, metalness: 0.5, roughness: 0.4 }),
                new T.MeshStandardMaterial({ map: lbl, metalness: 0.5, roughness: 0.4 }),
                k.mat('hs', 0x2c3038, 0.7, 0.35), k.mat('hs', 0x2c3038, 0.7, 0.35),
                k.mat('hs', 0x2c3038, 0.7, 0.35), k.mat('hs', 0x2c3038, 0.7, 0.35),
            ]);
            side.castShadow = true;
            side.position.set(x, (h + 0.9) / 2 + 0.3, 0);
            g.add(side);
        }
        if (s.mtype === 'DDR5') {
            const rgb = new T.Mesh(new T.BoxGeometry(0.3, 0.3, len), new T.MeshStandardMaterial({ color: 0x8844ff, emissive: 0x6633ff, emissiveIntensity: 0.8 }));
            rgb.position.y = h + 1.3;
            g.add(rgb);
        }
        addLabel(g, 'Heat spreader', [0.2, h, 0]);
    } else {
        const chipM = k.mat('chip', 0x111113, 0.3, 0.5);
        const n = so ? 4 : 8;
        for (let i = 0; i < n; i++) {
            g.add(k.box(0.12, 1.0, 1.1, chipM, 0.1, 1.1, -len / 2 + 1 + i * (len - 2) / (n - 1)));
        }
        addLabel(g, 'DRAM chips', [0.2, 1.8, 0]);
    }
    addLabel(g, 'Gold edge connector', [0.1, 0.2, len / 2 - 1]);
    addLabel(g, `Key notch - only fits ${s.mtype}`, [0.1, 0.3, (notchPos[s.mtype] ?? 0) * len]);
    if (so) {
        g.rotation.z = Math.PI / 2;
    }
    return g;
}

export function storage(k: Kit, part: PartRow): THREE_NS.Group {
    const T = k.T;
    const s = part.spec;
    const g = new T.Group();
    const lbl = k.label(part.id, [part.brand, part.name.replace(part.brand, '').trim().slice(0, 30), s.gb ? `${s.gb >= 1000 ? s.gb / 1000 + ' TB' : s.gb + ' GB'}  ${String(s.iface).toUpperCase()}` : String(s.iface).toUpperCase()]);
    const top = (w: number, h: number, d: number, side: number, y = 0) => {
        const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), [
            k.mat('drv', side, 0.6, 0.4), k.mat('drv', side, 0.6, 0.4),
            new T.MeshStandardMaterial({ map: lbl, roughness: 0.5, metalness: 0.2 }),
            k.mat('drv', side, 0.6, 0.4), k.mat('drv', side, 0.6, 0.4), k.mat('drv', side, 0.6, 0.4),
        ]);
        mesh.position.y = y + h / 2;
        mesh.castShadow = true;
        return mesh;
    };
    if (s.form === 'm2') {
        const len = (s.m2 || 2280) % 100 / 10 || 8;
        g.add(k.box(len, 0.08, 2.2, k.mat('m2pcb', 0x1b1d22, 0.3, 0.5), 0, 0, 0));
        g.add(k.box(0.5, 0.09, 2.0, k.mat('fingers', GOLD, 1, 0.3), -len / 2 + 0.25, 0, 0));
        if (s.heatsink) {
            const hs = k.box(len - 0.6, 1.2, 2.3, k.mat('m2hs', 0x2b2f36, 0.8, 0.35), 0.2, 0.08, 0);
            g.add(hs);
            for (let i = 0; i < 12; i++) g.add(k.box(0.15, 0.6, 2.3, k.mat('m2hs', 0x2b2f36, 0.8, 0.35), -len / 2 + 1 + i * (len - 2) / 11, 1.28, 0));
            addLabel(g, 'Heatsink - Gen5 drives run hot', [0, 2, 0]);
        } else {
            const sticker = top(len - 1.2, 0.04, 2.0, 0x111111, 0.08);
            sticker.position.x = 0.4;
            g.add(sticker);
        }
        addLabel(g, `M.2 ${s.m2} (${s.key} key) - ${String(s.iface).toUpperCase()}${s.gen ? ' Gen' + s.gen : ''}`, [0, 0.4, 1.1]);
        addLabel(g, 'Edge connector - into the M.2 slot at an angle, then screw down', [-len / 2, 0.2, 0]);
    } else if (s.form === '3.5') {
        g.add(top(14.7, 2.0, 10.2, ALU));
        g.add(k.box(14.0, 0.5, 9.6, k.mat('hddpcb', 0x1b4d2a, 0.2, 0.6), 0, -0.5, 0));
        if (s.iface === 'ide') {
            g.add(k.box(0.6, 0.8, 5.2, k.mat('ide', 0x222222), -7.4, 0.4, -1.5));
            g.add(k.box(0.6, 0.8, 2.0, k.mat('molexc', WHITE), -7.4, 0.4, 3));
            addLabel(g, '40-pin IDE + Molex power', [-7.5, 1.4, 0]);
        } else {
            g.add(k.box(0.5, 0.6, 1.0, k.mat('satac', 0x222222), -7.4, 0.3, -2.5));
            g.add(k.box(0.5, 0.6, 2.2, k.mat('satac', 0x222222), -7.4, 0.3, -0.6));
            addLabel(g, 'SATA data (7-pin) + SATA power (15-pin)', [-7.5, 1.2, -1.5]);
        }
        addLabel(g, `${s.rpm || ''} rpm spinning platters`, [0, 2.2, 0]);
    } else if (s.form === '2.5') {
        g.add(top(10, 0.7, 7, 0x24272c));
        addLabel(g, '2.5" SATA - data + power ports at the end', [-5, 1, 0]);
    } else if (s.form === 'msata') {
        g.add(k.box(5, 0.1, 3, k.mat('msata', 0x1b1d22), 0, 0, 0));
        addLabel(g, 'mSATA card', [0, 0.4, 0]);
    } else if (s.form === '5.25') {
        g.add(top(19, 4.2, 14.6, PLASTIC));
        g.add(k.box(0.1, 1.5, 12, k.mat('tray', 0x111111), 9.55, 1.5, 0));
        addLabel(g, '5.25" optical drive', [0, 4.5, 0]);
    } else {
        g.add(top(14, 2.5, 10, 0x2a2b2e));
        addLabel(g, '3.5" floppy (1.44 MB)', [0, 2.8, 0]);
    }
    return g;
}

export function gpu(k: Kit, part: PartRow): THREE_NS.Group {
    // Lies along x, stands up (+y), fans face +z. Origin: centre of the PCIe fingers.
    const T = k.T;
    const s = part.spec;
    const g = new T.Group();
    const len = (s.length || 240) / 10;
    const h = s.iface === 'agp' ? 9 : s.tdp >= 300 ? 13.5 : 11.5;
    const thick = Math.max(1.5, (s.slots || 2) * 2 - 0.4);
    // The card starts at the board's rear edge, so its bracket meets the case wall.
    const x0 = -6.2;
    const shroud = brandColor(part.brand);
    const fe = part.brand === 'NVIDIA' && part.name.includes('Founders');
    g.add(k.box(len, h, 0.16, k.mat('gpupcb', 0x1b1d22), x0 + len / 2, -0.2, 0));
    const body = k.rbox(len - 0.3, h - 1.2, thick, 0.45, k.mat('shroud', fe ? 0x8f969d : shroud, fe ? 0.9 : 0.4, 0.38), x0 + len / 2 + 0.15, 1.0, thick / 2);
    g.add(body);
    // Heatsink fins visible along the top edge, the way a real card shows them.
    const finCount = Math.round((len - 2) / 0.35);
    const finGeo = new T.BoxGeometry(0.06, 0.8, thick * 0.8);
    const fins = new T.InstancedMesh(finGeo, k.mat('gpufin', 0xb8bec5, 0.85, 0.3), finCount);
    const fm = new T.Matrix4();
    for (let i = 0; i < finCount; i++) {
        fm.makeTranslation(x0 + 1 + i * 0.35, h - 0.55, thick / 2);
        fins.setMatrixAt(i, fm);
    }
    g.add(fins);
    if (part.year >= 2016) {
        const bar = new T.Mesh(new T.BoxGeometry(Math.min(10, len * 0.4), 0.3, 0.12),
            new T.MeshStandardMaterial({ color: 0x111111, emissive: part.brand === 'AMD' ? 0xff2a2a : 0x76ff3a, emissiveIntensity: 1.1 }));
        bar.position.set(x0 + len * 0.55, h - 1.0, thick + 0.07);
        bar.userData.rgb = true;
        g.add(bar);
    }
    g.add(k.box(len - 0.3, h - 1.2, 0.25, k.mat('backplate', 0x1a1c20, 0.7, 0.35), x0 + len / 2 + 0.15, 1.0, -0.2));
    const nf = len < 21 ? 1 : len < 26 ? 2 : 3;
    const fanSize = Math.min(9.2, (len - 2) / nf - 0.4);
    for (let i = 0; i < nf; i++) {
        // The fans blow INTO the heatsink, away from the open side.
        const f = fan(k, fanSize, '-z', { depth: 1.1, blade: 0x3d4249 });
        f.position.set(x0 + 1.5 + (len - 3) * ((i + 0.5) / nf), 1.0 + (h - 1.2) / 2, thick - 0.2);
        g.add(f);
    }
    // PCIe fingers and bracket
    g.add(k.box(8.6, 0.9, 0.17, k.mat('fingers', GOLD, 1, 0.3), 0, -0.9, 0));
    g.add(k.box(0.1, h + 0.6, (s.slots || 2) * 2, k.mat('bracket', ALU, 0.9, 0.3), x0 - 0.3, -0.4, thick / 2));
    for (let i = 0; i < (s.iface === 'agp' ? 2 : 4); i++) {
        g.add(k.box(0.3, i === 3 ? 1.5 : 1.7, 0.6, k.mat('gpuport', s.iface === 'agp' ? 0x2b4fb3 : 0x0b0c0e, 0.4, 0.4), x0 - 0.38, 1.4 + i * 2.2, Math.min(1.2, thick / 2)));
    }
    if ((s.power || []).length) {
        const pw = s.power.includes('12vhpwr') ? 1.9 : 2.2 * s.power.length;
        g.add(k.box(pw, 0.8, 0.9, k.mat('pwr', 0x111111), x0 + len * 0.72, h - 0.2, thick / 2));
        addLabel(g, `Power: ${s.power.join(' + ')}`, [x0 + len * 0.72, h + 0.8, thick / 2]);
    }
    const lbl = k.label(part.id, [part.name.replace(part.brand, '').trim().slice(0, 28), part.brand], '#101215', '#e8ecf2', 512, 128);
    const name = new T.Mesh(new T.PlaneGeometry(9, 2.2), new T.MeshStandardMaterial({ map: lbl, roughness: 0.5 }));
    name.rotation.x = -Math.PI / 2;
    name.position.set(x0 + len / 2, h - 0.15 + 0.01, thick / 2);
    g.add(name);
    addLabel(g, `${s.iface === 'agp' ? 'AGP' : 'PCIe'} edge connector`, [0, -0.6, 0]);
    addLabel(g, 'I/O bracket: HDMI / DisplayPort - plug the monitor HERE', [x0 - 0.3, h / 2, thick / 2]);
    addLabel(g, `${nf} fan${nf > 1 ? 's' : ''} over a heatsink, ${s.tdp} W`, [x0 + len / 2, h / 2, thick + 0.5]);
    return g;
}

export function expansion(k: Kit, part: PartRow): THREE_NS.Group {
    const T = k.T;
    const s = part.spec;
    const g = new T.Group();
    const len = (s.length || 150) / 10;
    const pcb = k.box(len, 6, 0.16, k.mat('cardpcb', s.iface === 'pci' ? 0x1f5d2a : 0x1b2a40), -6.0 + len / 2, 0.4, 0);
    g.add(pcb);
    g.add(k.box(Math.min(8, len - 2), 0.8, 0.17, k.mat('fingers', GOLD, 1, 0.3), -1, -0.4, 0));
    g.add(k.box(0.1, 7, 1.8, k.mat('bracket', ALU, 0.9, 0.3), -6.3, -0.4, 0.4));
    g.add(k.box(2, 1.2, 1, k.mat('chip', 0x111113), 0, 2.5, 0.5));
    addLabel(g, `${s.kind} card (${String(s.iface).toUpperCase()})`, [0, 6.6, 0]);
    return g;
}

/** A monitor standing on the desk, screen facing +z. */
export function monitorModel(k: Kit, part: PartRow | null): THREE_NS.Group {
    const T = k.T;
    const g = new T.Group();
    const s = part?.spec || { size: 24, aspect: '16:9', panel: 'IPS', res: '1920x1080', hz: 60 };
    const [aw, ah] = String(s.aspect || '16:9').split(':').map(Number);
    const diag = (s.size || 24) * 2.54;
    const sw = diag * aw / Math.hypot(aw, ah);
    const sh = diag * ah / Math.hypot(aw, ah);
    const crt = s.panel === 'CRT';
    const bezelM = k.mat('mon_bezel_' + (crt ? 'crt' : 'modern'), crt ? 0xcfc9b8 : 0x16181b, crt ? 0.1 : 0.4, crt ? 0.7 : 0.45);
    const lift = crt ? 2 : 9;
    if (crt) {
        g.add(k.rbox(sw + 4, sh + 4, 4, 1.2, bezelM, 0, lift, 0));
        g.add(k.rbox(sw * 0.8, sh * 0.85, 30, 3, bezelM, 0, lift + 1.2, -16));
        g.add(k.box(18, 2, 18, bezelM, 0, 0, -8));
    } else {
        g.add(k.rbox(sw + 0.9, sh + 0.9, 1.2, 0.3, bezelM, 0, lift, 0));
        g.add(k.rbox(sw * 0.35, sh * 0.35, 3, 0.8, bezelM, 0, lift + sh * 0.3, -1.6));
        const neck = k.rbox(4, lift + sh * 0.3, 2.2, 0.6, k.mat('mon_stand', 0x2a2e33, 0.8, 0.3), 0, 0, -3);
        g.add(neck);
        g.add(k.rbox(Math.min(28, sw * 0.5), 1, 20, 0.5, k.mat('mon_stand', 0x2a2e33, 0.8, 0.3), 0, 0, -3));
    }
    const screen = new T.Mesh(new T.PlaneGeometry(sw, sh), new T.MeshStandardMaterial({ color: 0x050608, roughness: 0.25, metalness: 0.1 }));
    screen.position.set(0, lift + (crt ? 2 : 0.45) + sh / 2, crt ? 2.02 : 0.61);
    screen.userData.screen = true;
    g.add(screen);
    const led = new T.Mesh(new T.BoxGeometry(0.4, 0.2, 0.1), new T.MeshStandardMaterial({ color: 0x111111, emissive: 0x000000, emissiveIntensity: 2 }));
    led.position.set(sw / 2 - 1, lift + 0.2, crt ? 2.05 : 0.62);
    led.userData.monitorLed = true;
    g.add(led);
    addLabel(g, part ? `${part.name} - ${s.res} ${s.hz} Hz, inputs: ${(s.inputs || []).join(', ').toUpperCase()}` : 'Bench test monitor (any input)', [0, lift + sh + 2, 0]);
    return g;
}

// ---------------------------------------------------------------------------
// Laptop and phone parts
// ---------------------------------------------------------------------------

export function laptopChassis(k: Kit, part: PartRow, model: Record<string, any>, closed: boolean): THREE_NS.Group {
    const T = k.T;
    const g = new T.Group();
    const apple = model.brand === 'Apple';
    const shell = k.mat('lshell', apple ? 0xb9bec4 : model.brand === 'Lenovo' && model.name.includes('ThinkPad') ? 0x1d1f22 : 0x2b2f35, apple ? 0.9 : 0.3, 0.45);
    const W = 32, D = 22;
    g.add(k.box(W, 0.25, D, shell, 0, 0, 0));
    // Rear edge with the outlet the fan blows through (left) and an air inlet.
    g.add(k.box(W, 0.35, 0.3, shell, 0, 0, -D / 2));
    g.add(k.box(W, 0.3, 0.3, shell, 0, 1.3, -D / 2));
    g.add(k.box(W - 7.2, 0.95, 0.3, shell, 3.6, 0.35, -D / 2));
    g.add(k.box(0.9, 0.95, 0.3, shell, -W / 2 + 0.45, 0.35, -D / 2));
    for (let i = 0; i < 12; i++) g.add(k.box(0.14, 0.95, 0.28, shell, -W / 2 + 1.2 + i * 0.5, 0.35, -D / 2));
    addLabel(g, 'Exhaust vent: the fan pushes warm air out here', [-W / 2 + 4, 1.9, -D / 2]);
    // Rubber feet and the hinges on the rear edge.
    for (const x of [-W / 2 + 7.8, W / 2 - 3]) g.add(k.box(3, 0.7, 0.9, k.mat('hinge', 0x15171a, 0.7, 0.4), x, 1.1, -D / 2 - 0.4));
    g.add(k.box(W, 1.6, 0.3, shell, 0, 0, D / 2));
    g.add(k.box(0.3, 1.6, D, shell, -W / 2, 0, 0));
    g.add(k.box(0.3, 1.6, D, shell, W / 2, 0, 0));
    // Mainboard with the soldered CPU
    g.add(k.box(14.4, 0.12, 11, k.mat('lmb', 0x14181e), -2, 0.25, -4.5));
    // Ports on both edges, soldered to the board or its daughter card.
    for (const [x, z, w] of [[-W / 2, -3, 0.9], [-W / 2, -1, 1.4], [-W / 2, 1.2, 1.5], [W / 2, -2, 1.4], [W / 2, 0.4, 1.4]]) {
        g.add(k.box(0.36, 0.45, w, k.mat('lport', 0x9aa1a9, 0.9, 0.3), x, 0.6, z));
        g.add(k.box(0.4, 0.25, w * 0.8, k.mat('lporth', 0x08090b, 0, 0.9), x, 0.7, z));
    }
    for (let i = 0; i < 7; i++) g.add(k.box(0.7, 0.2, 0.7, k.mat('lchoke', 0x3e3e42, 0.3, 0.5), -8.6, 0.37, -8.6 + i * 0.95));
    g.add(k.box(2.6, 0.18, 2.2, k.mat('bga', 0x1f6b3a), -7, 0.37, -5));
    g.add(k.box(1.4, 0.06, 1.2, k.mat('die', 0x32363d, 0.8, 0.25), -7, 0.55, -5));
    if (model.dgpu) {
        g.add(k.box(2.2, 0.18, 2.2, k.mat('bga', 0x1f6b3a), -2.5, 0.37, -5));
        g.add(k.box(1.3, 0.06, 1.3, k.mat('die', 0x32363d, 0.8, 0.25), -2.5, 0.55, -5));
        addLabel(g, `GPU: ${model.dgpu} (soldered)`, [-2.5, 0.8, -5]);
    }
    addLabel(g, `CPU: ${model.cpu}`, [-7, 0.8, -5]);
    if (model.ram_soldered && !model.ram_slots) {
        for (let i = 0; i < 4; i++) g.add(k.box(1.2, 0.12, 0.9, k.mat('lpddr', 0x101012), -9 + i * 1.5, 0.37, -2.2));
        addLabel(g, `Soldered memory (${model.ram}) - not upgradeable`, [-7, 0.6, -2.2]);
    }
    if (model.wifi === 'soldered') addLabel(g, 'Wi-Fi soldered to the board', [2, 0.6, -8]);
    addLabel(g, `${model.name} chassis`, [W / 2 - 4, 1.8, D / 2]);
    if (closed) {
        const cover = k.box(W - 0.2, 0.2, D - 0.2, k.mat('lcover', apple ? 0xb3b8be : 0x24272b, apple ? 0.9 : 0.3, 0.5), 0, 1.6, 0);
        cover.userData.cover = true;
        g.add(cover);
        // The intake grille over the fan, and the screws that hold the cover.
        const grid = perforated(k, 5.6, 5.6, 0x111316, 0.36);
        grid.rotation.x = -Math.PI / 2;
        grid.position.set(-12.2, 1.815, -6.6);
        g.add(grid);
        for (const x of [-W / 2 + 1, 0, W / 2 - 1]) for (const z of [-D / 2 + 1, D / 2 - 1]) g.add(k.cyl(0.22, 0.05, k.mat('lscrew', 0x8b9198, 0.95, 0.3), x, 1.79, z, 12));
    }
    return g;
}

export const LAPTOP_ANCHORS: Record<string, Anchor> = {
    chassis: { pos: [0, 0, 0], size: [32, 2, 22] },
    cooling: { pos: [-6, 0.6, -5.5], size: [12, 1.5, 6] },
    ram1: { pos: [3, 0.45, -1.2], size: [7.2, 0.8, 3.2] },
    ram2: { pos: [3, 0.85, -1.2], size: [7.2, 0.8, 3.2] },
    m2_1: { pos: [10, 0.4, -4], size: [8.5, 0.8, 2.6] },
    m2_2: { pos: [10, 0.4, -7.5], size: [8.5, 0.8, 2.6] },
    sata_bay: { pos: [11, 0.3, 3], size: [10.5, 1.2, 7.5] },
    msata: { pos: [10, 0.4, -7.5], size: [5.5, 0.8, 3.2] },
    wifi: { pos: [4, 0.4, -8.2], size: [3, 0.8, 2.6] },
    battery: { pos: [-4, 0.3, 6], size: [22, 1.2, 7.5] },
    // Hinged above the rear edge, so the exhaust vent under it stays clear.
    display: { pos: [0, 1.4, -12.3], size: [32, 22, 2] },
    keyboard: { pos: [0, 3.2, 0], size: [32, 1, 22] },
};

export function laptopCooling(k: Kit, part: PartRow): THREE_NS.Group {
    // Anchored so the plate covers the CPU at (-7, -5) and the blower fills the
    // rear-left corner, its fin stack against the outlet in the chassis.
    const T = k.T;
    const g = new T.Group();
    const cop = k.mat('copper', COPPER, 0.9, 0.3);
    g.add(k.box(3.4, 0.18, 3.0, cop, -1, 0, 0.5));
    for (const x of [-2.4, 0.4]) for (const z of [-0.7, 1.7]) g.add(k.cyl(0.2, 0.32, k.mat('screw', 0xd0d5da, 0.95, 0.25), x, 0, z, 10));
    const run = (pts: V3[]) => {
        const c = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)));
        const m = new T.Mesh(new T.TubeGeometry(c, 40, 0.24, 8, false), cop);
        m.scale.y = 0.75;
        m.castShadow = true;
        g.add(m);
    };
    if (part.spec.passive) {
        g.add(k.box(15, 0.12, 6, k.mat('spreader', 0xa9afb6, 0.85, 0.35), 3, 0.18, 0.4));
        addLabel(g, 'Fanless: a metal plate spreads the heat into the chassis', [3, 0.8, 0.4]);
    } else {
        run([[5.4, 0.3, 0.4], [2, 0.3, 0.4], [-1, 0.3, 0.4], [-2.6, 0.3, -1.4], [-3.4, 0.3, -4.2], [-6, 0.3, -4.55], [-8.8, 0.3, -4.55]]);
        run([[5.4, 0.3, 1.1], [2, 0.3, 1.1], [-1.4, 0.3, 1.0], [-3.1, 0.3, -1.0], [-3.9, 0.3, -3.6], [-6, 0.3, -4.1], [-8.8, 0.3, -4.1]]);
        // Blower: air in from above (and through the bottom cover), out through the fins.
        const house = k.mat('blower', 0x15181c, 0.2, 0.55);
        g.add(k.box(5.9, 0.1, 5.4, house, -6.2, -0.05, -0.9));
        for (const x of [-9.1, -3.3]) g.add(k.box(0.15, 0.85, 5.4, house, x, 0, -0.9));
        g.add(k.box(5.9, 0.85, 0.15, house, -6.2, 0, 1.75));
        const f = fan(k, 5.2, '-y', { depth: 0.75, blade: 0x30343a });
        f.position.set(-6.2, 0.45, -0.9);
        g.add(f);
        const fins = new T.InstancedMesh(new T.BoxGeometry(0.05, 0.8, 1.1), k.mat('lfins', ALU, 0.85, 0.3), 30);
        const m4 = new T.Matrix4();
        for (let i = 0; i < 30; i++) { m4.makeTranslation(-9 + i * 0.193, 0.42, -4.35); fins.setMatrixAt(i, m4); }
        g.add(fins);
        g.add(arrowAlong(k, 4, '-z', false, [-6.2, 0.45, -5.8]));
        addLabel(g, 'Blower fan: air in from below, out through the fins', [-6.2, 1.2, -0.9]);
        addLabel(g, 'Fin stack at the exhaust vent', [-6.2, 1.1, -4.4]);
    }
    addLabel(g, 'Copper plate over the CPU (with fresh paste)', [-1, 0.6, 0.5]);
    return g;
}

export function laptopBattery(k: Kit, part: PartRow): THREE_NS.Group {
    const g = new k.T.Group();
    const lbl = k.label(part.id, [`${part.spec.wh} Wh`, 'Li-ion polymer', part.name.slice(0, 30)], '#1d2026', '#e8e8e8');
    const m = new k.T.Mesh(new k.T.BoxGeometry(20, 0.9, 7), [
        k.mat('lbat', 0x1d2026), k.mat('lbat', 0x1d2026), new k.T.MeshStandardMaterial({ map: lbl }),
        k.mat('lbat', 0x1d2026), k.mat('lbat', 0x1d2026), k.mat('lbat', 0x1d2026)]);
    m.position.y = 0.45;
    m.castShadow = true;
    g.add(m);
    g.add(k.box(1.5, 0.3, 0.8, k.mat('bconn', WHITE), 0, 0.2, -3.8));
    addLabel(g, 'Battery connector - disconnect first!', [0, 0.6, -3.8]);
    return g;
}

export function laptopDisplay(k: Kit, part: PartRow, on: boolean): THREE_NS.Group {
    const T = k.T;
    const g = new T.Group();
    const lid = k.box(32, 21, 0.6, k.mat('lid', 0x24272b, 0.5, 0.45), 0, 0, 0);
    g.add(lid);
    void on;
    const screen = new T.Mesh(new T.PlaneGeometry(30, 18.5), new T.MeshStandardMaterial({ color: 0x050608, roughness: 0.15, metalness: 0.2 }));
    screen.position.set(0, 10.5, 0.31);
    screen.userData.screen = true;
    g.add(screen);
    g.rotation.x = -0.18;
    addLabel(g, `${part.spec.res} panel (${part.spec.connector} cable)`, [0, 18, 0.5]);
    return g;
}

export function keyboardDeck(k: Kit, part: PartRow): THREE_NS.Group {
    const T = k.T;
    const g = new T.Group();
    g.add(k.box(31.8, 0.4, 21.8, k.mat('deck', 0x2b2e33, 0.4, 0.5, { transparent: true, opacity: 0.45, depthWrite: false }), 0, 0, 0));
    const keyM = k.mat('key', 0x15171a, 0.1, 0.6);
    // Real key widths, in key units: each row adds up to 15.
    const rows = [
        Array(15).fill(1), [...Array(13).fill(1), 2], [1.5, ...Array(12).fill(1), 1.5], [1.75, ...Array(11).fill(1), 2.25],
        [2.25, ...Array(10).fill(1), 2.75], [1.25, 1, 1, 1.25, 5.5, 1.25, 0.75, 1, 1, 1],
    ];
    const n = rows.reduce((a, r) => a + r.length, 0);
    const inst = new T.InstancedMesh(new T.BoxGeometry(1, 0.2, 1), keyM, n);
    const m = new T.Matrix4();
    const u = 1.86;
    let i = 0;
    rows.forEach((row, r) => {
        let x = -7.5 * u;
        for (const w of row) {
            const dz = r ? 1.5 : 0.95;
            m.makeScale(w * u - 0.26, 1, dz);
            m.setPosition(x + (w * u) / 2, 0.5, r ? -8.3 + r * 1.76 : -8.7);
            inst.setMatrixAt(i++, m);
            x += w * u;
        }
    });
    g.add(inst);
    g.add(k.box(10.4, 0.05, 6.2, k.mat('pad', 0x3a3e45, 0.3, 0.3), 0, 0.41, 6.6));
    g.add(k.cyl(0.55, 0.12, k.mat('powerkey', 0x9aa1a9, 0.8, 0.35), 14.6, 0.4, -9.9, 24));
    addLabel(g, 'Keyboard / top case (power button here)', [0, 1, -9]);
    return g;
}

export function wifiCard(k: Kit, part: PartRow): THREE_NS.Group {
    const g = new k.T.Group();
    const mpcie = part.spec.form === 'mpcie';
    g.add(k.box(mpcie ? 5 : 3, 0.1, mpcie ? 3 : 2.2, k.mat('wifipcb', 0x1b2a40), 0, 0, 0));
    g.add(k.box(1.4, 0.2, 1.2, k.mat('shield', ALU, 0.9, 0.3), 0.3, 0.1, 0));
    g.add(k.cyl(0.18, 0.15, k.mat('ufl', GOLD, 1, 0.3), -0.9, 0.1, -0.6, 10));
    g.add(k.cyl(0.18, 0.15, k.mat('ufl', GOLD, 1, 0.3), -0.9, 0.1, 0.6, 10));
    k.T && addLabel(g, `${part.spec.standard} - antenna leads clip on`, [0, 0.5, 0]);
    return g;
}

const PHONE_SIZE: Record<string, [number, number]> = {
    'ph-nokia-3310': [4.8, 11.3], 'ph-galaxy-s5': [7.25, 14.2], 'ph-iphone-8': [6.73, 13.8],
    'ph-iphone-13': [7.15, 14.67], 'ph-iphone-15-pro': [7.06, 14.66], 'ph-galaxy-s23': [7.08, 14.63],
    'ph-pixel-8': [7.08, 15.05],
};

export function phoneSize(model: string): [number, number] {
    return PHONE_SIZE[model] || [7, 14.5];
}

export function phoneAnchors(model: string, keypad: boolean): Record<string, Anchor> {
    const [w, d] = phoneSize(model);
    const a: Record<string, Anchor> = {
        frame: { pos: [0, 0, 0], size: [w, 1, d] },
        logic_board: { pos: [w * 0.18, 0.15, -d * 0.3], size: [w * 0.55, 0.5, d * 0.32] },
        battery: { pos: [-w * 0.05, 0.15, d * 0.08], size: [w * 0.8, 0.5, d * 0.42] },
        display: { pos: [w + 1.2, 0, 0], size: [w, 0.6, d] },
        port: { pos: [0, 0.15, d * 0.44], size: [w * 0.5, 0.4, 0.8] },
        adhesive: { pos: [0, 0.72, 0], size: [w, 0.2, d] },
    };
    if (keypad) {
        a.keypad = { pos: [0, 0.15, d * 0.25], size: [w * 0.8, 0.3, d * 0.35] };
        a.logic_board = { pos: [0, 0.12, -d * 0.15], size: [w * 0.8, 0.4, d * 0.4] };
    } else {
        a.camera = { pos: [-w * 0.27, 0.15, -d * 0.38], size: [w * 0.35, 0.6, w * 0.35] };
        a.front_camera = { pos: [0, 0.2, -d * 0.47], size: [w * 0.4, 0.3, 0.6] };
        a.speaker = { pos: [w * 0.28, 0.15, d * 0.4], size: [w * 0.3, 0.4, 0.9] };
    }
    return a;
}

export function phoneFrame(k: Kit, part: PartRow, model: Record<string, any>): THREE_NS.Group {
    const T = k.T;
    const g = new T.Group();
    const [w, d] = phoneSize(model.id);
    const color = model.brand === 'Apple' ? (model.id.includes('15-pro') ? 0x8c8a85 : 0x2c3e50) : model.keypad ? 0x24324a : 0x2a2d33;
    const r = model.keypad ? 1.6 : 0.9;
    const shape = new T.Shape();
    shape.moveTo(-w / 2 + r, -d / 2);
    shape.lineTo(w / 2 - r, -d / 2);
    shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
    shape.lineTo(w / 2, d / 2 - r);
    shape.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
    shape.lineTo(-w / 2 + r, d / 2);
    shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
    shape.lineTo(-w / 2, -d / 2 + r);
    shape.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
    const hole = new T.Path();
    const iw = w - 0.4, id = d - 0.4, ir = Math.max(0.2, r - 0.2);
    hole.moveTo(-iw / 2 + ir, -id / 2);
    hole.lineTo(iw / 2 - ir, -id / 2);
    hole.quadraticCurveTo(iw / 2, -id / 2, iw / 2, -id / 2 + ir);
    hole.lineTo(iw / 2, id / 2 - ir);
    hole.quadraticCurveTo(iw / 2, id / 2, iw / 2 - ir, id / 2);
    hole.lineTo(-iw / 2 + ir, id / 2);
    hole.quadraticCurveTo(-iw / 2, id / 2, -iw / 2, id / 2 - ir);
    hole.lineTo(-iw / 2, -id / 2 + ir);
    hole.quadraticCurveTo(-iw / 2, -id / 2, -iw / 2 + ir, -id / 2);
    shape.holes.push(hole);
    const rim = new T.Mesh(new T.ExtrudeGeometry(shape, { depth: 0.75, bevelEnabled: false, curveSegments: 10 }), k.mat('prim', color, 0.85, 0.3));
    rim.rotation.x = -Math.PI / 2;
    rim.castShadow = true;
    g.add(rim);
    // A solid back: the shape above has the frame's hole in it, this one must not.
    const solid = new T.Shape(shape.getPoints(10));
    const back = new T.Mesh(new T.ShapeGeometry(solid), k.mat('pback', model.brand === 'Apple' ? 0x2f3d4c : 0x23262b, 0.3, 0.25, { side: T.DoubleSide }));
    back.rotation.x = -Math.PI / 2;
    back.position.y = 0.03;
    g.add(back);
    // What is under the parts: the metal midframe with its bays and screw posts.
    const plate = k.mat('pmid', 0x7d848c, 0.8, 0.4);
    g.add(k.box(w - 0.7, 0.05, d - 0.7, plate, 0, 0.04, 0));
    if (!model.keypad) {
        const coil = k.mat('pcoil', 0xb87333, 0.8, 0.4);
        for (let i = 0; i < 5; i++) {
            const c = new T.Mesh(new T.TorusGeometry(1.1 + i * 0.22, 0.035, 5, 48), coil);
            c.rotation.x = Math.PI / 2;
            c.position.set(0, 0.11, d * 0.08);
            g.add(c);
        }
    }
    const post = k.mat('ppost', 0xd0d5da, 0.95, 0.3);
    for (const x of [-w / 2 + 0.45, w / 2 - 0.45]) for (const z of [-d * 0.44, -d * 0.14, d * 0.34, d * 0.45]) g.add(k.cyl(0.13, 0.42, post, x, 0.05, z, 12));
    // Antenna gaps in the metal frame, the charging port and the speaker holes.
    const gap = k.mat('pant', 0x5a6068, 0, 0.8);
    for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) for (const z of [-d / 2 + 1.3, d / 2 - 1.3]) g.add(k.box(0.23, 0.76, 0.12, gap, x, 0, z));
    g.add(k.box(0.95, 0.32, 0.24, k.mat('pporth', 0x050608, 0.2, 0.9), 0, 0.22, d / 2 - 0.1));
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.add(k.box(0.12, 0.12, 0.23, k.mat('pporth', 0x050608, 0.2, 0.9), s * (1.1 + i * 0.22), 0.32, d / 2 - 0.1));
    g.add(k.box(0.15, 0.3, 0.8, k.mat('btn', color, 0.85, 0.3), -w / 2 - 0.07, 0.25, -d * 0.26));
    g.add(k.box(0.15, 0.3, 0.8, k.mat('btn', color, 0.85, 0.3), -w / 2 - 0.07, 0.25, -d * 0.18));
    g.add(k.box(0.15, 0.3, 1.6, k.mat('btn', color, 0.85, 0.3), w / 2 + 0.07, 0.25, -d * 0.2));
    addLabel(g, `${model.name} - ${model.glued ? 'glued (' + model.ip + ')' : 'clips / screws'}`, [0, 1.2, -d / 2]);
    return g;
}

export function phonePart(k: Kit, part: PartRow, model: Record<string, any>, on: boolean): THREE_NS.Group {
    const T = k.T;
    const g = new T.Group();
    const a = phoneAnchors(model.id, !!model.keypad);
    const [w, d] = phoneSize(model.id);
    switch (part.cat) {
        case 'logic_board': {
            const s = a.logic_board.size;
            g.add(k.box(s[0], 0.12, s[2], k.mat('plb', 0x14322a), 0, 0, 0));
            g.add(k.box(s[0] * 0.45, 0.22, s[2] * 0.45, k.mat('can', ALU, 0.9, 0.3), 0, 0.12, 0));
            for (let i = 0; i < 6; i++) g.add(k.box(0.5, 0.1, 0.4, k.mat('chip', 0x111113), -s[0] / 2 + 0.5 + i * (s[0] - 1) / 5, 0.12, s[2] / 2 - 0.4));
            addLabel(g, `SoC under the shield: ${part.spec.soc} (CPU + GPU + NPU + modem)`, [0, 0.5, 0]);
            addLabel(g, 'LPDDR RAM stacked on the SoC (PoP)', [0, 0.4, -s[2] / 3]);
            break;
        }
        case 'phone_battery': {
            const s = a.battery.size;
            const lbl = k.label(part.id, [part.spec.oem ? 'Li-ion' : 'Aftermarket', part.name.slice(0, 28)], part.spec.oem ? '#2b2e33' : '#5a4628', '#f2f2f2');
            const m = new T.Mesh(new T.BoxGeometry(s[0], 0.4, s[2]), [k.mat('pbat', 0x2b2e33), k.mat('pbat', 0x2b2e33), new T.MeshStandardMaterial({ map: lbl }), k.mat('pbat', 0x2b2e33), k.mat('pbat', 0x2b2e33), k.mat('pbat', 0x2b2e33)]);
            m.position.y = 0.2;
            g.add(m);
            addLabel(g, 'Battery - pull tabs / adhesive strips; never puncture', [0, 0.6, 0]);
            break;
        }
        case 'phone_display': {
            g.add(k.box(w - 0.1, 0.25, d - 0.1, k.mat('pglass', 0x0b0d10, 0.4, 0.08), 0, 0, 0));
            void on;
            const scr = new T.Mesh(new T.PlaneGeometry(w - 0.5, d - 0.6), new T.MeshStandardMaterial({ color: 0x050608, roughness: 0.1 }));
            scr.rotation.x = -Math.PI / 2;
            scr.position.y = 0.26;
            scr.userData.screen = true;
            if (model.keypad) scr.scale.set(0.8, 0.4, 1), scr.position.z = -d * 0.2;
            g.add(scr);
            addLabel(g, `${part.spec.tech} display assembly${part.spec.oem ? '' : ' (aftermarket)'}`, [0, 0.6, 0]);
            break;
        }
        case 'phone_camera': {
            const s = a.camera.size;
            g.add(k.box(s[0], 0.5, s[2], k.mat('cammod', 0x15171a), 0, 0, 0));
            for (const [x, z] of [[-0.35, -0.35], [0.35, 0.35], [-0.35, 0.35]]) g.add(k.cyl(0.28, 0.2, k.mat('lens', 0x0a0b10, 0.6, 0.05), x * s[0], 0.5, z * s[2], 20));
            addLabel(g, 'Rear camera module (sensor + lenses)', [0, 0.9, 0]);
            break;
        }
        case 'phone_front_camera':
            g.add(k.box(a.front_camera.size[0], 0.15, 0.5, k.mat('fcam', 0x1a1c20), 0, 0, 0));
            g.add(k.cyl(0.15, 0.12, k.mat('lens', 0x0a0b10, 0.6, 0.05), 0, 0.15, 0, 16));
            addLabel(g, 'Front camera + proximity/Face ID sensors', [0, 0.4, 0]);
            break;
        case 'phone_speaker':
            g.add(k.box(a.speaker.size[0], 0.35, 0.8, k.mat('spk', 0x2a2b2f), 0, 0, 0));
            addLabel(g, 'Loudspeaker', [0, 0.5, 0]);
            break;
        case 'phone_port':
            g.add(k.box(a.port.size[0], 0.1, 0.7, k.mat('flex', 0xc98a2b, 0.2, 0.6), 0, 0, 0));
            g.add(k.box(0.9, 0.3, 0.4, k.mat('portm', ALU, 0.9, 0.3), 0, 0.1, 0.25));
            addLabel(g, `Charging port flex (${part.spec.port})`, [0, 0.5, 0]);
            break;
        case 'phone_keypad':
            g.add(k.box(a.keypad.size[0], 0.2, a.keypad.size[2], k.mat('keypad', 0x9aa3ad, 0.1, 0.7), 0, 0, 0));
            addLabel(g, 'Keypad mat (rubber domes)', [0, 0.4, 0]);
            break;
        case 'phone_adhesive': {
            const edge = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(w - 0.3, 0.02, d - 0.3)), new T.LineBasicMaterial({ color: 0xff9a2a }));
            g.add(edge);
            addLabel(g, 'Adhesive gasket - restores water resistance', [w / 2, 0.2, 0]);
            break;
        }
        default:
            g.add(k.box(1, 0.3, 1, k.mat('generic', 0x555555), 0, 0, 0));
    }
    return g;
}

/** Any part as a standalone model (parts room preview, inspect mode). */
// ---------------------------------------------------------------------------
// Desk peripherals
// ---------------------------------------------------------------------------

/** An arrow along local +Y: blue = air coming in, red = hot air going out. */
const KB_BEIGE = 0xd9d3c3;

export function peripheralModel(k: Kit, part: PartRow): THREE_NS.Group {
    const T = k.T;
    const g = new T.Group();
    const s = part.spec;
    const old = (part.year || 2020) < 2005;
    const body = k.mat('per_' + (old ? 'beige' : 'black'), old ? KB_BEIGE : 0x1e2126, old ? 0 : 0.15, 0.55);
    const conn = (s.conn || []).map((c: string) => c.toUpperCase()).join(' / ');
    switch (s.kind) {
        case 'keyboard': {
            g.add(k.rbox(44, 2, 14, 0.8, body, 0, 0, 0));
            const keys = k.tex('kbkeys_' + (old ? 'b' : 'd'), 512, 160, (c, w, h) => {
                c.fillStyle = old ? '#cfc8b6' : '#16181c';
                c.fillRect(0, 0, w, h);
                c.fillStyle = old ? '#efe9dc' : '#2c3036';
                for (let r = 0; r < 5; r++) for (let i = 0; i < 15; i++) c.fillRect(8 + i * 26, 8 + r * 29, 22, 24);
                c.fillRect(110, 8 + 4 * 29, 180, 24);
                for (let r = 0; r < 5; r++) for (let i = 0; i < 4; i++) c.fillRect(410 + i * 25, 8 + r * 29, 21, 24);
            });
            const top = new T.Mesh(new T.PlaneGeometry(42, 12), new T.MeshStandardMaterial({ map: keys, roughness: 0.6 }));
            top.rotation.x = -Math.PI / 2;
            top.position.y = 2.02;
            g.add(top);
            break;
        }
        case 'mouse': {
            const m = new T.Mesh(new T.SphereGeometry(1, 24, 16), body);
            m.scale.set(3.1, 1.9, 5.4);
            m.position.y = 0.9;
            m.castShadow = true;
            g.add(m);
            g.add(k.cyl(0.35, 0.6, k.mat('wheel', 0x50555c, 0.3, 0.5), 0, 2.4, -1.6));
            break;
        }
        case 'speakers': {
            for (const x of [-16, 16]) {
                g.add(k.rbox(8, 13, 8, 1.2, body, x, 0, 0));
                const cone = k.cyl(2.8, 0.4, k.mat('spk_cone', 0x3a3d42, 0.2, 0.8), x, 0, 0);
                cone.rotation.x = Math.PI / 2;
                cone.position.set(x, 5, 4.1);
                g.add(cone);
                const tw = k.cyl(1.1, 0.4, k.mat('spk_tw', 0x8a8f96, 0.6, 0.3), x, 0, 0);
                tw.rotation.x = Math.PI / 2;
                tw.position.set(x, 10.2, 4.1);
                g.add(tw);
            }
            break;
        }
        case 'headset': {
            const band = new T.Mesh(new T.TorusGeometry(8, 0.7, 10, 32, Math.PI), body);
            band.position.y = 1.5;
            band.rotation.x = -Math.PI / 2;
            g.add(band);
            for (const x of [-8, 8]) {
                const cup = k.cyl(3.4, 2.4, k.mat('hs_cup', 0x2c2f35, 0.1, 0.8), x, 0, 0);
                g.add(cup);
            }
            g.add(k.cyl(0.25, 6, body, -8, 0, 4));
            break;
        }
        case 'webcam': {
            g.add(k.rbox(9, 3, 3, 1.2, body, 0, 3, 0));
            const lens = k.cyl(1, 0.4, k.mat('lens', 0x0a0c10, 0.6, 0.1), 0, 0, 0);
            lens.rotation.x = Math.PI / 2;
            lens.position.set(0, 4.5, 1.6);
            g.add(lens);
            g.add(k.box(3, 3, 3, body, 0, 0, 0));
            break;
        }
        case 'usb': {
            g.add(k.rbox(1.8, 0.9, 4.2, 0.3, k.mat('usb_body', 0xb52025, 0.1, 0.5), 0, 0, 0));
            g.add(k.box(1.2, 0.5, 1.3, k.mat('usb_tip', ALU, 0.9, 0.25), 0, 0.2, -2.7));
            break;
        }
        default: {
            g.add(k.rbox(15, 4, 10, 2.5, k.mat('pad', 0xe8e8e4, 0.05, 0.5), 0, 0, 0));
            for (const x of [-3.5, 3.5]) g.add(k.cyl(0.9, 1.2, k.mat('stick', 0x22252a, 0.1, 0.7), x, 3.6, x < 0 ? -1 : 1.5));
        }
    }
    addLabel(g, `${part.name} - plugs: ${conn}`, [0, 6, 0]);
    return g;
}

export function buildPart(k: Kit, part: PartRow, ctx: { laptop?: any; phone?: any; on?: boolean } = {}): THREE_NS.Group {
    switch (part.cat) {
        case 'case_fan': return caseFanModel(k, part);
        case 'peripheral': return peripheralModel(k, part);
        case 'motherboard': return motherboard(k, part);
        case 'cpu': return cpu(k, part);
        case 'cooler': return cooler(k, part);
        case 'ram': return ram(k, part);
        case 'storage': return storage(k, part);
        case 'gpu': return gpu(k, part);
        case 'expansion': return expansion(k, part);
        case 'psu': return psu(k, part);
        case 'case': { const dm = part.spec.dims || [46, 21, 44]; return caseModel(k, part, { w: dm[0], h: dm[1], d: dm[2] }); }
        case 'monitor': return monitorModel(k, part);
        case 'laptop_chassis': return laptopChassis(k, part, ctx.laptop || { brand: part.brand, name: part.name, cpu: '', ram: '' }, false);
        case 'laptop_cooling': return laptopCooling(k, part);
        case 'battery': return laptopBattery(k, part);
        case 'display': return laptopDisplay(k, part, !!ctx.on);
        case 'keyboard': return keyboardDeck(k, part);
        case 'wifi': return wifiCard(k, part);
        case 'phone_frame': return phoneFrame(k, part, ctx.phone || { id: part.spec.model, brand: part.brand, name: part.name, keypad: false, glued: true, ip: '' });
        default: {
            const phone = ctx.phone || { id: (part.spec.fits || [''])[0], brand: part.brand, name: part.name, keypad: String(part.id).includes('nokia') };
            return phonePart(k, part, phone, !!ctx.on);
        }
    }
}
