// node tools/roblox-preview/drive.mjs - clicks through the Studio and the guides
// in a real browser and ASSERTS on what happened (not just a picture).
import { spawn } from 'node:child_process';
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const CHROMES = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'];
const BASE = process.env.PREVIEW_URL || 'http://127.0.0.1:3341/index.html';
const out = resolve('tools/roblox-preview/shots');
mkdirSync(out, { recursive: true });
const port = 9342;
const chrome = spawn(CHROMES.find((p) => existsSync(p)), ['--headless=new', '--no-first-run', `--remote-debugging-port=${port}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--user-data-dir=' + join(out, '.profile2'), 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map();
const send = (method, params = {}) => { const id = ++seq; ws.send(JSON.stringify({ id, method, params })); return new Promise((r) => pending.set(id, r)); };
const js = async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
let page; for (let i = 0; i < 60 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch {} if (!page) await sleep(300); }
ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r));
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } });
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
let fails = 0;
const check = (ok, label) => { console.log((ok ? 'ok    ' : 'FAIL  ') + label); if (!ok) fails++; };
const click = (sel, text) => js(`(() => { const els = [...document.querySelectorAll(${JSON.stringify(sel)})]; const el = ${text ? `els.find(e => e.textContent.includes(${JSON.stringify(text)}))` : 'els[0]'}; if (!el) return false; el.click(); return true; })()`);
const shot = async (n) => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(out, n + '.png'), Buffer.from(s.result.data, 'base64')); };

// Studio
await send('Page.navigate', { url: BASE + '?tab=studio' });
await sleep(5000);
await js(`localStorage.removeItem('sfs-roblox-studio-v1')`);
check(await click('.rs-rb', 'Toolbox'), 'toolbox opens');
await sleep(1500);
const items = await js(`document.querySelectorAll('.rs-boxitem').length`);
check(items >= 13, `toolbox lists ${items} blueprints`);
check(await click('.rs-boxitem', 'Vehicle'), 'insert a car from the toolbox');
await sleep(3500);
const explorer = await js(`[...document.querySelectorAll('.rs-tree .rs-node')].map(n => n.textContent.trim()).filter(t => t.includes('Vehicle') || t.includes('📦'))`);
check(explorer.length > 0, 'car appears in the Explorer: ' + JSON.stringify(explorer));
check(await js(`!!document.querySelector('.rs-props .rs-p')`), 'Properties shows the selected model');
check(await click('.rs-rb', 'Part'), 'insert a part');
await sleep(400);
check(await js(`[...document.querySelectorAll('.rs-node.sel')].some(n => n.textContent.includes('Part'))`), 'new part is selected');
await js(`(() => { const i = document.querySelector('.rs-v3 input[aria-label="position y"]'); i.value = '20'; i.dispatchEvent(new Event('change')); })()`);
await js(`(() => { const c = [...document.querySelectorAll('.rs-p')].find(p => p.textContent.includes('Anchored')).querySelector('input'); c.click(); })()`);
await sleep(200);
check(await click('.rs-tabs button', 'TEST'), 'TEST tab');
check(await click('.rs-rb', 'Play'), 'Play');
await sleep(1800);
const fell = await js(`[...document.querySelectorAll('.rs-l')].map(l => l.textContent).join('|')`);
check(/Play: 1 unanchored/.test(fell), 'physics preview ran (' + fell.slice(-120) + ')');
await shot('drive-studio-play');
check(await click('.rs-rb', 'Stop'), 'Stop');
await sleep(300);
const y = await js(`document.querySelector('.rs-v3 input[aria-label="position y"]')?.value`);
check(y === '20', 'Stop restored the scene (y=' + y + ')');
check(await click('.rs-rb', 'Check quality'), 'quality check');
await sleep(1500);
check(/Quality \d+\/100/.test(await js(`document.querySelector('.rs-lines').textContent`)), 'quality reported in Output');
await js(`window.__dl = []; const o = URL.createObjectURL; URL.createObjectURL = (b) => { window.__dl.push(b.size); return o(b); }`);
check(await click('.rs-filebtn'), 'File menu');
check(await click('.rs-dd button', 'Export .rbxmx'), 'Export .rbxmx');
await sleep(1500);
check((await js(`window.__dl.length`)) === 1 && (await js(`window.__dl[0]`)) > 2000, 'an .rbxmx file was produced (' + (await js(`window.__dl[0]`)) + ' bytes)');
await shot('drive-studio');

// Create Item -> Open in Studio
await send('Page.navigate', { url: BASE + '?tab=create' });
await sleep(6000);
await js(`(() => { const t = document.querySelector('textarea.rk-input'); t.value = 'legendary golden blaster'; t.dispatchEvent(new Event('input')); })()`);
check(await click('.rk-btn--primary', 'Generate'), 'generate from a prompt');
await sleep(4000);
check(/Ranged|Blaster|Golden/i.test(await js(`document.querySelector('.rk-title').textContent`)), 'prompt picked the blaster: ' + (await js(`document.querySelector('.rk-title').textContent`)));
check((await js(`document.querySelector('.rk-rar-tag')?.textContent`))?.includes('Legendary'), 'rarity read from the words');
await shot('drive-create');
check(await click('.rk-btn--accent', 'Publish'), 'Publish & sell guide');
await sleep(4500);
check((await js(`document.querySelector('.rk-guides .rk-title')?.textContent`))?.includes('Game Pass'), 'tool opens the Game Pass guide');
check(await click('.rk-btn--primary', 'Write my listing'), 'write the listing');
await sleep(3000);
check(!!(await js(`document.querySelector('.rk-advice')`)), 'listing advice shown');
// a guide with a dialog: Sell on the Creator Store, step 2 (typing into Asset Configuration)
check(await click('.rk-guidelist button', 'Creator Store'), 'open the Creator Store guide');
await sleep(500);
await click('.rk-steps__go', '2');
await sleep(4500);
check(!!(await js(`document.querySelector('.gp-dlg')`)), 'Asset Configuration dialog shown in the mock');
check((await js(`document.querySelector('[data-g="dlg.name"]').textContent`)).length > 3, 'the cursor typed the title');
await shot('drive-guide');
const errs = await js('window.__errors');
check(!errs.length, 'no page errors ' + JSON.stringify(errs));
chrome.kill();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
