/**
 * Educational episodes for the Languages app: a lesson turned into a short
 * voiced film.
 *
 * The SCRIPT comes from the lesson the student is already studying - the AI
 * teacher's dialogue (app 27 online, the local model in the E-Learning desktop
 * app), or a grammar lesson's examples - and, when no AI answered, from the
 * topic's own picture words, which exist in all 15 languages. So every lesson
 * has an episode, online or offline, in any target language.
 *
 * This module only DECIDES (which set, who speaks, which word the vocabulary
 * screen shows, which camera); `stage3d/episodeStage.ts` draws it and
 * `EpisodePlayer.vue` plays it. Plain: no Vue, no DOM, no Babylon.
 */
import type { LangId, Word } from './languageLearning';

export type EpisodeSet = 'kitchen' | 'cafe' | 'street' | 'techoffice' | 'park' | 'livingroom' | 'meeting' | 'forest' | 'clinic' | 'classroom';
export type Shot = 'wide' | 'a' | 'b' | 'follow';

/**
 * What the actors DO on a line, before and while it is spoken. Stations are
 * named places in the set (the fridge, the coffee machine, the sofa, the car);
 * episodeStage.ts knows where each one is.
 */
export type BeatKind = 'enter' | 'wave' | 'take' | 'give' | 'show' | 'use' | 'drink' | 'eat' | 'sit' | 'stand' | 'point' | 'phone' | 'kick' | 'drive' | 'fly';
export interface Beat {
    actor: 'A' | 'B';
    kind: BeatKind;
    station?: string;
    /** The object involved, shown as its picture (a vocabulary word, or a set prop). */
    prop?: { emoji: string; label: string } | null;
}

export interface EpisodeLine {
    speaker: 'A' | 'B';
    text: string;
    translation: string;
    /** A topic word this line uses: the screen in the set shows it. */
    word: Word | null;
    shot: Shot;
    beats: Beat[];
}

export interface Episode {
    title: string;
    set: EpisodeSet;
    /** Ambience from the SelfStudy sound library (public/sounds/episodes). */
    ambience: string;
    cast: [string, string];   // figure ids
    lines: EpisodeLine[];
    /** The vocabulary this episode teaches, in order of first use. */
    words: Word[];
    source: 'dialogue' | 'grammar' | 'words';
}

/** Where each topic's story takes place. Upper-level themes reuse the topics. */
const SET_FOR_TOPIC: Record<string, EpisodeSet> = {
    food: 'kitchen', travel: 'street', technology: 'techoffice', sports: 'park',
    'daily-life': 'livingroom', business: 'meeting', nature: 'forest', health: 'clinic',
};
export const AMBIENCE: Record<EpisodeSet, string> = {
    kitchen: 'kitchen', cafe: 'cafe', street: 'street', techoffice: 'office', park: 'sports',
    livingroom: 'clinic', meeting: 'office', forest: 'nature', clinic: 'clinic', classroom: 'school',
};

/** Two different people per set, so a series of episodes does not reuse one couple. */
const CASTS: [string, string][] = [
    ['emma', 'david'], ['sara', 'james'], ['sophia', 'marcus'], ['noor', 'omar'], ['anchorFemale', 'anchorMale'],
];

export function setFor(topic: string): EpisodeSet {
    return SET_FOR_TOPIC[topic] ?? 'classroom';
}

function hash(s: string): number {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
}

export function castFor(key: string): [string, string] {
    return CASTS[hash(key) % CASTS.length]!;
}

/** Fold case and diacritics, so a word is found in a sentence that inflects or capitalises it. */
export function fold(s: string): string {
    return s.normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u0652\u0640]/g, '').toLowerCase();
}

/** The first topic word that appears in `text` (target language), or null. */
export function wordIn(text: string, words: readonly Word[], target: LangId): Word | null {
    const t = fold(text);
    let best: Word | null = null; let bestLen = 0;
    for (const w of words) {
        const name = fold(w.text[target] || '');
        if (name.length < 2) continue;
        if (t.includes(name) && name.length > bestLen) { best = w; bestLen = name.length; }
    }
    return best;
}

/**
 * Camera grammar: open wide, then cut to whoever speaks, and come back wide
 * every few lines and on the last line, so the scene keeps its geography.
 */
export function shotFor(i: number, n: number, speaker: 'A' | 'B'): Shot {
    if (i === 0 || i === n - 1 || i % 4 === 3) return 'wide';
    return speaker === 'A' ? 'a' : 'b';
}

