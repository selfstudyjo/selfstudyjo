/**
 * The hardware workbench scene: a 3D electronics bench (three.js).
 *
 *  - orbit with damping; zoom TO THE CURSOR; pan with the right button
 *  - click a part to select it and see its labelled features; double-click to
 *    fly to it; "Inspect alone" isolates any part on a turntable
 *  - exploded view: parts lift off their slots - but NEVER out of a case: the
 *    lift is capped at the case's inner height
 *  - CONTAINMENT: inside a case every part is laid out inside the case's own
 *    box (PSU stood upright at the bottom-rear, drives front-bottom, an AIO
 *    radiator inside the front wall), and a final pass grows the drawn case if
 *    anything would still poke out, so nothing is ever half in, half out
 *  - LOOSE PARTS on the mat: grab any of them and move it, press R to rotate,
 *    drop it on a glowing slot to install it; drag an installed part onto the
 *    mat (Move parts mode) to take it out
 *  - monitors on the desk, and every screen (monitor, laptop panel, phone)
 *    plays the boot sequence from the engine: logo, POST, OS, or the error
 *
 * The scene decides nothing: every action is emitted and the Vue skin runs the
 * `hw` command it stands for. Three.js is imported dynamically (rule 47).
 */
import type * as THREE_NS from 'three';
import {
    Kit, boardAnchors, boardSize, buildPart, LAPTOP_ANCHORS, phoneAnchors,
    laptopChassis, caseModel, monitorModel, phoneFrame, caseFanModel, airArrow, type PartRow, type Anchor,
} from './models';
import { ScreenPainter, type ScreenData } from './screen';

type T3 = typeof THREE_NS;

export interface SlotRow { id: string; label: string; accepts: string[]; iid: string; part: string; seated: boolean }
export interface ItemRow { iid: string; part: string; cat: string; name: string; slot: string; seated: boolean; dir?: string; plug?: string; pending?: boolean }
export interface MatRow { lid: string; part: string; x: number; z: number; rot: number }
export interface DeviceView {
    name: string; type: string; model: string; items: ItemRow[]; slots: SlotRow[]; cables: string[];
    opened: boolean; stage: string; led: string; booted: boolean; posted: boolean; adhesive: boolean;
    battery_connected: boolean; powered?: boolean; monitor?: string; screen?: ScreenData;
    monitor_cable?: string; mains?: boolean; monitor_power?: boolean; ports?: Record<string, number>;
}
export type BenchTool = 'select' | 'move' | 'rotate';
export interface LabelPos { text: string; x: number; y: number }
export interface BenchEvents {
    select(id: string | null): void;
    hover(text: string): void;
    drop(partId: string, slot: string): void;
    dropMat(partId: string, x: number, z: number): void;
    move(iid: string, slot: string | null, x?: number, z?: number): void;
    moveLoose(lid: string, slot: string | null, x: number, z: number): void;
    rotateLoose(lid: string, deg?: number): void;
    orient(iid: string, dir: string): void;
    tool(t: BenchTool): void;
    labels(list: LabelPos[]): void;
}

const EXPLODE: Record<string, number> = {
    motherboard: 3, cpu: 1.8, cooler: 9, ram: 5.5, gpu: 13, expansion: 10, storage: 2.5,
    laptop_cooling: 3, keyboard: 9, battery: 1.5, wifi: 2, phone_display: 3, logic_board: 1.6,
    phone_battery: 1, phone_camera: 1.3, phone_front_camera: 1.3, phone_speaker: 1, phone_port: 0.8,
};

/** X->Y, Y->Z, Z->X: a PSU stood the way it sits in a case lying on its side. */
const PSU_TURN = 2 * Math.PI / 3;

export class HardwareScene {
    private T!: T3;
    private kit!: Kit;
    private renderer!: THREE_NS.WebGLRenderer;
    private scene!: THREE_NS.Scene;
    private camera!: THREE_NS.PerspectiveCamera;
    private controls: any;
    private ray!: THREE_NS.Raycaster;
    private device!: THREE_NS.Group;
    private matGroup!: THREE_NS.Group;
    private painter!: ScreenPainter;
    private turntable: THREE_NS.Group | null = null;
    private targets: THREE_NS.Mesh[] = [];
    private cables: THREE_NS.Group | null = null;
    private groups = new Map<string, THREE_NS.Group>();
    private home = new Map<string, THREE_NS.Vector3>();
    private flying = new Map<string, number>();
    private catalog = new Map<string, PartRow>();
    private models: { laptops: Record<string, any>; phones: Record<string, any> } = { laptops: {}, phones: {} };
    private view: DeviceView | null = null;
    private mat: MatRow[] = [];
    private signature = '';
    private matSig = '';
    private known = new Set<string>();
    private explode = 0;
    private explodeShown = 0;
    private selected: string | null = null;
    private dragging: { kind: 'room' | 'part' | 'loose'; partId: string; iid?: string; lid?: string; cat: string; ghost?: THREE_NS.Object3D; moved?: boolean } | null = null;
    private hoverTarget: THREE_NS.Mesh | null = null;
    private frame = 0;
    private destroyed = false;
    private resizeObs?: ResizeObserver;
    private flyTo: { pos: THREE_NS.Vector3; target: THREE_NS.Vector3; t: number } | null = null;
    private downAt: { x: number; y: number } | null = null;
    private lastClick = 0;
    private labelTick = 0;
    private fanSpeed = 0;
    private caseBox: { w: number; h: number; d: number } | null = null;
    private keyHandler = (e: KeyboardEvent) => this.onKey(e);
    private gizmo: any = null;
    private gizmoHelper: any = null;
    private gizmoStart = 0;
    private airflow = true;
    tool: BenchTool = 'select';
    get moveMode() { return this.tool === 'move'; }
    set moveMode(v: boolean) { this.setTool(v ? 'move' : 'select'); }

    constructor(private host: HTMLElement, private ev: BenchEvents) {}

