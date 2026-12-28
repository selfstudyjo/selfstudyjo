/**
 * THE CODE STAGE: a terminal, a query editor, a file editor and a browser, drawn once and
 * shared by the lesson (story.ts) and the practical example (example.ts).
 *
 * A listing is typed PART BY PART (explainCode.ts): the part whose sentence is being
 * spoken is typed under a light, at exactly the pace of the voice, and what was typed
 * before stays on screen, dimmed. Nothing is typed that is not being explained.
 */
import { Gfx, W, H, ease, withAlpha } from './explainers';
import { codeKind, type Tool } from './scenes';
import type { StoryBlock } from './storyBlocks';
import { clamp } from './timing';

export type Win = 'terminal' | 'sql' | 'editor';
export interface Tok { s: string; c: 0 | 1 | 2 | 3 | 4 }
export interface PageItem { tag: string; text: string }
export interface Code { win: Win; lang: string; file: string; raw: string; lines: Tok[][]; out: string[]; head: string[]; rows: string[][]; page: PageItem[] }
/** One moment of the stage. `from..to` is the part being typed; `lead` is where in the sentence it starts. */
export interface CodeBeat { mode: 'write' | 'run' | 'look'; code: Code; from?: number; to?: number; lead?: number; secs?: number; line?: number; note?: string; view?: 'out' | 'grid' | 'page' }
export interface StageWords { run: string; saved: string; output: string }

const MAX_LINES = 90;
/** A phone gets a narrower stage with larger words instead of a shrunken desktop one. */
export const NARROW = 540;
const seg = (k: number, a: number, b: number) => ease(clamp((k - a) / (b - a)));
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0e00-\u0e7f]/g;
const RTL = /[\u0590-\u08ff]/;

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

