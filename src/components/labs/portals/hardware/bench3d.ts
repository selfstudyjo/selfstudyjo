/**
 * The hardware workbench scene: a 3D electronics bench (three.js).
 *
 *  - orbit with damping; zoom TO THE CURSOR, so a scroll over a capacitor goes
 *    to the capacitor; pan with the right button
 *  - click a part to select it (and see its annotated features), double-click
 *    or "Focus" to fly the camera to it, "Inspect" to isolate it on a turntable
 *  - exploded view: every part lifts off its slot by a category offset - the
 *    explanatory animation of how a machine is layered
 *  - drag a part from the parts room onto a GLOWING slot (only the free slots
 *    that physically accept it glow), or drag an installed part to another
 *    slot or onto the mat to take it out
 *  - spinning fans, debug LEDs and lit screens follow the last power-on result
 *
 * The scene never decides anything: it emits `drop`, `move`, `select` and the
 * Vue skin turns those into `hw ...` commands, so grading sees exactly what a
 * typed command would have produced. Three.js is imported dynamically - the
 * scene costs nothing until the bench is opened.
 */
import type * as THREE_NS from 'three';
import {
    Kit, boardAnchors, boardSize, buildPart, LAPTOP_ANCHORS, phoneAnchors, phoneSize,
    laptopChassis, caseModel, phoneFrame, type PartRow, type Anchor,
} from './models';

type T3 = typeof THREE_NS;

export interface SlotRow { id: string; label: string; accepts: string[]; iid: string; part: string; seated: boolean }
export interface ItemRow { iid: string; part: string; cat: string; name: string; slot: string; seated: boolean }
export interface DeviceView {
    name: string; type: string; model: string; items: ItemRow[]; slots: SlotRow[]; cables: string[];
    opened: boolean; stage: string; led: string; booted: boolean; posted: boolean; adhesive: boolean;
    battery_connected: boolean;
}
export interface LabelPos { text: string; x: number; y: number }
export interface BenchEvents {
    select(iid: string | null): void;
    hover(text: string): void;
    drop(partId: string, slot: string): void;
    move(iid: string, slot: string | null): void;
    labels(list: LabelPos[]): void;
}

const EXPLODE: Record<string, number> = {
    motherboard: 3, cpu: 1.8, cooler: 9, ram: 5.5, gpu: 13, expansion: 10, storage: 2.5,
    laptop_cooling: 3, keyboard: 9, battery: 1.5, wifi: 2, phone_display: 3, logic_board: 1.6,
    phone_battery: 1, phone_camera: 1.3, phone_front_camera: 1.3, phone_speaker: 1, phone_port: 0.8,
};

export class HardwareScene {
    private T!: T3;
    private kit!: Kit;
    private renderer!: THREE_NS.WebGLRenderer;
    private scene!: THREE_NS.Scene;
    private camera!: THREE_NS.PerspectiveCamera;
    private controls: any;
    private ray!: THREE_NS.Raycaster;
    private device!: THREE_NS.Group;
    private turntable: THREE_NS.Group | null = null;
    private targets: THREE_NS.Mesh[] = [];
    private cables: THREE_NS.Group | null = null;
    private groups = new Map<string, THREE_NS.Group>();
    private home = new Map<string, THREE_NS.Vector3>();
    private flying = new Map<string, number>();
    private catalog = new Map<string, PartRow>();
    private models: { laptops: Record<string, any>; phones: Record<string, any> } = { laptops: {}, phones: {} };
    private view: DeviceView | null = null;
    private signature = '';
    private known = new Set<string>();
    private explode = 0;
    private explodeShown = 0;
    private selected: string | null = null;
    private dragging: { kind: 'room' | 'part'; partId: string; iid?: string; cat: string; ghost?: THREE_NS.Group } | null = null;
    private hoverTarget: THREE_NS.Mesh | null = null;
    private frame = 0;
    private destroyed = false;
    private resizeObs?: ResizeObserver;
    private flyTo: { pos: THREE_NS.Vector3; target: THREE_NS.Vector3; t: number } | null = null;
    private downAt: { x: number; y: number; t: number } | null = null;
    private lastClick = 0;
    private running = false;
    private labelTick = 0;

