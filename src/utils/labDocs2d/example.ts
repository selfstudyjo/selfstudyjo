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
import { Gfx, W, H, withAlpha, type Beat, type Explainer, type Frame } from './explainers';
import { toolFor, type Tool } from './scenes';
import { sentences, clean, ended, fallbackObjects, namedObjects, teller, type StorySource } from './story';
import { isFilm, type StoryBlock } from './storyBlocks';
import { columnsOf, drawCodeStage, drawingKit, isOutput, toCode, type Code, type CodeBeat } from './codeStage';
import { CODE_ENGLISH, explainCode, type CodeWords } from './explainCode';
import { drawSlide, type Slide, type SlideKind } from './slides';
import { clamp, compose, phrases, placed, portions, spokenSeconds } from './timing';

export { NARROW, columnsOf, pageItems, tokens } from './codeStage';

/** The narrator's fixed sentences, already in the reader's language. {v0} is filled here. */
export interface ExampleWords {
    task: string; plan: string; command: string; query: string; file: string; result: string;
    columns: string; look: string; page: string; done: string; run: string; saved: string; output: string; steps: string; code: CodeWords;
}
export const ENGLISH: ExampleWords = {
    task: 'Practical example: {v0}.', plan: 'This is our plan.',
    command: 'We type the command in the terminal and press Enter.', query: 'We write the query in the editor.',
    file: 'We write the code in the file and save it.', result: 'We run it and read the result.',
    columns: 'We run the query. The result has these columns: {v0}.', look: 'Look at the highlighted line: {v0}',
    page: 'We open the page in the browser and check what the user sees.', done: 'Done. These are the steps we followed. Now try it yourself.',
    run: 'Run', saved: 'Saved', output: 'Output', steps: 'Steps', code: CODE_ENGLISH,
};

export type ExampleKind = 'task' | 'plan' | 'write' | 'run' | 'look' | 'do' | 'done';
export interface ExampleBeat extends Beat { kind: ExampleKind; step: number; code?: Code; view?: CodeBeat['view']; stage?: CodeBeat; slide?: Slide }
export interface PracticalExample extends Explainer { beats: ExampleBeat[]; steps: string[]; tool: Tool | null; setWidth(w: number): void }

const MAX_CODES = 14, MAX_DO = 16;
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : s);
const stop = (raw: string, s = raw.replace(/[;,،]\s*$/, '')) => (/[.!?:…。！？؟]$/.test(s) ? s.replace(/:$/, '.') : `${s}.`);
const fill = (tpl: string, v: string) => tpl.replace('{v0}', () => v);

