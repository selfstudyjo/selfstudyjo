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
 *  - PLACEMENT GUIDE: picking a part up asks the engine which slots take it
 *    (`hw fits`). Good ones glow green, bad ones red with the reason, and over a
 *    slot a ghost shows the part exactly where and HOW it will sit. R turns it:
 *    a fan flips its airflow, a keyed part (CPU, RAM, card) turns until it lines up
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
    laptopChassis, monitorModel, phoneFrame, type PartRow, type Anchor,
} from './models';
import { arrowAlong, caseFanModel, caseModel, fanSpots, flowAt, FAN_DEPTH, type FanSpot } from './chassis';
import { ScreenPainter, type ScreenData } from './screen';

type T3 = typeof THREE_NS;

export interface SlotRow { id: string; label: string; accepts: string[]; iid: string; part: string; seated: boolean }
export interface ItemRow { iid: string; part: string; cat: string; name: string; slot: string; seated: boolean; dir?: string; plug?: string; pending?: boolean; pos?: (number | null)[] | null; mount?: string }
export interface MatRow { lid: string; part: string; x: number; z: number; rot: number; y?: number; rx?: number; rz?: number }
export interface DeviceView {
    name: string; type: string; model: string; items: ItemRow[]; slots: SlotRow[]; cables: string[];
    opened: boolean; stage: string; led: string; booted: boolean; posted: boolean; adhesive: boolean;
    battery_connected: boolean; powered?: boolean; monitor?: string; screen?: ScreenData;
    monitor_cable?: string; mains?: boolean; monitor_power?: boolean; ports?: Record<string, number>;
}
/** One row of `hw fits PART --json`. */
export interface FitRow { slot: string; label: string; ok: boolean; why: string; dir: string }
interface Held {
    kind: 'room' | 'part' | 'loose';
    partId: string;
    cat: string;
    iid?: string;
    lid?: string;
    /** The part under the pointer while it is over no slot (parts room only). */
    ghost?: THREE_NS.Object3D;
    /** The part as it would sit in the slot under the pointer. */
    preview?: THREE_NS.Object3D;
    previewKey?: string;
    /** Quarter turns from the right way round (a fan only knows 0 and 2). */
    turn: number;
    fits: Map<string, FitRow> | null;
    moved?: boolean;
    x?: number;
    y?: number;
}
const OPPOSITE: Record<string, string> = { intake: 'exhaust', exhaust: 'intake', rear: 'front', front: 'rear', down: 'up', up: 'down' };
const DIR_TEXT: Record<string, string> = {
    intake: 'pulls cool air IN', exhaust: 'pushes warm air OUT', rear: 'blows toward the rear exhaust',
    front: 'blows toward the front', down: 'faces its vent', up: 'faces away from its vent',
};
const GOOD = 0x31d07a, BAD = 0xff4d4d, TAKEN = 0xf5a623;

export type BenchTool = 'select' | 'move' | 'rotate';
export interface LabelPos { text: string; x: number; y: number }
export interface BenchEvents {
    select(id: string | null): void;
    hover(text: string): void;
    /** Which slots take this part, from the engine. `moving` = it is installed now. */
    fits(partId: string, moving?: string): Promise<FitRow[] | null>;
    dropMat(partId: string, x: number, z: number): void;
    move(iid: string, slot: string | null, x?: number, z?: number): void;
    moveLoose(lid: string, slot: string | null, x: number, z: number): void;
    rotateLoose(lid: string, deg?: number): void;
    orient(iid: string, dir: string): void;
    tool(t: BenchTool): void;
    /** hw command lines (without the leading `hw`); more than one = one undo step. */
    commands(lines: string[]): void;
    selection(ids: string[]): void;
    undo(): void;
    redo(): void;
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
    private dragging: Held | null = null;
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
    private gizmoPivot: THREE_NS.Object3D | null = null;
    private gizmoStarts = new Map<string, { pos: THREE_NS.Vector3; quat: THREE_NS.Quaternion }>();
    private gizmoPivotStart: { pos: THREE_NS.Vector3; quat: THREE_NS.Quaternion } | null = null;
    private lastBottom = new Map<string, number>();
    /** Poses just committed and not yet confirmed by the engine (id -> pose). */
    private pending = new Map<string, { pos: THREE_NS.Vector3; quat: THREE_NS.Quaternion; t: number }>();
    private airflow = true;
    private selection = new Set<string>();
    private marquee: { x: number; y: number; el: HTMLDivElement; add: boolean } | null = null;
    private freeDrag: { ids: string[]; start: THREE_NS.Vector3; starts: Map<string, { x: number; z: number; ry: number }>; moved: boolean } | null = null;
    moveSnap = 1;
    rotSnap = 15;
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
        // Windows' D3D shader compiler logs harmless X4122 precision notes for
        // three.js's own shaders; three prints them only when it checks logs.
        r.debug.checkShaderErrors = false;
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
        // Roblox-style: left = select / drag / box-select, right = orbit,
        // middle = pan, wheel = zoom. Alt + left orbits too.
        c.mouseButtons = { LEFT: -1 as any, MIDDLE: T.MOUSE.PAN, RIGHT: T.MOUSE.ROTATE };
        this.controls = c;
        this.host.addEventListener('pointerdown', (e: PointerEvent) => {
            c.mouseButtons.LEFT = e.altKey ? T.MOUSE.ROTATE : (-1 as any);
        }, { capture: true });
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
        gz.setMode('translate');
        gz.setSize(1.6);
        gz.addEventListener('dragging-changed', (e: any) => {
            this.controls.enabled = !e.value;
            if (e.value) this.beginGizmo();
            else this.commitGizmo();
        });
        gz.addEventListener('objectChange', () => this.gizmoMoved());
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

