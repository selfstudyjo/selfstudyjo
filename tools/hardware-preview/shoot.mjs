// Photographs the 3D bench and drives real drags. node shoot.mjs [outDir] [only,names]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const out = process.argv[2] || join(tmpdir(), 'hw-shots'); mkdirSync(out, { recursive: true });
const only = process.argv[3] ? process.argv[3].split(',') : null;
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync);
const port = 9400 + Math.floor(Math.random() * 500), prof = join(tmpdir(), 'hw-prof-' + port);
const ch = spawn(exe, ['--headless=new', '--mute-audio', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-first-run', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let url; for (let i = 0; i < 60 && !url; i++) { try { url = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch { } if (!url) await sleep(200); }
const ws = new WebSocket(url); await new Promise((r) => { ws.onopen = r; });
let id = 0; const wait = new Map(), errors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 300)); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) errors.push(e.slice(0, 60) + ' -> ' + r.result.exceptionDetails.exception?.description?.slice(0, 200)); return r.result?.result?.value; };
const shot = async (n) => { await sleep(350); const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); writeFileSync(join(out, n + '.jpg'), Buffer.from(r.result.data, 'base64')); };
let bad = 0; const check = (name, ok, got) => { if (!ok) bad++; console.log(ok ? '  ok  ' : ' FAIL ', name, ok ? '' : JSON.stringify(got)); };
await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 820, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://127.0.0.1:3344/' });
for (let i = 0; i < 100 && !(await ev('!!window.ready')); i++) await sleep(250);
const views = {
    air: ['air', [30, 58, 46], [0, 6, 0]], air_rear: ['air', [-62, 34, 26], [-10, 9, 2]], air_front: ['air', [66, 34, 26], [10, 9, 0]], air_top: ['air', [10, 40, -62], [0, 9, 0]], air_bottom: ['air', [-14, 22, 66], [-4, 8, 6]],
    wrong: ['wrong', [30, 58, 46], [0, 6, 0]], studio: ['studio', [24, 58, 50], [0, 6, 0]], closed: ['closed', [40, 44, 52], [0, 8, 0]], old: ['old', [58, 40, 30], [4, 8, 0]], itx: ['itx', [44, 40, 34], [0, 7, 0]],
    laptop: ['laptop', [-6, 30, 16], [-3, 0, -3]], laptop_rear: ['laptop', [-18, 14, -26], [-10, 0, -8]], phone: ['phone', [2, 18, 12], [3, 0, 0]],
};
for (const [n, [b, p, t]] of Object.entries(views)) { if (only && !only.includes(n)) continue; await ev(`show('${b}'); look(${JSON.stringify(p)}, ${JSON.stringify(t)})`); await shot(n); }
if (!only || only.includes('drag')) {
    await ev(`show('air'); look([-6, 62, 34], [-2, 6, -2])`); await sleep(300);
    const key = () => ev(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' }))`);
    await ev(`bench.beginRoomDrag('fan-120-noctua')`); await sleep(250);
    let p = await ev(`at('fan_top2')`);
    await ev(`bench.dragOver(${p})`); await shot('drag_ok');
    check('a free opening is offered, the right way round', /✓.*OUT/.test(await ev('hint')), await ev('hint'));
    await key(); await shot('drag_flipped');
    check('R turns the fan over and says it is wrong', /⚠.*IN/.test(await ev('hint')), await ev('hint'));
    await ev(`bench.endDrag(true, ${p})`);
    check('dropped turned over, it is installed that way', (await ev('sent.at(-1)')) === 'install fan-120-noctua --slot fan_top2 --dir intake', await ev('sent'));
    await ev(`bench.beginRoomDrag('fan-120-noctua')`); await sleep(250);
    p = await ev(`at('fan_rear1')`); const n0 = await ev('sent.length');
    await ev(`bench.dragOver(${p})`); await shot('drag_taken');
    check('an occupied opening is refused with the reason', /✗.*already there/.test(await ev('hint')), await ev('hint'));
    await ev(`bench.endDrag(true, ${p})`); check('and nothing is sent', (await ev('sent.length')) === n0, await ev('sent'));
    await ev(`bench.beginRoomDrag('ram-ddr4-3200-16')`); await sleep(250); p = await ev(`at('ram3')`);
    await ev(`bench.dragOver(${p})`); await shot('drag_ddr4');
    check('DDR4 over a DDR5 slot is red with the notch reason', /✗.*DDR/.test(await ev('hint')), await ev('hint')); await ev('bench.endDrag(false)');
    await ev(`bench.beginRoomDrag('ram-ddr5-6000-16')`); await sleep(250); p = await ev(`at('ram3')`); await ev(`bench.dragOver(${p})`);
    check('the right module fits', /✓.*fits/.test(await ev('hint')), await ev('hint')); await key(); await key(); await shot('drag_ram_turned');
    check('turned round it does not line up', /180/.test(await ev('hint')), await ev('hint')); await ev(`bench.endDrag(false)`);
    // Fans meet their openings: every case fan sits against a wall.
    const gap = await ev(`(() => { const b = bench, c = b.caseBox; return b.view.items.filter(i => i.cat === 'case_fan').map(i => { const x = b.bbox(b.groups.get(i.iid)); return [i.slot, +Math.min(c.w/2 - x.max.x, x.min.x + c.w/2, x.min.z + c.d/2).toFixed(2)]; }); })()`);
    check('every fan touches its wall', gap.length === 3 && gap.every(([, g]) => g > -0.15 && g < 0.3), gap);
    // No installed part runs through another (boxes shrunk by 3 mm).
    const hits = await ev(`(() => { const b = bench, out = [], it = b.view.items.filter(i => ['case_fan','psu','gpu','cooler','storage','motherboard'].includes(i.cat)); const box = i => b.bbox(b.groups.get(i.iid)).expandByScalar(-0.3);
      for (let i = 0; i < it.length; i++) for (let j = i + 1; j < it.length; j++) { if (it[i].cat === 'motherboard' || it[j].cat === 'motherboard') continue; if (box(it[i]).intersectsBox(box(it[j]))) out.push(it[i].iid + '/' + it[j].iid); } return out; })()`);
    check('no two parts run through each other', hits.length === 0, hits);
}
check('no page errors', errors.length === 0, errors);
await send('Browser.close').catch(() => {}); ch.kill(); await sleep(400); try { rmSync(prof, { recursive: true, force: true }); } catch { }
console.log(out); process.exit(bad ? 1 : 0);
