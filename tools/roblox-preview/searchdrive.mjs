// node tools/roblox-preview/searchdrive.mjs - drives the two library SEARCH boxes in a real
// browser (Create Item and the Studio Toolbox) at 1440 and 390 and ASSERTS: results come
// back from the 1,000+ asset library, a result opens / inserts, the fixed sounds of the
// object are listed, nothing overflows sideways and the page scrolls.
import { spawn } from 'node:child_process';
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const CHROMES = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'];
const BASE = process.env.PREVIEW_URL || 'http://127.0.0.1:3341/index.html';
const out = resolve('tools/roblox-preview/shots');
mkdirSync(out, { recursive: true });
const port = 9344;
const chrome = spawn(CHROMES.find((p) => existsSync(p)), ['--headless=new', '--no-first-run', `--remote-debugging-port=${port}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--user-data-dir=' + join(out, '.profile4'), 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, seq = 0; const pending = new Map(); const errors = [];
const send = (method, params = {}) => { const id = ++seq; ws.send(JSON.stringify({ id, method, params })); return new Promise((r) => pending.set(id, r)); };
const js = async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
let page; for (let i = 0; i < 60 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch {} if (!page) await sleep(300); }
ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r));
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails?.exception?.description || 'exception'); });
await send('Runtime.enable'); await send('Page.enable');
let fails = 0;
const check = (ok, label) => { console.log((ok ? 'ok    ' : 'FAIL  ') + label); if (!ok) fails++; };
const waitFor = async (expr, ms = 25000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(300); } return false; };
const shot = async (n) => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(out, n + '.png'), Buffer.from(s.result.data, 'base64')); };
const typeInto = (sel, text) => js(`(() => { const i = document.querySelector('${sel}'); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event('input')); })()`);
const overflow = (root, skip) => js(`(() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll('${root} *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > w + 1 || r.left < -1) && !e.closest('${skip}'); }).slice(0, 5).map(e => e.className + ' ' + Math.round(e.getBoundingClientRect().right)); })()`);
const scrolls = () => js(`(() => { const e = document.querySelector('.main-content') || document.scrollingElement; const s = e.scrollHeight > e.clientHeight; e.scrollTop = 400; const v = e.scrollTop; e.scrollTop = 0; return s && v > 0; })()`);

for (const [w, h] of [[1440, 950], [390, 844]]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
  // Create Item
  await send('Page.navigate', { url: BASE + '?tab=create' });
  check(await waitFor(`!!document.querySelector('[data-g="kit.libsearch"]')`), `${w}px create: the library search box is shown`);
  check(await waitFor(`/1,?[0-9]{3}/.test(document.querySelector('[data-g="kit.libsearch"]').placeholder)`), `${w}px create: it says how many assets it searches`);
  await typeInto('[data-g="kit.libsearch"]', 'helicopter with missiles');
  check(await waitFor(`document.querySelectorAll('.rk-libhit').length > 0 && /Attack Helicopter/.test(document.querySelector('.rk-libhit').textContent)`), `${w}px create: "helicopter with missiles" finds attack helicopters`);
  await js(`document.querySelector('.rk-libhit').click()`);
  check(await waitFor(`/Attack Helicopter/.test(document.querySelector('.rk-create .rk-title').textContent) && /From the library/.test(document.querySelector('.rk-create').textContent)`), `${w}px create: a result opens in the editor`);
  check(await waitFor(`[...document.querySelectorAll('.rk-sound b')].map(b => b.textContent).join(',').includes('MissileSound')`), `${w}px create: its fixed sounds are listed (MissileSound, RotorSound...)`);
  let ov = await overflow('.rk-create', '.rk-viewport');
  check(ov.length === 0, `${w}px create: nothing overflows sideways ${JSON.stringify(ov)}`);
  check(await scrolls(), `${w}px create: the page scrolls`);
  await shot('search-create-' + w);
  // Studio Toolbox
  await send('Page.navigate', { url: BASE + '?tab=studio' });
  check(await waitFor(`[...document.querySelectorAll('.rs-rb')].some(b => /Toolbox/.test(b.textContent))`), `${w}px studio: Toolbox button`);
  await js(`(() => { const b = [...document.querySelectorAll('.rs-rb')].find(b => /Toolbox/.test(b.textContent)); if (!b.classList.contains('on')) b.click(); })()`);
  check(await waitFor(`!!document.querySelector('[data-g="studio.search"]') && document.querySelectorAll('.rs-libitem').length > 0`), `${w}px studio: the Toolbox lists library assets`);
  await typeInto('[data-g="studio.search"]', 'katana');
  check(await waitFor(`document.querySelectorAll('.rs-libitem').length > 0 && [...document.querySelectorAll('.rs-libitem small')].slice(0, 5).every(s => /Katana/.test(s.textContent))`), `${w}px studio: search narrows to katanas`);
  await js(`document.querySelector('.rs-libitem').click()`);
  check(await waitFor(`/Inserted .* from the library/.test(document.body.textContent)`), `${w}px studio: clicking inserts the asset`);
  ov = await overflow('.rs-box', '.rs-boxlist');
  check(ov.length === 0, `${w}px studio: the Toolbox fits ${JSON.stringify(ov)}`);
  await shot('search-studio-' + w);
}
check(errors.length === 0, 'no page errors ' + JSON.stringify(errors.slice(0, 3)));
console.log(fails ? `\n${fails} failed` : '\nall passed');
chrome.kill();
process.exit(fails ? 1 : 0);
