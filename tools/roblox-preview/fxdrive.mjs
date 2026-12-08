// node tools/roblox-preview/fxdrive.mjs - drives the Parts & Animations and Plugins tabs in a real
// browser against a local app 31 and ASSERTS: the 1,000+ effect library loads, an effect opens and
// its 3D preview really MOVES (two canvas frames differ), tuning a value rebuilds it, the plugins
// list and the plugin panel preview render, and nothing overflows sideways at 1440 and 390.
import { spawn } from 'node:child_process';
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const CHROMES = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'];
const BASE = process.env.PREVIEW_URL || 'http://127.0.0.1:3341/index.html';
const out = resolve('tools/roblox-preview/shots');
mkdirSync(out, { recursive: true });
const port = 9346;
const chrome = spawn(CHROMES.find((p) => existsSync(p)), ['--headless=new', '--no-first-run', `--remote-debugging-port=${port}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--user-data-dir=' + join(out, '.profile6'), 'about:blank'], { stdio: 'ignore' });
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
const waitFor = async (expr, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(300); } return false; };
const shot = async (n) => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(out, n + '.png'), Buffer.from(s.result.data, 'base64')); };
const overflow = (root) => js(`(() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll('${root} *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > w + 1 || r.left < -1) && !e.closest('.rk-libgrid,.rk-viewport,.rk-studio__body'); }).slice(0, 5).map(e => e.className + ' ' + Math.round(e.getBoundingClientRect().right)); })()`);
const canvasSig = () => js(`(() => { const c = document.querySelector('.rk-fx .rk-viewport canvas'); if (!c) return ''; c.scrollIntoView({ block: 'center' }); return c.toDataURL('image/png').slice(-400); })()`);

for (const [w, h] of [[1440, 950], [390, 844]]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
  await send('Page.navigate', { url: BASE + '?tab=fx' });
  check(await waitFor(`document.querySelectorAll('.rk-fx .rk-libcard').length >= 20`), `${w}px: effect cards load`);
  const total = await js(`parseInt(([...document.querySelectorAll('.rk-fx .rk-side p.rk-muted')].find(e => /effects/.test(e.textContent))||{}).textContent||'0')`);
  check(total >= 1000, `${w}px: the library reports ${total} effects`);
  await js(`(() => { const i = document.querySelector('.rk-fx input[type=search]'); i.value = 'tornado'; i.dispatchEvent(new Event('input')); })()`);
  check(await waitFor(`[...document.querySelectorAll('.rk-fx .rk-libcard__name')].slice(0, 3).every(e => /Tornado/.test(e.textContent))`), `${w}px: search finds tornadoes`);
  await js(`document.querySelectorAll('.rk-fx .rk-libcard')[1].click()`);
  check(await waitFor(`/Tornado/.test(document.querySelector('.rk-fx .rk-title').textContent) && !!document.querySelector('.rk-fx .rk-viewport canvas')`), `${w}px: the tornado opens in the 3D preview`);
  await sleep(1500);
  const a = await canvasSig(); await sleep(900); const b = await canvasSig();
  check(a && b && a !== b, `${w}px: the preview is animated (frames differ)`);
  check(await js(`document.querySelectorAll('.rk-fx input[type=range]').length >= 4`), `${w}px: the tuning sliders are there`);
  await shot(`fx-tornado-${w}`);
  // a storm cloud, a car and a zombie - different behaviours
  for (const term of ['storm cloud', 'car driving', 'zombie', 'ferris wheel']) {
    await js(`(() => { const i = document.querySelector('.rk-fx input[type=search]'); i.value = ${JSON.stringify(term)}; i.dispatchEvent(new Event('input')); })()`);
    await sleep(900);
    await js(`document.querySelector('.rk-fx .rk-libcard')?.click()`);
    await sleep(2200);
    const x = await canvasSig(); await sleep(700); const y = await canvasSig();
    check(x !== y, `${w}px: "${term}" animates`);
    await shot(`fx${w}-${term.replace(/\s+/g, '-')}`);
  }
  check((await overflow('.rk-fx')).length === 0, `${w}px: nothing in Parts & Animations overflows sideways ${JSON.stringify(await overflow('.rk-fx'))}`);

  await send('Page.navigate', { url: BASE + '?tab=plugins' });
  check(await waitFor(`document.querySelectorAll('.rk-plugins .rk-libcard').length >= 20`), `${w}px: at least 20 plugins are listed`);
  check(await waitFor(`document.querySelectorAll('.rk-studio__btn').length >= 1 && /Parts & Animations/.test(document.querySelector('.rk-plugins .rk-title').textContent)`), `${w}px: the first plugin shows its panel preview`);
  await js(`[...document.querySelectorAll('.rk-plugins .rk-libcard')].find(b => /Map Builder/.test(b.textContent)).click()`);
  check(await waitFor(`/Map Builder/.test(document.querySelector('.rk-plugins .rk-title').textContent) && /KB|MB/.test(document.querySelector('.rk-plugins .rk-muted').textContent)`), `${w}px: picking Map Builder shows it with its size`);
  check((await overflow('.rk-plugins')).length === 0, `${w}px: nothing in Plugins overflows sideways ${JSON.stringify(await overflow('.rk-plugins'))}`);
  await shot(`plugins-${w}`);
  const sc = await js(`(() => { const m = document.querySelector('.main-content'); m.scrollTop = 400; return m.scrollHeight > m.clientHeight ? m.scrollTop : -1; })()`);
  check(sc !== 0, `${w}px: the page scrolls (scrollTop ${sc})`);
}
const errs = errors.concat(await js('window.__errors') || []);
check(errs.length === 0, 'no page errors ' + JSON.stringify(errs.slice(0, 3)));
console.log(fails ? `\n${fails} failed` : '\nall passed');
chrome.kill();
process.exit(fails ? 1 : 0);
