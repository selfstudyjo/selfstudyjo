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
/* ------------------------------------------------------------------ *
 * The screenplay: one JSON document per episode, written by app 27
 * (selfstudyai/episodes.py). Everything that happens is in it.
 * ------------------------------------------------------------------ */
export const EPISODE_SCHEMA = 'sfs-episode/5';
export interface ScriptEvent {
    line: number; phase: 'before' | 'during'; actor: 'A' | 'B'; action: BeatKind;
    prop?: string; station?: string; to?: 'A' | 'B'; t?: number;
}
export interface EpisodeScript {
    schema: string; id: string; title: string; kind: string; target: string; native: string; level: string; unit: string; topic: string;
    world: { set: EpisodeSet; map: string; buildings: string[]; vehicles: string[]; stations: string[]; ambience: string | null };
    cast: { role: 'A' | 'B'; figure: string; name: string; gender?: 'female' | 'male'; voice: 'female' | 'male' }[];
    props: { id: string; emoji: string; kind: string; station: string | null; label: Record<string, string> }[];
    dialogue: { i: number; speaker: 'A' | 'B'; text: string; say?: string; translation: string; start: number; duration: number; props: string[] }[];
    events: ScriptEvent[];
    vocabulary: { id: string; emoji: string; text: string; translation: string }[];
    duration: number;
    generated_by: string;
}

export type BeatKind = 'enter' | 'wave' | 'take' | 'give' | 'show' | 'use' | 'drink' | 'eat' | 'sit' | 'stand' | 'point' | 'phone' | 'kick' | 'drive' | 'fly';
export interface Beat {
    actor: 'A' | 'B';
    kind: BeatKind;
    /** before = acted out ahead of the line; during = while it is spoken. */
    phase?: 'before' | 'during';
    station?: string;
    /** The object involved, shown as its picture (a vocabulary word, or a set prop). */
    prop?: { emoji: string; label: string; id?: string; image?: string } | null;
}

export interface EpisodeLine {
    speaker: 'A' | 'B';
    text: string;
    /** What the speech engine reads (fully vowelled Arabic), when it differs from the subtitle. */
    say?: string;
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
    ambience: string | null;
    cast: [string, string];   // figure ids
    /** The names the dialogue uses for A and B (the screenplay matches the figures' genders to them). */
    names?: [string, string];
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
/** Quiet ambience only (nothing that competes with speech); matches episodes.py. */
export const AMBIENCE: Record<EpisodeSet, string | null> = {
    kitchen: null, cafe: 'cafe', street: null, techoffice: 'office', park: null,
    livingroom: null, meeting: null, forest: 'nature', clinic: null, classroom: null,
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

/**
 * No screenplay (an old server, or offline with no AI): the actors greet, talk
 * and say goodbye, and NOTHING else - an object nobody mentioned must never
 * appear. Objects and actions come only from the screenplay.
 */
export function planBeats(_set: EpisodeSet, lines: EpisodeLine[], _target: LangId): void {
    const n = lines.length;
    lines.forEach((line, i) => {
        line.beats = i === 0 ? [{ actor: line.speaker === 'A' ? 'B' : 'A', kind: 'enter', phase: 'before' }, { actor: line.speaker, kind: 'wave', phase: 'during' }]
            : i === n - 1 ? [{ actor: line.speaker, kind: 'wave', phase: 'during' }] : [];
    });
}

/** The screenplay -> what the player plays. */
export function fromScript(sc: EpisodeScript, words: readonly Word[]): Episode {
    const propById = new Map(sc.props.map(p => [p.id, p]));
    const wordById = new Map(words.map(w => [w.id, w]));
    const n = sc.dialogue.length;
    const lines: EpisodeLine[] = sc.dialogue.map((d, i) => {
        const evs = sc.events.filter(e => e.line === d.i);
        const beats: Beat[] = evs.map(e => {
            const p = e.prop ? propById.get(e.prop) : undefined;
            return { actor: e.actor, kind: e.action, phase: e.phase, station: e.station,
                prop: p ? { emoji: p.emoji, label: p.label[sc.target] || p.label.en || p.id, id: p.id, image: wordById.get(p.id)?.image || '' } : null };
        });
        const wid = d.props.find(id => wordById.has(id));
        const moving = evs.some(e => e.phase === 'before' || ['sit', 'drive', 'kick'].includes(e.action));
        const shot: Shot = evs.some(e => e.action === 'drive') ? 'follow' : moving ? 'wide' : shotFor(i, n, d.speaker);
        return { speaker: d.speaker, text: d.text, say: d.say, translation: d.translation, word: wid ? wordById.get(wid)! : null, shot, beats };
    });
    const used = sc.vocabulary.map(v => wordById.get(v.id)).filter((w): w is Word => !!w);
    const cast: [string, string] = [sc.cast.find(c => c.role === 'A')?.figure || 'emma', sc.cast.find(c => c.role === 'B')?.figure || 'david'];
    const names: [string, string] = [sc.cast.find(c => c.role === 'A')?.name || '', sc.cast.find(c => c.role === 'B')?.name || ''];
    return { title: sc.title, set: sc.world.set, ambience: sc.world.ambience, cast, names, lines, words: used, source: 'dialogue' };
}
