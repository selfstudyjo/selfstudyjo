// Photographs the plans page and measures it. node shoot.mjs <outDir>
import { spawn } from 'node:child_process'; import { existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os';
const out = process.argv[2] || join(tmpdir(), 'plans-shots'); mkdirSync(out, { recursive: true });
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync);
const port = 9400 + Math.floor(Math.random() * 500), prof = join(tmpdir(), 'pl-' + port); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ch = spawn(exe, ['--headless=new', '--mute-audio', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, 'about:blank'], { stdio: 'ignore' });
let url; for (let i = 0; i < 60 && !url; i++) { try { url = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch { } if (!url) await sleep(200); }
const ws = new WebSocket(url); await new Promise((r) => { ws.onopen = r; }); let id = 0, bad = 0; const wait = new Map(); let errs = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails.exception?.description?.slice(0, 200)); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
const V = [['full', 1440, 'offer=full'], ['light_user', 1440, 'offer=full&user=1&theme=cartwheel'], ['part_need', 1440, 'offer=part&user=1&need=1'], ['off_need', 1440, 'offer=off&user=1&need=1'], ['phone', 390, 'offer=full'], ['phone_ar', 390, 'offer=part&lang=ar&theme=cartwheel'], ['small', 320, 'offer=full&lang=ar'], ['ar', 1440, 'offer=full&lang=ar']];
for (const [n, w, q] of V) {
    errs = []; await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: 'http://127.0.0.1:3345/?' + q }); for (let i = 0; i < 80 && !(await ev(`document.querySelectorAll('.plan-card').length >= 6 && !!document.querySelector('.pl-compare td')`)); i++) await sleep(250); await sleep(300);
    const r = await ev(`(() => { const W = document.documentElement.clientWidth; const wide = []; const inScroll = e => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX) && p !== document.body && p.id !== 'app' && !p.classList.contains('plans-container')) return true; return false; };
      document.querySelectorAll('.plans-container *').forEach(e => { const b = e.getBoundingClientRect(); if (b.width && (b.right > W + 1 || b.left < -1) && !inScroll(e)) wide.push(e.className || e.tagName); });
      return { cards: document.querySelectorAll('.plan-card').length, sideways: document.documentElement.scrollWidth - W, wide: [...new Set(wide)].slice(0, 5), pay: [...document.querySelectorAll('.plan-card')].filter(c => /Select Plan|اختر الخطة/.test(c.textContent)).length, raw: /_feature/.test(document.body.innerText), H: document.querySelector('.plans-container').scrollHeight }; })()`);
    const ok = r?.cards === (q.includes('offer=full') ? 6 : 7) && r.sideways <= 0 && !r.wide.length && !r.raw && !errs.length; if (!ok) bad++; console.log(ok ? '  ok  ' : ' FAIL ', n, w, JSON.stringify(r), errs.join('|'));
    const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70, captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: Math.min(r?.H || 900, 3200), scale: w > 1000 ? 0.6 : 1 } }); writeFileSync(join(out, n + '.jpg'), Buffer.from(s.result.data, 'base64'));
}
await send('Browser.close').catch(() => {}); ch.kill(); await sleep(300); try { rmSync(prof, { recursive: true, force: true }); } catch { } process.exit(bad ? 1 : 0);
