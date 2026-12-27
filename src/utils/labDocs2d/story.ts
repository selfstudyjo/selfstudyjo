/**
 * A NARRATED LESSON FOR ANY PAGE: a lab, a definition, a lesson, a runbook.
 *
 * The page is turned into a sequence of SCENES, each with the sentence the narrator says:
 *
 *   objects  the teaching objects the sentence talks about, lit as it is spoken, with
 *            flowing arrows between them (eduObjects.ts)
 *   terminal / sql / editor
 *            the page's OWN code typed into the platform's console, query editor or file
 *            editor - verbatim, never invented, so every command shown is the real one
 *   portal   the product screen (AWS, Azure, Airflow, Jenkins, Terraform, Kubernetes...) the
 *            page is about, once, with "Try it in the playground" offered on that step
 *   board    a list from the page written out on a whiteboard, point by point
 *   dialog   a role-play: the student asks, the mentor answers with the page's example
 *
 * Every section of the page gets at least one scene (up to MAX_BEATS), so the whole page
 * is covered, not just its first paragraph. The caption of a beat is exactly what is
 * spoken, so ExplainStory paces the picture by the voice (beat = passage index).
 * Plain module; deterministic for a given page.
 */
import { Gfx, W, H, ease, withAlpha, fit, type Beat, type Explainer, type Frame } from './explainers';
import { buildFilm } from './film';
import { EDU_BY_ID, findObjects, mentioned, drawObject, type EduObject } from './eduObjects';
import { toolFor, codeKind, drawTerminal, drawSql, drawEditor, drawPortal, drawBoard, drawDialog, type Tool } from './scenes';

export interface StoryBlock { kind: string; text?: string; items?: string[]; language?: string; rows?: string[][] }

export interface StorySource {
    title: string;
    /** Prose: a definition, a lab brief. */
    text?: string;
    /** Extra steps to narrate (objectives, tasks) - drawn on the whiteboard. */
    steps?: string[];
    /** A whole page parsed into blocks (lessonContent.blocks, or a runbook's sections). */
    blocks?: StoryBlock[];
    /** A worked example and the question that leads to it - becomes the role-play. */
    example?: string;
    ask?: string;
    max?: number;
}

export type SceneKind = 'objects' | 'terminal' | 'sql' | 'editor' | 'portal' | 'board' | 'dialog';
export interface StoryBeat extends Beat { scene: SceneKind; code?: string; items?: string[]; heading?: string; answer?: string }
export interface Story extends Explainer { beats: StoryBeat[]; objects: EduObject[]; tool: Tool | null }

const MAX_BEATS = 16;
const MAX_CAPTION = 190;

