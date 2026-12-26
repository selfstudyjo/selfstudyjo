/**
 * Correct pronunciation in every language, not only English.
 *
 * English sounded right everywhere and the other languages did not, for three
 * reasons this module removes, platform-wide, from one place:
 *
 *  1. THE WRONG VOICE WAS CHOSEN. Every picker preferred a LOCAL voice
 *     (`localService`), and outside English the local voice is usually a
 *     legacy desktop or eSpeak voice that mispronounces whole words, while the
 *     same browser offers a neural one ("Microsoft ... Online (Natural)" in
 *     Edge, "Google ..." in Chrome). {@link voiceQuality} ranks them, and
 *     {@link installSpeechQuality} swaps a poor voice for a better voice of the
 *     same language and gender on every utterance the app speaks.
 *  2. PITCH WAS WARPED. A room with no voice of a character's gender bent the
 *     pitch to 0.55 or 1.35 - which distorts vowels and consonants far more
 *     than it changes the gender. Pitch is clamped to a range that keeps
 *     articulation intact; intelligibility beats register.
 *  3. ARABIC IS WRITTEN WITHOUT ITS SHORT VOWELS, so an engine guesses them and
 *     often says a different word. App 27 (`/api/languages/pronounce/`) adds
 *     full tashkeel and returns it only when the letters are unchanged; the
 *     subtitles keep the original text, only the engine reads the vowelled one.
 *
 * Plus {@link speakable}: emoji, markdown and URLs are never read aloud, and a
 * sentence always ends with a mark, so the engine closes its intonation.
 */
import { voiceGender, type SpeakerGender, type VoiceLike } from './speech';

/** A voice at or above this is trusted to pronounce its language correctly. */
export const GOOD_VOICE = 60;

/** How well a voice pronounces its language, 0..100, from what its name says it is. */
export function voiceQuality(v: VoiceLike | null | undefined): number {
    if (!v) return 0;
    const n = (v.name || '').toLowerCase();
    if (/espeak|mbrola|pico\b|festival/.test(n)) return 5;
    if (/natural|neural|online|wavenet|studio|journey/.test(n)) return 100;
    if (/google/.test(n)) return 85;
    if (/-network\b|network/.test(n)) return 80;
    if (/premium|enhanced|siri/.test(n)) return 75;
    if (/-local\b/.test(n)) return 55;            // Android on-device voices: decent
    if (/microsoft|desktop/.test(n)) return 40;   // legacy SAPI voices
    return v.localService === false ? 70 : 45;
}

const prefixOf = (lang: string) => (lang || '').toLowerCase().split(/[-_]/)[0] || '';

/**
 * The best voice for a language. With `gender`, only a voice KNOWN to be that
 * gender qualifies when `strict`; otherwise gender is a strong preference.
 */
export function bestVoice<T extends VoiceLike>(voices: readonly T[], lang: string, gender?: SpeakerGender | null, strict = false): T | null {
    const p = prefixOf(lang);
    let best: T | null = null; let bestScore = -1e9;
    for (const v of voices || []) {
        if (prefixOf(v.lang) !== p) continue;
        const g = voiceGender(v);
        if (strict && gender && g !== gender) continue;
        const score = voiceQuality(v) + (gender ? (g === gender ? 30 : g ? -40 : 0) : 0);
        if (score > bestScore) { best = v; bestScore = score; }
    }
    return best;
}

const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}]/gu;
const END_MARK: Record<string, string> = { zh: '。', ja: '。', hi: '।', th: '' };

