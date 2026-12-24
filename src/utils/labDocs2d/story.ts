/**
 * A NARRATED EXPLAINER FOR ANY TEXT: a lab definition, a lesson, a runbook.
 *
 * Hand-drawn scenes (explainers.ts) cover eighteen concepts. Everything else on the
 * platform - thousands of terms, lessons and runbook steps - gets a story built
 * from its own words:
 *
 *   1. the text is cut into short spoken steps (one sentence each, at most six);
 *   2. the teaching objects it talks about are found (eduObjects.findObjects), or a
 *      sensible pair is chosen from the title when it names none;
 *   3. each step lights up the object its sentence mentions and sends a flowing
 *      arrow to it from the previous one, so the picture follows the narration;
 *   4. the last step connects everything and ticks it off.
 *
 * The caption of every beat is exactly the sentence the narrator speaks, so the
 * ExplainStory component can pace the picture by the voice (beat = passage index).
 * Plain module; deterministic for a given text.
 */
import { Gfx, W, H, ease, withAlpha, fit, type Beat, type Explainer, type Frame } from './explainers';
import { EDU_BY_ID, findObjects, mentioned, drawObject, type EduObject } from './eduObjects';

export interface StorySource {
    title: string;
    /** Prose: a definition, the paragraphs of a lesson, the steps of a runbook. */
    text: string;
    /** Extra steps to narrate verbatim (section headings, list items). */
    steps?: string[];
    max?: number;
}

const MAX_BEATS = 6;
const MAX_CAPTION = 170;