    async init() {
        const T = (await import('three')) as unknown as T3;
        const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
        const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
        const { RoundedBoxGeometry } = await import('three/examples/jsm/geometries/RoundedBoxGeometry.js');
        const { TransformControls } = await import('three/examples/jsm/controls/TransformControls.js');
        if (this.destroyed) return;
        this.T = T;
        this.kit = new Kit(T);
        this.kit.RB = RoundedBoxGeometry;
        this.painter = new ScreenPainter(T);
        const r = new T.WebGLRenderer({ antialias: true, alpha: false });
        r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        r.shadowMap.enabled = true;
        r.shadowMap.type = T.PCFShadowMap;
        r.toneMapping = T.ACESFilmicToneMapping;
        (r as any).outputColorSpace = (T as any).SRGBColorSpace;
        this.renderer = r;
        this.host.appendChild(r.domElement);
        (this.host as any).__hwScene = this;
        r.domElement.style.display = 'block';
        r.domElement.style.touchAction = 'none';
        r.domElement.tabIndex = 0;
        const scene = new T.Scene();
        scene.background = new T.Color(0x22262d);
        const pm = new T.PMREMGenerator(r);
        scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
        this.scene = scene;
        this.camera = new T.PerspectiveCamera(40, 1, 0.5, 2000);
        this.camera.position.set(38, 50, 62);
        const c = new OrbitControls(this.camera, r.domElement);
        c.enableDamping = true;
        c.dampingFactor = 0.08;
        c.zoomToCursor = true;
        c.minDistance = 3;
        c.maxDistance = 240;
        c.maxPolarAngle = Math.PI * 0.495;
        c.target.set(0, 4, 0);
        this.controls = c;
        this.ray = new T.Raycaster();
        scene.add(new T.HemisphereLight(0xdfe8ff, 0x2a2420, 0.6));
        const key = new T.DirectionalLight(0xffffff, 1.6);
        key.position.set(30, 70, 30);
        key.castShadow = true;
        key.shadow.mapSize.set(2048, 2048);
        const sc = key.shadow.camera as THREE_NS.OrthographicCamera;
        sc.left = -80; sc.right = 80; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 200;
        key.shadow.bias = -0.0004;
        scene.add(key);
        const rim = new T.DirectionalLight(0x9fc4ff, 0.5);
        rim.position.set(-40, 25, -30);
        scene.add(rim);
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
        mat.repeat.set(4, 3);
        const matMesh = new T.Mesh(new T.PlaneGeometry(170, 110), new T.MeshStandardMaterial({ map: mat, roughness: 0.92 }));
        matMesh.rotation.x = -Math.PI / 2;
        matMesh.receiveShadow = true;
        scene.add(matMesh);
        const bench = new T.Mesh(new T.BoxGeometry(240, 4, 150), new T.MeshStandardMaterial({ color: 0x5b4632, roughness: 0.8 }));
        bench.position.y = -2.05;
        bench.receiveShadow = true;
        scene.add(bench);
        this.device = new T.Group();
        scene.add(this.device);
        this.matGroup = new T.Group();
        scene.add(this.matGroup);
        this.bindPointer();
        const gz = new TransformControls(this.camera, r.domElement);
        gz.setMode('rotate');
        gz.showX = false;
        gz.showZ = false;
        gz.setRotationSnap(Math.PI / 2);
        gz.setSize(1.8);
        gz.addEventListener('dragging-changed', (e: any) => {
            this.controls.enabled = !e.value;
            if (e.value) this.gizmoStart = (gz as any).object?.rotation.y || 0;
            else this.commitRotate();
        });
        this.gizmo = gz;
        this.gizmoHelper = typeof (gz as any).getHelper === 'function' ? (gz as any).getHelper() : gz;
        this.gizmoHelper.traverse((o: any) => {
            if (o.material) { o.material.depthTest = false; o.material.depthWrite = false; o.material.transparent = true; }
            o.renderOrder = 999;
        });
        scene.add(this.gizmoHelper);
        window.addEventListener('keydown', this.keyHandler);
        this.resizeObs = new ResizeObserver(() => this.resize());
        this.resizeObs.observe(this.host);
        this.resize();
        this.loop();
    }

    // ------------------------------------------------------------------ data

    setCatalog(parts: PartRow[], laptops: Record<string, any>, phones: Record<string, any>) {
        this.catalog = new Map(parts.map(p => [p.id, p]));
        this.models = { laptops, phones };
        this.signature = '';
        this.matSig = '';
        this.setDevice(this.view, this.mat);
    }

    setDevice(view: DeviceView | null, mat: MatRow[] = this.mat) {
        this.view = view;
        this.mat = mat || [];
        if (!this.T || !this.catalog.size) return;
        const sig = view ? JSON.stringify([view.name, view.items.map(i => [i.iid, i.slot, i.seated, i.dir, i.plug, i.pending]), view.cables,
            view.opened, view.stage, view.led, view.adhesive, view.monitor, view.powered, view.mains, view.monitor_power, view.monitor_cable]) : '';
        if (sig !== this.signature) {
            const fresh = !this.signature || !view || JSON.parse(this.signature || '[""]')[0] !== view.name;
            this.signature = sig;
            this.rebuild(fresh);
        }
        const msig = JSON.stringify(this.mat);
        if (msig !== this.matSig) {
            this.matSig = msig;
            this.rebuildMat();
        }
        this.painter.set(view?.screen || null, !!view?.powered, view ? view.name : '');
    }

    setExplode(v: number) { this.explode = Math.max(0, Math.min(1, v)); }

    private part(id: string): PartRow | null { return this.catalog.get(id) || null; }

    private clearGroup(g: THREE_NS.Object3D) {
        for (const child of [...g.children]) {
            g.remove(child);
            child.traverse((o: any) => { if (o.geometry) o.geometry.dispose(); });
        }
    }

    private caseDims(view: DeviceView): { w: number; h: number; d: number } | null {
        const item = view.items.find(i => i.cat === 'case');
        const p = item ? this.part(item.part) : null;
        if (!p) return null;
        const dm = p.spec.dims || [46, 21, 44];
        return { w: dm[0], h: dm[1], d: dm[2] };
    }