interface RawLine { speaker?: string; text?: string; translation?: string }

function finish(title: string, topic: string, key: string, raw: RawLine[], words: readonly Word[], target: LangId,
    source: Episode['source'], setOverride?: EpisodeSet): Episode {
    const clean = raw.filter(l => (l.text || '').trim()).slice(0, 24);
    const set = setOverride ?? setFor(topic);
    const used: Word[] = [];
    const lines = clean.map((l, i): EpisodeLine => {
        const speaker = String(l.speaker || '').toUpperCase().startsWith('B') ? 'B' : 'A';
        const word = wordIn(l.text || '', words, target);
        if (word && !used.includes(word)) used.push(word);
        return { speaker, text: (l.text || '').trim(), translation: (l.translation || '').trim(), word, shot: shotFor(i, clean.length, speaker), beats: [] };
    });
    planBeats(set, lines, target);
    return { title, set, ambience: AMBIENCE[set], cast: castFor(key), lines, words: used, source };
}

/** An AI dialogue lesson -> an episode. */
export function fromDialogue(title: string, topic: string, key: string, lines: RawLine[], words: readonly Word[], target: LangId): Episode {
    return finish(title, topic, key, lines, words, target, 'dialogue');
}

/** A grammar lesson: its examples become a teacher (A) and a student (B) in class. */
export function fromGrammar(title: string, key: string, examples: { text: string; translation: string }[], words: readonly Word[], target: LangId): Episode {
    const raw: RawLine[] = examples.map((e, i) => ({ speaker: i % 2 ? 'B' : 'A', text: e.text, translation: e.translation }));
    return finish(title, '', key, raw, words, target, 'grammar', 'classroom');
}

/**
 * No AI answered: the topic's own picture words, presented by the two actors
 * in turn. Every word exists in all 15 languages, so this works offline in any
 * target language; the screen shows each picture as it is named.
 */
export function fromWords(title: string, topic: string, key: string, words: readonly Word[], target: LangId, native: LangId): Episode {
    const pick = words.filter(w => w.text[target]).slice(0, 10);
    const raw: RawLine[] = pick.map((w, i) => ({ speaker: i % 2 ? 'B' : 'A', text: w.text[target], translation: w.text[native] || '' }));
    const ep = finish(title, topic, key, raw, pick, target, 'words');
    ep.lines.forEach((l, i) => { l.word = pick[i] ?? null; });
    planBeats(ep.set, ep.lines, target);
    ep.words = pick.slice();
    return ep;
}

/* ------------------------------------------------------------------ *
 * The plot: what happens in each set
 * ------------------------------------------------------------------ */

interface Activity { kind: BeatKind; station?: string; prop?: { emoji: string; label: string }; both?: boolean; follow?: BeatKind }

/** Where a vocabulary word is fetched from in each set. */
export const TAKE_STATION: Record<EpisodeSet, string> = {
    kitchen: 'fridge', cafe: 'counter', street: 'bench', techoffice: 'printer', park: 'bench',
    livingroom: 'shelf', meeting: 'whiteboard', forest: 'picnic', clinic: 'reception', classroom: 'shelf',
};

/** The everyday business of each place, in order; spread over the episode's lines. */
const PLOT: Record<EpisodeSet, Activity[]> = {
    kitchen: [
        { kind: 'take', station: 'fridge', prop: { emoji: '🥪', label: 'sandwich' }, follow: 'eat' },
        { kind: 'use', station: 'coffee', prop: { emoji: '☕', label: 'coffee' }, follow: 'drink' },
        { kind: 'sit', station: 'table', both: true },
    ],
    cafe: [
        { kind: 'use', station: 'coffee', prop: { emoji: '☕', label: 'coffee' }, follow: 'drink' },
        { kind: 'sit', station: 'table', both: true },
        { kind: 'take', station: 'counter', prop: { emoji: '🍰', label: 'cake' }, follow: 'eat' },
    ],
    techoffice: [
        { kind: 'take', station: 'printer', prop: { emoji: '📄', label: 'paper' }, follow: 'give' },
        { kind: 'phone', station: 'desk', prop: { emoji: '📱', label: 'phone' } },
        { kind: 'sit', station: 'desk' },
    ],
    park: [
        { kind: 'kick', station: 'ball' },
        { kind: 'sit', station: 'bench', both: true },
        { kind: 'take', station: 'bench', prop: { emoji: '🥤', label: 'drink' }, follow: 'drink' },
    ],
    livingroom: [
        { kind: 'sit', station: 'sofa', both: true },
        { kind: 'point', station: 'tv' },
        { kind: 'phone', station: 'sofa', prop: { emoji: '📱', label: 'phone' } },
    ],
    meeting: [
        { kind: 'point', station: 'whiteboard' },
        { kind: 'use', station: 'cooler', prop: { emoji: '🥤', label: 'water' }, follow: 'drink' },
        { kind: 'sit', station: 'table', both: true },
    ],
    forest: [
        { kind: 'point', station: 'trees' },
        { kind: 'sit', station: 'picnic', both: true },
        { kind: 'take', station: 'picnic', prop: { emoji: '🍎', label: 'apple' }, follow: 'eat' },
    ],
    clinic: [
        { kind: 'show', station: 'reception', prop: { emoji: '🪪', label: 'card' } },
        { kind: 'use', station: 'cooler', prop: { emoji: '🥤', label: 'water' }, follow: 'drink' },
        { kind: 'sit', station: 'chairs', both: true },
    ],
    classroom: [
        { kind: 'point', station: 'whiteboard' },
        { kind: 'take', station: 'shelf', prop: { emoji: '📘', label: 'book' }, follow: 'give' },
        { kind: 'sit', station: 'desk' },
    ],
    street: [
        { kind: 'point', station: 'houses' },
        { kind: 'drive', station: 'car', both: true },
        { kind: 'sit', station: 'bench', both: true },
    ],
};