/** The author's own comments about a line: what the "look" beats say. */
function remarks(code: Code): Array<{ line: number; note: string }> {
    const src = code.raw.split('\n'); const out: Array<{ line: number; note: string }> = [];
    src.forEach((l, i) => {
        const m = l.match(/(^|\s)(?:#|\/\/|--)\s+(.{12,150})$/);
        if (!m || /[{}<>]|^[-=*#]+/.test(m[2]!) || m[2]!.trim().split(/\s+/).length < 3) return;
        // a comment on its own line is spoken while the lines under it are typed (explainCode)
        if (l.slice(0, m.index! + m[1]!.length).trim()) out.push({ line: i, note: m[2]!.trim() });
    });
    return out;
}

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
            jobs.push({ code, lead: said || heading || title, label: heading && !jobs.some((j) => j.label === heading) ? heading : said || code.raw.split('\n').find((l) => l.trim())?.trim().replace(/^(?:#+|--|\/\/)\s*(?:\d+[.)]\s*)?/, '') || heading || title, at: blocks.indexOf(b) });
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
        const pool = numbered.length > 1 ? numbered : sections, room = 16 - chosen.length;
        // more than fit: spread over the whole page rather than only its beginning (numbered steps stay in a row)
        const take = pool.length <= room ? pool : pool === numbered ? pool.slice(0, room) : Array.from({ length: room }, (_, i) => pool[Math.floor((i * pool.length) / room)]!);
        acts.push(...take);
        acts.sort((a, b) => a.at - b.at);      // stable: the items of one list keep their order
    }
    const mixed = acts.length > chosen.length;

    const steps: string[] = [];
    const beats: ExampleBeat[] = [];
    const say = (kind: ExampleKind, caption: string, extra: Partial<ExampleBeat> = {}) => beats.push({ kind, caption, dur: spokenSeconds(caption), step: steps.length - 1, ...extra });
    let objects = namedObjects(`${title} ${title} ${all}`, 3);
    if (objects.length < 2) objects = [...objects, ...fallbackObjects(title).filter((o) => !objects.some((x) => x.id === o.id))].slice(0, 3);
    const { make } = teller(objects);
    const slide = (kind: SlideKind, caption: string, parts: string[], marks: number[], extra: Partial<Slide> = {}) => make(kind, caption, parts, marks, `${caption} ${title}`, extra);
    /** One step in full: a long one takes several moments, never an ellipsis. */
    const act = (text: string) => { for (const p of portions([ended(text)], 240)) { const parts = phrases(p); say('do', p, { slide: slide('phrases', p, parts, placed(p, parts)) }); } };
    const task = fill(words.task, title.replace(/[.。]$/, ''));
    say('task', task, { slide: slide('title', task, [title], [0]) });
    if (goal && goal !== title) for (const p of portions([stop(goal)], 240)) { const parts = phrases(p); say('task', p, { slide: slide('phrases', p, parts, placed(p, parts)) }); }

    // one listing alone is not a walk-through: the page's own points set it up
    /** Everything the page says besides its headings and code, one point at a time. */
    const everything = () => blocks.filter((b) => b.kind !== 'heading' && b.kind !== 'code')
        .flatMap((b) => (b.kind === 'table' ? (b.rows || []).map((r) => r.filter(Boolean).join(': ')) : b.items || sentences(b.text || ''))).map(clean).filter((x) => x.length > 12 && x !== goal);
    const points = procedure.length > 1 || chosen.length > 1 ? procedure : ordered[0] ? ordered[0].items!.map(clean).filter(Boolean) : everything().slice(0, 4);
    if (chosen.length) {
        if (points.length > 1 && !mixed) {
            for (let p = 0; p < Math.min(points.length, 10); p += 5) { const list = points.slice(p, p + 5), c = compose([...(p ? [] : [words.plan]), ...list.map(ended)]); say('plan', c.caption, { slide: slide('timeline', c.caption, list, p ? c.marks : c.marks.slice(1), { numbered: true, first: p, model: '' }) }); }
        }
        let told = '';
        for (const item of acts) {
            if (!item.job) {
                steps.push(cut((item.label || item.text!).replace(/\s*[:.;,]$/, ''), 60));
                act(item.text!);
                continue;
            }
            const { code, lead, label } = item.job;
            steps.push(cut(label.replace(/\s*[:.]$/, ''), 60));
            const how = code.win === 'terminal' ? words.command : code.win === 'sql' ? words.query : words.file;
            const parts = explainCode(code.raw, code.win, words.code, columnsOf, 14, code.lang);
            parts.forEach((p, n) => {      // the first part says why and where; every part says what it does
                const intro = n || told === lead + how ? '' : `${stop(lead)} ${how} `, caption = intro + p.say;
                say('write', caption, { code, stage: { mode: 'write', code, from: p.from, to: p.to, lead: intro.length / caption.length, secs: spokenSeconds(p.say) } });
            });
            told = lead + how;
            for (const r of remarks(code).slice(0, 3)) say('look', fill(words.look, stop(r.note)), { code, stage: { mode: 'look', code, line: r.line, note: r.note } });
            const cols = code.win === 'sql' ? (code.head.length ? code.head : columnsOf(code.raw)) : [];
            if (code.out.length) {
                const said = code.out.map((x) => x.trim()).filter(Boolean), short = said.length <= 3 && said.join(' ').length < 120;
                say('run', short ? `${words.result} ${ended(fill(words.code.prints, said.join('; ')))}` : words.result, { code, view: 'out', stage: { mode: 'run', code, view: 'out' } });
            }
            else if (cols.length) { code.head = cols.slice(0, 6); const row = code.rows[0]?.filter(Boolean).join(', '); say('run', `${fill(words.columns, code.head.join(', '))}${row ? ` ${fill(words.code.row, row)}` : ''}`, { code, view: 'grid', stage: { mode: 'run', code, view: 'grid' } }); }
            else if (code.page.length > 1) say('run', words.page, { code, view: 'page', stage: { mode: 'run', code, view: 'page' } });
        }
    } else {
        let list = procedure;
        if (list.length < 4) {   // too little to be a walk-through: the page's other points follow
            const more = everything().filter((x) => !list.includes(x));
            list = [...list, ...more].slice(0, Math.max(5, list.length));
        }
        for (const item of list.slice(0, MAX_DO)) {
            steps.push(cut(item.replace(/\s*[:.;,]$/, ''), 60));
            act(item);
        }
    }
    {   // every step named once more and ticked as it is named
        const list = steps.slice(0, 12), c = compose([...list.map(ended), words.done]);
        say('done', c.caption, { slide: slide('recap', c.caption, list, c.marks.slice(0, -1), { model: '' }) });
    }

    let vw = W;

    const kit = drawingKit(() => vw), { narrow, label } = kit, tone = tool && !/^#(231f20|092e20|3b3b3b)$/.test(tool.color) ? tool.color : '#6366f1';
    /** The steps of the job down the side, the one being done lit; it scrolls when there are many. */
    function rail(g: Gfx, beat: ExampleBeat) {
        g.rr(14, 62, 196, H - 78, 12); g.fillStroke(withAlpha(g.c.a1, 0.07), g.c.line, 1);
        label(g, words.steps, 30, 82, 160, 14, 1, { weight: 800, color: g.c.soft });
        const room = 7, first = Math.max(0, Math.min(steps.length - room, beat.step - 3)), seen = steps.slice(first, first + room), lh = Math.min(62, (H - 126) / seen.length);
        seen.forEach((s, j) => {
            const i = j + first, y = 106 + j * lh, on = beat.step === i, ok = beat.step > i;
            if (on) { g.rr(20, y - 6, 184, lh - 4, 8); g.fillStroke(withAlpha(g.c.a1, 0.2), g.c.a1, 1.5); }
            g.ctx.beginPath(); g.ctx.arc(38, y + 11, 11, 0, 7); g.fillStroke(ok ? g.c.good : on ? g.c.a1 : g.c.body, '', 0);
            g.text(ok ? '✓' : String(i + 1), 38, y + 12, { size: 12, weight: 800, color: ok || on ? '#ffffff' : g.c.soft });
            label(g, s, 56, y + 7, 144, 12.5, lh > 44 ? 2 : 1, { weight: on ? 700 : 500, color: on || ok ? undefined : g.c.soft });
        });
    }

    function draw(g: Gfx, f: Frame) {
        const b = beats[f.beat];
        if (!b) return;
        const k = clamp(f.k), side = !narrow() && steps.length > 0 && b.step >= 0 && b.kind !== 'done';
        g.rr(14, 14, vw - 28, 34, 10); g.fillStroke(withAlpha(tone, 0.16), withAlpha(tone, 0.5), 1.5);
        label(g, narrow() && b.step >= 0 && b.kind !== 'done' ? `${b.step + 1}/${steps.length} · ${steps[b.step]}` : title, 28, 32, vw - 56, 16, 1, { weight: 800, center: true });
        if (side) rail(g, b);
        if (b.stage) drawCodeStage(kit, g, b.stage, k, f.t, narrow() ? { x: 14, y: 60, w: vw - 28, h: H - 74 } : { x: 222, y: 62, w: W - 236, h: H - 78 }, tool, words);
        else if (b.slide) { const dx = side ? 200 : 0; g.ctx.save(); g.ctx.translate(dx, 0); drawSlide(kit, g, b.slide, k, f.t, vw - dx, tone); g.ctx.restore(); }
        g.ctx.fillStyle = tone; g.ctx.fillRect(14, H - 7, (vw - 28) * ((f.beat + k) / beats.length), 4);
    }

    return { beats, steps, tool, draw, setWidth(w: number) { vw = w; } };
}
