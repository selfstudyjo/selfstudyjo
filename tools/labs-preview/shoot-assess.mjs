/*
  Drives the practical-assessment page (src/views/LabAssessment.vue) in a real browser:
  intro -> Start -> tools-only workspace -> Submit -> report. Asserts and screenshots.
    npm run build:lab-preview && npx vite preview --config tools/labs-preview/vite.config.ts --port 8795
    node tools/labs-preview/shoot-assess.mjs [outDir] [width] [height]
*/
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
const CH = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync);
const out = resolve(process.argv[2] || 'tools/labs-preview/shots'); mkdirSync(out, { recursive: true });
const W = Number(process.argv[3] || 1440), Hh = Number(process.argv[4] || 900);
const BASE = process.env.PREVIEW_URL || 'http://127.0.0.1:8795/index.html';
const port = 9351;
const chrome = spawn(CH, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${port}`, '--user-data-dir=' + join(out, '.profile-assess'), 'about:blank'], { stdio: 'ignore' });
let ws; let id = 0; const pending = new Map();
for (let i = 0; i < 50 && !ws; i += 1) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find(x => x.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); } } catch { await new Promise(r => setTimeout(r, 200)); } }
await new Promise(r => ws.addEventListener('open', r));
ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise(r => { id += 1; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const waitFor = async (expr, ms = 8000) => { for (let t = 0; t < ms; t += 150) { if (await ev(expr)) return true; await sleep(150); } return false; };
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(out, `assess-${W}-${name}.png`), Buffer.from(r.result.data, 'base64')); };
const report = []; const check = (l, ok, d = '') => report.push(`${ok ? '  ok  ' : '  FAIL'}  ${l}${ok ? '' : '  -- ' + d}`);
await send('Emulation.setDeviceMetricsOverride', { width: W, height: Hh, deviceScaleFactor: 1, mobile: W < 700 });
await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate', { url: `${BASE}?view=assess&lab=web-01-html` });
check('intro renders', await waitFor(`!!document.querySelector('.sla__intro')`), 'no intro');
check('no page-level sideways scroll (intro)', await ev(`document.documentElement.scrollWidth <= innerWidth + 1`));
await shot('1-intro');
await ev(`document.querySelector('.sla__start').click()`);
check('working view renders with the workspace', await waitFor(`!!document.querySelector('.sla__work') && !!document.querySelector('.sl-workspace .sl-bench, .sl-workspace .sl-wsbody')`, 10000));
await sleep(1200);
check('no brief tab and no task list in the assessment workspace', await ev(`!document.querySelector('.sl-side') && !document.querySelector('.sl-wshead')`));
const sc = await ev(`(()=>{const p=document.querySelector('.sla__panel'); if(!p) return 'none'; const a=p.scrollHeight>p.clientHeight; p.scrollTop=60; return a? p.scrollTop>0 : 'fits';})()`);
check('the questions panel scrolls (or fits)', sc === true || sc === 'fits', sc);
check('no page-level sideways scroll (working)', await ev(`document.documentElement.scrollWidth <= innerWidth + 1`));
await shot('2-working');
await ev(`document.querySelector('.sla__bar .sl-btn--primary').click()`);
check('submit dialog opens', await waitFor(`!!document.querySelector('.sla__dialog')`));
await shot('3-confirm');
await ev(`document.querySelector('.sla__dialog .sl-btn--primary').click()`);
check('report renders', await waitFor(`!!document.querySelector('.sla__report')`, 10000));
check('report shows the AI-graded score', await ev(`document.querySelector('.sla__big')?.textContent.includes('75')`));
check('no page-level sideways scroll (report)', await ev(`document.documentElement.scrollWidth <= innerWidth + 1`));
await shot('4-report');
console.log(report.join('\n'));
chrome.kill(); process.exit(report.some(l => l.includes('FAIL')) ? 1 : 0);