    /** Fan positions of the case as it is drawn. */
    private spots(view: DeviceView): Record<string, FanSpot> {
        const item = view.items.find(i => i.cat === 'case');
        const p = item ? this.part(item.part) : null;
        const cd = this.caseBox || this.caseDims(view);
        return cd ? fanSpots(cd, Number(p?.spec.fans || 0)) : {};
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
                // The I/O ports and the card brackets have to reach the rear wall.
                bc = [-cd.w / 2 + 0.35 + W / 2, 1.2, -cd.d / 2 + 2.5 + D / 2];
                out.case = { pos: [0, 0, 0], size: [cd.w, 2, cd.d] };
                out.psu = { pos: [-cd.w / 2 + 8.5, 0.3, cd.d / 2 - 6], size: [15, 15, 9] };
                for (let i = 0; i < 6; i++) out[`drive${i + 1}`] = { pos: [cd.w / 2 - 9, 0.3 + i * 3.2, cd.d / 2 - 9], size: [11, 3, 15] };
                out.monitor = { pos: [cd.w / 2 + 30, 0, -8], size: [40, 30, 20] };
                for (const [id, spot] of Object.entries(this.spots(view))) {
                    const size = 12.4;
                    const flat = spot.face === 'top';
                    out[id] = { pos: [spot.pos[0], spot.pos[1] - size / 2, spot.pos[2]], size: flat ? [size, size, 2.7] : [2.7, size, size] };
                }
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

    /** Bounding box of the solid part only (airflow arrows stick out). */
    private solidBox(o: THREE_NS.Object3D) {
        o.updateMatrixWorld(true);
        const box = new this.T.Box3();
        o.traverse((m: any) => {
            if (!m.isMesh || m.userData.airArrow) return;
            if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
            if (m.isInstancedMesh) { if (!m.boundingBox) m.computeBoundingBox(); box.union(m.boundingBox.clone().applyMatrix4(m.matrixWorld)); }
            else box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));
        });
        return box.isEmpty() ? box.setFromObject(o) : box;
    }

    private bbox(o: THREE_NS.Object3D) { return this.solidBox(o); }

    /** Force a redraw from the engine's state (after a refused command). */
    /** Forget held poses: the next state from the engine is authoritative. */
    clearPending() { this.pending.clear(); }

    resync() {
        this.pending.clear();
        this.signature = '';
        this.matSig = '';
        this.setDevice(this.view, this.mat);
    }

    private rebuild(fresh: boolean) {
        const T = this.T;
        const view = this.view;
        this.gizmo?.detach();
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
            this.mountPose(model, item.cat, item.slot, item.dir || '');
            if (!item.seated) model.rotation.z += 0.12;
            const holder = this.place(item, model, anchor, EXPLODE[item.cat] || 0, !fresh && !this.known.has(item.iid));
            if (item.cat === 'psu' && cd) {
                // Its rear end fills the opening in the back wall, its fan the bottom vent.
                this.snap(holder, { minX: -cd.w / 2 - 0.3, minY: 0.3, maxZ: cd.d / 2 - 0.1 });
                const b = this.bbox(holder);
                const up = item.dir === 'up';
                const cx = (b.min.x + b.max.x) / 2 - holder.position.x, cy = (b.min.y + b.max.y) / 2 - holder.position.y;
                const arrows = [
                    arrowAlong(this.kit, 7, up ? '+z' : '-z', true, [cx, cy, (up ? b.min.z - 7.6 : b.max.z + 8.4) - holder.position.z]),
                    arrowAlong(this.kit, 6, '-x', false, [b.min.x - holder.position.x - 0.6, cy - 3, (b.min.z + b.max.z) / 2 - holder.position.z]),
                ];
                for (const a of arrows) { a.traverse((o: any) => { o.userData.owner = item.iid; }); holder.add(a); }
            }
            if (item.cat === 'storage' && cd && item.slot.startsWith('drive')) {
                const i = Number(item.slot.replace('drive', '')) - 1;
                this.snap(holder, { maxX: cd.w / 2 - FAN_DEPTH - 0.9 - (radiator ? 4.4 : 0), minY: 0.3 + i * 3.2, maxZ: cd.d / 2 - 1.2 });
            }
            if (item.cat === 'monitor') {
                if (item.pos && item.pos[0] != null && item.pos[1] != null) this.placeAt(holder, item.pos);
                else { holder.rotation.y = -0.45; this.snap(holder, { minX: (cd ? cd.w / 2 : 18) + 6, minY: 0, maxZ: 6 }); }
            }
            if (item.cat === 'case_fan') {
                const a = anchors[item.slot];
                if (a) holder.position.set(a.pos[0], a.pos[1] + 6.2, a.pos[2]);
                this.home.set(item.iid, holder.position.clone());
            }
            if (item.cat === 'peripheral') this.placePeripheral(holder, item, p, view, cd);
        }
        for (const item of view.items) {
            if (item.cat !== 'monitor' && item.cat !== 'peripheral') continue;
            const h = this.groups.get(item.iid);
            if (h) this.keepPending(item.iid, h);
        }
        // A webcam clipped onto the monitor sits on the top edge of the bezel.
        for (const item of view.items) {
            if (item.mount !== 'monitor') continue;
            const cam = this.groups.get(item.iid);
            const mon = view.items.find(i => i.cat === 'monitor');
            const mg = mon ? this.groups.get(mon.iid) : null;
            if (!cam || !mg) continue;
            const b = this.bbox(mg);
            cam.rotation.y = mg.rotation.y;
            const front = new T.Vector3(0, 0, 1).applyQuaternion(mg.quaternion);
            cam.position.set((b.min.x + b.max.x) / 2 + front.x * 0.5, 0, (b.min.z + b.max.z) / 2 + front.z * 0.5);
            this.snap(cam, { minY: b.max.y - 0.2 });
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
                content.union(this.solidBox(g));
            }
            const dims = { ...cd };
            if (!content.isEmpty()) {
                // Brackets and the supply's switch reach a few millimetres into the wall.
                dims.w = Math.max(dims.w, 2 * Math.max(Math.abs(content.min.x), Math.abs(content.max.x)) - 1.2);
                dims.d = Math.max(dims.d, 2 * Math.max(Math.abs(content.min.z), Math.abs(content.max.z)) - 0.6);
                dims.h = Math.max(dims.h, content.max.y + 0.8);
            }
            this.caseBox = dims;
            // Fans follow the walls they are screwed to.
            const spots = this.spots(view);
            for (const it of view.items) {
                const spot = it.cat === 'case_fan' ? spots[it.slot] : null;
                const h = spot ? this.groups.get(it.iid) : null;
                if (!spot || !h) continue;
                h.position.set(...spot.pos);
                this.home.set(it.iid, h.position.clone());
            }
            const caseItem = view.items.find(i => i.cat === 'case')!;
            const cp = this.part(caseItem.part)!;
            const slot1 = anchors.pcie1 || anchors.agp1 || anchors.pci1;
            const caseGroup = caseModel(this.kit, cp, dims, {
                closed: !view.opened, frontRad: !!radiator, cards: this.cardRows(view, anchors),
                firstSlot: slot1?.pos[2], boardY: 1.2,
            });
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
        this.fanSpeed = on && view.stage !== 'shutdown' ? 1 : 0;
        if (fresh) this.fit();
        this.pruneSelection();
    }

    private pruneSelection() {
        for (const id of [...this.selection]) if (!this.groups.has(id)) this.selection.delete(id);
        if (this.selected && !this.groups.has(this.selected)) this.selected = [...this.selection].pop() || null;
        this.highlightAll();
        this.attachGizmo();
        this.ev.select(this.selected);
        this.ev.selection([...this.selection]);
    }

    /** The slot a card covers, for the case's rear wall. */
    private cardRows(view: DeviceView, anchors: Record<string, Anchor>): [number, number][] {
        return view.items.filter(i => i.cat === 'gpu' || i.cat === 'expansion').map(i => {
            const a = anchors[i.slot];
            return [a ? a.pos[2] : 999, i.cat === 'gpu' ? Number(this.part(i.part)?.spec.slots || 2) : 1] as [number, number];
        });
    }

    /**
     * Turn a freshly built model the way it is mounted in `slot` facing `dir`.
     * Used for the installed part AND for the ghost, so what the student is shown
     * before letting go is what they get.
     */
    private mountPose(model: THREE_NS.Object3D, cat: string, slot: string, dir: string) {
        const T = this.T;
        if (cat === 'storage' && this.view?.type === 'desktop' && !slot.startsWith('m2_')) model.rotation.y = Math.PI / 2;
        if (cat === 'cooler' && dir === 'front') model.rotation.y = Math.PI;
        if (cat === 'psu' && this.view && this.caseDims(this.view)) {
            model.quaternion.setFromAxisAngle(new T.Vector3(1, 1, 1).normalize(), PSU_TURN);
            // Turned over about the axis from its rear to its cables.
            if (dir === 'up') model.quaternion.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI));
        }
    }

    /** A case fan turned so its arrow follows the airflow it was mounted with. */
    private orientedFan(p: PartRow, item: ItemRow) {
        const intake = (item.dir || 'intake') === 'intake';
        const face = item.slot.startsWith('fan_front') ? 'front' : item.slot.startsWith('fan_rear') ? 'rear' : 'top';
        const m = caseFanModel(this.kit, p, intake, flowAt(face, intake));
        const g = new this.T.Group();
        g.add(m);
        g.userData.labels = (m.userData.labels || []).map((l: any, i: number) => ({ ...l, pos: [0, 8 - i * 14, 0] }));
        return g;
    }

    private placePeripheral(holder: THREE_NS.Group, item: ItemRow, p: PartRow, view: DeviceView, cd: { w: number; h: number; d: number } | null) {
        const kind = String(p.spec.kind || '');
        const x0 = view.type === 'desktop' ? (cd ? cd.w / 2 : 30) + 8 : 30;
        const spot: Record<string, [number, number, number]> = {
            keyboard: [x0 + 24, 24, 0], mouse: [x0 + 54, 24, 0], speakers: [x0 + 78, 4, -0.45],
            headset: [x0 + 80, 30, 0], webcam: [x0 + 4, 36, 0], usb: [x0 + 54, 38, 0], gamepad: [x0 + 30, 42, 0],
        };
        if (item.pos && item.pos[0] != null && item.pos[1] != null) { this.placeAt(holder, item.pos); return; }
        const same = view.items.filter(i => i.cat === 'peripheral' && this.part(i.part)?.spec.kind === kind);
        const n = Math.max(0, same.findIndex(i => i.iid === item.iid));
        const s = spot[kind] || [x0 + 10, 40, 0];
        holder.rotation.y = s[2];
        holder.position.set(s[0] + n * 4, 0, s[1] + n * 13);
        this.snap(holder, { minY: 0 });
    }

    private placeAt(holder: THREE_NS.Object3D, pos: (number | null)[]) {
        const D = Math.PI / 180;
        const ry = pos[2] != null ? -Number(pos[2]) * D : holder.rotation.y;
        holder.rotation.set(Number(pos[4] || 0) * D, ry, Number(pos[5] || 0) * D);
        holder.position.set(Number(pos[0]), 0, Number(pos[1]));
        this.snap(holder, { minY: Number(pos[3] || 0) });
    }

    setAirflow(on: boolean) { this.airflow = on; this.applyAirflow(); }

    private applyAirflow() {
        for (const root of [this.device, this.matGroup]) root.traverse((o: any) => { if (o.userData?.airArrow) o.visible = this.airflow; });
    }

    setTool(t: BenchTool) {
        this.tool = t;
        if (this.gizmo) {
            this.gizmo.setMode(t === 'rotate' ? 'rotate' : 'translate');
            this.gizmo.showX = true;
            this.gizmo.showY = true;
            this.gizmo.showZ = true;
        }
        this.applySnaps();
        this.attachGizmo();
    }

    setSnaps(move: number, rot: number) {
        this.moveSnap = move;
        this.rotSnap = rot;
        this.applySnaps();
    }

    private applySnaps() {
        if (!this.gizmo) return;
        this.gizmo.setTranslationSnap(this.moveSnap > 0 ? this.moveSnap : null);
        this.gizmo.setRotationSnap(this.rotSnap > 0 ? this.rotSnap * Math.PI / 180 : null);
    }

    // ---- what can move, and how --------------------------------------------

    private itemOf(id: string): ItemRow | null {
        return this.view?.items.find(i => i.iid === id) || null;
    }

    /** Free = it lies on the desk / mat and may go anywhere (not into the case). */
    private isFree(id: string): boolean {
        if (id.startsWith('mat:')) return true;
        const it = this.itemOf(id);
        return !!it && (it.cat === 'monitor' || it.cat === 'peripheral');
    }

    private isFixed(id: string): boolean {
        const it = this.itemOf(id);
        return id.startsWith('__') || !!it && ['case', 'laptop_chassis', 'phone_frame'].includes(it.cat);
    }

    private holderPose(id: string) {
        const g = this.groups.get(id)!;
        return { x: g.position.x, z: g.position.z, ry: g.rotation.y };
    }

    private setPose(id: string, x: number, z: number, ry?: number) {
        const g = this.groups.get(id);
        if (!g) return;
        g.position.x = x;
        g.position.z = z;
        if (ry !== undefined) g.rotation.y = ry;
        const h = this.home.get(id);
        if (h) { h.x = x; h.z = z; }
    }

    private setPose3(id: string, pos: THREE_NS.Vector3, quat?: THREE_NS.Quaternion) {
        const g = this.groups.get(id);
        if (!g) return;
        g.position.copy(pos);
        if (quat) g.quaternion.copy(quat);
        const h = this.home.get(id);
        if (h) h.copy(pos);
    }

    /** Where nothing may be put down: the case (or the open board / laptop). */
    private keepOut(): THREE_NS.Box3 | null {
        const T = this.T;
        if (this.caseBox) {
            const c = this.caseBox;
            return new T.Box3(new T.Vector3(-c.w / 2 - 1, -1, -c.d / 2 - 1), new T.Vector3(c.w / 2 + 1, c.h + 1, c.d / 2 + 1));
        }
        const box = new T.Box3();
        for (const [id, g] of this.groups) {
            if (id.startsWith('mat:') || this.isFree(id) || id === '__testmonitor' || id === '__inspect') continue;
            box.union(this.bbox(g));
        }
        if (box.isEmpty()) return null;
        box.expandByScalar(1);
        return box;
    }

    /** Solid things a lowered object can come to rest on (besides the desk). */
    private obstacles(moving: Set<string>): THREE_NS.Box3[] {
        const T = this.T;
        const out: THREE_NS.Box3[] = [];
        if (this.caseBox) {
            const c = this.caseBox;
            out.push(new T.Box3(new T.Vector3(-c.w / 2, 0, -c.d / 2), new T.Vector3(c.w / 2, c.h, c.d / 2)));
        }
        for (const [id, g] of this.groups) {
            if (moving.has(id) || id === '__inspect') continue;
            // With a case, the case box stands for everything inside it.
            if (this.caseBox && !this.isFree(id) && id !== '__testmonitor') continue;
            const b = this.solidBox(g);
            if (!b.isEmpty()) out.push(b);
        }
        return out;
    }

    /**
     * Lowering stops on contact: the highest surface under the object that it
     * was above before this step (the desk is 0). Raised as one group.
     */
    private restOnSurfaces(ids: string[]) {
        const moving = new Set(ids);
        const obs = this.obstacles(moving);
        let lift = 0;
        const boxes = new Map<string, THREE_NS.Box3>();
        for (const id of ids) {
            const g = this.groups.get(id);
            if (!g) continue;
            const b = this.solidBox(g);
            boxes.set(id, b);
            const last = this.lastBottom.get(id) ?? b.min.y;
            let floor = 0;
            for (const o of obs) {
                const overlap = b.max.x > o.min.x + 0.05 && b.min.x < o.max.x - 0.05 && b.max.z > o.min.z + 0.05 && b.min.z < o.max.z - 0.05;
                if (overlap && o.max.y <= last + 0.05) floor = Math.max(floor, o.max.y);
            }
            lift = Math.max(lift, floor - b.min.y);
        }
        for (const id of ids) {
            const g = this.groups.get(id);
            const b = boxes.get(id);
            if (!g || !b) continue;
            if (lift > 0) {
                g.position.y += lift;
                const h = this.home.get(id);
                if (h) h.y = g.position.y;
            }
            this.lastBottom.set(id, b.min.y + Math.max(0, lift));
        }
    }

    /** The nearest free slot for this part within reach of where it is now. */
    private nearestSlot(partId: string, cat: string, center: THREE_NS.Vector3, reach = 9): string {
        this.showTargets(cat, partId);
        let best = '';
        let bestD = reach;
        for (const t of this.targets) {
            if (t.userData.taken) continue;
            const d = t.position.distanceTo(center);
            if (d < bestD) { bestD = d; best = String(t.userData.slot); }
        }
        this.clearTargets();
        return best;
    }

    /** Push a free object out of the keep-out zone; returns a message when moved. */
    private pushOut(id: string): string {
        const g = this.groups.get(id);
        const ko = this.keepOut();
        if (!g || !ko) return '';
        const b = this.solidBox(g);
        if (b.max.x <= ko.min.x || b.min.x >= ko.max.x || b.max.z <= ko.min.z || b.min.z >= ko.max.z) return '';
        if (b.min.y >= ko.max.y - 1.5) return '';   // standing on top of the case
        const moves = [
            { dx: ko.max.x - b.min.x + 0.5, dz: 0 }, { dx: ko.min.x - b.max.x - 0.5, dz: 0 },
            { dx: 0, dz: ko.max.z - b.min.z + 0.5 }, { dx: 0, dz: ko.min.z - b.max.z - 0.5 },
        ].sort((a, c) => Math.hypot(a.dx, a.dz) - Math.hypot(c.dx, c.dz));
        const m = moves[0];
        this.setPose(id, g.position.x + m.dx, g.position.z + m.dz);
        const name = String(g.userData.name || 'That part').replace(/ \(loose on the mat\)$/, '');
        return `${name} cannot go inside the ${this.caseBox ? 'case' : 'device'} - placed it beside it.`;
    }

    /** The hw command that stores a free object's current pose. */
    private poseCommand(id: string): string {
        const g = this.groups.get(id)!;
        const R = 180 / Math.PI;
        const e = new this.T.Euler().setFromQuaternion(g.quaternion, 'XYZ');
        const norm = (v: number) => ((Math.round(v) % 360) + 360) % 360;
        const deg = norm(-e.y * R), rx = norm(e.x * R), rz = norm(e.z * R);
        const x = round(g.position.x), z = round(g.position.z);
        const y = Math.max(0, round(this.solidBox(g).min.y));
        let stored: { y?: number; rx?: number; rz?: number } = {};
        if (id.startsWith('mat:')) stored = this.mat.find(m => 'mat:' + m.lid === id) || {};
        else { const pos = this.itemOf(id)?.pos || []; stored = { y: Number(pos[3] || 0), rx: Number(pos[4] || 0), rz: Number(pos[5] || 0) }; }
        let extra = '';
        if (y > 0.05 || (stored.y || 0) > 0) extra += ` --y ${y}`;
        if (rx || stored.rx) extra += ` --rx ${rx}`;
        if (rz || stored.rz) extra += ` --rz ${rz}`;
        if (id.startsWith('mat:')) return `mat move ${id.slice(4)} --x ${x} --z ${z} --rot ${deg}${extra}`;
        const it = this.itemOf(id)!;
        if (it.cat === 'peripheral' && this.part(it.part)?.spec.kind === 'webcam') {
            const mon = this.view!.items.find(i => i.cat === 'monitor');
            const mg = mon ? this.groups.get(mon.iid) : null;
            if (mg) {
                const mb = this.bbox(mg);
                if (x > mb.min.x - 2 && x < mb.max.x + 2 && z > mb.min.z - 4 && z < mb.max.z + 4) return `place ${id} --on monitor`;
            }
        }
        return `place ${id} --x ${x} --z ${z} --rot ${deg}${extra}`;
    }

    /** Store the poses of free objects after a drag (one undo step). */
    private commitFree(ids: string[]) {
        // A loose part let go inside the case goes into the nearest matching slot.
        if (ids.length === 1 && ids[0].startsWith('mat:') && this.caseBox) {
            const id = ids[0];
            const g = this.groups.get(id);
            const row = this.mat.find(m => 'mat:' + m.lid === id);
            const p = row ? this.part(row.part) : null;
            const ko = this.keepOut();
            if (g && p && ko) {
                const c = this.solidBox(g).getCenter(new this.T.Vector3());
                if (c.x > ko.min.x && c.x < ko.max.x && c.z > ko.min.z && c.z < ko.max.z && c.y < ko.max.y) {
                    const slot = this.nearestSlot(row!.part, p.cat, c);
                    if (slot) { this.ev.commands([`install ${row!.lid} --slot ${slot}`]); return; }
                }
            }
        }
        const notes: string[] = [];
        const lines: string[] = [];
        for (const id of ids) {
            if (!this.groups.has(id) || !this.isFree(id)) continue;
            const msg = this.pushOut(id);
            if (msg) notes.push(msg);
            lines.push(this.poseCommand(id));
        }
        if (notes.length) this.ev.hover(notes[0]);
        for (const id of ids) this.remember(id);
        if (lines.length) this.ev.commands(lines);
    }

    private remember(id: string) {
        const g = this.groups.get(id);
        if (g) this.pending.set(id, { pos: g.position.clone(), quat: g.quaternion.clone(), t: performance.now() });
    }

    /**
     * After a redraw: an object whose new pose the engine has not confirmed yet
     * keeps the pose the student gave it (a slow or stale answer must not make
     * it jump back). Held for 15 s, so an out-of-date answer cannot undo it; any other
     * command (undo, arrange...) clears the hold first.
     */
    private keepPending(id: string, holder: THREE_NS.Object3D) {
        const p = this.pending.get(id);
        if (!p) return;
        const fresh = performance.now() - p.t < 15000;
        const same = holder.position.distanceTo(p.pos) < 0.3 && holder.quaternion.angleTo(p.quat) < 0.02;
        if (!fresh) { this.pending.delete(id); return; }
        if (same) return;
        holder.position.copy(p.pos);
        holder.quaternion.copy(p.quat);
        const h = this.home.get(id);
        if (h) h.copy(p.pos);
    }

    /** An installed part was let go at its holder's position: slot, mat, or back. */
    private commitInternal(id: string) {
        const it = this.itemOf(id);
        const g = this.groups.get(id);
        if (!it || !g) return;
        const c = this.solidBox(g).getCenter(new this.T.Vector3());
        const slot = this.nearestSlot(it.part, it.cat, c);
        const ko = this.keepOut();
        const outside = !ko || c.x < ko.min.x || c.x > ko.max.x || c.z < ko.min.z || c.z > ko.max.z;
        const st = this.gizmoStarts.get(id);
        if (slot && slot !== it.slot) {
            this.ev.commands([`remove ${id}`, `install ${it.part} --slot ${slot}`]);
        } else if (outside) {
            this.ev.commands([`remove ${id} --to-mat --x ${round(Math.max(-70, Math.min(70, c.x)))} --z ${round(Math.max(-45, Math.min(46, c.z)))}`]);
        } else {
            if (st) this.setPose3(id, st.pos, st.quat);
            this.ev.hover(`${it.name} only fits a matching slot - bring it to a green slot, or out of the case to take it out.`);
        }
    }

    // ---- selection -------------------------------------------------------------

    private setSelection(ids: string[], primary: string | null = null) {
        this.selection = new Set(ids.filter(id => this.groups.has(id)));
        this.selected = primary && this.selection.has(primary) ? primary : [...this.selection].pop() || null;
        this.highlightAll();
        this.attachGizmo();
        this.ev.select(this.selected);
        this.ev.selection([...this.selection]);
    }

    selectAll() {
        this.setSelection([...this.groups.keys()].filter(id => !this.isFixed(id) && id !== '__inspect'));
    }

    private highlightAll() {
        for (const root of [this.device, this.matGroup]) {
            root.traverse((o: any) => {
                if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
                if (o.userData.hl) { o.material = o.userData.hl; delete o.userData.hl; }
            });
        }
        for (const id of this.selection) {
            const g = this.groups.get(id);
            if (!g) continue;
            const primary = id === this.selected;
            g.traverse((o: any) => {
                if (!o.isMesh || !o.material || Array.isArray(o.material) || o.userData.led || o.userData.screen || o.userData.airArrow) return;
                const m = o.material.clone();
                if (m.emissive) { m.emissive.setHex(primary ? 0x1d6fdf : 0x1d9f8f); m.emissiveIntensity = primary ? 0.4 : 0.3; }
                o.userData.hl = o.material;
                o.material = m;
            });
        }
    }

    // ---- the gizmo (move / rotate handles) ---------------------------------

    private attachGizmo() {
        const gz = this.gizmo;
        if (!gz) return;
        gz.detach();
        if (this.tool === 'select' || this.turntable) return;
        const ids = [...this.selection].filter(id => this.groups.has(id) && !this.isFixed(id));
        if (!ids.length) return;
        if (ids.length === 1) { gz.attach(this.groups.get(ids[0])); return; }
        const T = this.T;
        if (!this.gizmoPivot) {
            this.gizmoPivot = new T.Object3D();
            this.scene.add(this.gizmoPivot);
        }
        const box = new T.Box3();
        for (const id of ids) box.union(this.bbox(this.groups.get(id)!));
        const c = box.getCenter(new T.Vector3());
        this.gizmoPivot.position.copy(c);
        this.gizmoPivot.quaternion.identity();
        gz.attach(this.gizmoPivot);
    }

    private gizmoIds(): string[] {
        return [...this.selection].filter(id => this.groups.has(id) && !this.isFixed(id));
    }

    private beginGizmo() {
        this.gizmoStarts.clear();
        this.lastBottom.clear();
        for (const id of this.gizmoIds()) {
            const g = this.groups.get(id)!;
            this.gizmoStarts.set(id, { pos: g.position.clone(), quat: g.quaternion.clone() });
            this.lastBottom.set(id, this.solidBox(g).min.y);
        }
        const o = this.gizmo?.object as THREE_NS.Object3D | undefined;
        this.gizmoPivotStart = o ? { pos: o.position.clone(), quat: o.quaternion.clone() } : null;
        // One loose part: light the slots it could go into while it is carried.
        const ids = this.gizmoIds();
        if (ids.length === 1 && ids[0].startsWith('mat:') && this.tool === 'move') {
            const row = this.mat.find(m => 'mat:' + m.lid === ids[0]);
            const p = row ? this.part(row.part) : null;
            if (row && p) this.showTargets(p.cat, row.part);
        }
    }

    private gizmoMoved() {
        const o = this.gizmo?.object as THREE_NS.Object3D | undefined;
        if (!o) return;
        const ids = this.gizmoIds();
        if (o === this.gizmoPivot && this.gizmoPivotStart) {
            const p0 = this.gizmoPivotStart;
            const dq = o.quaternion.clone().multiply(p0.quat.clone().invert());
            const dp = o.position.clone().sub(p0.pos);
            for (const [id, st] of this.gizmoStarts) {
                const rel = st.pos.clone().sub(p0.pos).applyQuaternion(dq);
                const pos = p0.pos.clone().add(dp).add(rel);
                this.setPose3(id, pos, this.isFree(id) ? dq.clone().multiply(st.quat) : undefined);
            }
        } else {
            const id = ids[0];
            const h = id && this.isFree(id) ? this.home.get(id) : null;
            if (h) h.copy(o.position);
        }
        const free = ids.filter(id => this.isFree(id));
        if (free.length) this.restOnSurfaces(free);
        if (this.targets.length && ids.length === 1) {
            const g = this.groups.get(ids[0]);
            if (g) {
                const c = this.solidBox(g).getCenter(new this.T.Vector3());
                let best: THREE_NS.Mesh | null = null;
                let bestD = 9;
                for (const t of this.targets) { const d = t.position.distanceTo(c); if (d < bestD) { bestD = d; best = t; } }
                this.setHoverTarget(best);
            }
        }
    }

    /** The airflow direction of a fan / cooler holder, in its own frame. */
    private airflowLocal(g: THREE_NS.Object3D): THREE_NS.Vector3 | null {
        let arrow: THREE_NS.Object3D | null = null;
        g.traverse(o => { if (!arrow && o.userData.airArrow && o.children.length) arrow = o; });
        if (!arrow) return null;
        g.updateMatrixWorld(true);
        const qa = (arrow as THREE_NS.Object3D).getWorldQuaternion(new this.T.Quaternion());
        const qg = g.getWorldQuaternion(new this.T.Quaternion()).invert();
        return new this.T.Vector3(0, 1, 0).applyQuaternion(qg.multiply(qa));
    }

    /** The gizmo was let go: turn the new poses into engine commands. */
    private commitGizmo() {
        const o = this.gizmo?.object as THREE_NS.Object3D | undefined;
        this.clearTargets();
        this.hoverTarget = null;
        if (!o) return;
        const ids = this.gizmoIds();
        if (this.tool === 'rotate') {
            const lines: string[] = [];
            for (const id of ids) {
                const g = this.groups.get(id);
                const st = this.gizmoStarts.get(id);
                if (!g || !st) continue;
                if (this.isFree(id)) {
                    if (g.quaternion.angleTo(st.quat) > 0.01 || g.position.distanceTo(st.pos) > 0.01) {
                        this.restOnSurfaces([id]);
                        lines.push(this.poseCommand(id));
                        this.remember(id);
                    }
                    continue;
                }
                const it = this.itemOf(id);
                const turned = g.quaternion.clone();
                const a = this.airflowLocal(g);
                this.setPose3(id, st.pos, st.quat);
                if (!it || turned.angleTo(st.quat) < 0.05) continue;
                if (a && it.dir && OPPOSITE[it.dir]) {
                    const v0 = a.clone().applyQuaternion(st.quat);
                    const v1 = a.clone().applyQuaternion(turned);
                    const dot = v0.dot(v1);
                    if (dot > 0.7) continue;   // spun about its own axis: same airflow
                    if (dot > -0.7) { this.ev.hover('A fan has to face along the airflow path - flip it over (180 degrees) to reverse it.'); continue; }
                    lines.push(`orient ${id} ${OPPOSITE[it.dir]}`);
                } else {
                    this.ev.hover(`${it.name} only fits its slot one way - the notch / keying decides its orientation.`);
                }
            }
            if (lines.length) this.ev.commands(lines);
            this.attachGizmo();
            return;
        }
        const free = ids.filter(id => this.isFree(id));
        const fixed = ids.filter(id => !this.isFree(id));
        if (fixed.length === 1 && !free.length) { this.commitInternal(fixed[0]); return; }
        if (fixed.length) {
            for (const id of fixed) {
                const st = this.gizmoStarts.get(id);
                if (st) this.setPose3(id, st.pos, st.quat);
            }
            this.ev.hover('Installed parts move one at a time (into another slot, or out onto the mat).');
        }
        this.commitFree(free);
        this.attachGizmo();
    }

    // ---- actions on the selection ----------------------------------------------

    deleteSelection() {
        const lines: string[] = [];
        for (const id of this.selection) {
            if (this.isFixed(id) && !this.itemOf(id)) continue;
            if (id.startsWith('mat:')) lines.push(`mat remove ${id.slice(4)}`);
            else if (this.itemOf(id)) lines.push(`remove ${id}`);
        }
        if (lines.length) this.ev.commands(lines);
    }

    duplicateSelection() {
        const lines: string[] = [];
        for (const id of this.selection) {
            const g = this.groups.get(id);
            if (!g) continue;
            const part = id.startsWith('mat:') ? this.mat.find(m => 'mat:' + m.lid === id)?.part : this.itemOf(id)?.part;
            if (!part || this.isFixed(id)) continue;
            const x = Math.max(-70, Math.min(70, round(g.position.x + 6)));
            const z = Math.max(-45, Math.min(46, round(g.position.z + 6)));
            lines.push(`mat add ${part} --x ${x} --z ${z}`);
        }
        if (lines.length) this.ev.commands(lines);
    }

    /** R: turn the selection by one rotate step (fans / coolers flip 180). */
    rotateSelection() {
        const step = this.rotSnap > 0 ? this.rotSnap : 90;
        const lines: string[] = [];
        for (const id of this.selection) {
            const it = this.itemOf(id);
            if (this.isFree(id)) {
                const g = this.groups.get(id);
                if (!g) continue;
                g.rotation.y -= step * Math.PI / 180;
                lines.push(this.poseCommand(id));
                this.remember(id);
            } else if (it?.dir && OPPOSITE[it.dir]) lines.push(`orient ${id} ${OPPOSITE[it.dir]}`);
            else if (it) this.ev.hover(`${it.name} only fits its slot one way round.`);
        }
        if (lines.length) this.ev.commands(lines);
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
        this.gizmo?.detach();
        this.clearGroup(this.matGroup);
        for (const k of [...this.groups.keys()]) if (k.startsWith('mat:')) this.groups.delete(k);
        for (const row of this.mat) {
            const p = this.part(row.part);
            if (!p) continue;
            const model = buildPart(this.kit, p, { phone: this.models.phones[(p.spec.fits || [])[0]], laptop: this.models.laptops[p.spec.model] });
            model.traverse((o: any) => { if (o.userData.screen && o.material) o.material = new T.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.2 }); });
            const holder = new T.Group();
            holder.add(model);
            const D = Math.PI / 180;
            holder.rotation.set((row.rx || 0) * D, -(row.rot || 0) * D, (row.rz || 0) * D);
            this.matGroup.add(holder);
            holder.position.set(row.x, 0, row.z);
            this.snap(holder, { minY: (row.y || 0) + 0.02 });
            holder.userData.loose = row.lid;
            this.keepPending('mat:' + row.lid, holder);
            holder.userData.name = `${p.name} (loose on the mat)`;
            holder.userData.labels = model.userData.labels || [];
            model.traverse((o: any) => { o.userData.owner = 'mat:' + row.lid; });
            this.groups.set('mat:' + row.lid, holder);
        }
        this.applyAirflow();
        this.pruneSelection();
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
            const from = cb ? new T.Vector3(-cb.w / 2 - 0.6, pb.min.y + 2.5, (pb.min.z + pb.max.z) / 2)
                : new T.Vector3(pb.max.x - 2.5, pb.min.y + 4.4, pb.min.z - 0.1);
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
        this.setSelection(id ? [id] : [], id);
    }

    focus(id?: string | null) {
        const T = this.T;
        let box: THREE_NS.Box3;
        if (id === undefined && this.selection.size) {
            box = new T.Box3();
            for (const s of this.selection) { const g = this.groups.get(s); if (g) box.union(this.bbox(g)); }
        } else {
            const target = id ? this.groups.get(id) : this.device;
            if (!target) return;
            box = this.bbox(target);
        }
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
        const d: Held = { kind: 'room', partId, cat: p.cat, turn: 0, fits: null };
        this.dragging = d;
        this.askFits(d);
        const ghost = buildPart(this.kit, p, { phone: this.models.phones[this.view?.model || ''] });
        this.tint(ghost, null);
        ghost.visible = false;
        this.scene.add(ghost);
        d.ghost = ghost;
    }

    /** Light the slots at once, then colour them when the engine has answered. */
    private askFits(d: Held) {
        if (!this.view) return;
        this.showTargets(d.cat, d.partId, d.iid);
        this.ev.fits(d.lid || d.partId, d.iid).then((rows) => {
            if (this.dragging !== d || !rows) return;
            d.fits = new Map(rows.map(r => [r.slot, r]));
            for (const t of this.targets) {
                const row = d.fits.get(String(t.userData.slot));
                if (row) { t.userData.taken = !row.ok; t.userData.why = row.why; }
                this.paintTarget(t);
            }
            if (d.x !== undefined) this.dragOver(d.x, d.y!);
        }).catch(() => { /* the slots stay as first drawn; the engine still decides */ });
    }

    private paintTarget(t: THREE_NS.Mesh, over = t === this.hoverTarget) {
        const m = t.material as THREE_NS.MeshBasicMaterial;
        m.color.setHex(!t.userData.taken ? GOOD : t.userData.occupied ? TAKEN : BAD);
        m.opacity = over ? 0.45 : t.userData.taken ? 0.16 : 0.26;
        const edge = t.children[0] as THREE_NS.LineSegments | undefined;
        if (edge) (edge.material as THREE_NS.LineBasicMaterial).color.copy(m.color);
    }

    /** See-through while it is carried; green or red once it is over a slot. */
    private tint(o: THREE_NS.Object3D, ok: boolean | 'turned' | null) {
        o.traverse((m: any) => {
            if (!m.isMesh || !m.material || Array.isArray(m.material) || m.userData.airArrow) return;
            if (!m.userData.own) { m.material = m.material.clone(); m.userData.own = true; }
            m.material.transparent = true;
            m.material.opacity = ok === null ? 0.6 : 0.82;
            if (m.material.emissive) {
                m.material.emissive.setHex(ok === null ? 0x000000 : ok === 'turned' ? 0xa86a00 : ok ? 0x0f7a3c : 0xa01818);
                m.material.emissiveIntensity = ok === null ? 0 : 0.55;
            }
            m.castShadow = false;
        });
    }

    /** The direction a held fan / cooler / supply would have in this slot. */
    private heldDir(d: Held, slot: string): string {
        const right = d.fits?.get(slot)?.dir ?? this.rightDir(d, slot);
        return right && d.turn === 2 ? OPPOSITE[right] : right;
    }

    private rightDir(d: Held, slot: string): string {
        if (d.cat === 'case_fan') return slot.startsWith('fan_front') ? 'intake' : 'exhaust';
        if (d.cat === 'psu') return 'down';
        if (d.cat === 'cooler') return this.part(d.partId)?.spec.kind === 'air' ? 'rear' : '';
        return '';
    }

    /** R while carrying a part: a fan turns over, anything else a quarter turn. */
    turnHeld() {
        const d = this.dragging;
        if (!d) return;
        const flips = !!this.rightDir(d, this.hoverTarget ? String(this.hoverTarget.userData.slot) : '');
        d.turn = flips ? (d.turn === 2 ? 0 : 2) : (d.turn + 1) % 4;
        if (d.ghost) {
            if (flips) d.ghost.rotation.x = d.turn === 2 ? Math.PI : 0;
            else d.ghost.rotation.y = -d.turn * Math.PI / 2;
        }
        if (d.x !== undefined) this.dragOver(d.x, d.y!);
    }

    /** Show the held part sitting in `slot`; returns whether it would go in. */
    private preview(d: Held, target: THREE_NS.Mesh): boolean {
        const T = this.T;
        const slot = String(target.userData.slot);
        const dir = this.heldDir(d, slot);
        const sideways = !dir && d.turn !== 0;
        const good = !target.userData.taken && !sideways;
        const key = [slot, dir, d.turn, good].join(':');
        if (d.previewKey === key) return good;
        this.dropPreview(d);
        const p = this.part(d.partId)!;
        const model = d.cat === 'case_fan'
            ? this.orientedFan(p, { slot, dir } as ItemRow)
            : buildPart(this.kit, p, { phone: this.models.phones[this.view?.model || ''], laptop: this.models.laptops[this.view?.model || ''] });
        // An AIO's radiator goes to the front wall, not onto the CPU.
        model.traverse(o => { if (o.userData.radiator) o.visible = false; });
        this.mountPose(model, d.cat, slot, dir);
        const holder = new T.Group();
        holder.add(model);
        const a = this.view ? this.anchors(this.view)[slot] : null;
        const onBoard = /^(cpu|cooler|ram|pcie|pci|agp|m2_|board|wifi|msata|cooling|battery|keyboard|display|chassis|sata_bay|logic_board|camera|front_camera|speaker|port|keypad|adhesive|frame)/.test(slot);
        if (onBoard && a) {
            holder.position.set(a.pos[0], a.pos[1], a.pos[2]);
            if (a.rotY) holder.rotation.y = a.rotY;
            if (d.cat === 'storage' && slot.startsWith('m2_')) holder.position.x += ((p.spec.m2 || 2280) % 100) / 20 - 4.1;
        } else {
            const c = this.solidBox(holder).getCenter(new T.Vector3());
            holder.position.copy(target.position).sub(c);
        }
        if (sideways) holder.rotation.y -= d.turn * Math.PI / 2;
        // Not lined up, so it stays on top of the slot instead of in it.
        if (!good) holder.position.y += sideways ? 1.6 : 2.2;
        // Amber: it screws in, but the air goes the wrong way.
        this.tint(holder, good && dir && d.turn === 2 ? 'turned' : good);
        this.scene.add(holder);
        d.preview = holder;
        d.previewKey = key;
        this.applyAirflow();
        return good;
    }

    private dropPreview(d: Held) {
        if (d.preview) { this.scene.remove(d.preview); d.preview.traverse((o: any) => o.geometry?.dispose()); }
        d.preview = undefined;
        d.previewKey = undefined;
    }

    /** What the hint line says over a slot. */
    private slotHint(d: Held, target: THREE_NS.Mesh): string {
        const slot = String(target.userData.slot);
        if (target.userData.taken) return `\u2717 ${target.userData.label}: ${target.userData.why || 'this part does not fit here.'}`;
        const dir = this.heldDir(d, slot);
        if (dir) {
            const right = d.turn !== 2;
            return `${right ? '\u2713' : '\u26a0'} ${target.userData.label}: ${DIR_TEXT[dir]}${right ? '' : ' - the wrong way round here'}. Press R to turn it over.`;
        }
        if (d.turn) return `\u2717 ${target.userData.label}: turned ${d.turn * 90}\u00b0, it does not line up. Press R until it does.`;
        return `\u2713 ${target.userData.label}: it fits, and it is the right way round. Let go to install.`;
    }

    dragOver(clientX: number, clientY: number): string {
        const d = this.dragging;
        if (!d) return '';
        d.x = clientX; d.y = clientY;
        const hit = this.pick(clientX, clientY, true);
        this.setHoverTarget(hit.target);
        if (hit.target) {
            this.preview(d, hit.target);
            this.ev.hover(this.slotHint(d, hit.target));
        } else this.dropPreview(d);
        const g = d.ghost;
        if (g) {
            g.visible = !hit.target && !!hit.point;
            if (hit.point) g.position.copy(hit.point).add(new this.T.Vector3(0, d.turn === 2 && d.cat === 'case_fan' ? 3 : 1.5, 0));
            if (!hit.target) this.ev.hover('Green slots take this part, red ones do not. Drop on the mat to leave it loose. R turns it.');
        }
        return hit.target ? String(hit.target.userData.slot) : '';
    }

    /** The `hw install` line for the held part in a slot, the way it is turned. */
    private installLine(d: Held, slot: string, what: string): string {
        const dir = this.heldDir(d, slot);
        return `install ${what} --slot ${slot}${dir ? ` --dir ${dir}` : d.turn ? ` --turn ${d.turn * 90}` : ''}`;
    }

    /** End a parts-room drag; the release point decides slot vs mat. */
    endDrag(commit: boolean, clientX?: number, clientY?: number) {
        const d = this.dragging;
        const target = this.hoverTarget;
        let point: THREE_NS.Vector3 | null = null;
        if (clientX !== undefined && clientY !== undefined && this.T) point = this.pick(clientX, clientY, true).point;
        if (d?.ghost) this.scene.remove(d.ghost);
        const hint = d && target ? this.slotHint(d, target) : '';
        if (d) this.dropPreview(d);
        this.clearTargets();
        this.dragging = null;
        this.hoverTarget = null;
        if (!d || !commit) return;
        if (target) {
            if (target.userData.taken) { this.ev.hover(hint); return; }
            this.ev.commands([this.installLine(d, String(target.userData.slot), d.partId)]);
        } else if (point) {
            const ko = this.keepOut();
            if (ko && point.x > ko.min.x && point.x < ko.max.x && point.z > ko.min.z && point.z < ko.max.z) {
                point.z = ko.max.z + 6;
                this.ev.hover('Loose parts lie on the mat, not inside the case - drop on a green slot to install. Put it in front of the case.');
            }
            this.ev.dropMat(d.partId, round(Math.max(-70, Math.min(70, point.x))), round(Math.max(-45, Math.min(46, point.z))));
        }
    }

    private showTargets(cat: string, partId: string, moving = '') {
        const T = this.T;
        const view = this.view;
        if (!view) return;
        this.clearTargets();
        const anchors = this.anchors(view);
        const p = this.part(partId);
        for (const slot of view.slots) {
            if (!slot.accepts.includes(cat)) continue;
            // Slots of a different kind altogether are not worth a red box.
            if (p && cat === 'storage' && slot.id.startsWith('m2_') !== (p.spec.form === 'm2')) continue;
            if (p && cat === 'gpu' && (slot.id.startsWith('agp') !== (p.spec.iface === 'agp'))) continue;
            let a = anchors[slot.id];
            if (!a) continue;
            if (slot.id === 'psu' || slot.id.startsWith('drive') || slot.id === 'monitor') a = this.targetFor(slot.id, a);
            const geo = new T.BoxGeometry(a.size[0], a.size[1], a.size[2]);
            const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: GOOD, transparent: true, opacity: 0.22, depthWrite: false }));
            const edge = new T.LineSegments(new T.EdgesGeometry(geo), new T.LineBasicMaterial({ color: GOOD, transparent: true, opacity: 0.95, depthTest: false }));
            edge.renderOrder = 11;
            m.add(edge);
            m.position.set(a.pos[0], a.pos[1] + a.size[1] / 2, a.pos[2]);
            if (a.rotY) m.rotation.y = a.rotY;
            m.userData.slot = slot.id;
            m.userData.label = slot.label;
            m.userData.occupied = !!slot.iid && slot.iid !== moving;
            m.userData.taken = m.userData.occupied;
            m.userData.why = m.userData.occupied ? 'something is already installed here. Take it out first.' : '';
            m.renderOrder = 10;
            this.paintTarget(m);
            this.scene.add(m);
            this.targets.push(m);
        }
    }

    private targetFor(slot: string, a: Anchor): Anchor {
        const cb = this.caseBox;
        if (slot === 'psu' && cb) return { pos: [-cb.w / 2 + 6.9, 0.3, cb.d / 2 - 4.4], size: [14.2, 15, 8.6] };
        if (slot.startsWith('drive') && cb) {
            const i = Number(slot.replace('drive', '')) - 1;
            return { pos: [cb.w / 2 - 8.6 - (this.groups.has('__rad') ? 4.4 : 0), 0.3 + i * 3.2, cb.d / 2 - 8.6], size: [10.2, 2.8, 14.7] };
        }
        if (slot === 'monitor') return { pos: [(cb ? cb.w / 2 : 18) + 22, 0, -6], size: [30, 25, 18] };
        return a;
    }

    private clearTargets() {
        for (const m of this.targets) {
            this.scene.remove(m);
            m.geometry.dispose();
            (m.material as THREE_NS.Material).dispose();
            for (const c of m.children as THREE_NS.LineSegments[]) { c.geometry.dispose(); (c.material as THREE_NS.Material).dispose(); }
        }
        this.targets = [];
    }

    private setHoverTarget(m: THREE_NS.Mesh | null) {
        if (this.hoverTarget === m) return;
        const old = this.hoverTarget;
        this.hoverTarget = m;
        if (old) this.paintTarget(old);
        if (m) this.paintTarget(m);
        if (!this.dragging) this.ev.hover(m ? `${m.userData.taken ? 'Does not fit' : 'Drop into'} ${m.userData.label}` : '');
    }

    private pick(clientX: number, clientY: number, targetsOnly = false) {
        const T = this.T;
        const rect = this.renderer.domElement.getBoundingClientRect();
        const ndc = new T.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
        this.ray.setFromCamera(ndc, this.camera);
        let target: THREE_NS.Mesh | null = null;
        if (this.targets.length) {
            const hits = this.ray.intersectObjects(this.targets, false);
            target = (hits.find(h => !h.object.userData.taken) || hits[0])?.object as THREE_NS.Mesh || null;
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
        el.addEventListener('contextmenu', (e) => e.preventDefault());
        el.addEventListener('pointerdown', (e) => {
            this.downAt = { x: e.clientX, y: e.clientY };
            if (e.button !== 0 || e.altKey) return;
            if (this.gizmo && (this.gizmo.dragging || this.gizmo.axis)) { this.downAt = null; return; }
            if (this.turntable) return;
            el.focus({ preventScroll: true });
            const { owner, point } = this.pick(e.clientX, e.clientY);
            if (!owner || owner === '__testmonitor') {
                // Empty space: start a selection box.
                const rect = this.host.getBoundingClientRect();
                const box = document.createElement('div');
                box.className = 'hb-marquee';
                Object.assign(box.style, { position: 'absolute', left: `${e.clientX - rect.left}px`, top: `${e.clientY - rect.top}px`, width: '0px', height: '0px',
                    border: '1px solid #35c2ff', background: 'rgba(53,194,255,0.12)', pointerEvents: 'none', zIndex: '5' });
                this.host.appendChild(box);
                this.marquee = { x: e.clientX, y: e.clientY, el: box, add: e.shiftKey || e.ctrlKey || e.metaKey };
                el.setPointerCapture(e.pointerId);
                return;
            }
            if (e.shiftKey || e.ctrlKey || e.metaKey) {
                const ids = new Set(this.selection);
                if (ids.has(owner)) ids.delete(owner); else ids.add(owner);
                this.setSelection([...ids], owner);
                this.downAt = null;
                return;
            }
            if (!this.selection.has(owner)) this.setSelection([owner], owner);
            else { this.selected = owner; this.ev.select(owner); this.highlightAll(); }
            if (this.isFixed(owner)) return;
            // Free objects (all of the selection that is free) follow the pointer on the desk.
            if (this.isFree(owner) && point) {
                const ids = [...this.selection].filter(id => this.isFree(id));
                const starts = new Map<string, { x: number; z: number; ry: number }>();
                for (const id of ids) starts.set(id, this.holderPose(id));
                this.freeDrag = { ids, start: point.clone(), starts, moved: false };
                this.controls.enabled = false;
                el.setPointerCapture(e.pointerId);
                return;
            }
            // An installed part: drag it to another slot, or out onto the mat.
            const item = this.itemOf(owner);
            if (item) {
                this.controls.enabled = false;
                const right = this.rightDir({ cat: item.cat, partId: item.part } as Held, item.slot);
                this.dragging = { kind: 'part', partId: item.part, iid: item.iid, cat: item.cat, turn: right && item.dir && item.dir !== right ? 2 : 0, fits: null };
                el.setPointerCapture(e.pointerId);
            }
        });
        el.addEventListener('pointermove', (e) => {
            if (this.marquee) {
                const rect = this.host.getBoundingClientRect();
                const m = this.marquee;
                Object.assign(m.el.style, { left: `${Math.min(m.x, e.clientX) - rect.left}px`, top: `${Math.min(m.y, e.clientY) - rect.top}px`,
                    width: `${Math.abs(e.clientX - m.x)}px`, height: `${Math.abs(e.clientY - m.y)}px` });
                return;
            }
            const f = this.freeDrag;
            if (f) {
                const hit = this.pick(e.clientX, e.clientY, true);
                if (!hit.point) return;
                let dx = hit.point.x - f.start.x, dz = hit.point.z - f.start.z;
                if (this.moveSnap > 0) { dx = Math.round(dx / this.moveSnap) * this.moveSnap; dz = Math.round(dz / this.moveSnap) * this.moveSnap; }
                if (Math.abs(dx) + Math.abs(dz) > 0.2) f.moved = true;
                for (const [id, st] of f.starts) this.setPose(id, st.x + dx, st.z + dz);
                if (f.moved && f.ids.length === 1 && f.ids[0].startsWith('mat:')) {
                    const row = this.mat.find(m => 'mat:' + m.lid === f.ids[0]);
                    const p = row ? this.part(row.part) : null;
                    if (row && p) {
                        if (!this.dragging) {
                            this.dragging = { kind: 'loose', partId: row.part, lid: row.lid, cat: p.cat, turn: 0, fits: null };
                            this.askFits(this.dragging);
                        }
                        const over = this.dragOver(e.clientX, e.clientY);
                        const g = this.groups.get(f.ids[0]);
                        if (g) g.visible = !over;
                        if (over) return;
                    }
                }
                this.ev.hover(f.ids.length > 1 ? `Moving ${f.ids.length} objects` : 'Release to put it here' + (this.targets.length ? ' - or on a green slot to install. R turns it.' : ''));
                return;
            }
            const d = this.dragging;
            if (d && d.kind === 'part') {
                if (!d.moved) {
                    if (!this.downAt || Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) <= 6) return;
                    d.moved = true;
                    this.askFits(d);
                }
                this.dragOver(e.clientX, e.clientY);
                const over = this.hoverTarget;
                const g = this.groups.get(d.iid!);
                const hit = this.pick(e.clientX, e.clientY, true);
                if (g && hit.point) {
                    g.visible = !over;
                    if (!over) {
                        g.position.set(hit.point.x, 3, hit.point.z);
                        this.ev.hover('Release outside the case to take it out onto the mat. R turns it.');
                    }
                }
                return;
            }
            if (performance.now() - this.labelTick < 60) return;
            this.labelTick = performance.now();
            const { owner } = this.pick(e.clientX, e.clientY);
            const g = owner ? this.groups.get(owner) : null;
            const tip = !g ? '' : this.isFree(owner) ? ' - drag to move (Shift+click adds to the selection)' : this.isFixed(owner) ? '' : ' - drag into another slot, or out onto the mat';
            this.ev.hover(g ? String(g.userData.name || '') + tip : '');
            el.style.cursor = !owner ? 'crosshair' : this.isFixed(owner) ? 'pointer' : 'grab';
        });
        el.addEventListener('pointerup', (e) => {
            if (this.marquee) {
                const m = this.marquee;
                this.marquee = null;
                m.el.remove();
                const x0 = Math.min(m.x, e.clientX), x1 = Math.max(m.x, e.clientX);
                const y0 = Math.min(m.y, e.clientY), y1 = Math.max(m.y, e.clientY);
                if (x1 - x0 < 4 && y1 - y0 < 4) { if (!m.add) this.setSelection([]); return; }
                const rect = this.renderer.domElement.getBoundingClientRect();
                const hits: string[] = [];
                for (const [id, g] of this.groups) {
                    if (this.isFixed(id) || id === '__inspect') continue;
                    const c = this.bbox(g).getCenter(new this.T.Vector3()).project(this.camera);
                    if (c.z > 1) continue;
                    const sx = rect.left + (c.x * 0.5 + 0.5) * rect.width, sy = rect.top + (-c.y * 0.5 + 0.5) * rect.height;
                    if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) hits.push(id);
                }
                this.setSelection(m.add ? [...this.selection, ...hits] : hits);
                if (hits.length) this.ev.hover(`${this.selection.size} selected - drag one to move them together, Delete removes, Ctrl+D duplicates`);
                return;
            }
            const f = this.freeDrag;
            if (f) {
                this.freeDrag = null;
                this.controls.enabled = true;
                const held = this.dragging;
                const target = this.hoverTarget;
                const hint = held && target ? this.slotHint(held, target) : '';
                if (held) this.dropPreview(held);
                this.dragging = null;
                this.clearTargets();
                this.hoverTarget = null;
                for (const id of f.ids) { const g = this.groups.get(id); if (g) g.visible = true; }
                if (!f.moved) { this.clickFocus(f.ids.length === 1 ? f.ids[0] : this.selected); return; }
                if (target && held) {
                    if (!target.userData.taken) { this.ev.commands([this.installLine(held, String(target.userData.slot), held.lid!)]); return; }
                    for (const [id, st] of f.starts) this.setPose(id, st.x, st.z);
                    this.ev.hover(hint);
                    return;
                }
                this.commitFree(f.ids);
                return;
            }
            const d = this.dragging;
            if (d && d.kind === 'part') {
                this.controls.enabled = true;
                const target = this.hoverTarget;
                const slot = target ? String(target.userData.slot) : null;
                const hint = target ? this.slotHint(d, target) : '';
                const hit = this.pick(e.clientX, e.clientY, true);
                this.dropPreview(d);
                this.clearTargets();
                this.dragging = null;
                this.hoverTarget = null;
                const moved = !!d.moved && !!this.downAt && Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) > 6;
                const g = this.groups.get(d.iid!);
                const home = this.home.get(d.iid!);
                if (g) g.visible = true;
                if (!moved) { if (g && home) g.position.copy(home); this.clickFocus(d.iid!); return; }
                const item = this.itemOf(d.iid!);
                const ko = this.keepOut();
                const p = hit.point;
                const outside = !!p && (!ko || p.x < ko.min.x || p.x > ko.max.x || p.z < ko.min.z || p.z > ko.max.z);
                const dir = slot ? this.heldDir(d, slot) : '';
                if (target?.userData.taken || (slot && !dir && d.turn)) {
                    if (g && home) g.position.copy(home);
                    this.ev.hover(hint);
                } else if (slot && item && slot !== item.slot) this.ev.commands([`remove ${d.iid}`, this.installLine(d, slot, item.part)]);
                else if (slot && item && dir && dir !== item.dir) {
                    if (g && home) g.position.copy(home);
                    this.ev.commands([`orient ${d.iid} ${dir}`]);
                } else if (slot) {
                    if (g && home) g.position.copy(home);
                }
                else if (outside && p) this.ev.commands([`remove ${d.iid} --to-mat --x ${round(Math.max(-70, Math.min(70, p.x)))} --z ${round(Math.max(-45, Math.min(46, p.z)))}`]);
                else {
                    if (g && home) g.position.copy(home);
                    if (item) this.ev.hover(`${item.name} goes into a green slot - or drop it outside the case to take it out.`);
                }
                return;
            }
            const down = this.downAt;
            if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5 || e.button !== 0) return;
            const { owner } = this.pick(e.clientX, e.clientY);
            if (owner && this.isFixed(owner)) this.clickFocus(owner);
        });
    }

    private clickFocus(id: string | null) {
        const now = performance.now();
        if (id && now - this.lastClick < 320) this.focus(id);
        this.lastClick = now;
    }

    private onKey(e: KeyboardEvent) {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || (document.activeElement as HTMLElement)?.isContentEditable) return;
        if (!this.host.isConnected || !this.host.offsetParent) return;
        const k = e.key.toLowerCase();
        const mod = e.ctrlKey || e.metaKey;
        if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) this.ev.redo(); else this.ev.undo(); return; }
        if (mod && k === 'y') { e.preventDefault(); this.ev.redo(); return; }
        if (mod && k === 'd') { e.preventDefault(); this.duplicateSelection(); return; }
        if (mod && k === 'a') { e.preventDefault(); this.selectAll(); return; }
        if (mod && ['1', '2', '4'].includes(k)) {
            e.preventDefault();
            const t: BenchTool = k === '1' ? 'select' : k === '2' ? 'move' : 'rotate';
            this.setTool(t); this.ev.tool(t); return;
        }
        if (mod || e.altKey) return;
        if (this.dragging && (k === 'r' || k === 'escape')) {
            e.preventDefault();
            if (k === 'r') this.turnHeld();
            return;
        }
        if (k === 'delete' || k === 'backspace') { if (this.selection.size) { e.preventDefault(); this.deleteSelection(); } return; }
        if (k === 'escape') { this.setSelection([]); return; }
        if (k === 'f') { this.focus(); return; }
        if (k === 'q' || k === 'w' || k === 'e') {
            const t: BenchTool = k === 'q' ? 'select' : k === 'w' ? 'move' : 'rotate';
            this.setTool(t); this.ev.tool(t); return;
        }
        if (k === 'r' && this.selection.size) this.rotateSelection();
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
            if (!home || this.dragging?.iid === iid || (this.gizmo?.dragging && this.gizmo.object === g)) continue;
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
        // Air moves through a fan: the arrows drift along their own direction.
        if (this.airflow) {
            const t = (performance.now() % 1600) / 1600;
            const drift = this.fanSpeed ? t * 1.6 : 0;
            for (const root of [this.device, this.matGroup]) root.traverse((o: any) => {
                if (!o.userData?.airArrow || !o.children.length) return;
                for (let i = 0; i < o.children.length; i++) {
                    const c = o.children[i];
                    c.userData.y0 ??= c.position.y;
                    c.position.y = c.userData.y0 + drift;
                }
            });
        }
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