    /** World anchors for every slot of the current device. */
    private anchors(view: DeviceView): Record<string, Anchor> {
        const out: Record<string, Anchor> = {};
        if (view.type === 'desktop') {
            const boardItem = view.items.find(i => i.cat === 'motherboard');
            const board = boardItem ? this.part(boardItem.part) : null;
            const [W, D] = board ? boardSize(board.spec) : [24.4, 30.5];
            const cd = this.caseDims(view);
            let bc: [number, number, number];
            if (cd) {
                bc = [-cd.w / 2 + 1.5 + W / 2, 1.2, -cd.d / 2 + 2.5 + D / 2];
                out.case = { pos: [0, 0, 0], size: [cd.w, 2, cd.d] };
                out.psu = { pos: [-cd.w / 2 + 8.5, 0.3, cd.d / 2 - 6], size: [15, 15, 9] };
                for (let i = 0; i < 6; i++) out[`drive${i + 1}`] = { pos: [cd.w / 2 - 9, 0.3 + i * 3.2, cd.d / 2 - 9], size: [11, 3, 15] };
                out.monitor = { pos: [cd.w / 2 + 30, 0, -8], size: [40, 30, 20] };
                const fs = 12.5;
                for (let i = 0; i < 3; i++) out[`fan_front${i + 1}`] = { pos: [cd.w / 2 - 2, cd.h / 2 - fs / 2, -cd.d / 2 + 6 + fs / 2 + i * (fs + 0.5)], size: [2.6, fs, fs] };
                out.fan_rear1 = { pos: [-cd.w / 2 + 2, cd.h / 2 - fs / 2, -cd.d / 2 + 8], size: [2.6, fs, fs] };
                for (let i = 0; i < 2; i++) out[`fan_top${i + 1}`] = { pos: [-cd.w / 2 + 12 + i * 15, cd.h / 2 - fs / 2, -cd.d / 2 + 2], size: [fs, fs, 2.6] };
            } else {
                bc = [0, 5.4, 0];
                out.case = { pos: [0, 0, 0], size: [44, 1, 40] };
                out.psu = { pos: [-W / 2 - 12, 0, 6], size: [15, 9, 14] };
                for (let i = 0; i < 6; i++) out[`drive${i + 1}`] = { pos: [W / 2 + 10, 0, -10 + i * 7.5], size: [15, 3, 7] };
                out.monitor = { pos: [W / 2 + 40, 0, -10], size: [40, 30, 20] };
            }
            out.board = { pos: bc, size: [W, 1, D] };
            const x0 = (cd ? cd.w / 2 : W / 2 + 18) + 8;
            for (let i = 0; i < 6; i++) out[`periph${i + 1}`] = { pos: [x0 + 10 + (i % 3) * 20, 0, 24 + Math.floor(i / 3) * 14], size: [16, 4, 10] };
            if (board) {
                for (const [id, a] of Object.entries(boardAnchors(board.spec))) {
                    out[id] = { pos: [bc[0] + a.pos[0], bc[1] + a.pos[1], bc[2] + a.pos[2]], size: a.size };
                }
            }
        } else if (view.type === 'laptop') {
            for (const [id, a] of Object.entries(LAPTOP_ANCHORS)) out[id] = { ...a, rotY: id.startsWith('ram') ? Math.PI / 2 : 0 };
            for (let i = 0; i < 3; i++) out[`periph${i + 1}`] = { pos: [36 + i * 20, 0, 22], size: [16, 4, 10] };
        } else {
            const model = this.models.phones[view.model] || { keypad: false };
            const a = phoneAnchors(view.model, !!model.keypad);
            for (const [id, v] of Object.entries(a)) out[id] = v;
            if (!view.opened) out.display = { pos: [0, 0.78, 0], size: a.display.size };
        }
        return out;
    }

    private bbox(o: THREE_NS.Object3D) {
        o.updateMatrixWorld(true);
        return new this.T.Box3().setFromObject(o);
    }

    private rebuild(fresh: boolean) {
        const T = this.T;
        const view = this.view;
        this.clearGroup(this.device);
        for (const k of [...this.groups.keys()]) if (!k.startsWith('mat:')) this.groups.delete(k);
        this.home.clear();
        this.clearTargets();
        this.caseBox = null;
        if (!view) return;
        const anchors = this.anchors(view);
        const on = !!view.powered && ['booted', 'bios', 'no-signal', 'crash'].includes(view.stage);
        const cd = view.type === 'desktop' ? this.caseDims(view) : null;
        let radiator: THREE_NS.Object3D | null = null;

        if (view.type === 'desktop' && !cd && view.items.some(i => i.cat === 'motherboard')) {
            const box = this.kit.box(34, 5.3, 28, this.kit.mat('cardboard', 0x9c7a52, 0, 0.95), 0, 0, 0);
            this.device.add(box);
        }
        for (const item of view.items) {
            const p = this.part(item.part);
            if (!p || item.cat === 'case') continue;
            let model: THREE_NS.Group;
            if (item.cat === 'laptop_chassis') model = laptopChassis(this.kit, p, this.models.laptops[view.model] || {}, !view.opened);
            else if (item.cat === 'phone_frame') model = phoneFrame(this.kit, p, this.models.phones[view.model] || { id: view.model });
            else if (item.cat === 'monitor') model = monitorModel(this.kit, p);
            else if (item.cat === 'case_fan') model = this.orientedFan(p, item);
            else model = buildPart(this.kit, p, { laptop: this.models.laptops[view.model], phone: this.models.phones[view.model], on });
            // The AIO radiator is mounted separately (inside the case's front wall).
            let rad: THREE_NS.Object3D | null = null;
            model.traverse(o => { if (o.userData.radiator) rad = o; });
            if (rad) {
                (rad as THREE_NS.Object3D).parent?.remove(rad);
                radiator = rad;
            }
            let anchor = anchors[item.slot] || { pos: [0, 0, 0], size: [1, 1, 1] } as Anchor;
            if (item.cat === 'storage' && item.slot.startsWith('m2_')) {
                const len = ((p.spec.m2 || 2280) % 100) / 10 || 8;
                anchor = { ...anchor, pos: [anchor.pos[0] + len / 2 - 4.1, anchor.pos[1], anchor.pos[2]] };
            }
            if (item.cat === 'storage' && view.type === 'desktop' && !item.slot.startsWith('m2_')) model.rotation.y = Math.PI / 2;
            if (!item.seated) model.rotation.z += 0.12;
            const holder = this.place(item, model, anchor, EXPLODE[item.cat] || 0, !fresh && !this.known.has(item.iid));
            if (item.cat === 'psu' && cd) {
                model.quaternion.setFromAxisAngle(new T.Vector3(1, 1, 1).normalize(), PSU_TURN);
                this.snap(holder, { minX: -cd.w / 2 + 1, minY: 0.3, maxZ: cd.d / 2 - 1 });
            }
            if (item.cat === 'storage' && cd && item.slot.startsWith('drive')) {
                const i = Number(item.slot.replace('drive', '')) - 1;
                this.snap(holder, { maxX: cd.w / 2 - 1.5 - (radiator ? 6 : 0), minY: 0.3 + i * 3.2, maxZ: cd.d / 2 - 1.2 });
            }
            if (item.cat === 'monitor') { holder.rotation.y = -0.45; this.snap(holder, { minX: (cd ? cd.w / 2 : 18) + 6, minY: 0, maxZ: 6 }); }
            if (item.cat === 'case_fan') {
                const a = anchors[item.slot];
                if (a) holder.position.set(a.pos[0], a.pos[1] + a.size[1] / 2, a.pos[2]);
                this.home.set(item.iid, holder.position.clone());
            }
            if (item.cat === 'cooler' && item.dir) {
                const b = this.bbox(holder);
                const arrow = airArrow(this.kit, 7, true);
                arrow.rotation.z = item.dir === 'front' ? -Math.PI / 2 : Math.PI / 2;
                arrow.position.set(((b.min.x + b.max.x) / 2) - holder.position.x + (item.dir === 'front' ? 2 : -2), b.max.y - holder.position.y + 1.5, ((b.min.z + b.max.z) / 2) - holder.position.z);
                arrow.traverse((o: any) => { o.userData.owner = item.iid; });
                holder.add(arrow);
            }
            if (item.cat === 'peripheral') this.placePeripheral(holder, item, p, view, cd);
        }
        this.known = new Set(view.items.map(i => i.iid));

        // A bench test monitor when a cable is connected but no monitor bought.
        if (view.type === 'desktop' && view.monitor && !view.items.some(i => i.cat === 'monitor')) {
            const m = monitorModel(this.kit, null);
            const holder = this.place({ iid: '__testmonitor', part: '', cat: 'monitor', name: 'Bench test monitor', slot: 'monitor', seated: true }, m, anchors.monitor, 0);
            holder.rotation.y = -0.45; this.snap(holder, { minX: (cd ? cd.w / 2 : 18) + 6, minY: 0, maxZ: 6 });
        }

        if (radiator) {
            const rad = radiator as THREE_NS.Object3D;
            const holder = new T.Group();
            holder.add(rad);
            rad.position.set(0, 0, 0);
            holder.userData.iid = '__rad';
            holder.userData.lift = 0;
            this.device.add(holder);
            this.groups.set('__rad', holder);
            if (cd) {
                rad.rotation.set(0, 0, Math.PI / 2);
                this.snap(holder, { maxX: cd.w / 2 - 0.6, minY: 0.6, minZ: -cd.d / 2 + 1 });
            } else {
                const board = anchors.board;
                this.snap(holder, { centerX: board.pos[0], minY: 0, maxZ: board.pos[2] - board.size[2] / 2 - 3 });
            }
            this.home.set('__rad', holder.position.clone());
        }

        // The case itself: never smaller than what it holds.
        if (cd) {
            const content = new T.Box3();
            for (const [iid, g] of this.groups) {
                if (iid.startsWith('mat:')) continue;
                const item = view.items.find(i => i.iid === iid);
                if (item?.cat === 'monitor' || item?.cat === 'peripheral' || iid === '__testmonitor') continue;
                content.union(this.bbox(g));
            }
            const dims = { ...cd };
            if (!content.isEmpty()) {
                dims.w = Math.max(dims.w, 2 * Math.max(Math.abs(content.min.x), Math.abs(content.max.x)) + 1.2);
                dims.d = Math.max(dims.d, 2 * Math.max(Math.abs(content.min.z), Math.abs(content.max.z)) + 1.2);
                dims.h = Math.max(dims.h, content.max.y + 0.8);
            }
            this.caseBox = dims;
            const caseItem = view.items.find(i => i.cat === 'case')!;
            const cp = this.part(caseItem.part)!;
            const caseGroup = caseModel(this.kit, cp, dims, !view.opened, !!radiator);
            this.place(caseItem, caseGroup, { pos: [0, 0, 0], size: [dims.w, 1, dims.d] }, 0);
            // Exploded view stays inside the case.
            for (const [iid, g] of this.groups) {
                if (iid === caseItem.iid || iid.startsWith('mat:') || g.userData.cat === 'peripheral' || g.userData.cat === 'monitor') continue;
                const b = this.bbox(g);
                g.userData.maxLift = Math.max(0, dims.h - 0.4 - b.max.y);
            }
        }

        const ledColors: Record<string, number> = { CPU: 0xff3030, DRAM: 0xffc020, VGA: 0xf0f0f0, BOOT: 0x30ff60 };
        const screenMode = view.screen?.mode || '';
        this.device.traverse((o: any) => {
            if (o.userData?.led) o.material.emissive.setHex(view.powered && view.led === o.userData.led ? ledColors[o.userData.led] : 0x000000);
            if (o.userData?.monitorLed) o.material.emissive.setHex(screenMode === 'nosignal' ? 0xffa020 : view.powered ? 0x30ff60 : 0x000000);
            if (o.userData?.screen) {
                o.material = new T.MeshStandardMaterial({ map: this.painter.texture, emissive: 0xffffff, emissiveMap: this.painter.texture, emissiveIntensity: 0.95, roughness: 0.3, metalness: 0 });
            }
        });
        if (view.type === 'desktop') this.drawCables(view, anchors);
        else this.drawLaptopCables(view);
        this.applyAirflow();
        if (this.tool === 'rotate') this.attachGizmo(this.selected);
        this.fanSpeed = on && view.stage !== 'shutdown' ? 1 : 0;
        if (fresh) this.fit();
        if (this.selected && !this.selected.startsWith('mat:') && !this.groups.has(this.selected)) this.select(null);
        else if (this.selected) this.highlight(this.selected);
    }