/** A line that can only be a command: this platform's own CLIs and the common ones codeKind does not list. */
const CLI = /^\s*(#|\$|\s*--?\w|(hw|claude|sre|soc|node|npx|yarn|go|make|systemctl|journalctl|ssh|scp|ping|dig|ss|ansible-\w+|molecule|flask|django-admin|pytest|mlflow|databricks|snow|fab|carla|mgr|snowsql|psql|spark-submit|hdfs|hive|kafka-[\w-]+|puppet|chef|knife|promtool|promql|amtool|java|gcloud|bq|gh|echo|export|source|touch|cp|mv|rm|find|grep|tar|tree|nano|vi|ps|top|kill|df|du|sudo|cd|ls|kubectl|docker|terraform|git|dbt|pip|npm|python3?|ansible|aws|az|airflow|helm|curl|cat|mkdir|chmod)(\s|$))/;
export function toCode(b: StoryBlock): Code {
    const lang = (b.language || '').toLowerCase(), raw = (b.text || '').replace(/\t/g, '    ').replace(/\s+$/, '').split('\n').slice(0, MAX_LINES).join('\n');
    let win = codeKind(raw, lang);
    if (win === 'editor' && !lang && raw.split('\n').every((l) => !l.trim() || CLI.test(l))) win = 'terminal';
    return { win, lang, raw, file: win === 'editor' ? fileName(raw, lang) : '', lines: raw.split('\n').map((l) => tokens(win === 'terminal' ? l.replace(/^\$\s?/, '') : l, win === 'sql')),
        out: [], head: [], rows: [], page: win === 'editor' && (lang === 'html' || /^\s*<(!doctype|html|div|h1|form|body)/i.test(raw)) ? pageItems(raw) : [] };
}

/** An untagged block straight after some code is what that code printed. */
export const isOutput = (b: StoryBlock) => /^(text|output|console-output|)$/.test((b.language || '').toLowerCase()) && codeKind(b.text || '', '') === 'editor'
    && !/^\s*(def |class |import |from \w+ import|<\w|@|const |let |function |apiVersion|\w+\s*=\s)/m.test(b.text || '');

export type Kit = ReturnType<typeof drawingKit>;
/** Words that always fit, a pointer and a window frame, for a stage of the current width. */
export function drawingKit(vw: () => number) {
    const narrow = () => vw() < W;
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

    function frameBox(g: Gfx, a: { x: number; y: number; w: number; h: number }, name: string, color: string, body: string) {
        g.shadow(true); g.rr(a.x, a.y, a.w, a.h, 12); g.fillStroke(body, g.c.bodyEdge, 1.5); g.shadow(false);
        g.ctx.save(); g.rr(a.x, a.y, a.w, a.h, 12); g.ctx.clip(); g.ctx.fillStyle = color; g.ctx.fillRect(a.x, a.y, a.w, 32); g.ctx.restore();
        ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.ctx.fillStyle = c; g.ctx.beginPath(); g.ctx.arc(a.x + 18 + i * 16, a.y + 16, 5, 0, 7); g.ctx.fill(); });
        label(g, name, a.x + 76, a.y + 16, a.w - 152, 13.5, 1, { weight: 700, color: '#ffffff', center: true });
        return { x: a.x, y: a.y + 32, w: a.w, h: a.h - 32 };
    }

    /** Code in a box, scrolled so the caret (or the line `focus`) stays in view. `show` is how much of it is
     *  typed; with a `part` it is how much of THOSE lines, everything before them being there already. */
    function code(g: Gfx, c: Code, b: { x: number; y: number; w: number; h: number }, show: number, t: number, focus = -1, part?: { from: number; to: number }, pace = 0) {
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
        const span = (a: number, z: number) => rows.reduce((n, r) => (r.line >= a && r.line <= z ? n + r.toks.reduce((m, x) => m + x.s.length, 0) + 1 : n), 0);
        // A hand types about 28 characters a second. A part too long for its sentence is not typed at a
        // speed nobody can follow: it is laid down whole and a light walks through it, line by line.
        const laid = !!part && !!pace && span(part.from, part.to) / pace > 28;
        let left = part ? span(0, part.from - 1) + Math.ceil(span(part.from, part.to) * (laid ? (show > 0 ? 1 : 0) : clamp(show))) : Math.ceil(total * clamp(show)), at = 0;
        { let n = left; for (let i = 0; i < rows.length; i += 1) { at = i; n -= rows[i]!.toks.reduce((m, x) => m + x.s.length, 0) + 1; if (n <= 0) break; } }
        const mine = rows.map((r, i) => (part && r.line >= part.from && r.line <= part.to ? i : -1)).filter((i) => i >= 0), walk = laid ? mine[Math.min(mine.length - 1, Math.floor(clamp(show) * mine.length))]! : -1;
        if (laid) at = Math.min(rows.length - 1, Math.max(walk + Math.floor(fits / 2), 0));
        const eye = focus >= 0 ? Math.max(0, rows.findIndex((r) => r.line === focus)) : at;
        const top = Math.max(0, Math.min(rows.length - fits, eye - (focus >= 0 ? Math.floor(fits / 3) : fits - 2)));
        ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip();
        rows.forEach((r, i) => {
            const y = b.y + 16 + (i - top) * lh, len = r.toks.reduce((m, x) => m + x.s.length, 0) + 1;
            const own = left; left -= len;
            if (own <= 0 || i < top || i >= top + fits + 1) return;
            const lit = focus >= 0 && r.line === focus, old = !!part && r.line < part.from;
            if (part && !old) { ctx.fillStyle = `rgba(56,189,248,${i === walk ? 0.3 : 0.1})`; ctx.fillRect(b.x + 2, y - lh / 2, b.w - 4, lh); ctx.fillStyle = '#38bdf8'; ctx.fillRect(b.x + 1, y - lh / 2, 3, lh); }
            if (lit) { g.rr(b.x + 4, y - lh / 2, b.w - 8, lh, 4); g.fillStroke(withAlpha('#facc15', 0.22 + 0.08 * Math.sin(t * 3)), '#facc15', 1.2); }
            if (r.first) {
                if (c.win === 'editor') g.text(String(r.line + 1), b.x + num - 12, y, { size: 11.5, mono: true, color: '#64748b', align: 'right', weight: 500 });
                if (c.win === 'terminal' && !/\\\s*$/.test(c.lines[r.line - 1]?.map((x) => x.s).join('') || '') && r.toks.length && !/^[\s#]/.test(r.toks[0]!.s)) g.text('$', b.x + 12, y, { size, mono: true, color: '#34d399', weight: 700 });
            }
            ctx.font = font; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            let x = b.x + num, n = own;
            for (const tk of r.toks) {
                const s = tk.s.slice(0, Math.max(0, n)); n -= tk.s.length;
                if (!s) break;
                ctx.globalAlpha = (focus >= 0 && !lit) || old ? 0.55 : laid && !old ? clamp(show * 12) * (i <= walk ? 1 : 0.8) : 1; ctx.fillStyle = INK[tk.c]!; ctx.fillText(s, x, y); x += ctx.measureText(s).width;
            }
            ctx.globalAlpha = 1;
            if (i === at && focus < 0 && !laid && (show < 1 || Math.sin(t * 6) > 0)) { ctx.fillStyle = '#f8fafc'; ctx.fillRect(x + 1, y - 8, 2.2, 16); }
        });
        ctx.restore();
    }
    return { narrow, words2, label, hand, frameBox, code, MONO };
}

/** Draws one beat of the code stage in area `a`. */
export function drawCodeStage(kit: Kit, g: Gfx, b: CodeBeat, k: number, t: number, a: { x: number; y: number; w: number; h: number }, tool: Tool | null, words: StageWords) {
    const { narrow, label, hand, frameBox, code, MONO } = kit;
        const c = b.code, lead = b.lead || 0;
        // the hand starts when its sentence does and stops with the last word
        const typed = b.mode === 'write' ? clamp((k - lead) / Math.max(0.05, 0.97 - lead)) : 1, part = b.mode === 'write' && b.to !== undefined ? { from: b.from || 0, to: b.to } : undefined;
        const more = b.mode === 'run' ? clamp((k - 0.34) / 0.58) : 0;      // how much of the result is on screen
        const name = c.win === 'terminal' ? 'student@lab: ~' : c.win === 'sql' ? `${tool && ['snowflake', 'postgres', 'dbt', 'soc', 'spark', 'fabric'].includes(tool.id) ? tool.name : 'SQL'} · query.sql` : c.file;
        const result = b.mode === 'run' ? seg(k, 0.12, 0.34) : 0;
        if (b.view === 'page' && result > 0.02) {   // the browser slides over the editor
            const f0 = frameBox(g, a, name, '#334155', '#0f172a'); code(g, c, { x: f0.x, y: f0.y + 6, w: f0.w, h: f0.h - 10 }, 1, t);
            const p = frameBox(g, { x: a.x + 26, y: a.y + 40 + (1 - result) * a.h, w: a.w - 40, h: a.h - 50 }, 'http://localhost', '#2563eb', '#ffffff');
            let y = p.y + 24;
            c.page.forEach((it, i) => {
                if (more <= i / c.page.length || y > a.y + a.h - 22 || y > H - 24) return;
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
        code(g, c, upper, typed, t, b.mode === 'look' ? b.line! : -1, part, b.secs || 0);
        const running = b.mode === 'run';
        if (barH) {   // the toolbar with its button: pressed by the hand on a run, "saved" after typing
            g.ctx.fillStyle = '#1e293b'; g.ctx.fillRect(f.x, f.y, f.w, barH);
            const bx = f.x + f.w - 118, saved = b.mode === 'write' && c.win === 'editor' && b.to === c.lines.length - 1 && typed >= 1;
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
                rows.forEach((r, j) => { if (more <= j / rows.length) return; for (let i = 0; i < n; i += 1) {
                    const x = pad.x + 10 + i * cw, y = pad.y + 50 + j * 22;
                    g.ctx.fillStyle = j % 2 ? '#0f172a' : '#111c33'; g.ctx.fillRect(x, y, cw - 2, 20);
                    if (real) label(g, r[i] || '', x + 6, y + 11, cw - 14, 12.5, 1, { weight: 500, color: '#e2e8f0' });
                    else { g.rr(x + 6, y + 7, (cw - 20) * (0.45 + 0.35 * (((i * 7 + j * 3) % 5) / 5)), 6, 3); g.fillStroke('#334155', ''); }
                } });
            } else {
                const size = narrow() ? 14.5 : 13.5; g.ctx.font = `500 ${size}px ${MONO}`;
                const cols = Math.floor((pad.w - 24) / g.ctx.measureText('0').width);
                const fits = Math.max(3, Math.floor((pad.h - 30) / 19)), shown = Math.ceil(more * c.out.length), skip = Math.max(0, shown - fits);
                c.out.slice(skip, shown).forEach((l, i) => { g.text(l.length > cols ? `${l.slice(0, cols - 1)}…` : l, pad.x + 12, pad.y + 36 + i * 19, { size, mono: true, align: 'left', weight: 500, color: '#e2e8f0' }); });
            }
            g.ctx.restore();
        }
        if (b.mode === 'look' && b.note) {   // the remark, on a note pinned under the line
            const p = seg(k, 0.1, 0.3), hh = 62, yy = f.y + f.h - hh - 12;
            g.alpha(p, () => { g.shadow(true); g.rr(f.x + 18, yy + (1 - p) * 14, f.w - 36, hh, 10); g.fillStroke('#fef9c3', '#eab308', 1.5); g.shadow(false);
                label(g, b.note!, f.x + 32, yy + 22 + (1 - p) * 14, f.w - 64, 15, 2, { color: '#422006', weight: 600 }); });
        }
        // the hand: to Run, press, away
        if (running && barH && k < 0.3) { const m = seg(k, 0, 0.13); hand(g, f.x + f.w * 0.5 + (f.w * 0.5 - 60) * m, f.y + f.h * 0.6 + (20 - f.h * 0.6) * m, clamp((k - 0.14) / 0.1)); }
        if (b.mode === 'write' && c.win === 'terminal' && b.to === c.lines.length - 1 && k > 0.93) { const p = clamp((k - 0.93) / 0.06), x = a.x + a.w - 104, y = a.y + a.h - 46; g.rr(x, y + (p < 1 ? 3 : 0), 86, 30, 7); g.fillStroke(p < 1 ? '#22c55e' : '#334155', '#94a3b8', 1.5); g.text('Enter ↵', x + 43, y + 16 + (p < 1 ? 3 : 0), { size: 13, weight: 800, color: '#fff' }); }
}
