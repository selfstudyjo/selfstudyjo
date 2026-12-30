/**
 * A NARRATED LESSON FOR ANY PAGE: a lab, a definition, a lesson, a runbook.
 *
 * The WHOLE page is taught, in its own order: every sentence, every list item, every row of
 * a table and every part of a listing gets its moment. Nothing is cut to fit - a long
 * passage becomes several scenes. A scene is a slide (slides.ts) whose words are the words
 * being spoken, or the code stage (codeStage.ts) where the page's OWN listing is typed part
 * by part while each part is explained (explainCode.ts).
 *
 * The caption of a beat is exactly what is spoken, and everything drawn has a mark in it
 * (timing.ts), so picture and voice begin together, move together and end together.
 * TAUGHT, NOT ONLY READ. A page of three parts or more opens with what it will cover, says
 * which part begins, and after a part asks about it, waits, and then gives the answer in the
 * page's own words (`checks`): people keep what they had to recall, not what went past them.
 * Plain module; deterministic for a given page.
 */
import { Gfx, W, H, withAlpha, type Beat, type Explainer, type Frame } from './explainers';
import { buildFilm } from './film';
import { isFilm, type StoryBlock } from './storyBlocks';
import { EDU_BY_ID, findObjects, type EduObject } from './eduObjects';
import { toolFor, type Tool } from './scenes';
import { columnsOf, drawCodeStage, drawingKit, isOutput, toCode, type CodeBeat } from './codeStage';
import { CODE_ENGLISH, explainCode, type CodeWords } from './explainCode';
import { drawSlide, type Slide, type SlideKind } from './slides';
import { modelFor } from './art';
import { clamp, compose, whenNamed, phrases, placed, portions, spokenSeconds } from './timing';

export { isFilm, blocksFromSections } from './storyBlocks';
export type { StoryBlock } from './storyBlocks';

export interface StorySource {
    title: string;
    /** Prose: a definition, a lab brief. */
    text?: string;
    /** Extra steps to narrate (objectives, tasks). */
    steps?: string[];
    /** A whole page parsed into blocks (lessonContent.blocks, or a runbook's sections). */
    blocks?: StoryBlock[];
    /** The same blocks in English, when the page is translated: only used to choose pictures. */
    en?: StoryBlock[];
    /** A worked example and the question that leads to it. */
    example?: string;
    ask?: string;
}
/** The narrator's own sentences, already in the reader's language. */
export interface StoryWords { code: CodeWords; result: string; run: string; saved: string; output: string; recap: string;
    /** The plan at the start; `{v0}` of `{v1}`: `{v2}`; a question about a term and one about a part; before the answer. */
    plan?: string; part?: string; ask?: string; askPart?: string; answer?: string }
export const STORY_ENGLISH: StoryWords = { code: CODE_ENGLISH, result: 'We run it and read the result.', run: 'Run', saved: 'Saved', output: 'Output', recap: 'That is the whole lesson. We covered these points.',
    plan: 'Here is our plan for this lesson.', part: 'Part {v0} of {v1}: {v2}', ask: 'Quick check. What is {v0}? Think for a moment.', askPart: 'Quick check. What is the main idea of this part: {v0}? Think for a moment.', answer: 'The answer:' };
const SUMMARY = /summary|recap|conclusion|next step|what to try|ملخص|خلاصة|الخاتمة|总结|小结/i;
/** Seconds of quiet after a question: long enough to try an answer. */
export const THINK = 3.2;

export interface StoryBeat extends Beat { /** Quiet after it, when it is more than the usual rest. */ rest?: number; slide?: Slide; stage?: CodeBeat; heading?: string }
export interface Story extends Explainer { beats: StoryBeat[]; objects: EduObject[]; tool: Tool | null; setWidth?(w: number): void }