    /** A case fan turned so its arrow follows the airflow it was mounted with. */
    private orientedFan(p: PartRow, item: ItemRow) {
        const intake = (item.dir || 'intake') === 'intake';
        const m = caseFanModel(this.kit, p, intake);
        const slot = item.slot;
        // local +Y is the airflow; front of the case is +X, rear -X, top -Z.
        let v: string;
        if (slot.startsWith('fan_front')) v = intake ? '-x' : '+x';
        else if (slot.startsWith('fan_rear')) v = intake ? '+x' : '-x';
        else v = intake ? '+z' : '-z';
        if (v === '-x') m.rotation.z = Math.PI / 2;
        if (v === '+x') m.rotation.z = -Math.PI / 2;
        if (v === '-z') m.rotation.x = -Math.PI / 2;
        if (v === '+z') m.rotation.x = Math.PI / 2;
        const g = new this.T.Group();
        g.add(m);
        g.userData.labels = (m.userData.labels || []).map((l: any) => ({ ...l, pos: [0, 8, 0] }));
        return g;
    }

    private placePeripheral(holder: THREE_NS.Group, item: ItemRow, p: PartRow, view: DeviceView, cd: { w: number; h: number; d: number } | null) {
        const kind = String(p.spec.kind || '');
        const x0 = view.type === 'desktop' ? (cd ? cd.w / 2 : 30) + 8 : 30;
        const spot: Record<string, [number, number, number]> = {
            keyboard: [x0 + 24, 24, 0], mouse: [x0 + 54, 24, 0], speakers: [x0 + 78, 4, -0.45],
            headset: [x0 + 80, 30, 0], webcam: [x0 + 4, 36, 0], usb: [x0 + 54, 38, 0], gamepad: [x0 + 30, 42, 0],
        };
        const same = view.items.filter(i => i.cat === 'peripheral' && this.part(i.part)?.spec.kind === kind);
        const n = Math.max(0, same.findIndex(i => i.iid === item.iid));
        const s = spot[kind] || [x0 + 10, 40, 0];
        holder.rotation.y = s[2];
        holder.position.set(s[0] + n * 4, 0, s[1] + n * 13);
        this.snap(holder, { minY: 0 });
    }

    setAirflow(on: boolean) { this.airflow = on; this.applyAirflow(); }

    private applyAirflow() {
        for (const root of [this.device, this.matGroup]) root.traverse((o: any) => { if (o.userData?.airArrow) o.visible = this.airflow; });
    }

    setTool(t: BenchTool) {
        this.tool = t;
        this.attachGizmo(t === 'rotate' ? this.selected : null);
        if (this.renderer) this.renderer.domElement.style.cursor = t === 'move' ? 'grab' : 'default';
    }

    private attachGizmo(id: string | null) {
        if (!this.gizmo) return;
        const g = id && this.tool === 'rotate' ? this.groups.get(id) : null;
        const item = id && this.view ? this.view.items.find(i => i.iid === id) : null;
        if (g && !(item && ['case', 'laptop_chassis', 'phone_frame'].includes(item.cat)) && id !== '__inspect') this.gizmo.attach(g);
        else this.gizmo.detach();
    }

