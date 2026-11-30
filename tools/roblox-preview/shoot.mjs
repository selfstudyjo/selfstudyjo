// node tools/roblox-preview/shoot.mjs [outDir]
// Loads every Roblox tab at a desktop and a phone width, reports page errors,
// sideways overflow and whether the page REALLY scrolls (scrollTop set and read
// back), and screenshots each. Needs the preview server and a local app 31.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const CHROMES = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'];
const BASE = process.env.PREVIEW_URL || 'http://127.0.0.1:3341/index.html';
const TABS = (process.env.TABS || 'home,create,maps,studio,guides').split(',');
const SIZES = [[1440, 900], [390, 844]];
const out = resolve(process.argv[2] || 'tools/roblox-preview/shots');
mkdirSync(out, { recursive: true });
const browser = CHROMES.find((p) => existsSync(p));
const port = 9341;
const chrome = spawn(browser, ['--headless=new', '--no-first-run', `--remote-debugging-port=${port}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--user-data-dir=' + join(out, '.profile'), 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, seq = 0;
const pending = new Map();
function send(method, params = {}) { const id = ++seq; ws.send(JSON.stringify({ id, method, params })); return new Promise((r) => pending.set(id, r)); }
async function evalJs(expr) { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return r.result?.result?.value; }

let page;
for (let i = 0; i < 60 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch { /* starting */ } if (!page) await sleep(300); }
ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } });
await send('Page.enable'); await send('Runtime.enable');
let failures = 0;
for (const tab of TABS) {
  for (const [w, h] of SIZES) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
    await send('Page.navigate', { url: `${BASE}?tab=${tab}&theme=${process.env.THEME || 'andromeda'}` });
    await sleep(tab === 'home' ? 2500 : 7000);
    const probe = await evalJs(`(() => {
      const sc = document.querySelector('.main-content');
      const before = sc.scrollTop; sc.scrollTop = 400; const after = sc.scrollTop; sc.scrollTop = before;
      return { errors: window.__errors, scrolls: sc.scrollHeight > sc.clientHeight, scrollTo: after, sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        tab: document.querySelector('.rk-nav__tab.is-on')?.textContent?.trim(), canvases: document.querySelectorAll('canvas').length,
        report: document.querySelector('.rk-report h4')?.textContent || null };
    })()`);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(out, `${tab}-${w}.png`), Buffer.from(shot.result.data, 'base64'));
    const bad = (probe.errors || []).length || probe.sideways || !probe.tab;
    if (bad) failures++;
    console.log(`${bad ? 'FAIL' : 'ok  '} ${tab.padEnd(7)} ${w}px  scroll=${probe.scrolls}->${probe.scrollTo} sideways=${probe.sideways} canvases=${probe.canvases} report=${probe.report} errors=${JSON.stringify(probe.errors)}`);
  }
}
chrome.kill();
process.exit(failures ? 1 : 0);
