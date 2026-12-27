/**
 * THE PRACTICAL EXAMPLE of a page: a simulated, animated walk through solving its problem.
 *
 * It replaced the live demo (the student's real playground driven inside the page), which
 * opened a whole workspace, waited on a server and was slow. Nothing here touches a server
 * or a real tool: a terminal, a query editor, a file editor or a browser window is DRAWN,
 * and a visible hand types, clicks Run and reads the result.
 *
 *   task    what has to be solved, with the teaching objects of the page
 *   plan    the page's own numbered steps, when it has them
 *   write   the page's OWN command, query or code typed into the right window
 *   run     the result - the output or table the page itself prints
 *   look    one line of the code, lit, with the comment its author wrote about it
 *   do      a page with no code: its own steps carried out one at a time
 *   done    every step ticked
 *
 * NOTHING IS INVENTED. A result is shown only when the page contains it; a query without
 * one shows its real column names over blank rows, and a command without one simply ends.
 *
 * Plain module (no Vue, no DOM beyond the 2D context); deterministic for a given page.
 */
import { Gfx, W, H, ease, withAlpha, type Beat, type Explainer, type Frame } from './explainers';
import { findObjects, drawObject, type EduObject } from './eduObjects';
import { toolFor, codeKind, type Tool } from './scenes';
import { sentences, clean, fallbackObjects, type StorySource } from './story';
import { isFilm, type StoryBlock } from './storyBlocks';

/** The narrator's fixed sentences, already in the reader's language. {v0} is filled here. */
export interface ExampleWords {
    task: string; plan: string; command: string; query: string; file: string; result: string;
    columns: string; look: string; page: string; done: string; run: string; saved: string; output: string; steps: string;
}
export const ENGLISH: ExampleWords = {
    task: 'Practical example: {v0}.', plan: 'This is our plan.',
    command: 'We type the command in the terminal and press Enter.', query: 'We write the query in the editor.',
    file: 'We write the code in the file and save it.', result: 'We run it and read the result.',
    columns: 'We run the query. The result has these columns: {v0}.', look: 'Look at the highlighted line: {v0}',
    page: 'We open the page in the browser and check what the user sees.', done: 'Done. These are the steps we followed. Now try it yourself.',
    run: 'Run', saved: 'Saved', output: 'Output', steps: 'Steps',
};

export type ExampleKind = 'task' | 'plan' | 'write' | 'run' | 'look' | 'do' | 'done';
type Win = 'terminal' | 'sql' | 'editor';
interface Tok { s: string; c: 0 | 1 | 2 | 3 | 4 }
interface Code { win: Win; file: string; raw: string; lines: Tok[][]; out: string[]; head: string[]; rows: string[][]; page: PageItem[] }
interface PageItem { tag: string; text: string }
export interface ExampleBeat extends Beat { kind: ExampleKind; step: number; code?: Code; line?: number; note?: string; view?: 'out' | 'grid' | 'page'; object?: EduObject | null; items?: string[] }
export interface PracticalExample extends Explainer { beats: ExampleBeat[]; steps: string[]; tool: Tool | null; setWidth(w: number): void }

const MAX_CODES = 5, MAX_DO = 7, MAX_BEATS = 16, MAX_LINES = 60;
/** A phone gets a narrower stage with larger words instead of a shrunken desktop one. */
export const NARROW = 540;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const seg = (k: number, a: number, b: number) => ease(clamp((k - a) / (b - a)));
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : s);
const stop = (raw: string, s = raw.replace(/[;,،]\s*$/, '')) => (/[.!?:…。！？؟]$/.test(s) ? s.replace(/:$/, '.') : `${s}.`);
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0e00-\u0e7f]/g;
const RTL = /[\u0590-\u08ff]/;
/** Roughly how long a sentence takes to say: the picture is paced by it. */
export function spokenSeconds(s: string): number {
    const wide = (s.match(CJK) || []).length;
    return Math.min(14, Math.max(4.5, wide / 4.5 + (s.length - wide) / 14));
}
const fill = (tpl: string, v: string) => tpl.replace('{v0}', () => v);

/* ---------------------------------------------------------------- *
 * Reading the page
 * ---------------------------------------------------------------- */
const WORDS = new Set(('select from where join left inner on group by order having limit as and or not in is null insert into values update set delete create table view alter drop with union distinct '
    + 'def class return import if elif else for while try except finally raise lambda yield async await pass break continue true false none self '
    + 'const let var function export default new this extends interface type public private static void resource variable output provider module pipeline stages stage steps agent').split(' '));

/** One line as coloured pieces: 0 plain, 1 keyword, 2 string, 3 comment, 4 number. */
export function tokens(line: string, sql = false): Tok[] {
    const out: Tok[] = [];
    const re = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(#.*$|\/\/.*$|--\s.*$)|([A-Za-z_][\w-]*)|(\d+(?:\.\d+)?)|(\s+|[^\sA-Za-z_\d"'#]+|.)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(line))) {
        const c = m[1] ? 2 : m[2] ? (sql && m[2][0] === '#' ? 0 : 3) : m[3] ? (WORDS.has(sql ? m[3].toLowerCase() : m[3]) || (!sql && /^(True|False|None)$/.test(m[3])) ? 1 : 0) : m[4] ? 4 : 0;
        const last = out[out.length - 1];
        if (last && last.c === c) last.s += m[0]; else out.push({ s: m[0], c: c as Tok['c'] });
    }
    return out;
}

