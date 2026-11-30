/**
 * src/utils/languageLearning.ts — everything the language app DECIDES.
 *
 * Plain: no Vue, no DOM, no services, so `npm run check:languages` drives it in
 * node (the photoMask.ts / roadmapLayout.ts precedent). The view fetches and
 * draws; the spaced-repetition schedule, the exercise generation, the answer
 * matching and the news filter are here.
 *
 * Content is DATA (app 27 `/api/languages/pack/`, from the GitHub repo
 * selfstudyjo/selfstudy_languages_data); nothing in this file names a word.
 */

export type LangId = string;
export type LevelId = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export const LEVEL_IDS: readonly LevelId[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export interface LanguageInfo { id: LangId; name: string; native_name: string; dir: 'ltr' | 'rtl'; speech: string; script: string }
export interface TopicInfo { id: string; title: string; icon: string; summary: string; words: number }
export interface Word { id: string; topic: string; emoji: string; image: string; text: Record<LangId, string> }
export interface Phrase { id: string; group: string; text: Record<LangId, string> }
export interface GrammarUnit { id: string; title: string }
export interface Level { id: LevelId; title: string; summary: string; topics: string[]; grammar: GrammarUnit[] }
export interface Pack {
    version: string;
    source: string;
    manifest: { languages: LanguageInfo[]; topics: TopicInfo[]; tools: { id: string; title: string; summary: string }[];
        news: { allow: string[]; deny: string[] }; counts: Record<string, number> };
    levels: Level[];
    phrases: Phrase[];
    topics: Record<string, Word[]>;
}

/** A pack from the network is untrusted: drop what does not have the shape. */
export function normalisePack(raw: any): Pack | null {
    if (!raw || typeof raw !== 'object' || !raw.manifest || !Array.isArray(raw.manifest.languages)) return null;
    const topics: Record<string, Word[]> = {};
    for (const [tid, list] of Object.entries(raw.topics || {})) {
        if (!Array.isArray(list)) continue;
        topics[tid] = (list as any[]).filter(w => w && typeof w.id === 'string' && w.text && typeof w.text === 'object')
            .map(w => ({ id: w.id, topic: String(w.topic || tid), emoji: String(w.emoji || ''),
                image: /^https:\/\//.test(String(w.image || '')) ? String(w.image) : '', text: w.text }));
    }
    return {
        version: String(raw.version || ''),
        source: String(raw.source || ''),
        manifest: {
            languages: raw.manifest.languages.filter((l: any) => l && l.id),
            topics: Array.isArray(raw.manifest.topics) ? raw.manifest.topics : [],
            tools: Array.isArray(raw.manifest.tools) ? raw.manifest.tools : [],
            news: { allow: raw.manifest.news?.allow || [], deny: raw.manifest.news?.deny || [] },
            counts: raw.manifest.counts || {},
        },
        levels: (Array.isArray(raw.levels) ? raw.levels : []).filter((l: any) => LEVEL_IDS.includes(l?.id)),
        phrases: (Array.isArray(raw.phrases) ? raw.phrases : []).filter((p: any) => p && p.id && p.text),
        topics,
    };
}

// ---------------------------------------------------------------- spaced repetition

/** Leitner boxes 0..5; the interval for each box, in days. */
export const BOX_DAYS = [0, 1, 2, 4, 8, 16];
const DAY = 86_400_000;

export interface Card { box: number; due: number; seen: number; right: number }
export interface Progress {
    target: LangId;
    native: LangId;
    level: LevelId;
    cards: Record<string, Card>;
    done: Record<string, number>;   // unit/lesson key -> when completed
    xp: number;
    days: string[];                 // ISO days with activity, newest last, max 400
}

export function emptyProgress(target: LangId, native: LangId, level: LevelId = 'A1'): Progress {
    return { target, native, level, cards: {}, done: {}, xp: 0, days: [] };
}

export function review(card: Card | undefined, correct: boolean, now: number): Card {
    const c = card ? { ...card } : { box: 0, due: now, seen: 0, right: 0 };
    c.seen += 1;
    if (correct) {
        c.right += 1;
        c.box = Math.min(BOX_DAYS.length - 1, c.box + 1);
    } else {
        c.box = 0;
    }
    c.due = now + (c.box === 0 ? 60_000 : (BOX_DAYS[c.box] ?? 1) * DAY);
    return c;
}

/** What to review now: due cards first (oldest due first), then new words, stable order. */
export function dueQueue(wordIds: string[], cards: Record<string, Card>, now: number, limit = 12): string[] {
    const dueAt = (id: string) => cards[id]?.due ?? Infinity;
    const due = wordIds.filter(id => dueAt(id) <= now)
        .sort((a, b) => dueAt(a) - dueAt(b) || (a < b ? -1 : 1));
    const fresh = wordIds.filter(id => !cards[id]);
    return [...due, ...fresh].slice(0, limit);
}

export function mastered(cards: Record<string, Card>): number {
    return Object.values(cards).filter(c => c.box >= 3).length;
}

export function recordActivity(p: Progress, xp: number, now: number): Progress {
    const day = new Date(now).toISOString().slice(0, 10);
    const days = p.days.includes(day) ? p.days : [...p.days, day].slice(-400);
    return { ...p, xp: p.xp + Math.max(0, Math.round(xp)), days };
}

/** Consecutive days up to today (or yesterday, so a streak is not lost before today's lesson). */
export function streak(days: string[], now: number): number {
    const set = new Set(days);
    let n = 0;
    let t = now;
    if (!set.has(new Date(t).toISOString().slice(0, 10))) t -= DAY;
    while (set.has(new Date(t).toISOString().slice(0, 10))) { n += 1; t -= DAY; }
    return n;
}

// ---------------------------------------------------------------- exercises

/** A deterministic shuffle (mulberry32) so a re-render never reorders options. */
export function seeded(seed: string): () => number {
    let h = 1779033703 ^ seed.length;
    for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353), h = (h << 13) | (h >>> 19);
    let a = h >>> 0;
    return () => {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function shuffle<T>(list: T[], seed: string): T[] {
    const out = [...list];
    const rnd = seeded(seed);
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        const tmp = out[i] as T; out[i] = out[j] as T; out[j] = tmp;
    }
    return out;
}

export interface Choice { id: string; label: string; emoji?: string; image?: string }
export interface Question { id: string; kind: 'pick-word' | 'pick-picture' | 'pick-translation'; prompt: Word; options: Choice[]; answer: string }

/** Four options, one correct, distractors from the same pool, never two identical labels. */
export function makeQuestion(word: Word, pool: Word[], kind: Question['kind'], target: LangId, native: LangId, seed: string): Question {
    const labelOf = (w: Word) => kind === 'pick-translation' ? (w.text[native] || '') : (w.text[target] || '');
    const seen = new Set([labelOf(word)]);
    const others: Word[] = [];
    for (const w of shuffle(pool.filter(x => x.id !== word.id), seed)) {
        const l = labelOf(w);
        if (!l || seen.has(l)) continue;
        seen.add(l);
        others.push(w);
        if (others.length === 3) break;
    }
    const options = shuffle([word, ...others], seed + ':o').map(w => ({ id: w.id, label: labelOf(w), emoji: w.emoji, image: w.image }));
    return { id: `${kind}:${word.id}`, kind, prompt: word, options, answer: word.id };
}

export function makeQuiz(words: Word[], target: LangId, native: LangId, seed: string, count = 10): Question[] {
    const kinds: Question['kind'][] = ['pick-word', 'pick-picture', 'pick-translation'];
    return shuffle(words, seed).slice(0, count).map((w, i) => makeQuestion(w, words, kinds[i % 3], target, native, `${seed}:${i}`));
}

// ---------------------------------------------------------------- answer matching

/** Lower-case, strip accents/diacritics and punctuation, collapse spaces. Script-agnostic. */
export function fold(text: string): string {
    return String(text || '').normalize('NFKD').replace(/[̀-ًͯ-ٰٟ]/g, '')
        .toLowerCase().replace(/[\p{P}\p{S}]/gu, ' ').replace(/\s+/g, ' ').trim();
}

export function distance(a: string, b: string): number {
    const x = [...a], y = [...b];
    let prev = Array.from({ length: y.length + 1 }, (_, i) => i);
    for (let i = 1; i <= x.length; i++) {
        const cur = [i];
        for (let j = 1; j <= y.length; j++) {
            cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
        }
        prev = cur;
    }
    return prev[y.length];
}

/** 0..1, how close a typed or spoken answer is to the expected one. */
export function similarity(heard: string, expected: string): number {
    const a = fold(heard), b = fold(expected);
    if (!a || !b) return 0;
    if (a === b || a.includes(b)) return 1;
    return Math.max(0, 1 - distance(a, b) / Math.max([...a].length, [...b].length));
}

export function verdict(score: number): 'great' | 'close' | 'retry' {
    return score >= 0.85 ? 'great' : score >= 0.6 ? 'close' : 'retry';
}

// ---------------------------------------------------------------- news

/** Reading practice never uses politics: deny wins over allow, and only allowed categories pass. */
export function newsAllowed(category: string, label: string, rules: { allow: string[]; deny: string[] }): boolean {
    const text = `${category} ${label}`.toLowerCase();
    if (rules.deny.some(d => d && text.includes(d))) return false;
    return rules.allow.some(a => a && text.includes(a));
}