export const clean = (s: string) => (s || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\*\*|__|[#>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([,;:.!?])(?=\s|$)/g, '$1')      // a removed ** leaves "word ,"
    .trim();
/** Sentences, without a lookbehind (a parse error on Safari < 16.4). */
export function sentences(s: string): string[] {
    // a full stop inside a word (models.py, 3.5) does not end the sentence
    return (clean(s).match(/(?:[^.!?。！？؟]|[.!?](?=[^\s.!?]))+[.!?。！？؟]*/g) || []).map((x) => x.trim()).filter((x) => x.length > 3);
}
export function fallbackObjects(title: string): EduObject[] {
    const t = title.toLowerCase();
    const pick = (ids: string[]) => ids.map((i) => EDU_BY_ID[i]).filter(Boolean) as EduObject[];
    if (/secur|attack|threat|soc|incident/.test(t)) return pick(['people:student', 'sec:security-alert', 'sec:siem']);
    if (/data|sql|table|query|dbt/.test(t)) return pick(['people:student', 'data:sql-query', 'data:table']);
    if (/network|ip|route|packet/.test(t)) return pick(['hw:laptop-computer', 'net:router', 'net:internet']);
    if (/cloud|deploy|server/.test(t)) return pick(['code:source-code', 'devops:build-server', 'aws:aws-region']);
    return pick(['people:student', 'people:document', 'code:function']);
}


export const ended = (s: string) => (/[.!?:;。！？؟।]$/.test(s) ? s : `${s}.`);
/** A figure worth a slide of its own: a percentage, money, or a number with its unit. */
const FIGURE = /(?:[$€£]\s?\d[\d,.]*\d|[$€£]\s?\d|\d[\d,.]*\s?%|\b\d[\d,.]*\s?(?:GB|MB|KB|TB|ms|seconds|minutes|hours|days|years|times|x)\b|\b\d{1,3}(?:,\d{3})+\b)/;
const TURN = /^(but|whereas|unlike|instead|rather than|while|however|on the other hand|compared)\b/i;
const DEFINES = /^(?:(?:an?|the)\s+)?((?:[\w./+#-]+\s){0,4}?[\w./+#-]+)\s+(?:is|are|means)\s+(?:an?|the|how|what|where|when|one|called)\s/i;
const WARNS = /^(warning|important|caution|never|do not|don't|always|note|tip|remember|careful)\b/i;
const NOT_TERM = /^(this|that|these|those|it|its|there|here|they|we|you|your|what|which|who|how|if|when|one|result|each|every|all|both|most|some|nothing|everything)\b/i;

/** The objects a text really NAMES. The finder also matches loose words ("task" -> ECS). */
export function namedObjects(text: string, max: number): EduObject[] {
    const t = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
    return findObjects(text, 8).filter((o) => { const w = o.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ')[0]!; return t.includes(` ${w} `) || t.includes(` ${w}s `); })
        // "VPC" on two clouds is one thing in this sentence
        .filter((o, i, all) => all.findIndex((x) => x.name.split(' ')[0]!.toLowerCase() === o.name.split(' ')[0]!.toLowerCase()) === i).slice(0, max);
}

/** Turns sentences into slides: the layout from what is said, the picture from what is named. */
export function teller(objects: EduObject[]) {
    let look = 0, turn = 0, last: SlideKind = 'title';
    const shown: string[] = [];                      // the models used lately: the picture changes from scene to scene

    /** One slide. `topic` is the English text that chooses its picture. */
    function make(kind: SlideKind, caption: string, parts: string[], marks: number[], topic: string, extra: Partial<Slide> = {}): Slide {
        let named = namedObjects(topic, kind === 'flow' ? 4 : 3);
        const model = modelFor(topic, shown.slice(-3));
        if (model) shown.push(model);
        if (!named.length && !model) named = [objects[turn++ % objects.length]!];
        const at = whenNamed(caption, named.map((o) => o.name));
        const order = named.map((o, i) => [o, at[i]!] as const).sort((a, b) => a[1] - b[1]);
        last = kind;
        return { kind, parts, marks, model, objects: order.map((x) => x[0]), objectMarks: order.map((x) => x[1]), icons: [], look: look++, ...extra };
    }

    /** A passage of prose: the layout follows what the passage says. */
    function prose(text: string, topic: string, note = false): Slide {
        const parts = phrases(text), marks = placed(text, parts);
        const def = text.match(DEFINES), fig = text.match(FIGURE);
        if (note || WARNS.test(text)) return make('note', text, parts, marks, topic);
        const split = parts.findIndex((p, i) => i > 0 && TURN.test(p));
        if (split > 0 && parts.length <= 6) return make('contrast', text, parts, marks, topic, { split });
        if (fig && !/\b\d+\.\d+\.\d+/.test(text)) return make('number', text, parts, marks, topic, { figure: fig[0], objectMarks: [Math.max(0, (fig.index! - 4) / text.length)] });
        if (def && !NOT_TERM.test(def[1]!.trim()) && last !== 'define') return make('define', text, parts, marks, topic, { term: def[1]!.trim() });
        const named = namedObjects(topic, 4);
        if (named.length >= 3 && parts.length <= 2 && text.length <= 130) return make('flow', text, parts, marks, topic, { model: '' });
        if (parts.length >= 2 && parts.length <= 4 && look % 3 === 2) return make('cards', text, parts, marks, topic);
        return make('phrases', text, parts, marks, topic);
    }
    return { make, prose };
}

export function buildStory(src: StorySource, words: StoryWords = STORY_ENGLISH): Story {
    const film = src.blocks?.find(isFilm);
    const authored = film ? buildFilm(clean(src.title || ''), film.text || '') : null;
    if (authored) return { ...authored, tool: toolFor(`${src.title} ${(src.blocks || []).map((b) => b.text || '').join(' ')}`) };
    const title = clean(src.title || '');
    const blocks: StoryBlock[] = src.blocks ? [...src.blocks] : [];
    if (!blocks.length) {
        if (sentences(src.text || '').length) blocks.push({ kind: 'paragraph', text: src.text || '' });
        if (src.steps?.length) blocks.push({ kind: 'list', items: src.steps });
    }
    if (src.example) { if (src.ask) blocks.push({ kind: 'heading', text: src.ask }); blocks.push({ kind: 'paragraph', text: src.example }); }
    const same = src.en?.length === blocks.length ? src.en : null;
    const allText = [title, ...(same || blocks).map((b) => [b.text, ...(b.items || [])].join(' '))].join(' ');
    const tool = toolFor(allText);
    const tone = tool && tool.color !== '#231f20' && tool.color !== '#092e20' && tool.color !== '#3b3b3b' ? tool.color : '#6366f1';
    let objects = findObjects(`${title} ${title} ${allText}`, 4);
    if (objects.length < 2) objects = [...objects, ...fallbackObjects(title).filter((o) => !objects.some((x) => x.id === o.id))].slice(0, 3);

    const beats: StoryBeat[] = [];
    const { make, prose: said } = teller(objects);
    const add = (caption: string, slide: Slide) => { beats.push({ caption, dur: spokenSeconds(caption), heading, slide }); };
    const slide = (kind: SlideKind, caption: string, parts: string[], marks: number[], topic: string, extra: Partial<Slide> = {}) => add(caption, make(kind, caption, parts, marks, topic, extra));
    /** The heading is said with the first thing under it, and stands above it on the slide. */
    const titled = (h: string, c: { caption: string; marks: number[] }) => {
        if (!h) return c;
        const lead = `${ended(h)} `, all = lead + c.caption;
        return { caption: all, marks: c.marks.map((m) => (lead.length + m * c.caption.length) / all.length) };
    };
    const prose = (text: string, topic: string, note = false, h = '') => {
        const s = said(text, topic, note), c = titled(h, { caption: text, marks: s.marks }), o = titled(h, { caption: text, marks: s.objectMarks });
        add(c.caption, { ...s, marks: c.marks, objectMarks: o.marks, head: h || undefined });
    };

    /** A list, a few items to a slide, every item in full. */
    function listing(items: string[], topics: string[], ordered: boolean, h = '') {
        const pages: string[][] = []; let page: string[] = [], n = 0;
        for (const it of items) { if (page.length && (page.length >= 5 || n + it.length > 380)) { pages.push(page); page = []; n = 0; } page.push(it); n += it.length; }
        if (page.length) pages.push(page);
        let first = 0;
        for (const p of pages) {
            const { caption, marks } = titled(first ? '' : h, compose(p.map(ended)));
            const long = Math.max(...p.map((x) => x.length)), kind: SlideKind = ordered ? 'timeline' : p.length <= 4 && long < 110 ? (beats.length % 2 ? 'cards' : 'board') : 'board';
            slide(kind, caption, p, marks, topics.slice(first, first + p.length).join(' '), { head: heading || title, numbered: ordered, first, model: '' });
            first += p.length;
        }
    }
    
    let heading = '', opened = false;
    const chapters: string[] = [];
    // the parts that really have something in them, counted before the first is taught
    const headed = blocks.map((b, i) => (b.kind === 'heading' && blocks[i + 1] && blocks[i + 1]!.kind !== 'heading' ? clean(b.text || '') : '')).filter(Boolean);
    const guided = headed.length >= 3 && !!words.plan;
    let chapter: { name: string; main: string; topic: string; term: string; beats: number } | null = null, asked = 0, untilAsk = 0;
    /** Leaves a part: a question about it, quiet, then the answer in the page's own words. */
    const checkPart = () => {
        const c = chapter; chapter = null;
        // the closing summary is the answer to everything: no question about it
        if (!guided || !c || !c.main || SUMMARY.test(c.name) || !words.ask || !words.askPart || asked >= 3 || c.beats < 2 || untilAsk > 0) { untilAsk -= 1; return; }
        asked += 1; untilAsk = headed.length > 5 ? 1 : 0;
        const q = (c.term ? words.ask : words.askPart).replace('{v0}', () => c.term || c.name), parts = phrases(q);
        slide('note', q, parts, placed(q, parts), c.topic);
        beats[beats.length - 1]!.rest = THINK;
        const a = `${words.answer} ${c.main}`, bits = phrases(a);
        slide('phrases', a, bits, placed(a, bits), c.topic);
    };
    if (title) slide('title', ended(title), [title], [0], `${title} ${allText.slice(0, 400)}`, {});
    /** A heading is said with the first thing under it, or alone when that is code or a list. */
    const open = () => {
        if (!heading || opened) return '';
        opened = true; chapters.push(heading);
        chapter = { name: heading.replace(/[.:!?؟。]+$/, ''), main: '', topic: '', term: '', beats: 0 };
        return guided && words.part ? words.part.replace('{v0}', String(chapters.length)).replace('{v1}', String(headed.length)).replace('{v2}', () => heading) : heading;
    };
    if (guided) {
        const list = headed.slice(0, 8), { caption, marks } = compose([words.plan!, ...list.map(ended)]);
        slide('timeline', caption, list, marks.slice(1), title, { head: title, numbered: true, model: '' });
    }

    let last: CodeBeat['code'] | null = null, gap = 9;
    blocks.forEach((b, i) => {
        gap += 1;
        const en = same?.[i] || b;
        if (b.kind === 'heading') { checkPart(); heading = clean(b.text || ''); opened = false; return; }
        const before = beats.length;
        try {
        if (b.kind === 'paragraph' || b.kind === 'note') {
            const list = portions(sentences(b.text || '').filter((x) => /[\p{L}\p{N}]/u.test(x)));
            if (!list.length) return;
            const h = open();
            const topics = portions(sentences(en.text || ''));
            list.forEach((x, j) => prose(x, topics.length === list.length ? topics[j]! : list.length === 1 ? clean(en.text || '') : same ? topics[Math.min(j, topics.length - 1)] || x : x, b.kind === 'note', j ? '' : h));
        } else if (b.kind === 'list' && b.items?.length) {
            const items = b.items.map(clean).filter(Boolean); if (!items.length) return;
            listing(items, (en.items || items).map(clean), !!b.ordered, open());
        } else if (b.kind === 'table' && b.rows?.length) {
            const h = open();
            const columns = (b.head || []).map(clean);
            for (let r = 0; r < b.rows.length; r += 4) {
                const rows = b.rows.slice(r, r + 4).map((x) => x.map(clean));
                // a row is read as a person reads it: its name, then what the columns say about it
                const said = rows.map((x) => ended(`${x[0]}: ${x.slice(1).map((c, j) => (x.length > 2 && columns[j + 1] ? `${columns[j + 1]}, ${c}` : c)).filter(Boolean).join('; ')}`));
                const { caption, marks } = titled(r ? '' : h, compose(said));
                slide('table', caption, said, marks, '', { head: heading || title, columns, rows, model: '' });
            }
        } else if (b.kind === 'code' && b.text?.trim()) {
            if (last && gap <= 1 && !last.out.length && isOutput(b)) {      // what the listing above printed
                last.out = b.text.replace(/\t/g, '    ').replace(/\s+$/, '').split('\n').slice(0, 40); gap = 0;
                const said = last.out.map((x) => x.trim()).filter(Boolean), short = said.length <= 3 && said.join(' ').length < 120;
                const caption = short ? `${words.result} ${ended(words.code.prints.replace('{v0}', () => said.join('; ')))}` : words.result;
                beats.push({ caption, dur: spokenSeconds(caption), heading, stage: { mode: 'run', code: last, view: 'out' } });
                return;
            }
            const code = toCode(b), h = open(); last = code; gap = 0;
            explainCode(code.raw, code.win, words.code, columnsOf, 14, code.lang).forEach((p, j) => {
                const intro = j === 0 && h ? `${ended(h)} ` : '', caption = intro + p.say;
                beats.push({ caption, dur: spokenSeconds(caption), heading, stage: { mode: 'write', code, from: p.from, to: p.to, lead: intro.length / caption.length, secs: spokenSeconds(p.say) } });
            });
        }
        } finally {
            const c = chapter as typeof chapter;
            if (c) {
                c.beats += beats.length - before;
                if (b.kind === 'list' && b.items?.length && !c.main) {      // a part made of a list: its first points are its idea
                    const items = b.items.map(clean).filter(Boolean), some = items.slice(0, items.slice(0, 3).join('').length < 260 ? 3 : 1).map(ended).join(' ');
                    if (some.length > 30 && some.length < 280) { c.main = some; c.topic = (en.items || items).slice(0, 2).map(clean).join(' '); }
                }
                if (b.kind === 'paragraph' && b.text) {
                    const list = sentences(b.text), def = list.find((x) => { const m = x.match(DEFINES); return m && !NOT_TERM.test(m[1]!.trim()) && x.length < 260; });
                    const m = def && /^((?:an?|the)\s+)?(.+?)\s+is\s/i.exec(def);
                    if (def && m && !c.term) { c.term = `${(m[1] || '').toLowerCase()}${m[2]!}`; c.main = def; c.topic = def; }
                    else if (!c.main && list[0] && list[0].length > 30 && list[0].length < 260) { c.main = list[0]; c.topic = sentences(en.text || '')[0] || list[0]; }
                }
            }
        }
    });
    checkPart();
    // the end: what was covered, ticked off as it is named
    if (chapters.length > 1) {
        const list = chapters.slice(0, 10), { caption, marks } = compose([words.recap, ...list.map(ended)]);
        slide('recap', caption, list, marks.slice(1), title, { model: '' });
    }

    let vw = W;
    const kit = drawingKit(() => vw);
    function draw(g: Gfx, f: Frame) {
        const b = beats[f.beat]; if (!b) return;
        const k = clamp(f.k);
        g.rr(14, 14, vw - 28, 34, 10); g.fillStroke(withAlpha(tone, 0.16), withAlpha(tone, 0.5), 1.5);
        kit.label(g, b.heading && b.heading !== title ? `${title} · ${b.heading}` : title, 28, 32, vw - 56, 16, 1, { weight: 800, center: true });
        if (b.stage) drawCodeStage(kit, g, b.stage, k, f.t, kit.narrow() ? { x: 14, y: 60, w: vw - 28, h: H - 74 } : { x: 40, y: 60, w: W - 80, h: H - 78 }, tool, words);
        else if (b.slide) drawSlide(kit, g, b.slide, k, f.t, vw, tone);
        g.ctx.fillStyle = tone; g.ctx.fillRect(14, H - 7, (vw - 28) * ((f.beat + k) / beats.length), 4);
    }
    return { beats, draw, objects, tool, setWidth(w: number) { vw = w; } };
}

/** The spoken steps of a source (for checks and callers that only need the words). */
export function storySteps(src: StorySource): string[] {
    return buildStory(src).beats.map((b) => b.caption);
}
