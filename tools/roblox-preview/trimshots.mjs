// node tools/roblox-preview/trimshots.mjs "query one" "query two" ... - opens each library
// search's first hit in Create Item and screenshots it (to look at trim packages side by side).
import { spawn } from 'node:child_process';
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const CHROMES = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'];
const BASE = process.env.PREVIEW_URL || 'http://127.0.0.1:3341/index.html';
const out = resolve('tools/roblox-preview/shots');
mkdirSync(out, { recursive: true });
const port = 9345;
const chrome = spawn(CHROMES.find((p) => existsSync(p)), ['--headless=new', '--no-first-run', `--remote-debugging-port=${port}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--user-data-dir=' + join(out, '.profile5'), 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map();
const send = (method, params = {}) => { const id = ++seq; ws.send(JSON.stringify({ id, method, params })); return new Promise((r) => pending.set(id, r)); };
const js = async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
let page; for (let i = 0; i < 60 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch {} if (!page) await sleep(300); }
ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r));
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } });
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
const waitFor = async (expr, ms = 25000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(300); } return false; };
await send('Page.navigate', { url: BASE + '?tab=create' });
await waitFor(`!!document.querySelector('[data-g="kit.libsearch"]')`);
let n = 0;
for (const q of process.argv.slice(2)) {
  await js(`(() => { const i = document.querySelector('[data-g="kit.libsearch"]'); i.value = ${JSON.stringify(q)}; i.dispatchEvent(new Event('input')); })()`);
  await waitFor(`document.querySelectorAll('.rk-libhit').length > 0`);
  await sleep(600);
  const name = await js(`document.querySelector('.rk-libhit .rk-libhit__name').textContent`);
  await js(`document.querySelector('.rk-libhit').click()`);
  await waitFor(`document.querySelector('.rk-create .rk-title').textContent === ${JSON.stringify(name)}`);
  await sleep(2500);
  await js(`document.querySelector('.rk-create .rk-viewport').scrollIntoView({ block: 'center' })`);
  await sleep(500);
  const s = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(out, `trim-${++n}.png`), Buffer.from(s.result.data, 'base64'));
  console.log(n, name);
}
chrome.kill();
process.exit(0);