    /** The rotate gizmo was released: turn the yaw into an engine action. */
    private commitRotate() {
        const g = this.gizmo?.object as THREE_NS.Object3D | undefined;
        if (!g) return;
        const start = this.gizmoStart;
        let d = Math.round(((g.rotation.y - start) * 180 / Math.PI) / 90) * 90;
        d = ((d % 360) + 360) % 360;
        const id = this.selected || '';
        const back = () => { g.rotation.y = start; };
        if (!d) { back(); return; }
        if (id.startsWith('mat:')) { this.ev.rotateLoose(id.slice(4), d); return; }
        const item = this.view?.items.find(i => i.iid === id);
        if (!item) { back(); return; }
        if (item.cat === 'case_fan' || (item.cat === 'cooler' && item.dir)) {
            back();
            if (d !== 180) { this.ev.hover('A fan has to face along the airflow path - turn it a full 180 degrees to reverse it.'); return; }
            const next = item.cat === 'case_fan' ? (item.dir === 'exhaust' ? 'intake' : 'exhaust') : (item.dir === 'front' ? 'rear' : 'front');
            this.ev.orient(item.iid, next);
            return;
        }
        if (item.cat === 'peripheral' || item.cat === 'monitor') return;
        back();
        this.ev.hover(`${item.name} only fits its slot one way - the notch / keying decides its orientation.`);
    }