const clean = (s: string) => (s || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\*\*|__|[#>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const cut = (s: string) => (s.length > MAX_CAPTION ? `${s.slice(0, MAX_CAPTION - 1).replace(/\s+\S*$/, '')}…` : s);
/** Sentences, without a lookbehind (a parse error on Safari < 16.4). */
export function sentences(s: string): string[] {
    return (clean(s).match(/[^.!?。！？؟]+[.!?。！？؟]*/g) || []).map((x) => x.trim()).filter((x) => x.length > 3);
}
const dur = (s: string, min = 3.2) => Math.min(11, Math.max(min, s.split(/\s+/).length * 0.42));

function fallbackObjects(title: string): EduObject[] {
    const t = title.toLowerCase();
    const pick = (ids: string[]) => ids.map((i) => EDU_BY_ID[i]).filter(Boolean) as EduObject[];
    if (/secur|attack|threat|soc|incident/.test(t)) return pick(['people:student', 'sec:security-alert', 'sec:siem']);
    if (/data|sql|table|query|dbt/.test(t)) return pick(['people:student', 'data:sql-query', 'data:table']);
    if (/network|ip|route|packet/.test(t)) return pick(['hw:laptop-computer', 'net:router', 'net:internet']);
    if (/cloud|deploy|server/.test(t)) return pick(['code:source-code', 'devops:build-server', 'aws:aws-region']);
    return pick(['people:student', 'people:document', 'code:function']);
}

/** The fence a lesson's film is written in (film.ts). */
export const isFilm = (b: { kind: string; language?: string }) => b.kind === 'code' && b.language === 'animation';

export function buildStory(src: StorySource): Story {
    const film = src.blocks?.find(isFilm);
    const authored = film ? buildFilm(clean(src.title || ''), film.text || '') : null;
    if (authored) return { ...authored, tool: toolFor(`${src.title} ${(src.blocks || []).map((b) => b.text || '').join(' ')}`) };
    const title = clean(src.title || '');
    const max = src.max || MAX_BEATS;
    const blocks: StoryBlock[] = src.blocks ? [...src.blocks] : [];
    if (!blocks.length) {
        if (sentences(src.text || '').length) blocks.push({ kind: 'paragraph', text: src.text || '' });
        if (src.steps?.length) blocks.push({ kind: 'list', items: src.steps });
    }
    const allText = [title, src.text || '', ...(src.steps || []), ...blocks.map((b) => [b.text, ...(b.items || [])].join(' '))].join(' ');
    const tool = toolFor(allText);
    let objects = findObjects(`${title} ${title} ${allText}`, 4);
    if (objects.length < 2) objects = [...objects, ...fallbackObjects(title).filter((o) => !objects.some((x) => x.id === o.id))].slice(0, 3);

    // ---- the scenes, section by section -----------------------------------------------
    const beats: StoryBeat[] = [];
    if (title) beats.push({ scene: 'objects', caption: title, dur: 3 });
    let heading = '';
    let sectionHasBeat = false;
    let lastSaid = '';
    const prose: StoryBeat[] = [];        // further sentences, used only while there is room
    for (const b of blocks) {
        if (b.kind === 'heading') { heading = clean(b.text || ''); sectionHasBeat = false; continue; }
        if (b.kind === 'paragraph' || b.kind === 'note') {
            const ss = sentences(b.text || '');
            if (!ss.length) continue;
            const first = cut(ss.slice(0, 2).join(' '));
            const lead = heading && !sectionHasBeat ? cut(`${heading}. ${first}`) : first;
            beats.push({ scene: 'objects', caption: lead, dur: dur(lead), heading });
            lastSaid = ss[0] || '';
            sectionHasBeat = true;
            for (const extra of ss.slice(2, 4)) prose.push({ scene: 'objects', caption: cut(extra), dur: dur(extra), heading: '' });
        } else if (b.kind === 'list' && b.items?.length) {
            const items = b.items.map(clean).filter(Boolean);
            const cap = cut(`${heading || title}: ${items.slice(0, 5).join('; ')}`);
            beats.push({ scene: 'board', caption: cap, items, heading: heading || title, dur: dur(cap, 5) });
            sectionHasBeat = true;
        } else if (b.kind === 'table' && b.rows?.length) {
            const items = b.rows.slice(0, 6).map((r) => r.filter(Boolean).join(' - '));
            const cap = cut(`${heading || title}: ${items.slice(0, 3).join('; ')}`);
            beats.push({ scene: 'board', caption: cap, items, heading: heading || title, dur: dur(cap, 5) });
            sectionHasBeat = true;
        } else if (b.kind === 'code' && b.text?.trim()) {
            // say what the code does (its heading or the sentence before it), never read the code itself
            const cap = cut(heading || lastSaid || title);
            beats.push({ scene: codeKind(b.text, b.language), caption: cap, code: b.text.trim(), heading, dur: Math.min(10, Math.max(4.5, b.text.length / 28)) });
            sectionHasBeat = true;
        }
    }
    // the product screen, once, right after the introduction
    if (tool && !['sql', 'linux', 'python', 'web'].includes(tool.id)) {
        const cap = cut(`${tool.name}: ${sentences(allText.replace(title, ''))[0] || title}`);
        beats.splice(title ? 1 : 0, 0, { scene: 'portal', caption: cap, dur: dur(cap, 5) });
    }
    for (const p of prose) { if (beats.length >= max - 2) break; beats.push(p); }
    const example = clean(src.example || '');
    if (example) {
        const ask = src.ask || `How does ${title} work in practice?`;
        beats.push({ scene: 'dialog', caption: cut(`${ask} ${example}`), heading: ask, answer: cut(example), dur: dur(example, 6) });
    }
    // over the cap: drop the extra prose first, then the latest plain sentences - never a section opener
    while (beats.length > max) {
        const rev = beats.map((b, j) => [b, j] as const).reverse();
        const i = rev.find(([b, j]) => j > 0 && b.scene === 'objects' && !b.heading)?.[1]
            ?? rev.find(([b, j]) => j > 0 && b.scene === 'objects')?.[1] ?? beats.length - 1;
        beats.splice(i, 1);
    }
    beats.push({ scene: 'objects', caption: title || beats[0]?.caption || '', dur: 3 });   // the summary

    const n = objects.length;
    const objBeats = beats.map((b, i) => (b.scene === 'objects' ? i : -1)).filter((i) => i >= 0);
    const focus = new Map<number, number>();
    objBeats.forEach((bi, j) => { const m = mentioned(beats[bi]!.caption, objects); focus.set(bi, m >= 0 ? m : j % n); });
    const gap = n === 2 ? 340 : n === 3 ? 280 : 220;
    const pos = objects.map((_, i) => ({ x: W / 2 + (i - (n - 1) / 2) * gap, y: H / 2 + 30 }));
    const finale = beats.length - 1;

    function drawObjects(g: Gfx, f: Frame) {
        const { t, beat, k } = f;
        const isIntro = beat === 0 && !!title;
        const isFinal = beat === finale;
        const cur = focus.get(beat) ?? -1;
        const prevBeat = objBeats.filter((b) => b < beat).pop();
        const prev = prevBeat !== undefined ? focus.get(prevBeat)! : -1;
        const seen = new Set<number>(objBeats.filter((b) => b <= beat).map((b) => focus.get(b)!));
        if (isFinal) objects.forEach((_, i) => seen.add(i));
        if (prev >= 0 && cur >= 0 && prev !== cur && !isFinal) {
            const a = pos[prev]!, b = pos[cur]!;
            const dir = Math.sign(b.x - a.x), skip = Math.abs(cur - prev) > 1;
            const sx = a.x + dir * (skip ? 0 : 70), sy = skip ? a.y - 95 : a.y;
            const ex = b.x - dir * (skip ? 0 : 70), ey = skip ? b.y - 95 : b.y;
            const reveal = ease(Math.min(1, k * 2.2));
            if (skip) g.line(sx, a.y - 70, sx, sy, g.c.a1, 4);
            g.arrow(sx, sy, ex, ey, g.c.a1, reveal, t, 4);
            if (skip && reveal >= 1) g.arrow(ex, ey, ex, b.y - 66, g.c.a1, 1, undefined, 4);
            if (k > 0.3) { const u = (t * 0.9) % 1; g.glow(sx + (ex - sx) * u, sy + (ey - sy) * u, 18, g.c.a2, 0.7); }
        }
        if (isFinal) for (let i = 1; i < n; i += 1) g.line(pos[i - 1]!.x, pos[i - 1]!.y + 80, pos[i]!.x, pos[i]!.y + 80, withAlpha(g.c.good, 0.7), 3, [8, 6]);
        objects.forEach((o, i) => {
            const active = !isIntro && !isFinal && cur === i;
            const appear = isIntro ? ease(Math.min(1, k * 1.6 + i * 0.12)) : 1;
            const alpha = isIntro ? appear : (seen.has(i) || active ? 1 : 0.35);
            const sc = (active ? 1 + 0.08 * ease(Math.min(1, k * 3)) : 0.92) * (0.9 + 0.1 * appear);
            g.alpha(alpha, () => {
                if (active) g.glow(pos[i]!.x, pos[i]!.y, 110, o.color, 0.35);
                g.at(pos[i]!.x, pos[i]!.y + (1 - appear) * 30, sc, () => drawObject(g, o, t, active ? 1 : 0));
                g.tag(o.name, pos[i]!.x, pos[i]!.y + 92, active ? o.color : undefined);
            });
        });
        if (isFinal) g.at(W - 70, 90, 0.7 + 0.08 * Math.sin(t * 3), () => g.check(g.c.good));
    }

    function draw(g: Gfx, f: Frame) {
        const b = beats[f.beat];
        if (!b) return;
        if (title) {
            g.rr(24, 18, W - 48, 34, 10);
            g.fillStroke(withAlpha(g.c.a1, 0.12), withAlpha(g.c.a1, 0.4), 1.5);
            g.text(fit(b.heading && b.scene !== 'dialog' ? `${title} · ${b.heading}` : title, 80), W / 2, 36, { size: 16, weight: 800 });
        }
        switch (b.scene) {
            case 'terminal': drawTerminal(g, b.code || '', f.k, f.t, tool); break;
            case 'sql': drawSql(g, b.code || '', f.k, f.t, tool && ['snowflake', 'postgres', 'dbt', 'soc', 'spark'].includes(tool.id) ? tool : null); break;
            case 'editor': drawEditor(g, b.code || '', f.k, f.t, tool, b.heading); break;
            case 'portal': if (tool) drawPortal(g, tool, b.caption.replace(`${tool.name}: `, ''), f.k, f.t); break;
            case 'board': drawBoard(g, b.heading || title, b.items || [], f.k, f.t); break;
            case 'dialog': drawDialog(g, b.heading || '', b.answer || '', f.k, f.t); break;
            default: drawObjects(g, f);
        }
    }

    return { beats, draw, objects, tool };
}

/** Blocks from a runbook's sections: each a heading, then its prose or its code. */
export function blocksFromSections(sections: ReadonlyArray<{ title: string; content: string; code: boolean }>): StoryBlock[] {
    const out: StoryBlock[] = [];
    for (const s of sections) {
        if (s.title) out.push({ kind: 'heading', text: s.title });
        if (s.code) out.push({ kind: 'code', text: s.content });
        else if (s.content) out.push({ kind: 'paragraph', text: s.content });
    }
    return out;
}

/** The spoken steps of a source (for checks and callers that only need the words). */
export function storySteps(src: StorySource): string[] {
    return buildStory(src).beats.map((b) => b.caption);
}
