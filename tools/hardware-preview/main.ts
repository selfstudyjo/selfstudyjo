/**
 * The real 3D bench with real engine output and nothing else: no lab page, no
 * server. benches.json comes from app 11's `_dump_bench.py`.
 *   npx vite --config tools/hardware-preview/vite.config.ts
 *   node tools/hardware-preview/shoot.mjs          (screenshots + drag checks)
 */
import { HardwareScene } from '../../src/components/labs/portals/hardware/bench3d';
import data from './benches.json';

const w = window as any;
const sent: string[] = [];
const hint = document.getElementById('t')!;
const s = new HardwareScene(document.getElementById('h')!, {
    select() {}, hover(t) { hint.textContent = t; w.hint = t; }, dropMat(p, x, z) { sent.push(`mat ${p} ${x} ${z}`); }, move() {}, moveLoose() {}, rotateLoose() {}, orient() {},
    fits: async (p) => (data as any).fits[p] || null,
    commands(l) { sent.push(...l); }, selection() {}, undo() {}, redo() {}, tool() {}, labels() {},
});
await s.init();
const c = (data as any).catalog;
s.setCatalog(c.parts, c.laptops, c.phones);
w.bench = s;
w.sent = sent;
w.show = (name: string) => { const v = (data as any).benches[name]; s.setDevice(null, []); s.setDevice(v.devices.find((d: any) => d.name === v.active), []); };
w.look = (p: number[], t: number[]) => { const x = s as any; x.flyTo = null; x.camera.position.set(...p); x.controls.target.set(...t); x.controls.update(); };
/** Screen position of a slot's target box. */
w.at = (slot: string) => {
    const x = s as any; const m = x.targets.find((o: any) => o.userData.slot === slot); if (!m) return null;
    const v = m.position.clone().project(x.camera); const r = x.renderer.domElement.getBoundingClientRect();
    return [r.left + (v.x * 0.5 + 0.5) * r.width, r.top + (-v.y * 0.5 + 0.5) * r.height];
};
w.show(new URLSearchParams(location.search).get('bench') || 'air');
w.ready = true;