/** The text a speech engine should read: no emoji, markup or links; a closing mark. */
export function speakable(text: string, lang: string): string {
    const p = prefixOf(lang);
    let t = String(text || '')
        .replace(/https?:\/\/\S+/g, ' ')
        .replace(/`{1,3}|\*{1,3}|_{2,}|^#+\s*/gm, '')
        .replace(EMOJI, ' ')
        .replace(/\s+[-–—]\s+/g, ', ')
        .replace(/\s+/g, ' ')
        .trim();
    if (p === 'ar') t = t.replace(/\u0640/g, '');          // tatweel is decoration, not a sound
    if (t && !/[.!?。！？؟।…:;"'»”)\]]$/.test(t)) t += END_MARK[p] ?? '.';
    return t;
}

/* ---- vowelled text from app 27, cached for the tab ---- */
const VOCALIZE = new Set(['ar']);
const cache = new Map<string, string>();
const inflight = new Map<string, Promise<void>>();
const key = (lang: string, text: string) => `${prefixOf(lang)}|${text}`;
/** Already vowelled (a screenplay's `say` line): nothing to ask for. */
const VOWELLED = /[\u064B-\u0652]/;

/** The vowelled version of `text`, if already known. */
export function pronounced(text: string, lang: string): string | null {
    return cache.get(key(lang, text)) ?? null;
}

/** Ask for several texts at once (an episode's lines, a lesson's examples). */
export function prefetchPronunciation(lang: string, texts: string[]): Promise<void> {
    const p = prefixOf(lang);
    if (!VOCALIZE.has(p)) return Promise.resolve();
    texts = texts.map(t => speakable(t, p));   // keyed exactly as preparedText and the speak wrapper look it up
    const todo = [...new Set(texts.filter(t => t && !cache.has(key(p, t)) && !inflight.has(key(p, t))))];
    if (!todo.length) return Promise.all(texts.map(t => inflight.get(key(p, t)) || Promise.resolve())).then(() => {});
    const job = import('@/services/languages.service').then(({ languagesService }) => languagesService.pronounce(p, todo))
        .then(out => { out.forEach((v, i) => { if (v) cache.set(key(p, todo[i]!), v); }); })
        .catch(() => { todo.forEach(t => cache.set(key(p, t), t)); })   // AI down: read the text as written
        .finally(() => { todo.forEach(t => inflight.delete(key(p, t))); });
    todo.forEach(t => inflight.set(key(p, t), job));
    return job;
}

/** Speakable text, vowelled where the language needs it; never waits longer than `timeoutMs`. */
export async function preparedText(text: string, lang: string, timeoutMs = 2500): Promise<string> {
    const clean = speakable(text, lang);
    if (!VOCALIZE.has(prefixOf(lang)) || !clean || VOWELLED.test(clean)) return clean;
    const hit = pronounced(clean, lang);
    if (hit) return hit;
    await Promise.race([prefetchPronunciation(lang, [clean]), new Promise(r => setTimeout(r, timeoutMs))]);
    return pronounced(clean, lang) || clean;
}

/* ---- every utterance the app speaks ---- */
const PITCH_MIN = 0.82, PITCH_MAX = 1.18;
let installed = false;

/**
 * Wrap `speechSynthesis.speak` once, at startup. English is left exactly as it
 * was (it was right); every other language gets the best voice of the same
 * gender, a safe pitch, clean text, and vowelled Arabic. A `cancel()` while an
 * utterance waits for its vowels drops it, as the caller expects.
 */
export function installSpeechQuality(): void {
    if (installed || typeof window === 'undefined' || !window.speechSynthesis) return;
    installed = true;
    const synth = window.speechSynthesis;
    const speak = synth.speak.bind(synth);
    const cancel = synth.cancel.bind(synth);
    let gen = 0;
    synth.cancel = () => { gen++; cancel(); };
    synth.speak = (u: SpeechSynthesisUtterance) => {
        try {
            const lang = prefixOf(u.voice?.lang || u.lang || document.documentElement.lang || '');
            if (!lang || lang === 'en') { speak(u); return; }
            const voices = synth.getVoices();
            const cur = u.voice;
            if (voices.length && voiceQuality(cur) < GOOD_VOICE) {
                const g = cur ? voiceGender(cur) : null;
                const better = bestVoice(voices, lang, g, !!g);
                if (better && voiceQuality(better) > voiceQuality(cur) + 10) { u.voice = better; u.lang = better.lang; }
            }
            if (u.pitch < PITCH_MIN) u.pitch = PITCH_MIN;
            if (u.pitch > PITCH_MAX) u.pitch = PITCH_MAX;
            const clean = speakable(u.text, lang);
            const ready = !VOCALIZE.has(lang) || VOWELLED.test(clean) ? clean : pronounced(clean, lang);
            if (ready) { u.text = ready; speak(u); return; }
            const my = gen;
            void preparedText(clean, lang).then(t => { if (my !== gen) return; u.text = t; speak(u); });
        } catch { speak(u); }
    };
}