/**
 * Give every line its actions. Deterministic, so an episode replays the same.
 *  - line 1: the second actor walks in; the first waves hello;
 *  - a line that uses a vocabulary word: its speaker fetches that object from
 *    the set and shows it; the next line hands it over;
 *  - between those, the set's everyday plot plays out (fridge, coffee, sofa,
 *    car...), each activity followed by its natural sequel (eat, drink, give);
 *  - a travel episode drives off in the car while a plane crosses the sky;
 *  - the last line: a wave goodbye.
 */
export function planBeats(set: EpisodeSet, lines: EpisodeLine[], _target: LangId): void {
    const n = lines.length;
    if (!n) return;
    const plot = PLOT[set] ?? [];
    let p = 0;
    let pendingFollow: { actor: 'A' | 'B'; kind: BeatKind } | null = null;
    let holder: 'A' | 'B' | null = null;
    let seated = false;
    lines.forEach((line, i) => {
        const me = line.speaker, other = me === 'A' ? 'B' : 'A';
        const beats: Beat[] = [];
        if (i === 0) { beats.push({ actor: 'B', kind: 'enter' }, { actor: 'A', kind: 'wave' }); }
        else if (i === n - 1) { beats.push({ actor: me, kind: 'wave' }); }
        else if (line.word) {
            if (seated) { beats.push({ actor: 'A', kind: 'stand' }, { actor: 'B', kind: 'stand' }); seated = false; }
            beats.push({ actor: me, kind: 'take', station: TAKE_STATION[set], prop: { emoji: line.word.emoji, label: line.word.id } });
            holder = me; pendingFollow = { actor: me, kind: 'give' };
        } else if (pendingFollow) {
            const f = pendingFollow; pendingFollow = null;
            if (f.kind === 'give' && holder) { beats.push({ actor: holder, kind: 'give' }); holder = holder === 'A' ? 'B' : 'A'; }
            else beats.push({ actor: f.actor, kind: f.kind });
        } else if (plot.length) {
            const act = plot[p++ % plot.length]!;
            if (act.kind !== 'sit' && seated) { beats.push({ actor: 'A', kind: 'stand' }, { actor: 'B', kind: 'stand' }); seated = false; }
            if (act.both) { beats.push({ actor: me, kind: act.kind, station: act.station }, { actor: other, kind: act.kind, station: act.station }); }
            else beats.push({ actor: me, kind: act.kind, station: act.station, prop: act.prop ?? null });
            if (act.kind === 'sit') seated = true;
            if (act.kind === 'drive') beats.push({ actor: me, kind: 'fly' });
            if (act.prop) holder = me;
            if (act.follow) pendingFollow = { actor: me, kind: act.follow };
        }
        line.beats = beats;
        // Walking and driving want the wide or a following camera, not a close-up.
        if (beats.some(b => b.kind === 'drive')) line.shot = 'follow';
        else if (beats.some(b => b.kind === 'enter' || b.kind === 'sit' || b.kind === 'stand' || b.kind === 'take' || b.kind === 'use' || b.kind === 'give' || b.kind === 'kick')) line.shot = 'wide';
    });
}