    /** Move a placed holder so its bounding box meets the given edges. */
    private snap(holder: THREE_NS.Object3D, edge: { minX?: number; maxX?: number; centerX?: number; minY?: number; minZ?: number; maxZ?: number; centerZ?: number }) {
        const b = this.bbox(holder);
        const p = holder.position;
        if (edge.minX !== undefined) p.x += edge.minX - b.min.x;
        else if (edge.maxX !== undefined) p.x += edge.maxX - b.max.x;
        else if (edge.centerX !== undefined) p.x += edge.centerX - (b.min.x + b.max.x) / 2;
        if (edge.minY !== undefined) p.y += edge.minY - b.min.y;
        if (edge.minZ !== undefined) p.z += edge.minZ - b.min.z;
        else if (edge.maxZ !== undefined) p.z += edge.maxZ - b.max.z;
        else if (edge.centerZ !== undefined) p.z += edge.centerZ - (b.min.z + b.max.z) / 2;
        const iid = holder.userData.iid;
        if (iid) this.home.set(iid, p.clone());
    }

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
        if (animate) this.flying.set(item.iid, 0);
        return holder;
    }

    private rebuildMat() {
        const T = this.T;
        this.clearGroup(this.matGroup);
        for (const k of [...this.groups.keys()]) if (k.startsWith('mat:')) this.groups.delete(k);
        for (const row of this.mat) {
            const p = this.part(row.part);
            if (!p) continue;
            const model = buildPart(this.kit, p, { phone: this.models.phones[(p.spec.fits || [])[0]], laptop: this.models.laptops[p.spec.model] });
            model.traverse((o: any) => { if (o.userData.screen && o.material) o.material = new T.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.2 }); });
            const holder = new T.Group();
            holder.add(model);
            holder.rotation.y = (row.rot || 0) * Math.PI / 180;
            this.matGroup.add(holder);
            const b = this.bbox(holder);
            holder.position.set(row.x, -b.min.y + 0.02, row.z);
            holder.userData.loose = row.lid;
            holder.userData.name = `${p.name} (loose on the mat)`;
            holder.userData.labels = model.userData.labels || [];
            model.traverse((o: any) => { o.userData.owner = 'mat:' + row.lid; });
            this.groups.set('mat:' + row.lid, holder);
        }
        if (this.selected?.startsWith('mat:')) this.highlight(this.groups.has(this.selected) ? this.selected : null);
    }

    private drawCables(view: DeviceView, anchors: Record<string, Anchor>) {
        const T = this.T;
        const g = new T.Group();
        const boardItem = view.items.find(i => i.cat === 'motherboard');
        const board = boardItem ? this.part(boardItem.part) : null;
        const psuItem = view.items.find(i => i.cat === 'psu');
        const psuHolder = psuItem ? this.groups.get(psuItem.iid) : null;
        if (!board || !psuHolder || !anchors.board) { this.device.add(g); this.cables = g; return; }
        const [W, D] = boardSize(board.spec);
        const bc = anchors.board.pos;
        const L = (x: number, z: number) => new T.Vector3(bc[0] + x - W / 2, bc[1] + 1.2, bc[2] + z - D / 2);
        const pb = this.bbox(psuHolder);
        const src = new T.Vector3(pb.max.x - 1, pb.max.y - 1, (pb.min.z + pb.max.z) / 2);
        const top = this.caseBox ? this.caseBox.h - 1 : 99;
        const tube = (to: THREE_NS.Vector3, color: number, r: number, from = src) => {
            const mid = from.clone().lerp(to, 0.5);
            mid.y = Math.min(top, Math.max(from.y, to.y) + 4);
            const curve = new T.CatmullRomCurve3([from, mid, to.clone().add(new T.Vector3(0, 1.5, 0)), to]);
            const m = new T.Mesh(new T.TubeGeometry(curve, 40, r, 8, false), this.kit.mat('cable', color, 0.1, 0.7));
            m.castShadow = true;
            g.add(m);
        };
        for (const cable of view.cables) {
            if (cable === 'atx24') tube(L(W - 1, 11), 0x16181b, 0.55);
            else if (cable === 'eps') tube(L(3, 0.9), 0x16181b, 0.38);
            else if (cable === 'fpanel' && this.caseBox) tube(L(W - 3, D - 0.7), 0x8a8f99, 0.12, new T.Vector3(this.caseBox.w / 2 - 1, this.caseBox.h - 3, -this.caseBox.d / 2 + 3));
            else if (cable === 'cpu_fan') {
                const ca = anchors.cpu;
                if (ca) tube(L(ca.pos[0] - bc[0] + W / 2 + 3, 1.4), 0x101010, 0.08, new T.Vector3(ca.pos[0] - 4, ca.pos[1] + 3, ca.pos[2]));
            } else if (cable.startsWith('pcie:') || cable.startsWith('molex:')) {
                const grp = this.groups.get(cable.split(':')[1]);
                if (grp) {
                    const b = this.bbox(grp);
                    tube(new T.Vector3(b.min.x + (b.max.x - b.min.x) * 0.72, b.max.y, (b.min.z + b.max.z) / 2), 0x16181b, 0.42);
                }
            } else if (cable.startsWith('sys_fan:')) {
                const grp = this.groups.get(cable.split(':')[1]);
                if (grp) {
                    const b = this.bbox(grp);
                    tube(L(W - 2, D * 0.45), 0x101010, 0.1, new T.Vector3((b.min.x + b.max.x) / 2, b.min.y + 1, (b.min.z + b.max.z) / 2));
                }
            } else if (cable.startsWith('sata-power:') || cable.startsWith('sata-data:') || cable.startsWith('ide:')) {
                const grp = this.groups.get(cable.split(':')[1]);
                if (grp) {
                    const b = this.bbox(grp);
                    const p = new T.Vector3(b.min.x + 1, (b.min.y + b.max.y) / 2, b.min.z + 2);
                    if (cable.startsWith('sata-power')) tube(p, 0x16181b, 0.22);
                    else tube(p, cable.startsWith('ide') ? 0x9ea3a8 : 0xc0262d, 0.16, L(W - 0.8, D - 6));
                }
            }
        }
        this.drawExternal(view, g, bc, W, D);
        this.device.add(g);
        this.cables = g;
    }

    private extTube(g: THREE_NS.Group, from: THREE_NS.Vector3, to: THREE_NS.Vector3, color: number, r: number) {
        const T = this.T;
        const out = from.clone().add(new T.Vector3(-4, 0, 0));
        const mid = out.clone().lerp(to, 0.5);
        mid.y = 0.4;
        const curve = new T.CatmullRomCurve3([from, out, mid, to.clone().add(new T.Vector3(0, 0.6, 0)), to]);
        const m = new T.Mesh(new T.TubeGeometry(curve, 48, r, 8, false), this.kit.mat('extcable', color, 0.1, 0.65));
        m.castShadow = true;
        g.add(m);
    }

    /** External cables: power cord, monitor, peripherals - what students plug in. */
    private drawExternal(view: DeviceView, g: THREE_NS.Group, bc: number[], W: number, D: number) {
        const T = this.T;
        const cb = this.caseBox;
        const rearX = cb ? -cb.w / 2 - 0.5 : bc[0] - W / 2 - 1;
        const io = (k: number) => new T.Vector3(rearX, bc[1] + 2 + (k % 4) * 0.8, bc[2] - D / 2 + 4 + Math.floor(k / 4) * 1.4);
        // Mains power cord from the PSU to a wall socket.
        const psuItem = view.items.find(i => i.cat === 'psu');
        const psuG = psuItem ? this.groups.get(psuItem.iid) : null;
        if (psuG) {
            const pb = this.bbox(psuG);
            const from = new T.Vector3(cb ? -cb.w / 2 - 0.5 : pb.min.x, (pb.min.y + pb.max.y) / 2, (pb.min.z + pb.max.z) / 2);
            const wall = new T.Vector3(rearX - 26, 4, -34);
            g.add(this.kit.box(5, 7, 1.2, this.kit.mat('socket', 0xeeeeea, 0, 0.6), wall.x, 0.6, wall.z - 1));
            g.add(this.kit.box(1.8, 0.4, 0.1, this.kit.mat('socket_hole', 0x111111, 0, 0.8), wall.x, 4.5, wall.z - 0.35));
            if (view.mains !== false) this.extTube(g, from, wall, 0x15171a, 0.42);
            else this.extTube(g, from, new T.Vector3(rearX - 12, 0.5, from.z + 6), 0x15171a, 0.42);
        }
        // Monitor video cable and the monitor's own power cord.
        const mon = view.items.find(i => i.cat === 'monitor');
        const monG = this.groups.get(mon ? mon.iid : '__testmonitor');
        if (monG) {
            const mb = this.bbox(monG);
            const back = new T.Vector3((mb.min.x + mb.max.x) / 2 - 2, 9, mb.min.z + 2);
            if (view.monitor) {
                let from = io(2);
                const gpuItem = view.items.find(i => i.cat === 'gpu');
                const gg = view.monitor === 'gpu' && gpuItem ? this.groups.get(gpuItem.iid) : null;
                if (gg) { const b = this.bbox(gg); from = new T.Vector3(rearX, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2); }
                const vc = String(view.monitor_cable || 'dp');
                const color = vc.startsWith('vga') ? 0x2b4fb3 : vc.startsWith('dvi') ? 0xe8e8e8 : 0x0d0f12;
                this.extTube(g, from, back, color, 0.32);
            }
            if (mon) {
                const pw = new T.Vector3(back.x + 6, 4, back.z);
                const floor = new T.Vector3(back.x + 8, 0.4, back.z - (view.monitor_power !== false ? 30 : 8));
                const curve = new T.CatmullRomCurve3([pw, pw.clone().add(new T.Vector3(1, -2, -3)), floor]);
                g.add(new T.Mesh(new T.TubeGeometry(curve, 20, 0.3, 8, false), this.kit.mat('extcable', 0x15171a, 0.1, 0.65)));
            }
        }
        this.drawPeripheralCables(view, g, io);
    }

    private drawPeripheralCables(view: DeviceView, g: THREE_NS.Group, io: (k: number) => THREE_NS.Vector3) {
        const T = this.T;
        const colors: Record<string, number> = { usb: 0x2a2d33, usbc: 0x2a2d33, ps2: 0x7b4fbf, 'line-out': 0x3c9a4a, mic: 0xe36aa8 };
        let k = 4;
        for (const item of view.items) {
            if (item.cat !== 'peripheral' || !item.plug) continue;
            const pg = this.groups.get(item.iid);
            if (!pg) continue;
            const from = io(k++);
            if (item.plug === 'bt') continue;
            if (item.plug === 'dongle') {
                g.add(this.kit.box(0.8, 0.5, 1.6, this.kit.mat('dongle', 0x111111, 0.2, 0.5), from.x - 0.8, from.y - 0.25, from.z));
                continue;
            }
            const b = this.bbox(pg);
            const to = new T.Vector3((b.min.x + b.max.x) / 2, Math.min(b.max.y, 1.2), b.min.z);
            const kind = this.part(item.part)?.spec.kind;
            const color = item.plug === 'ps2' && kind === 'mouse' ? 0x3c9a4a : colors[item.plug] ?? 0x2a2d33;
            this.extTube(g, from, to, color, 0.18);
        }
    }

    private drawLaptopCables(view: DeviceView) {
        const T = this.T;
        const g = new T.Group();
        this.drawPeripheralCables(view, g, (k: number) => new T.Vector3(18, 1.2, -4 + k * 1.2));
        this.device.add(g);
        this.cables = g;
    }

    // ----------------------------------------------------------- selection

    select(id: string | null) {
        this.selected = id;
        this.highlight(id);
        this.attachGizmo(id);
        this.ev.select(id);
    }

    private highlight(id: string | null) {
        for (const root of [this.device, this.matGroup]) {
            root.traverse((o: any) => {
                if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
                if (o.userData.hl) { o.material = o.userData.hl; delete o.userData.hl; }
            });
        }
        if (!id) return;
        const g = this.groups.get(id);
        if (!g) return;
        g.traverse((o: any) => {
            if (!o.isMesh || !o.material || Array.isArray(o.material) || o.userData.led || o.userData.screen) return;
            const m = o.material.clone();
            if (m.emissive) { m.emissive.setHex(0x1d5fbf); m.emissiveIntensity = 0.35; }
            o.userData.hl = o.material;
            o.material = m;
        });
    }

    focus(id?: string | null) {
        const T = this.T;
        const target = id ? this.groups.get(id) : this.device;
        if (!target) return;
        const box = this.bbox(target);
        if (box.isEmpty()) return;
        const center = box.getCenter(new T.Vector3());
        const size = box.getSize(new T.Vector3()).length();
        const dist = Math.max(6, size * 1.25);
        const dir = this.camera.position.clone().sub(this.controls.target).normalize();
        this.flyTo = { pos: center.clone().add(dir.multiplyScalar(dist)), target: center, t: 0 };
    }

    /** Look at the screen: the monitor, or the laptop / phone display. */
    focusScreen() {
        const T = this.T;
        let screen: THREE_NS.Object3D | null = null;
        this.device.traverse(o => { if (o.userData.screen && !screen) screen = o; });
        if (!screen) return;
        const s = screen as THREE_NS.Object3D;
        const box = this.bbox(s);
        const c = box.getCenter(new T.Vector3());
        const size = Math.max(10, box.getSize(new T.Vector3()).length());
        const normal = new T.Vector3(0, 0, 1).applyQuaternion(s.getWorldQuaternion(new T.Quaternion()));
        this.flyTo = { pos: c.clone().add(normal.multiplyScalar(size * 1.15)).add(new T.Vector3(0, size * 0.1, 0)), target: c, t: 0 };
    }

    fit() {
        const T = this.T;
        if (!T) return;
        const box = this.bbox(this.device);
        const center = box.isEmpty() ? new T.Vector3(0, 3, 0) : box.getCenter(new T.Vector3());
        const size = box.isEmpty() ? 40 : Math.max(20, box.getSize(new T.Vector3()).length());
        this.flyTo = { pos: center.clone().add(new T.Vector3(0.45, 1.05, 0.8).normalize().multiplyScalar(size * 1.0)), target: center, t: 0 };
    }

    inspect(partId: string | null) {
        const T = this.T;
        if (this.turntable) { this.scene.remove(this.turntable); this.turntable = null; }
        this.device.visible = !partId;
        this.matGroup.visible = !partId;
        if (!partId) { this.fit(); return; }
        const p = this.part(partId);
        if (!p) return;
        const g = new T.Group();
        g.add(this.kit.cyl(16, 0.6, this.kit.mat('turn', 0x2c3138, 0.6, 0.35), 0, 0, 0, 64));
        const model = buildPart(this.kit, p, { laptop: this.models.laptops[p.spec.model], phone: this.models.phones[p.spec.model] || this.models.phones[(p.spec.fits || [])[0]] });
        model.traverse((o: any) => { if (o.userData.screen && o.material) o.material = new T.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.2 }); });
        const holder = new T.Group();
        holder.add(model);
        const box = this.bbox(model);
        const c = box.getCenter(new T.Vector3());
        holder.position.set(-c.x, 0.6 - box.min.y + 0.4, -c.z);
        holder.userData.labels = model.userData.labels || [];
        g.add(holder);
        this.groups.set('__inspect', holder);
        this.scene.add(g);
        this.turntable = g;
        const size = Math.max(6, box.getSize(new T.Vector3()).length());
        this.flyTo = { pos: new T.Vector3(size * 0.6, size * 0.7, size * 0.9), target: new T.Vector3(0, 0.6 + (box.max.y - box.min.y) / 2, 0), t: 0 };
        this.selected = '__inspect';
    }

    // ------------------------------------------------------------- dragging

    beginRoomDrag(partId: string) {
        const p = this.part(partId);
        if (!p) return;
        this.dragging = { kind: 'room', partId, cat: p.cat };
        if (this.view) this.showTargets(p.cat, partId);
        const ghost = buildPart(this.kit, p, { phone: this.models.phones[this.view?.model || ''] });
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

    dragOver(clientX: number, clientY: number): string {
        if (!this.dragging) return '';
        const hit = this.pick(clientX, clientY, true);
        this.setHoverTarget(hit.target);
        const g = this.dragging.ghost;
        if (g && hit.point) {
            g.visible = true;
            g.position.copy(hit.target ? hit.target.position.clone().add(new this.T.Vector3(0, 3, 0)) : hit.point.clone().add(new this.T.Vector3(0, 0.5, 0)));
        }
        if (!hit.target) this.ev.hover('Drop on the mat to leave it loose on the bench');
        return hit.target ? String(hit.target.userData.slot) : '';
    }

    /** End a parts-room drag; the release point decides slot vs mat. */
    endDrag(commit: boolean, clientX?: number, clientY?: number) {
        const d = this.dragging;
        const slot = this.hoverTarget ? String(this.hoverTarget.userData.slot) : '';
        let point: THREE_NS.Vector3 | null = null;
        if (clientX !== undefined && clientY !== undefined && this.T) point = this.pick(clientX, clientY, true).point;
        if (d?.ghost) this.scene.remove(d.ghost);
        this.clearTargets();
        this.dragging = null;
        this.hoverTarget = null;
        if (!d || !commit) return;
        if (slot) this.ev.drop(d.partId, slot);
        else if (point) this.ev.dropMat(d.partId, round(point.x), round(point.z));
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
            if (p && cat === 'storage' && slot.id.startsWith('m2_') !== (p.spec.form === 'm2')) continue;
            if (p && cat === 'gpu' && (slot.id.startsWith('agp') !== (p.spec.iface === 'agp'))) continue;
            let a = anchors[slot.id];
            if (!a) continue;
            if (slot.id === 'psu' || slot.id.startsWith('drive') || slot.id === 'monitor') a = this.targetFor(slot.id, a);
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

    private targetFor(slot: string, a: Anchor): Anchor {
        const cb = this.caseBox;
        if (slot === 'psu' && cb) return { pos: [-cb.w / 2 + 8, 0.3, cb.d / 2 - 5.3], size: [14, 15, 8.6] };
        if (slot.startsWith('drive') && cb) {
            const i = Number(slot.replace('drive', '')) - 1;
            return { pos: [cb.w / 2 - 7, 0.3 + i * 3.2, cb.d / 2 - 8.6], size: [10.2, 2.8, 14.7] };
        }
        if (slot === 'monitor') return { pos: [(cb ? cb.w / 2 : 18) + 22, 0, -6], size: [30, 25, 18] };
        return a;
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
            const roots = this.turntable ? [this.turntable] : [this.device, this.matGroup];
            const hits = this.ray.intersectObjects(roots, true);
            for (const h of hits) {
                const o = h.object as any;
                if (o.userData.owner) { owner = o.userData.owner; break; }
            }
        }
        const point = new T.Vector3();
        const ok = this.ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), point);
        return { target, owner, point: ok ? point : null };
    }

    private bindPointer() {
        const el = this.renderer.domElement;
        el.addEventListener('pointerdown', (e) => {
            this.downAt = { x: e.clientX, y: e.clientY };
            if (this.gizmo && (this.gizmo.dragging || this.gizmo.axis)) { this.downAt = null; return; }
            if (e.button !== 0 || this.turntable) return;
            const { owner } = this.pick(e.clientX, e.clientY);
            if (owner.startsWith('mat:') && this.tool !== 'rotate') {
                const lid = owner.slice(4);
                const row = this.mat.find(m => m.lid === lid);
                const p = row ? this.part(row.part) : null;
                if (row && p) {
                    this.controls.enabled = false;
                    this.dragging = { kind: 'loose', partId: row.part, lid, cat: p.cat };
                    if (this.view) this.showTargets(p.cat, row.part);
                    el.setPointerCapture(e.pointerId);
                }
                return;
            }
            if (owner && this.moveMode && this.view && !owner.startsWith('__')) {
                const item = this.view.items.find(i => i.iid === owner);
                if (item && !['case', 'laptop_chassis', 'phone_frame', 'peripheral'].includes(item.cat)) {
                    this.controls.enabled = false;
                    this.dragging = { kind: 'part', partId: item.part, iid: item.iid, cat: item.cat };
                    this.showTargets(item.cat, item.part);
                    el.setPointerCapture(e.pointerId);
                }
            }
        });
        el.addEventListener('pointermove', (e) => {
            const d = this.dragging;
            if (d && (d.kind === 'part' || d.kind === 'loose')) {
                const hit = this.pick(e.clientX, e.clientY, true);
                this.setHoverTarget(hit.target);
                const g = this.groups.get(d.kind === 'part' ? d.iid! : 'mat:' + d.lid);
                if (g && hit.point) {
                    d.moved = true;
                    const p = hit.target ? hit.target.position : hit.point;
                    g.position.set(p.x, hit.target ? p.y + 3 : (d.kind === 'loose' ? g.position.y : 3), p.z);
                    if (!hit.target) this.ev.hover(d.kind === 'loose' ? 'Release to put it here - drop on a glowing slot to install' : 'Release on the mat to take it out');
                }
                return;
            }
            if (performance.now() - this.labelTick < 60) return;
            this.labelTick = performance.now();
            const { owner } = this.pick(e.clientX, e.clientY);
            const g = owner ? this.groups.get(owner) : null;
            this.ev.hover(g ? String(g.userData.name || '') + (owner.startsWith('mat:') ? ' - drag to move, R to rotate' : this.tool === 'rotate' ? ' - click, then turn the ring' : '') : '');
            el.style.cursor = owner.startsWith('mat:') ? 'grab' : owner ? (this.moveMode ? 'grab' : 'pointer') : 'default';
        });
        el.addEventListener('pointerup', (e) => {
            const d = this.dragging;
            if (d && (d.kind === 'part' || d.kind === 'loose')) {
                this.controls.enabled = true;
                const slot = this.hoverTarget ? String(this.hoverTarget.userData.slot) : null;
                const hit = this.pick(e.clientX, e.clientY, true);
                this.clearTargets();
                this.dragging = null;
                this.hoverTarget = null;
                const moved = !!d.moved && !!this.downAt && Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) > 6;
                if (d.kind === 'part') {
                    const g = this.groups.get(d.iid!);
                    const home = this.home.get(d.iid!);
                    if (g && home) g.position.copy(home);
                    if (moved) this.ev.move(d.iid!, slot, hit.point ? round(hit.point.x) : undefined, hit.point ? round(hit.point.z) : undefined);
                    else this.select(d.iid!);
                } else if (moved && (slot || hit.point)) {
                    this.ev.moveLoose(d.lid!, slot, round(hit.point?.x || 0), round(hit.point?.z || 0));
                } else {
                    this.rebuildMat();
                    this.select('mat:' + d.lid);
                }
                return;
            }
            const down = this.downAt;
            if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5 || e.button !== 0) return;
            const { owner } = this.pick(e.clientX, e.clientY);
            const now = performance.now();
            if (owner) {
                if (now - this.lastClick < 320 && this.selected === owner) this.focus(owner);
                this.select(owner);
            } else if (!this.turntable) {
                this.select(null);
            }
            this.lastClick = now;
        });
    }

    private onKey(e: KeyboardEvent) {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.ctrlKey || e.metaKey || e.altKey) return;
        if (!this.host.isConnected || !this.host.offsetParent) return;
        const k = e.key.toLowerCase();
        if (k === 'q' || k === 'w' || k === 'e') {
            const t: BenchTool = k === 'q' ? 'select' : k === 'w' ? 'move' : 'rotate';
            this.setTool(t);
            this.ev.tool(t);
            return;
        }
        if (k === 'r' && this.selected?.startsWith('mat:')) { this.ev.rotateLoose(this.selected.slice(4)); return; }
        if (k === 'r' && this.selected && this.view) {
            const item = this.view.items.find(i => i.iid === this.selected);
            if (item?.cat === 'case_fan') this.ev.orient(item.iid, item.dir === 'exhaust' ? 'intake' : 'exhaust');
            else if (item?.cat === 'cooler' && item.dir) this.ev.orient(item.iid, item.dir === 'front' ? 'rear' : 'front');
        }
    }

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
        this.explodeShown += (this.explode - this.explodeShown) * 0.15;
        for (const [iid, g] of this.groups) {
            if (iid.startsWith('mat:') || iid === '__inspect') continue;
            const home = this.home.get(iid);
            if (!home || this.dragging?.iid === iid) continue;
            const lift = Math.min((g.userData.lift || 0) * this.explodeShown, g.userData.maxLift ?? Infinity);
            if (this.flying.has(iid)) {
                const t = Math.min(1, (this.flying.get(iid) || 0) + 0.05);
                this.flying.set(iid, t);
                const e = 1 - Math.pow(1 - t, 3);
                const drop = Math.min(18, g.userData.maxLift ?? 18);
                g.position.set(home.x, home.y + lift + drop * (1 - e), home.z);
                if (t >= 1) this.flying.delete(iid);
            } else {
                g.position.set(home.x, home.y + lift, home.z);
            }
        }
        if (this.cables) this.cables.visible = this.explodeShown < 0.05;
        if (this.fanSpeed) this.device.traverse((o: any) => { if (o.userData?.spin) o.rotation.y += 0.35 * this.fanSpeed; });
        this.painter.tick();
        if (this.turntable && !this.dragging) this.turntable.rotation.y += 0.0025;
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
        const el = this.renderer.domElement;
        const w = el.clientWidth, h = el.clientHeight;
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
        window.removeEventListener('keydown', this.keyHandler);
        this.resizeObs?.disconnect();
        try {
            this.gizmo?.dispose?.();
            this.controls?.dispose();
            this.clearGroup(this.device);
            this.clearGroup(this.matGroup);
            this.painter?.dispose();
            this.kit?.dispose();
            this.renderer?.dispose();
            this.renderer?.forceContextLoss();
            this.renderer?.domElement.remove();
        } catch {
            /* already gone */
        }
    }
}

function round(v: number) {
    return Math.round(v * 10) / 10;
}
