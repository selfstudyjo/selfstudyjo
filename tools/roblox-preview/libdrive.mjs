// node tools/roblox-preview/libdrive.mjs - drives the Asset Library tab and the
// library-first Create flow in a real browser, and ASSERTS: assets load, search
// narrows them, an asset opens into the 3D viewport, an intent step changes a stat
// inside the rules, the page scrolls and nothing overflows sideways at 1440 and 390.
import { spawn } from 'node:child_process';
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const CHROMES = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'];
const BASE = process.env.PREVIEW_URL || 'http://127.0.0.1:3341/index.html';
const out = resolve('tools/roblox-preview/shots');
mkdirSync(out, { recursive: true });
const port = 9343;
const chrome = spawn(CHROMES.find((p) => existsSync(p)), ['--headless=new', '--no-first-run', `--remote-debugging-port=${port}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--user-data-dir=' + join(out, '.profile3'), 'about:blank'], { stdio: 'ignore' });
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
const waitFor = async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(300); } return false; };
const shot = async (n) => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(out, n + '.png'), Buffer.from(s.result.data, 'base64')); };
const overflow = () => js(`(() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll('.rk-library *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > w + 1 || r.left < -1) && !e.closest('.rk-libgrid,.rk-viewport'); }).slice(0, 5).map(e => e.className + ' ' + Math.round(e.getBoundingClientRect().right)); })()`);

for (const [w, h] of [[1440, 950], [390, 844]]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
  await send('Page.navigate', { url: BASE + '?tab=library' });
  check(await waitFor(`document.querySelectorAll('.rk-libcard').length >= 20`), `${w}px: library cards load`);
  const total = await js(`parseInt((document.querySelector('.rk-library .rk-side .rk-card:nth-child(2) .rk-muted')||{}).textContent||'0')`);
  check(total >= 1000, `${w}px: the library reports ${total} assets`);
  check(await waitFor(`!!document.querySelector('.rk-library .rk-viewport canvas') && document.querySelector('.rk-library .rk-title').textContent.length > 3`), `${w}px: the first asset opens in the 3D viewport`);
  await js(`(() => { const i = document.querySelector('.rk-library input[type=search]'); i.value = 'katana'; i.dispatchEvent(new Event('input')); })()`);
  check(await waitFor(`[...document.querySelectorAll('.rk-libcard__meta')].slice(0, 6).every(e => /Katana/.test(e.textContent)) && document.querySelectorAll('.rk-libcard').length > 0`), `${w}px: search narrows to katanas`);
  await js(`[...document.querySelectorAll('.rk-libcard')][2].click()`);
  check(await waitFor(`/Katana/.test(document.querySelector('.rk-library .rk-title').textContent)`), `${w}px: clicking a card opens it`);
  check(await waitFor(`document.querySelectorAll('.rk-library .rk-stepper').length >= 3`), `${w}px: the class intents are offered as steppers`);
  const before = await js(`(() => { const s = [...document.querySelectorAll('.rk-library .rk-stats span')].find(x => x.textContent.startsWith('Cooldown')); return s && parseFloat(s.textContent.replace('Cooldown', '')); })()`);
  await js(`(() => { const st = [...document.querySelectorAll('.rk-library .rk-stepper')].find(s => /Swing speed/.test(s.textContent)); st.querySelectorAll('button')[1].click(); st.querySelectorAll('button')[1].click(); })()`);
  await js(`[...document.querySelectorAll('.rk-library .rk-btn')].find(b => /Apply adjustments/.test(b.textContent)).click()`);
  check(await waitFor(`!!document.querySelector('.rk-library .rk-changes li')`), `${w}px: applying shows what changed`);
  const after = await js(`(() => { const s = [...document.querySelectorAll('.rk-library .rk-stats span')].find(x => x.textContent.startsWith('Cooldown')); return s && parseFloat(s.textContent.replace('Cooldown', '')); })()`);
  check(after < before, `${w}px: "swing speed +2" lowered the Cooldown inside the rules (${before} -> ${after})`);
  check(await js(`!!document.querySelector('.rk-library .rk-locked')`), `${w}px: the locked rules are shown`);
  const ov = await overflow();
  check(ov.length === 0, `${w}px: nothing overflows sideways ${JSON.stringify(ov)}`);
  const sc = await js(`(() => { const e = document.querySelector('.main-content') || document.scrollingElement; const s = e.scrollHeight > e.clientHeight; e.scrollTop = 400; return [s, e.scrollTop]; })()`);
  check(sc[0] && sc[1] > 0, `${w}px: the page scrolls (${JSON.stringify(sc)})`);
  await js(`(document.querySelector('.main-content') || document.scrollingElement).scrollTop = 0`);
  await shot('library-' + w);
}

// Create Item: library first
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 950, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: BASE + '?tab=create' });
check(await waitFor(`!!document.querySelector('[data-g="kit.prompt"]')`), 'create: prompt box');
await js(`(() => { const t = document.querySelector('[data-g="kit.prompt"]'); t.value = 'a legendary police car, faster'; t.dispatchEvent(new Event('input')); [...document.querySelectorAll('input[type=checkbox]')].forEach(c => { if (c.checked) c.click(); }); })()`);
await waitFor(`!document.querySelector('[data-g="kit.generate"]').disabled && !!document.querySelector('.rk-create .rk-viewport canvas')`);
await sleep(800);
await js(`document.querySelector('[data-g="kit.generate"]').click()`);
check(await waitFor(`/From the library/.test(document.querySelector('.rk-create').textContent)`), 'create: the request is answered from the library first');
check(await waitFor(`/Police/.test(document.querySelector('.rk-create .rk-title').textContent)`), 'create: it is the police car');
await shot('create-library');
check(errors.length === 0, 'no page errors ' + JSON.stringify(errors.slice(0, 3)));
console.log(fails ? `\n${fails} failed` : '\nall passed');
chrome.kill();
process.exit(fails ? 1 : 0);