    constructor(private host: HTMLElement, private ev: BenchEvents) {}

    async init() {
        const T = (await import('three')) as unknown as T3;
        const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
        const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
        if (this.destroyed) return;
        this.T = T;
        this.kit = new Kit(T);
        const r = new T.WebGLRenderer({ antialias: true, alpha: false });
        r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        r.shadowMap.enabled = true;
        r.shadowMap.type = T.PCFSoftShadowMap;
        r.toneMapping = T.ACESFilmicToneMapping;
        (r as any).outputColorSpace = (T as any).SRGBColorSpace;
        this.renderer = r;
        this.host.appendChild(r.domElement);
        r.domElement.style.display = 'block';
        r.domElement.style.touchAction = 'none';
        const scene = new T.Scene();
        scene.background = new T.Color(0x23272e);
        const pm = new T.PMREMGenerator(r);
        scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
        this.scene = scene;
        this.camera = new T.PerspectiveCamera(40, 1, 0.5, 2000);
        this.camera.position.set(38, 46, 58);
        const c = new OrbitControls(this.camera, r.domElement);
        c.enableDamping = true;
        c.dampingFactor = 0.08;
        c.zoomToCursor = true;
        c.minDistance = 3;
        c.maxDistance = 220;
        c.maxPolarAngle = Math.PI * 0.495;
        c.target.set(0, 4, 0);
        this.controls = c;
        this.ray = new T.Raycaster();
        // Lights
        scene.add(new T.HemisphereLight(0xdfe8ff, 0x2a2420, 0.55));
        const key = new T.DirectionalLight(0xffffff, 1.6);
        key.position.set(30, 60, 25);
        key.castShadow = true;
        key.shadow.mapSize.set(2048, 2048);
        const sc = key.shadow.camera as THREE_NS.OrthographicCamera;
        sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 160;
        key.shadow.bias = -0.0004;
        scene.add(key);
        const rim = new T.DirectionalLight(0x9fc4ff, 0.5);
        rim.position.set(-40, 25, -30);
        scene.add(rim);
        // Bench: an ESD mat on a wooden workbench
        const mat = this.kit.tex('esd', 512, 512, (g, w, h) => {
            g.fillStyle = '#3b5d73';
            g.fillRect(0, 0, w, h);
            g.strokeStyle = 'rgba(255,255,255,0.10)';
            for (let i = 0; i <= w; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
            g.fillStyle = 'rgba(255,255,255,0.25)';
            g.font = 'bold 22px Arial';
            g.fillText('ESD SAFE WORK AREA', 18, h - 18);
        });
        mat.wrapS = mat.wrapT = T.RepeatWrapping;
        mat.repeat.set(3, 2);
        const matMesh = new T.Mesh(new T.PlaneGeometry(150, 100), new T.MeshStandardMaterial({ map: mat, roughness: 0.92 }));
        matMesh.rotation.x = -Math.PI / 2;
        matMesh.receiveShadow = true;
        matMesh.userData.mat = true;
        scene.add(matMesh);
        const bench = new T.Mesh(new T.BoxGeometry(220, 4, 140), new T.MeshStandardMaterial({ color: 0x5b4632, roughness: 0.8 }));
        bench.position.y = -2.05;
        bench.receiveShadow = true;
        scene.add(bench);
        this.device = new T.Group();
        scene.add(this.device);
        this.bindPointer();
        this.resizeObs = new ResizeObserver(() => this.resize());
        this.resizeObs.observe(this.host);
        this.resize();
        this.running = true;
        this.loop();
    }

    // ------------------------------------------------------------------ data

    setCatalog(parts: PartRow[], laptops: Record<string, any>, phones: Record<string, any>) {
        this.catalog = new Map(parts.map(p => [p.id, p]));
        this.models = { laptops, phones };
        this.signature = '';
        if (this.view) this.setDevice(this.view);
    }

    setDevice(view: DeviceView | null) {
        this.view = view;
        if (!this.T) return;
        const sig = view ? JSON.stringify([view.name, view.items.map(i => [i.iid, i.slot, i.seated]), view.cables,
            view.opened, view.stage, view.led, view.adhesive]) : '';
        if (sig === this.signature) return;
        const firstOfDevice = !this.signature || !view || !this.signature.startsWith(JSON.stringify([view.name]).slice(0, -1));
        this.signature = sig;
        this.rebuild(firstOfDevice);
    }

    setExplode(v: number) { this.explode = Math.max(0, Math.min(1, v)); }

    private part(id: string): PartRow | null { return this.catalog.get(id) || null; }

    private clearGroup(g: THREE_NS.Object3D) {
        for (const child of [...g.children]) {
            g.remove(child);
            child.traverse((o: any) => { if (o.geometry) o.geometry.dispose(); });
        }
    }

    /** World anchors for every slot of the current device. */
    private anchors(view: DeviceView): Record<string, Anchor> {
        const out: Record<string, Anchor> = {};
        if (view.type === 'desktop') {
            const caseItem = view.items.find(i => i.cat === 'case');
            const boardItem = view.items.find(i => i.cat === 'motherboard');
            const board = boardItem ? this.part(boardItem.part) : null;
            const [W, D] = board ? boardSize(board.spec) : [24.4, 30.5];
            let bc: [number, number, number];
            if (caseItem) {
                bc = [-23 + 2 + W / 2, 1.2, -22 + 3 + D / 2];
                out.case = { pos: [0, 0, 0], size: [46, 2, 44] };
                out.psu = { pos: [-23 + 9, 0.3, 22 - 8], size: [15, 9, 14] };
                for (let i = 0; i < 6; i++) out[`drive${i + 1}`] = { pos: [23 - 9, 0.3 + i * 3.0, 22 - 7], size: [15, 2.8, 11] };
            } else {
                bc = [0, 5.4, 0];
                out.case = { pos: [0, 0, 0], size: [44, 1, 40] };
                out.psu = { pos: [-W / 2 - 12, 0, 6], size: [15, 9, 14] };
                for (let i = 0; i < 6; i++) out[`drive${i + 1}`] = { pos: [W / 2 + 10, 0, -10 + i * 7.5], size: [15, 3, 7] };
            }
            out.board = { pos: bc, size: [W, 1, D] };
            if (board) {
                for (const [id, a] of Object.entries(boardAnchors(board.spec))) {
                    out[id] = { pos: [bc[0] + a.pos[0], bc[1] + a.pos[1], bc[2] + a.pos[2]], size: a.size };
                }
            }
        } else if (view.type === 'laptop') {
            for (const [id, a] of Object.entries(LAPTOP_ANCHORS)) {
                out[id] = { ...a, rotY: id.startsWith('ram') ? Math.PI / 2 : 0 };
            }
        } else {
            const model = this.models.phones[view.model] || { keypad: false };
            const a = phoneAnchors(view.model, !!model.keypad);
            const [w] = phoneSize(view.model);
            for (const [id, v] of Object.entries(a)) out[id] = v;
            if (!view.opened) out.display = { pos: [0, 0.78, 0], size: a.display.size };
            void w;
        }
        return out;
    }

    private rebuild(fresh: boolean) {
        const T = this.T;
        const view = this.view;
        this.clearGroup(this.device);
        this.groups.clear();
        this.home.clear();
        this.clearTargets();
        if (!view) return;
        const anchors = this.anchors(view);
        const on = view.stage === 'booted' || view.stage === 'bios' || view.stage === 'no-signal' || view.stage === 'shutdown';

        // The base: case / cardboard box, laptop chassis, phone frame
        if (view.type === 'desktop') {
            const caseItem = view.items.find(i => i.cat === 'case');
            if (caseItem) {
                const p = this.part(caseItem.part);
                if (p) this.place(caseItem, caseModel(this.kit, p, { w: 46, d: 44 }), anchors.case, 0);
            } else if (view.items.some(i => i.cat === 'motherboard')) {
                const box = this.kit.box(34, 5.3, 28, this.kit.mat('cardboard', 0x9c7a52, 0, 0.95), 0, 0, 0);
                box.userData.decor = true;
                this.device.add(box);
            }
        }
        for (const item of view.items) {
            const p = this.part(item.part);
            if (!p || item.cat === 'case') continue;
            let model: THREE_NS.Group;
            if (item.cat === 'laptop_chassis') {
                model = laptopChassis(this.kit, p, this.models.laptops[view.model] || {}, !view.opened);
            } else if (item.cat === 'phone_frame') {
                model = phoneFrame(this.kit, p, this.models.phones[view.model] || { id: view.model });
            } else {
                model = buildPart(this.kit, p, { laptop: this.models.laptops[view.model], phone: this.models.phones[view.model], on: on && view.stage !== 'shutdown' });
            }
            let anchor = anchors[item.slot] || { pos: [0, 0, 0], size: [1, 1, 1] } as Anchor;
            if (item.cat === 'storage' && item.slot.startsWith('m2_')) {
                const len = ((p.spec.m2 || 2280) % 100) / 10 || 8;
                anchor = { ...anchor, pos: [anchor.pos[0] + len / 2 - 4.1, anchor.pos[1], anchor.pos[2]] };
            }
            if (item.cat === 'storage' && view.type === 'desktop' && !item.slot.startsWith('m2_')) {
                model.rotation.y = Math.PI / 2;
            }
            if (!item.seated) model.rotation.z += 0.12;
            this.place(item, model, anchor, EXPLODE[item.cat] || 0, !fresh && !this.known.has(item.iid));
        }
        this.known = new Set(view.items.map(i => i.iid));

        // Debug LEDs and screens
        this.device.traverse((o: any) => {
            if (o.userData?.led) {
                const lit = view.led === o.userData.led || (view.stage === 'booted' && o.userData.led === 'BOOT' && false);
                const colors: Record<string, number> = { CPU: 0xff3030, DRAM: 0xffc020, VGA: 0xf0f0f0, BOOT: 0x30ff60 };
                o.material.emissive.setHex(lit ? colors[o.userData.led] : 0x000000);
            }
        });
        // Cables (desktop)
        if (view.type === 'desktop') this.drawCables(view, anchors);
        this.fanSpeed = on && view.stage !== 'shutdown' ? 1 : 0;
        if (fresh) this.fit();
        if (this.selected && !this.groups.has(this.selected)) this.select(null);
        else if (this.selected) this.highlight(this.selected);
    }

    private fanSpeed = 0;

    private place(item: ItemRow, model: THREE_NS.Group, anchor: Anchor, lift: number, animate = false) {
        const T = this.T;
        const holder = new T.Group();
        holder.add(model);
        holder.position.set(anchor.pos[0], anchor.pos[1], anchor.pos[2]);
        if (anchor.rotY) holder.rotation.y = anchor.rotY;
        holder.userData.iid = item.iid;
        holder.userData.lift = lift;
        holder.userData.cat = item.cat;
        holder.userData.name = item.name;
        holder.userData.labels = model.userData.labels || [];
        model.traverse((o: any) => { o.userData.owner = item.iid; });
        this.device.add(holder);
        this.groups.set(item.iid, holder);
        this.home.set(item.iid, holder.position.clone());
        if (animate) {
            holder.position.y += 18;
            this.flying.set(item.iid, 0);
        }
    }

    private drawCables(view: DeviceView, anchors: Record<string, Anchor>) {
        const T = this.T;
        const g = new T.Group();
        const boardItem = view.items.find(i => i.cat === 'motherboard');
        const board = boardItem ? this.part(boardItem.part) : null;
        const psuA = anchors.psu;
        if (!board || !psuA || !anchors.board) { this.device.add(g); this.cables = g; return; }
        const [W, D] = boardSize(board.spec);
        const bc = anchors.board.pos;
        const L = (x: number, z: number) => new T.Vector3(bc[0] + x - W / 2, bc[1] + 1.2, bc[2] + z - D / 2);
        const src = new T.Vector3(psuA.pos[0] + 7.5, psuA.pos[1] + 4.5, psuA.pos[2]);
        const tube = (to: THREE_NS.Vector3, color: number, r: number, from = src) => {
            const mid = from.clone().lerp(to, 0.5);
            mid.y = Math.max(from.y, to.y) + 6;
            const curve = new T.CatmullRomCurve3([from, from.clone().add(new T.Vector3(1.5, 2, 0)), mid, to.clone().add(new T.Vector3(0, 2.5, 0)), to]);
            const m = new T.Mesh(new T.TubeGeometry(curve, 40, r, 8, false), this.kit.mat('cable', color, 0.1, 0.7));
            m.castShadow = true;
            g.add(m);
        };
        for (const cable of view.cables) {
            if (cable === 'atx24') tube(L(W - 1, 11), 0x16181b, 0.55);
            else if (cable === 'eps') tube(L(3, 0.9), 0x16181b, 0.38);
            else if (cable === 'fpanel') tube(L(W - 3, D - 0.7), 0x8a8f99, 0.12, new T.Vector3(22, 12, 0));
            else if (cable === 'cpu_fan') {
                const ca = anchors.cpu;
                if (ca) tube(L(ca.pos[0] - bc[0] + W / 2 + 3, 1.4), 0x101010, 0.08, new T.Vector3(ca.pos[0] - 4, ca.pos[1] + 3, ca.pos[2]));
            } else if (cable.startsWith('pcie:') || cable.startsWith('molex:')) {
                const grp = this.groups.get(cable.split(':')[1]);
                if (grp) {
                    const p = grp.position.clone();
                    tube(new T.Vector3(p.x + 8, p.y + 11, p.z + 1.5), 0x16181b, 0.42);
                }
            } else if (cable.startsWith('sata-power:') || cable.startsWith('sata-data:') || cable.startsWith('ide:')) {
                const grp = this.groups.get(cable.split(':')[1]);
                if (grp) {
                    const p = grp.position.clone().add(new T.Vector3(0, 1, -5));
                    if (cable.startsWith('sata-power')) tube(p, 0x16181b, 0.22);
                    else tube(p, cable.startsWith('ide') ? 0x9ea3a8 : 0xc0262d, 0.16, L(W - 0.8, D - 6));
                }
            }
        }
        this.device.add(g);
        this.cables = g;
    }

    // ----------------------------------------------------------- selection

    select(iid: string | null) {
        this.selected = iid;
        this.highlight(iid);
        this.ev.select(iid);
    }

    private highlight(iid: string | null) {
        this.device.traverse((o: any) => {
            if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
            if (o.userData.hl) {
                o.material = o.userData.hl;
                delete o.userData.hl;
            }
        });
        if (!iid) return;
        const g = this.groups.get(iid);
        if (!g) return;
        g.traverse((o: any) => {
            if (!o.isMesh || !o.material || Array.isArray(o.material) || o.userData.led) return;
            const m = o.material.clone();
            if (m.emissive) {
                m.emissive.setHex(0x1d5fbf);
                m.emissiveIntensity = 0.35;
            }
            o.userData.hl = o.material;
            o.material = m;
        });
    }

    focus(iid?: string | null) {
        const T = this.T;
        const target = iid ? this.groups.get(iid) : this.device;
        if (!target) return;
        const box = new T.Box3().setFromObject(target);
        if (box.isEmpty()) return;
        const center = box.getCenter(new T.Vector3());
        const size = box.getSize(new T.Vector3()).length();
        const dist = Math.max(6, size * 1.25);
        const dir = this.camera.position.clone().sub(this.controls.target).normalize();
        this.flyTo = { pos: center.clone().add(dir.multiplyScalar(dist)), target: center, t: 0 };
    }

    fit() {
        const T = this.T;
        if (!T) return;
        const box = new T.Box3().setFromObject(this.device);
        const center = box.isEmpty() ? new T.Vector3(0, 3, 0) : box.getCenter(new T.Vector3());
        const size = box.isEmpty() ? 40 : Math.max(20, box.getSize(new T.Vector3()).length());
        this.flyTo = { pos: center.clone().add(new T.Vector3(0.55, 0.75, 0.95).normalize().multiplyScalar(size * 1.05)), target: center, t: 0 };
    }

    /** Isolate one part (installed iid, or a catalogue part) on a turntable. */
    inspect(partId: string | null) {
        const T = this.T;
        if (this.turntable) {
            this.scene.remove(this.turntable);
            this.turntable = null;
        }
        this.device.visible = !partId;
        if (!partId) { this.fit(); return; }
        const p = this.part(partId);
        if (!p) return;
        const g = new T.Group();
        const stand = this.kit.cyl(16, 0.6, this.kit.mat('turn', 0x2c3138, 0.6, 0.35), 0, 0, 0, 64);
        g.add(stand);
        const model = buildPart(this.kit, p, { laptop: this.models.laptops[p.spec.model], phone: this.models.phones[p.spec.model] || this.models.phones[(p.spec.fits || [])[0]] });
        const holder = new T.Group();
        holder.add(model);
        const box = new T.Box3().setFromObject(model);
        const c = box.getCenter(new T.Vector3());
        holder.position.set(-c.x, 0.6 - box.min.y + 0.4, -c.z);
        holder.userData.labels = model.userData.labels || [];
        holder.userData.iid = '__inspect';
        g.add(holder);
        this.groups.set('__inspect', holder);
        this.scene.add(g);
        this.turntable = g;
        const size = Math.max(6, box.getSize(new T.Vector3()).length());
        this.flyTo = { pos: new T.Vector3(size * 0.6, size * 0.7, size * 0.9), target: new T.Vector3(0, 0.6 + (box.max.y - box.min.y) / 2, 0), t: 0 };
        this.selected = '__inspect';
    }

    // ------------------------------------------------------------- dragging

    /** Begin a drag of a catalogue part from the parts room. */
    beginRoomDrag(partId: string) {
        const p = this.part(partId);
        if (!p || !this.view) return;
        this.dragging = { kind: 'room', partId, cat: p.cat };
        this.showTargets(p.cat, partId);
        const ghost = buildPart(this.kit, p, { phone: this.models.phones[this.view.model] });
        ghost.traverse((o: any) => {
            if (o.isMesh && o.material && !Array.isArray(o.material)) {
                o.material = o.material.clone();
                o.material.transparent = true;
                o.material.opacity = 0.55;
            }
        });
        ghost.visible = false;
        this.scene.add(ghost);
        this.dragging.ghost = ghost;
    }

    /** Pointer over the canvas during an HTML drag. Returns the slot under it. */
    dragOver(clientX: number, clientY: number): string {
        if (!this.dragging) return '';
        const hit = this.pick(clientX, clientY, true);
        this.setHoverTarget(hit.target);
        const g = this.dragging.ghost;
        if (g && hit.point) {
            g.visible = true;
            g.position.copy(hit.target ? hit.target.position.clone().add(new this.T.Vector3(0, 3, 0)) : hit.point.clone().add(new this.T.Vector3(0, 2, 0)));
        }
        return hit.target ? String(hit.target.userData.slot) : '';
    }

    endDrag(commit: boolean): string {
        const d = this.dragging;
        const slot = this.hoverTarget ? String(this.hoverTarget.userData.slot) : '';
        if (d?.ghost) this.scene.remove(d.ghost);
        this.clearTargets();
        this.dragging = null;
        this.hoverTarget = null;
        if (d && d.kind === 'part' && d.iid) {
            const g = this.groups.get(d.iid);
            const home = this.home.get(d.iid);
            if (g && home) g.position.copy(home);
            if (commit) this.ev.move(d.iid, slot || null);
        } else if (d && commit && slot) {
            this.ev.drop(d.partId, slot);
        }
        return slot;
    }

    private showTargets(cat: string, partId: string) {
        const T = this.T;
        const view = this.view;
        if (!view) return;
        this.clearTargets();
        const anchors = this.anchors(view);
        const p = this.part(partId);
        for (const slot of view.slots) {
            if (slot.iid || !slot.accepts.includes(cat)) continue;
            if (p && cat === 'storage') {
                const isM2 = p.spec.form === 'm2';
                if (slot.id.startsWith('m2_') !== isM2) continue;
            }
            if (p && cat === 'gpu' && (slot.id.startsWith('agp') !== (p.spec.iface === 'agp'))) continue;
            const a = anchors[slot.id];
            if (!a) continue;
            const m = new T.Mesh(new T.BoxGeometry(a.size[0], a.size[1], a.size[2]),
                new T.MeshBasicMaterial({ color: 0x31d07a, transparent: true, opacity: 0.22, depthWrite: false }));
            m.position.set(a.pos[0], a.pos[1] + a.size[1] / 2, a.pos[2]);
            if (a.rotY) m.rotation.y = a.rotY;
            m.userData.slot = slot.id;
            m.userData.label = slot.label;
            m.renderOrder = 10;
            this.scene.add(m);
            this.targets.push(m);
        }
    }

    private clearTargets() {
        for (const m of this.targets) {
            this.scene.remove(m);
            m.geometry.dispose();
            (m.material as THREE_NS.Material).dispose();
        }
        this.targets = [];
    }

    private setHoverTarget(m: THREE_NS.Mesh | null) {
        if (this.hoverTarget === m) return;
        if (this.hoverTarget) (this.hoverTarget.material as any).opacity = 0.22;
        this.hoverTarget = m;
        if (m) (m.material as any).opacity = 0.55;
        this.ev.hover(m ? `Drop into ${m.userData.label}` : '');
    }

    private pick(clientX: number, clientY: number, targetsOnly = false) {
        const T = this.T;
        const rect = this.renderer.domElement.getBoundingClientRect();
        const ndc = new T.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
        this.ray.setFromCamera(ndc, this.camera);
        let target: THREE_NS.Mesh | null = null;
        if (this.targets.length) {
            const hits = this.ray.intersectObjects(this.targets, false);
            target = hits.length ? hits[0].object as THREE_NS.Mesh : null;
        }
        let owner = '';
        if (!targetsOnly) {
            const roots = this.turntable ? [this.turntable] : [this.device];
            const hits = this.ray.intersectObjects(roots, true);
            for (const h of hits) {
                const o = h.object as any;
                if (o.userData.owner) { owner = o.userData.owner; break; }
            }
        }
        const plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
        const point = new T.Vector3();
        const ok = this.ray.ray.intersectPlane(plane, point);
        return { target, owner, point: ok ? point : null };
    }

    private bindPointer() {
        const el = this.renderer.domElement;
        el.addEventListener('pointerdown', (e) => {
            this.downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
            if (e.button !== 0 || this.turntable) return;
            const { owner } = this.pick(e.clientX, e.clientY);
            if (owner && this.moveMode && this.view) {
                const item = this.view.items.find(i => i.iid === owner);
                if (item && !['case', 'laptop_chassis', 'phone_frame'].includes(item.cat)) {
                    this.controls.enabled = false;
                    this.dragging = { kind: 'part', partId: item.part, iid: item.iid, cat: item.cat };
                    this.showTargets(item.cat, item.part);
                    el.setPointerCapture(e.pointerId);
                }
            }
        });
        el.addEventListener('pointermove', (e) => {
            if (this.dragging?.kind === 'part' && this.dragging.iid) {
                const hit = this.pick(e.clientX, e.clientY, true);
                this.setHoverTarget(hit.target);
                const g = this.groups.get(this.dragging.iid);
                if (g && hit.point) {
                    const p = hit.target ? hit.target.position : hit.point;
                    g.position.set(p.x, (hit.target ? p.y : 0) + 4, p.z);
                }
                return;
            }
            if (performance.now() - this.labelTick < 60) return;
            this.labelTick = performance.now();
            const { owner } = this.pick(e.clientX, e.clientY);
            const g = owner ? this.groups.get(owner) : null;
            this.ev.hover(g ? String(g.userData.name || '') : '');
            el.style.cursor = owner ? (this.moveMode ? 'grab' : 'pointer') : 'default';
        });
        el.addEventListener('pointerup', (e) => {
            if (this.dragging?.kind === 'part') {
                const moved = this.downAt && Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) > 6;
                this.controls.enabled = true;
                const iid = this.dragging.iid;
                this.endDrag(!!moved);
                if (!moved && iid) this.select(iid);
                return;
            }
            const d = this.downAt;
            if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5 || e.button !== 0) return;
            const { owner } = this.pick(e.clientX, e.clientY);
            const now = performance.now();
            if (owner) {
                if (now - this.lastClick < 320 && this.selected === owner) this.focus(owner);
                this.select(owner === '__inspect' ? '__inspect' : owner);
            } else if (!this.turntable) {
                this.select(null);
            }
            this.lastClick = now;
        });
    }

    moveMode = false;

    // ---------------------------------------------------------------- loop

    private resize() {
        if (!this.renderer) return;
        const w = Math.max(10, this.host.clientWidth);
        const h = Math.max(10, this.host.clientHeight);
        this.renderer.setSize(w, h, false);
        this.renderer.domElement.style.width = w + 'px';
        this.renderer.domElement.style.height = h + 'px';
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
    }

    private loop = () => {
        if (this.destroyed) return;
        this.frame = requestAnimationFrame(this.loop);
        if (document.hidden) return;
        // explode animation
        this.explodeShown += (this.explode - this.explodeShown) * 0.15;
        for (const [iid, g] of this.groups) {
            const home = this.home.get(iid);
            if (!home || this.dragging?.iid === iid) continue;
            const lift = (g.userData.lift || 0) * this.explodeShown;
            if (this.flying.has(iid)) {
                const t = Math.min(1, (this.flying.get(iid) || 0) + 0.045);
                this.flying.set(iid, t);
                const e = 1 - Math.pow(1 - t, 3);
                g.position.set(home.x, home.y + lift + 18 * (1 - e), home.z);
                if (t >= 1) this.flying.delete(iid);
            } else {
                g.position.set(home.x, home.y + lift, home.z);
            }
        }
        if (this.cables) this.cables.visible = this.explodeShown < 0.05;
        // fans
        if (this.fanSpeed) {
            this.device.traverse((o: any) => { if (o.userData?.spin) o.rotation.y += 0.35 * this.fanSpeed; });
        }
        if (this.turntable && !this.dragging) this.turntable.rotation.y += 0.0025;
        // camera fly
        if (this.flyTo) {
            this.flyTo.t = Math.min(1, this.flyTo.t + 0.06);
            const e = 1 - Math.pow(1 - this.flyTo.t, 3);
            this.camera.position.lerp(this.flyTo.pos, e * 0.35);
            this.controls.target.lerp(this.flyTo.target, e * 0.35);
            if (this.flyTo.t >= 1) this.flyTo = null;
        }
        this.controls.update();
        this.renderer.render(this.scene, this.camera);
        this.emitLabels();
    };

    private emitLabels() {
        const T = this.T;
        const g = this.selected ? this.groups.get(this.selected) : null;
        if (!g) { this.ev.labels([]); return; }
        const rect = this.renderer.domElement;
        const w = rect.clientWidth, h = rect.clientHeight;
        const out: LabelPos[] = [];
        for (const l of (g.userData.labels || []).slice(0, 14)) {
            const v = new T.Vector3(l.pos[0], l.pos[1], l.pos[2]);
            g.children[0]?.localToWorld(v);
            v.project(this.camera);
            if (v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1) continue;
            out.push({ text: l.text, x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h });
        }
        this.ev.labels(out);
    }

    zoom(factor: number) {
        const dir = this.camera.position.clone().sub(this.controls.target);
        dir.multiplyScalar(factor);
        this.camera.position.copy(this.controls.target.clone().add(dir));
    }

    destroy() {
        this.destroyed = true;
        cancelAnimationFrame(this.frame);
        this.resizeObs?.disconnect();
        try {
            this.controls?.dispose();
            this.clearGroup(this.device);
            this.kit?.dispose();
            this.renderer?.dispose();
            this.renderer?.forceContextLoss();
            this.renderer?.domElement.remove();
        } catch {
            /* already gone */
        }
    }
}
