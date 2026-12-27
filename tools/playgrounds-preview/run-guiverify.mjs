// node tools/playgrounds-preview/run-guiverify.mjs <outDir|-> <port> play-azure [play-aws ...] [--only=text]
// Needs: app 11 `_portal_server.py --port 5311` and this harness on 3340. Writes <outDir>/<id>.json and prints the failures.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process';
const args = process.argv.slice(2), only = (args.find((a) => a.startsWith('--only=')) || '').slice(7);
const [out, port, ...ids] = args.filter((a) => !a.startsWith('--'));
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find((f) => fs.existsSync(f));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sfs-gui-'));
const ch = spawn(exe, ['--headless=new','--mute-audio', '--disable-background-timer-throttling', '--remote-debugging-port=' + port, '--user-data-dir=' + dir, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let tab;
for (let i = 0; i < 120 && !tab; i++) { await sleep(250); try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch { /* starting */ } }
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; }); let n = 0; const P = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) P.get(m.id)?.(m); };
const c = (method, params = {}) => new Promise((r) => { P.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const ev = async (x) => (await c('Runtime.evaluate', { expression: x, returnByValue: true })).result?.result?.value;
await c('Emulation.setDeviceMetricsOverride', { width: 1500, height: 1000, deviceScaleFactor: 1, mobile: false });
for (const id of ids) {
  const t = Date.now(); await c('Page.navigate', { url: `http://127.0.0.1:3340/?view=index&api=http://127.0.0.1:5311&guiverify=${id}&only=${encodeURIComponent(only)}` });
  let r = null, last = ''; let still = Date.now();
  for (;;) { await sleep(1000); r = await ev('window.__gui'); const now = JSON.stringify([r?.kept?.length, r?.failed?.length, r?.skipped]); if (now !== last) { last = now; still = Date.now(); } if (r?.done || Date.now() - still > 90000) break; }
  if (r?.screens) { for (const [k, v] of Object.entries(r.screens)) console.log(`\n### ${id} / ${k}\n${v}`); continue; }
  console.log(`${id}: kept ${r?.kept.length} failed ${r?.failed.length} skipped ${r?.skipped} of ${r?.total} in ${Math.round((Date.now() - t) / 1000)}s${r?.done ? '' : ' STUCK at ' + r?.now}`);
  if (only) for (const k of r?.kept || []) console.log('   ok  ', k.title, '|', (k.sent || []).join(' ; ').slice(0, 300));
  for (const f of r?.failed || []) console.log('   FAIL', JSON.stringify(f));
  for (const g of [...new Set(r?.gaps || [])].slice(0, 12)) console.log('   gap ', g);
  if (out !== '-' && r?.kept?.length && !only) {
    // a path that worked before and only timed out now is kept (--fresh starts over)
    const file = path.join(out, id + '.json'); let before = [];
    if (!args.includes('--fresh')) try { before = JSON.parse(fs.readFileSync(file, 'utf8')).tasks; } catch { /* first run */ }
    const now = new Set(r.kept.map((t) => t.id)); const all = [...r.kept, ...before.filter((t) => !now.has(t.id))];
    all.sort((a, b) => (b.source === 'recipe') - (a.source === 'recipe'));
    fs.writeFileSync(file, JSON.stringify({ id, tasks: all }, null, 1) + '\n'); console.log('   in the list:', all.length);
  }
}
ws.close(); ch.kill(); await sleep(800); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* the browser is still closing */ } process.exit(0);