/** Sentences, cleaned: no markdown, no code, no URLs, nothing shorter than four words. */
export function storySteps(src: StorySource): string[] {
    const clean = (s: string) => s
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/`[^`]*`/g, (m) => m.slice(1, -1))
        .replace(/https?:\/\/\S+/g, ' ')
        .replace(/[#>*_|]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
    const cjk = (s: string) => /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(s);
    const pieces: string[] = [];
    for (const s of src.steps || []) { const c = clean(s); if (c) pieces.push(c); }
    const prose = clean(src.text || '');
    for (const s of prose.match(/[^.!?。！？؟]+[.!?。！？؟]*/g) || []) {   // no lookbehind: a parse error on Safari < 16.4
        const c = s.trim();
        if (c && (words(c) >= 4 || cjk(c) && c.length >= 6)) pieces.push(c);
    }
    const out: string[] = [];
    for (const p of pieces) {
        if (out.some((o) => o.toLowerCase() === p.toLowerCase())) continue;
        out.push(p.length > MAX_CAPTION ? `${p.slice(0, MAX_CAPTION - 1).replace(/\s+\S*$/, '')}…` : p);
        if (out.length >= (src.max || MAX_BEATS) - 1) break;
    }
    const title = clean(src.title || '');
    if (!out.length && title) out.push(title);
    return out;
}

/** When the text names no object at all: a pair that reads as "a person working on something". */
function fallbackObjects(title: string): EduObject[] {
    const t = title.toLowerCase();
    const pick = (ids: string[]) => ids.map((i) => EDU_BY_ID[i]).filter(Boolean);
    if (/secur|attack|threat|soc|incident/.test(t)) return pick(['people:student', 'sec:security-alert', 'sec:siem']);
    if (/data|sql|table|query/.test(t)) return pick(['people:student', 'data:sql-query', 'data:table']);
    if (/network|ip|route|packet/.test(t)) return pick(['hw:laptop-computer', 'net:router', 'net:internet']);
    if (/cloud|deploy|server/.test(t)) return pick(['code:source-code', 'devops:build-server', 'aws:aws-region']);
    return pick(['people:student', 'people:document', 'code:function']);
}

export function buildStory(src: StorySource): Explainer & { objects: EduObject[] } {
    const steps = storySteps(src);
    const title = (src.title || '').trim();
    let objects = findObjects(`${title} ${title} ${src.text || ''} ${(src.steps || []).join(' ')}`, 4);
    if (objects.length < 2) {
        const extra = fallbackObjects(title).filter((o) => !objects.some((x) => x.id === o.id));
        objects = [...objects, ...extra].slice(0, Math.max(3, objects.length));
    }
    const n = objects.length;
    // which object each step is about: the one it mentions, else the next in turn
    const focus: number[] = [];
    steps.forEach((s, i) => { const m = mentioned(s, objects); focus.push(m >= 0 ? m : i % n); });
    const intro = title ? fit(title, 60) : '';
    const beats: Beat[] = [
        ...(intro ? [{ caption: intro, dur: 2.8 }] : []),
        ...steps.map((s) => ({ caption: s, dur: Math.min(9, Math.max(3.2, s.split(/\s+/).length * 0.42)) })),
    ];
    const offset = intro ? 1 : 0;
    const finale = beats.length;
    beats.push({ caption: steps.length ? fitTitle(title) : title, dur: 3 });

    // layout: one row; an arrow that would cross a middle object goes over the top instead
    const gap = n === 2 ? 340 : n === 3 ? 280 : 220;
    const pos = objects.map((_, i) => ({ x: W / 2 + (i - (n - 1) / 2) * gap, y: H / 2 + 30 }));

    function draw(g: Gfx, f: Frame) {
        const { t, beat, k } = f;
        const step = beat - offset;
        const isIntro = beat < offset;
        const isFinal = beat === finale;
        // title strip
        if (title) {
            g.rr(24, 18, W - 48, 34, 10);
            g.fillStroke(withAlpha(g.c.a1, 0.12), withAlpha(g.c.a1, 0.4), 1.5);
            g.text(fit(title, 70), W / 2, 36, { size: 17, weight: 800, color: g.c.ink });
        }
        // connections already narrated
        const seen = new Set<number>();
        for (let s = 0; s <= Math.min(step, steps.length - 1); s += 1) seen.add(focus[s]);
        if (isFinal) objects.forEach((_, i) => seen.add(i));
        for (let s = 1; s <= Math.min(step, steps.length - 1); s += 1) {
            const a = pos[focus[s - 1]], b = pos[focus[s]];
            if (focus[s - 1] === focus[s]) continue;
            const live = s === step && !isFinal;
            const col = live ? g.c.a1 : withAlpha(g.c.soft, 0.6);
            const dir = Math.sign(b.x - a.x);
            const skip = Math.abs(focus[s] - focus[s - 1]) > 1;
            const reveal = live ? ease(Math.min(1, k * 2.2)) : 1;
            // over the top when it would cross another object; otherwise straight across
            const sx = a.x + dir * (skip ? 0 : 70), sy = skip ? a.y - 95 : a.y;
            const ex = b.x - dir * (skip ? 0 : 70), ey = skip ? b.y - 95 : b.y;
            if (skip) g.line(sx, a.y - 70, sx, sy, col, live ? 4 : 2.5);
            g.arrow(sx, sy, ex, ey, col, reveal, live ? t : undefined, live ? 4 : 2.5);
            if (skip && reveal >= 1) g.arrow(ex, ey, ex, b.y - 66, col, 1, undefined, live ? 4 : 2.5);
            if (live && k > 0.3) {        // a packet travelling along the live arrow
                const u = ((t * 0.9) % 1);
                g.glow(sx + (ex - sx) * u, sy + (ey - sy) * u, 18, g.c.a2, 0.7);
            }
        }
        if (isFinal) {
            for (let i = 1; i < n; i += 1) g.line(pos[i - 1].x, pos[i - 1].y + 80, pos[i].x, pos[i].y + 80, withAlpha(g.c.good, 0.7), 3, [8, 6]);
        }
        // the objects: the one being talked about is lit and larger; unseen ones are ghosted
        objects.forEach((o, i) => {
            const active = !isIntro && !isFinal && focus[step] === i;
            const appear = isIntro ? ease(Math.min(1, k * 1.6 + i * 0.12)) : 1;
            const alpha = isIntro ? appear : (seen.has(i) || active ? 1 : 0.35);
            const sc = (active ? 1 + 0.08 * ease(Math.min(1, k * 3)) : 0.92) * (0.9 + 0.1 * appear);
            g.alpha(alpha, () => {
                if (active) g.glow(pos[i].x, pos[i].y, 110, o.color, 0.35);
                g.at(pos[i].x, pos[i].y + (1 - appear) * 30, sc, () => drawObject(g, o, t, active ? 1 : 0));
                g.tag(o.name, pos[i].x, pos[i].y + 92, active ? o.color : undefined);
            });
        });
        if (isFinal) {
            g.at(W - 70, 90, 0.7 + 0.08 * Math.sin(t * 3), () => g.check(g.c.good));
        }
    }

    return { beats, draw, objects };
}

function fitTitle(title: string) {
    return fit(title, 80);
}

/** Steps from a lesson's blocks: each heading with the first sentence under it, so the story
 *  walks the lesson's own structure. Code is never narrated. */
export function stepsFromBlocks(blocks: ReadonlyArray<{ kind: string; text?: string; items?: string[] }>, max = 5): string[] {
    const out: string[] = [];
    const first = (s: string) => (s.match(/[^.!?。！？؟]+[.!?。！？؟]?/) || [s])[0].trim();
    for (let i = 0; i < blocks.length && out.length < max; i += 1) {
        const b = blocks[i];
        if (b.kind !== 'heading' || !b.text) continue;
        const body = blocks.slice(i + 1).find((x) => x.kind === 'paragraph' || x.kind === 'list' || x.kind === 'heading');
        const lead = body && body.kind === 'paragraph' && body.text ? first(body.text)
            : body && body.kind === 'list' && body.items?.length ? body.items[0] : '';
        out.push(lead ? `${b.text}: ${lead}` : b.text);
    }
    return out;
}
