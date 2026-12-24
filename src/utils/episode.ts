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
export type Shot = 'wide' | 'a' | 'b';

export interface EpisodeLine {
    speaker: 'A' | 'B';
    text: string;
    translation: string;
    /** A topic word this line uses: the screen in the set shows it. */
    word: Word | null;
    shot: Shot;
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
        return { speaker, text: (l.text || '').trim(), translation: (l.translation || '').trim(), word, shot: shotFor(i, clean.length, speaker) };
    });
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
    ep.words = pick.slice();
    return ep;
}
