/**
 * Does the click path do what the command did? Every task of a playground's action list is
 * turned into clicks (src/utils/guiDemo.ts) and played by the assistant's own driver on the
 * REAL portal over a real app 11, in a fresh environment. Kept only when every step was
 * found, nothing the portal sent was refused, and each command that CHANGES something was
 * really sent by the portal. `run-guiverify.mjs` collects window.__gui into app 11's
 * utils/labs/actions_gui/<playground>.json.
 */
import { GUI_RECIPES } from './guirecipes';
import { screenSnapshot } from '@/utils/uiDriver';
import type { Router } from 'vue-router';
import { labsService } from '@/services/labs.service';
import { familyLabel } from '@/utils/labCatalogue';
import { clicksFor, guiToDrive } from '@/utils/guiDemo';
import { UiDriver } from '@/utils/uiDriver';
import type { WalkthroughMap } from '@/utils/labDocs';
import type { DriveStep } from '@/utils/realDemos';

const maps = import.meta.glob('../../src/utils/labWalkthrough/maps/*.json', { import: 'default' }) as Record<string, () => Promise<WalkthroughMap>>;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
/** A command that only reads: looking at the screen shows the same, nothing has to be sent. */
const READS = /\b(list|ls|ps|describe[\w-]*|get[\w-]*|show|status|logs?|history|images|info|version|inspect|search|top|events?|stats|check|help|validate|plan|output|diff|cat|echo|whoami|pwd|config|report|view|open|see|board|summary|dashboard|metrics|nodes|query|select|sync|wait|clock|team|capacity|signals|scorecard|map|forecast|rules|results|incidents|usage|promql|browse|consumer-groups)\b/i;
const words = (c: string, n: number) => { const w = c.trim().split(/\s+/); const at = w.findIndex(x => /^["'-]|[=/{]/.test(x)); return w.slice(0, at < 0 ? n : Math.min(n, at)).join(' ').toLowerCase(); };
const reads = (c: string) => READS.test(words(c, 6)) || /^snowsql\b.*"\s*select\b/i.test(c);
/** The same action under its other name (the portal may use the shorter command). */
const ALIAS: Array<[RegExp, string]> = [[/^aws s3api create-bucket/, 'aws s3 mb'], [/^docker container run/, 'docker run'], [/^kubectl (apply|create)\b.* -f /, 'kubectl apply -f'], [/^jenkins create-job/, 'jenkins create-job']];
const same = (c: string) => { for (const [re, to] of ALIAS) if (re.test(c)) return to; return words(c, 4); };

/** The portal sent this command (its own names may follow: `kubectl create deployment web`). */
const did = (seen: string, wanted: string) => `${same(seen)} `.startsWith(`${same(wanted)} `);
const sent: Array<{ command: string; ok: boolean; error: string }> = [];
const real = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const res = await real(input, init);
    const url = String(input instanceof Request ? input.url : input);
    if (/\/api\/lab-tools\//.test(url) && init?.method === 'POST') {
        let command = ''; try { command = JSON.parse(String(init.body || '{}')).command || ''; } catch { /* a file action */ }
        if (command) void res.clone().json().then(j => sent.push({ command, ok: j?.ok !== false && res.ok, error: String(j?.error || '').slice(0, 160) })).catch(() => undefined);
    }
    return res;
};

export async function verify(id: string, router: Router, only: string) {
    const out = { id, done: false, kept: [] as unknown[], failed: [] as unknown[], skipped: 0, total: 0 };
    (window as any).__gui = out;
    const [actions, tools] = await Promise.all([labsService.getPlaygroundActions(id), labsService.getTools()]);
    if (!actions) { out.done = true; return; }
    // the workspace asks the stub itself, so this must be the same student or nothing is reset
    const who = String((await import('@/store/auth')).useAuthStore().user?.username || '');
    const portals = [];
    for (const g of actions.gui) {
        const tool = actions.tools.find(t => t.id === g.tool);
        const load = tool && maps[`../../src/utils/labWalkthrough/maps/${tool.skin}.json`];
        if (tool && load) portals.push({ tool, map: await load(), pane: familyLabel(tools.find(t => t.id === tool.id)?.family || '') });
    }
    const stop = new Set(['a', 'an', 'the', 'and', 'for', 'of', 'to', 'in']);
    const recipes = (GUI_RECIPES[id] || []).map(r => ({ id: 'gui-' + r.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), title: r.title, source: 'recipe',
        words: [...new Set(`${r.title} ${r.keys}`.toLowerCase().match(/[a-z0-9][a-z0-9.+#-]*/g) || [])].filter(w => !stop.has(w)).sort(),
        steps: r.expect.map(command => ({ tool: '', command, say: '' })), gui: r }));
    const made = new Set(recipes.map(r => r.title.toLowerCase()));
    for (const task of [...recipes, ...actions.tasks.filter(x => !made.has(x.title.toLowerCase()))] as Array<typeof actions.tasks[number] & { gui?: typeof GUI_RECIPES[string][number] }>) {
        if (only && !(only === 'recipes' ? task.gui : task.title.toLowerCase().includes(only.toLowerCase()))) continue;
        out.total++; (out as any).now = task.title;
        const parts: Array<{ portal: typeof portals[number]; title: string; steps: DriveStep[] }> = [];
        let whole = true; const gap: string[] = [];
        if (task.gui) { const portal = portals.find(p => p.tool.id === task.gui!.tool); if (portal) parts.push({ portal, title: task.title, steps: task.gui.steps }); }
        else for (const s of task.steps) {
            let hit = null;
            for (const portal of portals) { const c = clicksFor(s.command, portal.map); if (c) { hit = { portal, title: c.title, steps: guiToDrive(c.steps) }; break; } }
            if (hit) parts.push(hit); else if (!reads(s.command)) { whole = false; gap.push(s.command.slice(0, 90)); }
        }
        if (!whole || !parts.length || parts.length > 7) { out.skipped++; if (gap.length) (out as any).gaps = [...((out as any).gaps || []), gap[0]]; continue; }
        await labsService.resetLab(who, id).catch(() => null);
        await router.replace('/blank'); await sleep(60);
        await router.replace(`/playground/${id}`);
        for (let i = 0; i < 60 && !document.querySelector('.sl-bench__tab'); i++) await sleep(150);
        await sleep(250);
        sent.length = 0;
        const d = new UiDriver(() => document.querySelector<HTMLElement>('.main-content'), { point: () => undefined, press: () => undefined, note: () => undefined, say: async () => undefined, alive: () => true }, 0.1);
        const steps: DriveStep[] = []; const missed: string[] = []; let open = '';
        for (const p of parts) {
            if (open !== p.portal.tool.id) {
                steps.push({ do: 'tab', text: p.portal.pane }, { do: 'tab', text: p.portal.tool.label, tool: p.portal.tool.id }); open = p.portal.tool.id;
                await d.step(steps[steps.length - 2]!); if (!await d.step(steps[steps.length - 1]!)) missed.push('tool tab');
                await sleep(300);
            }
            for (const st of p.steps) {
                steps.push(st);
                if (!await d.step(st)) { missed.push(JSON.stringify(st).slice(0, 150)); break; }
            }
            if (missed.length) break;
        }
        await sleep(350);
        const refused = sent.filter(x => !x.ok);
        const changes = task.steps.map(s => s.command).filter(c => !reads(c));
        // a deployment page is still working when the last button has been pressed
        for (let i = 0; i < 40 && !missed.length && changes.some(c => !sent.some(x => did(x.command, c))); i++) await sleep(200);
        const unsent = missed.length ? [] : changes.filter(c => !sent.some(x => x.ok && did(x.command, c)));
        const row = { id: task.id, title: task.title, words: task.words, source: task.source, tool: parts[parts.length - 1]!.portal.tool.id, steps };
        if (!missed.length && !refused.length && !unsent.length) out.kept.push(only ? { ...row, sent: sent.map(x => x.command.slice(0, 90)) } : row);
        else out.failed.push({ title: task.title, missed, refused: refused.slice(0, 2), unsent: unsent.slice(0, 2), sent: sent.slice(-4).map(x => x.command.slice(0, 110)),
            screen: missed.length || unsent.length ? screenSnapshot(Array.from(document.querySelectorAll<HTMLElement>('.sl-portal__frame')).find(x => x.offsetHeight > 0) || null).slice(0, only ? 2600 : 500) : undefined });
    }
    out.done = true;
}

/** `only=@screen`: what each portal shows when it is opened, to write recipes from. */
export async function screens(id: string, router: Router) {
    const out = { id, done: false, screens: {} as Record<string, string> }; (window as any).__gui = out;
    const [actions, tools] = await Promise.all([labsService.getPlaygroundActions(id), labsService.getTools()]);
    const who = String((await import('@/store/auth')).useAuthStore().user?.username || '');
    await labsService.resetLab(who, id).catch(() => null);
    await router.replace(`/playground/${id}`);
    for (let i = 0; i < 60 && !document.querySelector('.sl-bench__tab'); i++) await sleep(150);
    const d = new UiDriver(() => document.querySelector<HTMLElement>('.main-content'), { point: () => undefined, press: () => undefined, note: () => undefined, say: async () => undefined, alive: () => true }, 0.1);
    for (const g of actions?.gui || []) {
        await d.step({ do: 'tab', text: familyLabel(tools.find(t => t.id === g.tool)?.family || '') }); await d.step({ do: 'tab', text: g.label }); await sleep(900);
        out.screens[g.label] = screenSnapshot(Array.from(document.querySelectorAll<HTMLElement>('.sl-portal__frame')).find(x => x.offsetHeight > 0) || null);
    }
    out.done = true;
}