const EXT: Record<string, string> = { python: 'main.py', yaml: 'config.yaml', yml: 'config.yaml', html: 'index.html', css: 'style.css', javascript: 'app.js', js: 'app.js', typescript: 'app.ts', json: 'data.json', hcl: 'main.tf', ruby: 'main.rb', groovy: 'Jenkinsfile', dockerfile: 'Dockerfile', lua: 'script.lua', puppet: 'site.pp', java: 'Main.java', markdown: 'README.md', ini: 'config.ini', toml: 'config.toml', xml: 'data.xml', csv: 'data.csv', bicep: 'main.bicep' };
function fileName(code: string, lang: string): string {
    const m = code.split('\n')[0]!.match(/^\s*(?:#|\/\/|--|<!--|\/\*)\s*([\w./-]+\.\w{1,6}|Dockerfile|Jenkinsfile)\b/);
    return m ? m[1]! : EXT[lang] || (/^\s*(def |import |from \w+ import|class |print\()/m.test(code) ? 'main.py' : /^\s*</.test(code) ? 'index.html' : 'notes.txt');
}

/** The column names a query really asks for; [] when they cannot be read off it. */
export function columnsOf(sql: string): string[] {
    const s = sql.replace(/--.*$/gm, ' ').replace(/\s+/g, ' ');
    const at = s.toLowerCase().lastIndexOf('select ');
    if (at < 0) return [];
    const body = s.slice(at + 7);
    const parts: string[] = []; let depth = 0, cur = '';
    for (let i = 0; i < body.length; i += 1) {
        const ch = body[i]!;
        if (ch === '(') depth += 1; else if (ch === ')') { depth -= 1; if (depth < 0) break; }
        if (!depth && /^ from\b/i.test(body.slice(i, i + 6))) break;
        if (ch === ',' && !depth) { parts.push(cur); cur = ''; } else cur += ch;
    }
    parts.push(cur);
    const names = parts.map((p) => {
        const x = p.trim().replace(/^distinct /i, '').replace(/;$/, '');
        const as = x.match(/\bas\s+"?([\w ]+?)"?$/i);
        return as ? as[1]! : /^[\w."]+$/.test(x) ? x.split('.').pop()!.replace(/"/g, '') : x.match(/^(\w+)\s*\(/)?.[1] || '';
    });
    return names.every(Boolean) && names[0] !== '*' ? names.slice(0, 6) : [];
}

/** What a page of HTML shows, reduced to the elements a person would point at. */
export function pageItems(html: string): PageItem[] {
    const out: PageItem[] = [];
    const re = /<(h[1-4]|p|li|button|a|label|td|th)\b[^>]*>([^<]*)|<(input|img)\b([^>]*)>/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) && out.length < 8) {
        const tag = (m[1] || m[3] || '').toLowerCase();
        const text = (m[2] ?? (m[4]!.match(/(?:placeholder|alt|value|name)="([^"]*)"/i)?.[1] || '')).replace(/\s+/g, ' ').trim();
        if (text) out.push({ tag, text });
    }
    return out;
}

/** The author's own comments about a line: what the "look" beats say. */
function remarks(code: Code): Array<{ line: number; note: string }> {
    const src = code.raw.split('\n'); const out: Array<{ line: number; note: string }> = [];
    src.forEach((l, i) => {
        const m = l.match(/(^|\s)(?:#|\/\/|--)\s+(.{12,150})$/);
        if (!m || /[{}<>]|^[-=*#]+/.test(m[2]!) || m[2]!.trim().split(/\s+/).length < 3) return;
        const alone = !l.slice(0, m.index! + m[1]!.length).trim();
        out.push({ line: alone && i + 1 < src.length ? i + 1 : i, note: m[2]!.trim() });
    });
    return out;
}

/** The first object a text really NAMES. The finder also matches loose words ("task" -> ECS). */
function named(text: string, max: number): EduObject[] {
    const t = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
    return findObjects(text, 8).filter((o) => { const w = o.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ')[0]!; return t.includes(` ${w} `) || t.includes(` ${w}s `); }).slice(0, max);
}

/** A line that can only be a command: this platform's own CLIs and the common ones codeKind does not list. */
const CLI = /^\s*(#|\$|\s*--?\w|(hw|claude|sre|soc|node|npx|yarn|go|make|systemctl|journalctl|ssh|scp|ping|dig|ss|ansible-\w+|molecule|flask|django-admin|pytest|mlflow|databricks|snow|fab|carla|mgr|snowsql|psql|spark-submit|hdfs|hive|kafka-[\w-]+|puppet|chef|knife|promtool|promql|amtool|java|gcloud|bq|gh|echo|export|source|touch|cp|mv|rm|find|grep|tar|tree|nano|vi|ps|top|kill|df|du|sudo|cd|ls|kubectl|docker|terraform|git|dbt|pip|npm|python3?|ansible|aws|az|airflow|helm|curl|cat|mkdir|chmod)(\s|$))/;
function toCode(b: StoryBlock): Code {
    const lang = (b.language || '').toLowerCase(), raw = (b.text || '').replace(/\t/g, '    ').replace(/\s+$/, '').split('\n').slice(0, MAX_LINES).join('\n');
    let win = codeKind(raw, lang);
    if (win === 'editor' && !lang && raw.split('\n').every((l) => !l.trim() || CLI.test(l))) win = 'terminal';
    return { win, raw, file: win === 'editor' ? fileName(raw, lang) : '', lines: raw.split('\n').map((l) => tokens(win === 'terminal' ? l.replace(/^\$\s?/, '') : l, win === 'sql')),
        out: [], head: [], rows: [], page: win === 'editor' && (lang === 'html' || /^\s*<(!doctype|html|div|h1|form|body)/i.test(raw)) ? pageItems(raw) : [] };
}

/** An untagged block straight after some code is what that code printed. */
const isOutput = (b: StoryBlock) => /^(text|output|console-output|)$/.test((b.language || '').toLowerCase()) && codeKind(b.text || '', '') === 'editor'
    && !/^\s*(def |class |import |from \w+ import|<\w|@|const |let |function |apiVersion|\w+\s*=\s)/m.test(b.text || '');

export function buildExample(src: StorySource, words: ExampleWords = ENGLISH): PracticalExample {
    const title = clean(src.title || '') || '…';
    let blocks: StoryBlock[] = (src.blocks || []).filter((b) => !isFilm(b));
    if (!blocks.length) {
        if (src.text) blocks = [{ kind: 'paragraph', text: src.text }];
        if (src.steps?.length) blocks.push({ kind: 'list', ordered: true, items: src.steps });
        if (src.example) blocks.push({ kind: 'paragraph', text: src.example });
    }
    const all = [title, ...blocks.map((b) => [b.text, ...(b.items || [])].join(' '))].join(' ');
    const tool = toolFor(all);

    // ---- the page's own work, in order -------------------------------------------------
    interface Job { code: Code; lead: string; label: string; at: number }
    const jobs: Job[] = [];
    let heading = '', said = '', goal = '', gap = 9;
    for (const b of blocks) {
        gap += 1;
        const last = jobs[jobs.length - 1];
        if (b.kind === 'heading') { heading = clean(b.text || ''); said = ''; gap = 9; }
        else if (b.kind === 'paragraph' || b.kind === 'note') {
            const ss = sentences(b.text || '');
            if (!ss.length) continue;
            // the goal is how the page OPENS; "Add this:" introduces code and a later sentence is out of context
            if (!goal && !jobs.length) goal = ss.find((x) => !x.endsWith(':')) || '';
            said = ss[ss.length - 1]!;
        } else if (b.kind === 'table' && last && gap <= 2 && last.code.win === 'sql' && !last.code.rows.length) { last.code.head = (b.head || []).map(clean); last.code.rows = (b.rows || []).map((r) => r.map(clean)); }
        else if (b.kind === 'code' && b.text?.trim()) {
            if (last && gap <= 2 && !last.code.out.length && isOutput(b)) { last.code.out = b.text.replace(/\t/g, '    ').replace(/\s+$/, '').split('\n').slice(0, 40); continue; }
            const code = toCode(b);
            // an untagged block of plain commands after a terminal step is more of the same terminal
            if (last?.code.win === 'terminal' && !b.language && code.win === 'editor' && code.raw.split('\n').every((l) => !l.trim() || /^(#|[a-z][\w./-]*(\s+[^=({]|$))/.test(l))) { code.win = 'terminal'; code.file = ''; }
            // two listings under one heading are two steps: the second is named by its own sentence
            jobs.push({ code, lead: said || heading || title, label: heading && !jobs.some((j) => j.label === heading) ? heading : said || code.raw.split('\n').find((l) => l.trim() && !/^\s*#/.test(l))?.trim() || heading || title, at: blocks.indexOf(b) });
            gap = 0; said = '';
        }
    }
    // The longest listings on a page are reference material; the steps come first.
    const chosen = jobs.slice(0, MAX_CODES);
    const ordered = blocks.filter((b) => b.kind === 'list' && (b.items?.length || 0) > 1);
    const procedure = (ordered.find((b) => b.ordered) || (chosen.length ? undefined : [...ordered].sort((a, b) => (b.items!.length - a.items!.length))[0]))?.items?.map(clean).filter(Boolean) || [];

    // FEW LISTINGS, MANY STEPS: a page with one command and ten sections is a procedure too, so its
    // own numbered steps (or its sections) are carried out around the code, in the page's order.
    const acts: Array<{ at: number; job?: Job; text?: string; label?: string }> = chosen.map((job) => ({ at: job.at, job }));
    if (chosen.length && chosen.length < 4) {
        const numbered: typeof acts = [], sections: typeof acts = [];
        let head = '', from = 0, told = true;
        const coded = (a: number) => { let z = a; while (z < blocks.length && blocks[z]!.kind !== 'heading') z += 1; return chosen.some((j) => j.at >= a && j.at < z); };
        blocks.forEach((b, at) => {
            if (b.kind === 'heading') { head = clean(b.text || ''); from = at + 1; told = coded(from); return; }
            if (b.kind === 'list' && b.ordered) for (const x of b.items!) if (clean(x)) numbered.push({ at, text: clean(x) });
            const first = b.kind === 'list' ? clean(b.items?.[0] || '') : b.kind === 'code' || b.kind === 'table' ? '' : sentences(b.text || '').find((x) => !x.endsWith(':')) || '';
            if (told || !head || first.length < 13 || first === goal) return;
            told = true; sections.push({ at, text: `${stop(head)} ${first}`, label: head });
        });
        const pool = numbered.length > 1 ? numbered : sections, room = 10 - chosen.length;
        // more than fit: spread over the whole page rather than only its beginning (numbered steps stay in a row)
        const take = pool.length <= room ? pool : pool === numbered ? pool.slice(0, room) : Array.from({ length: room }, (_, i) => pool[Math.floor((i * pool.length) / room)]!);
        acts.push(...take);
        acts.sort((a, b) => a.at - b.at);      // stable: the items of one list keep their order
    }
    const mixed = acts.length > chosen.length;

    const steps: string[] = [];
    const beats: ExampleBeat[] = [];
    const say = (kind: ExampleKind, caption: string, extra: Partial<ExampleBeat> = {}) => beats.push({ kind, caption, dur: spokenSeconds(caption), step: steps.length - 1, ...extra });
    say('task', `${fill(words.task, title.replace(/[.。]$/, ''))}${goal && goal !== title ? ` ${stop(cut(goal, 170))}` : ''}`);

    // one listing alone is not a walk-through: the page's own points set it up
    /** Everything the page says besides its headings and code, one point at a time. */
    const everything = () => blocks.filter((b) => b.kind !== 'heading' && b.kind !== 'code')
        .flatMap((b) => (b.kind === 'table' ? (b.rows || []).map((r) => r.filter(Boolean).join(': ')) : b.items || sentences(b.text || ''))).map(clean).filter((x) => x.length > 12 && x !== goal);
    const points = procedure.length > 1 || chosen.length > 1 ? procedure : ordered[0] ? ordered[0].items!.map(clean).filter(Boolean) : everything().slice(0, 4);
    if (chosen.length) {
        if (points.length > 1 && !mixed) say('plan', `${words.plan} ${stop(cut(points.slice(0, 4).join('; '), 190))}`, { items: points.slice(0, 6) });
        for (const act of acts) {
            if (!act.job) {
                steps.push(cut((act.label || act.text!).replace(/\s*[:.;,]$/, ''), 60));
                say('do', stop(cut(act.text!, 210)), { object: named(act.text!, 1)[0] || null, note: act.text! });
                continue;
            }
            const { code, lead, label } = act.job;
            steps.push(cut(label.replace(/\s*[:.]$/, ''), 60));
            const how = code.win === 'terminal' ? words.command : code.win === 'sql' ? words.query : words.file;
            say('write', `${stop(cut(lead, 150))} ${how}`, { code });
            const notes = remarks(code).slice(0, chosen.length > 3 ? 1 : 2);
            for (const r of notes) say('look', fill(words.look, stop(r.note)), { code, line: r.line, note: r.note });
            const cols = code.win === 'sql' ? (code.head.length ? code.head : columnsOf(code.raw)) : [];
            if (code.out.length) say('run', words.result, { code, view: 'out' });
            else if (cols.length) { code.head = cols.slice(0, 6); say('run', fill(words.columns, code.head.join(', ')), { code, view: 'grid' }); }
            else if (code.page.length > 1) say('run', words.page, { code, view: 'page' });
        }
        // over the cap: the extra remarks go first, never a command or its result
        while (beats.length > MAX_BEATS - 1) {
            const i = beats.map((b) => b.kind).lastIndexOf('look');
            if (i < 0) break;
            beats.splice(i, 1);
        }
    } else {
        let list = procedure;
        if (list.length < 4) {   // too little to be a walk-through: the page's other points follow
            const more = everything().filter((x) => !list.includes(x));
            list = [...list, ...more].slice(0, Math.max(5, list.length));
        }
        for (const item of list.slice(0, MAX_DO)) {
            steps.push(cut(item.replace(/\s*[:.;,]$/, ''), 60));
            say('do', stop(cut(item, 210)), { object: named(item, 1)[0] || null, note: item });
        }
    }
    say('done', words.done);

    let objects = named(`${title} ${title} ${all}`, 3);
    if (objects.length < 2) objects = [...objects, ...fallbackObjects(title).filter((o) => !objects.some((x) => x.id === o.id))].slice(0, 3);
    let vw = W;

    /* ------------------------------------------------------------ *
     * Drawing
     * ------------------------------------------------------------ */
    const narrow = () => vw < W;
    const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif', MONO = 'ui-monospace, "Cascadia Code", Consolas, monospace';
    /** Words that always fit: wrapped to a width in pixels, the last line ellipsed. */
    function words2(g: Gfx, s: string, w: number, size: number, max: number, weight = 600): string[] {
        g.ctx.font = `${weight} ${size}px ${FONT}`;
        const out: string[] = []; let line = '';
        const wide = (x: string) => g.ctx.measureText(x).width > w;
        const parts = (s.match(CJK) || []).length > s.length / 3 ? Array.from(s) : s.split(' ').map((x, i) => (i ? ` ${x}` : x));
        for (const p of parts) {
            if (line && wide(line + p)) { out.push(line.trim()); line = p.trim(); } else line += p;
            while (wide(line) && line.length > 1) { let n = line.length - 1; while (n > 1 && wide(line.slice(0, n))) n -= 1; out.push(line.slice(0, n)); line = line.slice(n); }
        }
        if (line.trim()) out.push(line.trim());
        if (out.length > max) { out.length = max; let l = out[max - 1]!; while (l.length > 1 && wide(`${l}…`)) l = l.slice(0, -1); out[max - 1] = `${l}…`; }
        return out;
    }
    function label(g: Gfx, s: string, x: number, y: number, w: number, size: number, max = 1, o: { color?: string; weight?: number; center?: boolean } = {}) {
        const rtl = RTL.test(s), lines = words2(g, s, w, size, max, o.weight ?? 600);
        g.ctx.direction = rtl ? 'rtl' : 'ltr';
        lines.forEach((l, i) => g.text(l, o.center ? x + w / 2 : rtl ? x + w : x, y + i * (size + 5), { size, weight: o.weight ?? 600, color: o.color, align: o.center ? 'center' : rtl ? 'right' : 'left' }));
        g.ctx.direction = 'ltr';
        return lines.length * (size + 5);
    }
    const INK = ['#e2e8f0', '#93c5fd', '#86efac', '#94a3b8', '#fdba74'];

    function hand(g: Gfx, x: number, y: number, press: number) {
        const { ctx } = g;
        if (press > 0 && press < 1) { ctx.strokeStyle = withAlpha('#ffffff', 1 - press); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 6 + press * 22, 0, 7); ctx.stroke(); }
        ctx.save(); ctx.translate(x, y); ctx.beginPath();
        [[0, 0], [0, 21], [5, 16.5], [9, 25], [13, 23], [9, 15], [16, 15]].forEach(([a, b], i) => (i ? ctx.lineTo(a!, b!) : ctx.moveTo(a!, b!)));
        ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
    }

    const area = () => (narrow() ? { x: 14, y: 60, w: vw - 28, h: H - 74 } : { x: 226, y: 62, w: W - 250, h: H - 78 });

    function rail(g: Gfx, beat: ExampleBeat, k: number) {
        if (narrow() || !steps.length) return;
        g.rr(24, 62, 190, H - 78, 12); g.fillStroke(withAlpha(g.c.a1, 0.07), g.c.line, 1);
        label(g, words.steps, 40, 82, 160, 14, 1, { weight: 800, color: g.c.soft });
        const lh = Math.min(62, (H - 126) / steps.length);
        steps.forEach((s, i) => {
            const y = 106 + i * lh, on = beat.step === i && beat.kind !== 'done', ok = beat.step > i || beat.kind === 'done';
            if (on) { g.rr(30, y - 6, 178, lh - 4, 8); g.fillStroke(withAlpha(g.c.a1, 0.2), g.c.a1, 1.5); }
            g.ctx.beginPath(); g.ctx.arc(48, y + 11, 11, 0, 7); g.fillStroke(ok ? g.c.good : on ? g.c.a1 : g.c.body, '', 0);
            g.text(ok ? '✓' : String(i + 1), 48, y + 12, { size: 12, weight: 800, color: ok || on ? '#ffffff' : g.c.soft });
            label(g, s, 66, y + 7, 138, 12.5, lh > 44 ? 2 : 1, { weight: on ? 700 : 500, color: on || ok ? undefined : g.c.soft });
        });
        void k;
    }

    function frameBox(g: Gfx, a: { x: number; y: number; w: number; h: number }, name: string, color: string, body: string) {
        g.shadow(true); g.rr(a.x, a.y, a.w, a.h, 12); g.fillStroke(body, g.c.bodyEdge, 1.5); g.shadow(false);
        g.ctx.save(); g.rr(a.x, a.y, a.w, a.h, 12); g.ctx.clip(); g.ctx.fillStyle = color; g.ctx.fillRect(a.x, a.y, a.w, 32); g.ctx.restore();
        ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.ctx.fillStyle = c; g.ctx.beginPath(); g.ctx.arc(a.x + 18 + i * 16, a.y + 16, 5, 0, 7); g.ctx.fill(); });
        label(g, name, a.x + 76, a.y + 16, a.w - 152, 13.5, 1, { weight: 700, color: '#ffffff', center: true });
        return { x: a.x, y: a.y + 32, w: a.w, h: a.h - 32 };
    }

    /** Code in a box: `show` characters of it typed, scrolled so the caret (or `focus`) stays in view. */
    function code(g: Gfx, c: Code, b: { x: number; y: number; w: number; h: number }, show: number, t: number, focus = -1) {
        // a short command is written large; a long listing at the normal size
        const longest = Math.max(...c.lines.map((l) => l.reduce((m, x) => m + x.s.length, 0))), roomy = (z: number) => (longest + 5) * z * 0.6 < b.w - 40;
        const size = c.lines.length <= 4 && roomy(19) ? 19 : c.lines.length <= 7 && roomy(16.5) ? 16.5 : narrow() ? 15 : 14.5, lh = size * 1.42, num = c.win === 'editor' ? 36 : c.win === 'terminal' ? 22 : 12;
        const { ctx } = g; const font = `500 ${size}px ${MONO}`;
        ctx.font = font; const cw = ctx.measureText('0').width, cols = Math.max(12, Math.floor((b.w - num - 22) / cw)), fits = Math.max(1, Math.floor((b.h - 12) / lh));
        // visual rows: one source line may take several
        const rows: Array<{ toks: Tok[]; line: number; first: boolean }> = [];
        c.lines.forEach((toks, line) => {
            let row: Tok[] = [], used = 0, first = true;
            for (const tk of toks) {
                let s = tk.s;
                while (used + s.length > cols) { const n = cols - used; row.push({ s: s.slice(0, n), c: tk.c }); rows.push({ toks: row, line, first }); first = false; s = s.slice(n); row = [{ s: '  ', c: 0 }]; used = 2; }
                if (s) { row.push({ s, c: tk.c }); used += s.length; }
            }
            rows.push({ toks: row, line, first });
        });
        const total = rows.reduce((n, r) => n + r.toks.reduce((m, x) => m + x.s.length, 0) + 1, 0);
        let left = Math.ceil(total * clamp(show)), at = 0;
        { let n = left; for (let i = 0; i < rows.length; i += 1) { at = i; n -= rows[i]!.toks.reduce((m, x) => m + x.s.length, 0) + 1; if (n <= 0) break; } }
        const eye = focus >= 0 ? Math.max(0, rows.findIndex((r) => r.line === focus)) : at;
        const top = Math.max(0, Math.min(rows.length - fits, eye - (focus >= 0 ? Math.floor(fits / 3) : fits - 2)));
        ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip();
        rows.forEach((r, i) => {
            const y = b.y + 16 + (i - top) * lh, len = r.toks.reduce((m, x) => m + x.s.length, 0) + 1;
            const mine = left; left -= len;
            if (mine <= 0 || i < top || i >= top + fits + 1) return;
            const lit = focus >= 0 && r.line === focus;
            if (lit) { g.rr(b.x + 4, y - lh / 2, b.w - 8, lh, 4); g.fillStroke(withAlpha('#facc15', 0.22 + 0.08 * Math.sin(t * 3)), '#facc15', 1.2); }
            if (r.first) {
                if (c.win === 'editor') g.text(String(r.line + 1), b.x + num - 12, y, { size: 11.5, mono: true, color: '#64748b', align: 'right', weight: 500 });
                if (c.win === 'terminal' && !/\\\s*$/.test(c.lines[r.line - 1]?.map((x) => x.s).join('') || '') && r.toks.length && !/^[\s#]/.test(r.toks[0]!.s)) g.text('$', b.x + 12, y, { size, mono: true, color: '#34d399', weight: 700 });
            }
            ctx.font = font; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            let x = b.x + num, n = mine;
            for (const tk of r.toks) {
                const s = tk.s.slice(0, Math.max(0, n)); n -= tk.s.length;
                if (!s) break;
                ctx.globalAlpha = focus >= 0 && !lit ? 0.5 : 1; ctx.fillStyle = INK[tk.c]!; ctx.fillText(s, x, y); x += ctx.measureText(s).width;
            }
            ctx.globalAlpha = 1;
            if (i === at && focus < 0 && (show < 1 || Math.sin(t * 6) > 0)) { ctx.fillStyle = '#f8fafc'; ctx.fillRect(x + 1, y - 8, 2.2, 16); }
        });
        ctx.restore();
    }

    function write(g: Gfx, b: ExampleBeat, k: number, t: number) {
        const c = b.code!, a = area();
        const typing = clamp((k - 0.05) / 0.68), typed = b.kind === 'write' ? typing : 1;
        const name = c.win === 'terminal' ? 'student@lab: ~' : c.win === 'sql' ? `${tool && ['snowflake', 'postgres', 'dbt', 'soc', 'spark', 'fabric'].includes(tool.id) ? tool.name : 'SQL'} · query.sql` : c.file;
        const result = b.kind === 'run' ? seg(k, 0.18, 0.42) : 0;
        if (b.view === 'page' && result > 0.02) {   // the browser slides over the editor
            const f0 = frameBox(g, a, name, '#334155', '#0f172a'); code(g, c, { x: f0.x, y: f0.y + 6, w: f0.w, h: f0.h - 10 }, 1, t);
            const p = frameBox(g, { x: a.x + 26, y: a.y + 40 + (1 - result) * a.h, w: a.w - 40, h: a.h - 50 }, 'http://localhost', '#2563eb', '#ffffff');
            let y = p.y + 24;
            c.page.forEach((it, i) => {
                if (k < 0.36 + i * 0.06 || y > a.y + a.h - 22 || y > H - 24) return;
                const x = p.x + 24, w = p.w - 48;
                if (/^h/.test(it.tag)) y += label(g, it.text, x, y, w, it.tag === 'h1' ? 22 : 18, 1, { weight: 800, color: '#0f172a' }) + 8;
                else if (it.tag === 'button') { g.rr(x, y - 12, Math.min(w, 170), 28, 7); g.fillStroke('#2563eb', ''); label(g, it.text, x + 6, y + 2, Math.min(w, 170) - 12, 14, 1, { color: '#fff', center: true }); y += 38; }
                else if (it.tag === 'input') { g.rr(x, y - 12, Math.min(w, 280), 28, 6); g.fillStroke('#fff', '#94a3b8', 1.5); label(g, it.text, x + 10, y + 2, Math.min(w, 260), 13.5, 1, { color: '#64748b', weight: 500 }); y += 38; }
                else if (it.tag === 'img') { g.rr(x, y - 12, 90, 44, 6); g.fillStroke('#dbeafe', '#93c5fd', 1); label(g, it.text, x + 4, y + 10, 82, 11.5, 1, { color: '#1e40af', center: true }); y += 54; }
                else { if (it.tag === 'li') { g.ctx.fillStyle = '#334155'; g.ctx.beginPath(); g.ctx.arc(x + 5, y, 3, 0, 7); g.ctx.fill(); } y += label(g, it.text, x + (it.tag === 'li' ? 16 : 0), y, w - 16, 15, 1, { color: it.tag === 'a' ? '#1d4ed8' : '#334155', weight: 500 }) + 6; }
            });
            return;
        }
        const f = frameBox(g, a, name, c.win === 'sql' ? '#6d28d9' : c.win === 'terminal' ? '#1f2937' : '#334155', '#0f172a');
        const split = result * (b.view === 'grid' ? 0.52 : 0.55);
        const barH = c.win === 'terminal' ? 0 : 36;
        const upper = { x: f.x, y: f.y + barH + 4, w: f.w, h: (f.h - barH - 8) * (1 - split) };
        code(g, c, upper, typed, t, b.kind === 'look' ? b.line! : -1);
        const running = b.kind === 'run';
        if (barH) {   // the toolbar with its button: pressed by the hand on a run, "saved" after typing
            g.ctx.fillStyle = '#1e293b'; g.ctx.fillRect(f.x, f.y, f.w, barH);
            const bx = f.x + f.w - 118, saved = b.kind === 'write' && c.win === 'editor' && k > 0.78;
            g.rr(bx, f.y + 5, 104, 26, 6); g.fillStroke(running || c.win === 'sql' || saved ? '#15803d' : '#475569', running && k < 0.25 ? '#fff' : '', 1.5);
            label(g, saved ? `✓ ${words.saved}` : `▶ ${words.run}`, bx + 5, f.y + 18, 94, 13, 1, { weight: 800, color: '#fff', center: true });
        }
        const y0 = upper.y + upper.h + 4, h0 = f.y + f.h - y0 - 6;
        if (result > 0 && h0 > 16) {
            const pad = { x: f.x + 8, y: y0, w: f.w - 16, h: h0 };
            g.ctx.save(); g.ctx.beginPath(); g.ctx.rect(pad.x, pad.y, pad.w, pad.h); g.ctx.clip();
            g.rr(pad.x, pad.y, pad.w, pad.h, 8); g.fillStroke('#020617', '#334155', 1.5);
            label(g, words.output, pad.x + 12, pad.y + 14, pad.w - 24, 12, 1, { weight: 800, color: '#86efac' });
            if (b.view === 'grid') {
                const n = c.head.length, cw = (pad.w - 20) / n, real = c.rows.length > 0, rows = real ? c.rows.slice(0, 6) : [[], [], [], []];
                c.head.forEach((h, i) => { g.ctx.fillStyle = '#312e81'; g.ctx.fillRect(pad.x + 10 + i * cw, pad.y + 26, cw - 2, 22); label(g, h, pad.x + 16 + i * cw, pad.y + 38, cw - 14, 12.5, 1, { weight: 800, color: '#e0e7ff' }); });
                rows.forEach((r, j) => { if (k < 0.42 + j * 0.06) return; for (let i = 0; i < n; i += 1) {
                    const x = pad.x + 10 + i * cw, y = pad.y + 50 + j * 22;
                    g.ctx.fillStyle = j % 2 ? '#0f172a' : '#111c33'; g.ctx.fillRect(x, y, cw - 2, 20);
                    if (real) label(g, r[i] || '', x + 6, y + 11, cw - 14, 12.5, 1, { weight: 500, color: '#e2e8f0' });
                    else { g.rr(x + 6, y + 7, (cw - 20) * (0.45 + 0.35 * (((i * 7 + j * 3) % 5) / 5)), 6, 3); g.fillStroke('#334155', ''); }
                } });
            } else {
                const size = narrow() ? 14.5 : 13.5; g.ctx.font = `500 ${size}px ${MONO}`;
                const cols = Math.floor((pad.w - 24) / g.ctx.measureText('0').width);
                c.out.slice(0, 12).forEach((l, i) => { if (k < 0.4 + i * 0.04) return; g.text(l.length > cols ? `${l.slice(0, cols - 1)}…` : l, pad.x + 12, pad.y + 36 + i * 19, { size, mono: true, align: 'left', weight: 500, color: '#e2e8f0' }); });
            }
            g.ctx.restore();
        }
        if (b.kind === 'look' && b.note) {   // the remark, on a note pinned under the line
            const p = seg(k, 0.1, 0.3), hh = 62, yy = f.y + f.h - hh - 12;
            g.alpha(p, () => { g.shadow(true); g.rr(f.x + 18, yy + (1 - p) * 14, f.w - 36, hh, 10); g.fillStroke('#fef9c3', '#eab308', 1.5); g.shadow(false);
                label(g, b.note!, f.x + 32, yy + 22 + (1 - p) * 14, f.w - 64, 15, 2, { color: '#422006', weight: 600 }); });
        }
        // the hand: to Run, press, away
        if (running && barH && k < 0.3) { const m = seg(k, 0, 0.13); hand(g, f.x + f.w * 0.5 + (f.w * 0.5 - 60) * m, f.y + f.h * 0.6 + (20 - f.h * 0.6) * m, clamp((k - 0.14) / 0.1)); }
        if (b.kind === 'write' && c.win === 'terminal' && k > 0.76) { const p = clamp((k - 0.76) / 0.1), x = a.x + a.w - 104, y = a.y + a.h - 46; g.rr(x, y + (p < 1 ? 3 : 0), 86, 30, 7); g.fillStroke(p < 1 ? '#22c55e' : '#334155', '#94a3b8', 1.5); g.text('Enter ↵', x + 43, y + 16 + (p < 1 ? 3 : 0), { size: 13, weight: 800, color: '#fff' }); }
    }

    function doing(g: Gfx, b: ExampleBeat, k: number, t: number) {
        const a = area(), f = frameBox(g, a, tool?.name || title, tool?.color || '#334155', g.dark ? '#162033' : '#ffffff');
        const o = b.object || objects[b.step % Math.max(1, objects.length)] || null;
        const big = narrow() ? 1.15 : 1.35, ox = f.x + (narrow() ? f.w / 2 : 150), oy = f.y + (narrow() ? 100 : f.h / 2 - 16);
        if (o) { g.glow(ox, oy, 120, o.color, 0.3); g.at(ox, oy + (1 - seg(k, 0, 0.2)) * 24, big, () => drawObject(g, o, t, 1)); g.tag(o.name, ox, oy + (narrow() ? 74 : 104)); }
        const cx = narrow() ? f.x + 20 : f.x + 290, cw = narrow() ? f.w - 40 : f.w - 314, ch = narrow() ? 118 : 190, cy = narrow() ? f.y + f.h - ch - 14 : f.y + (f.h - ch) / 2;
        const p = seg(k, 0.05, 0.3), ok = k > 0.72;
        g.alpha(p, () => {
            g.shadow(true); g.rr(cx, cy + (1 - p) * 18, cw, ch, 14); g.fillStroke(withAlpha(g.c.a1, 0.12), ok ? g.c.good : g.c.a1, 2.5); g.shadow(false);
            g.ctx.beginPath(); g.ctx.arc(cx + 30, cy + 32, 17, 0, 7); g.fillStroke(ok ? g.c.good : g.c.a1, '', 0);
            g.text(ok ? '✓' : String(b.step + 1), cx + 30, cy + 33, { size: 17, weight: 800, color: '#fff' });
            label(g, b.note || '', cx + 60, cy + 32, cw - 78, narrow() ? 17 : 18, narrow() ? 4 : 6, { weight: 650 });
        });
        if (o && !narrow()) g.arrow(ox + 84, oy, cx - 8, oy, g.c.a1, seg(k, 0.1, 0.4), t, 3);
        if (k > 0.45 && k < 0.9) { const m = seg(k, 0.45, 0.68); hand(g, cx + cw - 40 + (30 - cw + 44) * m, cy + ch - 10 + (46 - ch) * m, clamp((k - 0.7) / 0.14)); }
    }

    function card(g: Gfx, b: ExampleBeat, k: number, t: number) {
        const a = area(), full = narrow() ? a : steps.length ? a : { x: 60, y: a.y, w: W - 120, h: a.h };
        if (b.kind === 'task') {
            const n = narrow() ? Math.min(2, objects.length) : objects.length;
            g.at(full.x + 62, full.y + 96, 1.05, () => g.person(g.c.a1));
            const bx = full.x + 128, bw = full.w - 140, p = seg(k, 0, 0.18);
            g.alpha(p, () => { g.shadow(true); g.rr(bx, full.y + 14, bw, 150, 16); g.fillStroke(withAlpha(g.c.a1, 0.14), g.c.a1, 2.5); g.shadow(false);
                const h = label(g, title, bx + 20, full.y + 42, bw - 40, 21, 2, { weight: 800 });
                if (goal) label(g, goal, bx + 20, full.y + 50 + h, bw - 40, 15.5, narrow() ? 4 : 3, { weight: 500, color: g.c.soft }); });
            for (let i = 0; i < n; i += 1) { const q = seg(k, 0.2 + i * 0.12, 0.45 + i * 0.12), o = objects[i]!, x = full.x + (full.w / (n + 1)) * (i + 1), y = full.y + 262;
                g.alpha(q, () => { g.at(x, y + (1 - q) * 24, 0.95, () => drawObject(g, o, t, 1)); g.tag(o.name, x, y + 80); });
                if (i) g.arrow(x - full.w / (n + 1) + 62, y, x - 62, y, g.c.a1, q, t, 3); }
            return;
        }
        const list = b.kind === 'plan' ? b.items || [] : steps, lh = Math.min(50, (full.h - 40) / Math.max(1, list.length));
        g.shadow(true); g.rr(full.x, full.y, full.w, full.h, 14); g.fillStroke(g.dark ? '#162033' : '#ffffff', g.c.bodyEdge, 1.5); g.shadow(false);
        list.forEach((s, i) => {
            const q = seg(k, i * (0.6 / list.length), i * (0.6 / list.length) + 0.16), y = full.y + 38 + i * lh, ok = b.kind === 'done';
            g.alpha(0.15 + 0.85 * q, () => { g.ctx.beginPath(); g.ctx.arc(full.x + 36, y, 14, 0, 7); g.fillStroke(ok ? g.c.good : g.c.a1, '', 0); g.text(ok ? '✓' : String(i + 1), full.x + 36, y + 1, { size: 14, weight: 800, color: '#fff' });
                label(g, s, full.x + 62, y, full.w - (ok && !narrow() ? 200 : 84), 16.5, 1, { weight: 650 }); });
        });
        if (b.kind === 'done' && !narrow()) { g.glow(full.x + full.w - 80, full.y + full.h - 90, 90, g.c.good, 0.4); g.at(full.x + full.w - 80, full.y + full.h - 90, 1 + 0.05 * Math.sin(t * 3), () => g.check(g.c.good)); }
    }

    function draw(g: Gfx, f: Frame) {
        const b = beats[f.beat];
        if (!b) return;
        const k = clamp(f.k);
        g.rr(14, 14, vw - 28, 34, 10); g.fillStroke(withAlpha(g.c.a1, 0.14), withAlpha(g.c.a1, 0.45), 1.5);
        label(g, narrow() && b.step >= 0 && b.kind !== 'done' ? `${b.step + 1}/${steps.length} · ${steps[b.step]}` : title, 28, 32, vw - 56, 16, 1, { weight: 800, center: true });
        rail(g, b, k);
        if (b.kind === 'write' || b.kind === 'run' || b.kind === 'look') write(g, b, k, f.t);
        else if (b.kind === 'do') doing(g, b, k, f.t);
        else card(g, b, k, f.t);
        g.ctx.fillStyle = g.c.a1; g.ctx.fillRect(14, H - 7, (vw - 28) * ((f.beat + k) / beats.length), 4);
    }

    return { beats, steps, tool, draw, setWidth(w: number) { vw = w; } };
}
