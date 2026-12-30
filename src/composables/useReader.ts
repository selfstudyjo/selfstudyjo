/**
 * ONE READER FOR THE WHOLE APP, and the browser half of reading aloud.
 *
 * The decisions -- what is said, in what order, in which language, in what size
 * pieces -- are in `src/utils/reader.ts`, which is plain and checked in node.
 * The routing between a device voice, app 36's server voice and the platform
 * engine is `roomSpeech.planSpeech`, which already exists and is already
 * checked. What is here is the part that can only be done in a browser: the
 * `speechSynthesis` quirks, the Web Audio levelling, the prefetch, and the
 * bookkeeping that stops two sections reading at once.
 *
 * ============================================================
 * WHY THE STATE IS MODULE-LEVEL
 * ============================================================
 *
 * Exactly the reason `useTour` and `useAssistant` are: there are MANY buttons
 * and there must be ONE voice. A lesson page has a Read button on the write-up,
 * on each heading section and in the floating bar; the lab workbench has one on
 * the brief and one on each task. Per-component state means pressing the second
 * one starts a second reader over the top of the first, which is two voices
 * reading two different paragraphs and no way to stop either.
 *
 * `section` is which button is currently reading, so each button can render its
 * own state without knowing about the others. Starting a new section stops the
 * old one, which is what a reader expects from a play button.
 *
 * Deliberately NOT a Pinia store (it is transient UI state about what is
 * audible right now) and deliberately NOT persisted -- a page that started
 * talking on load, because it was talking when the reader left, is a page
 * nobody can use in an office.
 *
 * ============================================================
 * PAUSE KEEPS THE EXACT PLACE
 * ============================================================
 *
 * The place is a CHARACTER of the passage (`position()`, from `utils/speechClock.ts`),
 * because that is the one unit both engines share. Neither engine is really paused: a
 * `BufferSource` has no pause, and `speechSynthesis.pause()` is unreliable and already used
 * as Chrome's keep-alive. The sound is stopped and the place is kept; Play starts the clip at
 * that sample, or gives the device voice the rest of the sentence from the word it was on.
 * It used to say the whole passage again, up to twenty seconds of it.
 */

import { computed, ref } from 'vue';

import {
    dominantLanguage, estimateMs, type Passage, type ReaderLang, type ReadingPlan,
} from '@/utils/reader';
import {
    NO_SERVER, describe as describeSpeech, deviceCanSpeak, planSpeech,
    serverVoicesFor, type ServerVoices,
} from '@/utils/roomSpeech';
import { createSpeechAudio } from '@/utils/speechAudio';
import { atWeight, spokenPieces, timeline, weigh, wordEnd, wordStart, type Timeline } from '@/utils/speechClock';
import { shapeRatio } from '@/components/newscast/voiceShaper';
import { platformCaster } from '@/services/platformVoices.service';
import { serverRatio, utteranceTune, type VoiceCaster } from '@/utils/platformVoices';
import { estimateDurationMs, type VoiceLike } from '@/components/newscast/newscastEngine';
import { getLocale } from '@/i18n/locales';
import { newsService, type SpeechCapabilities } from '@/services/news.service';

export type ReaderState = 'idle' | 'loading' | 'playing' | 'paused';

/* ------------------------------------------------------------------ *
 * The one reader
 * ------------------------------------------------------------------ */

const state = ref<ReaderState>('idle');
/** Which section is reading. Null when nothing is. */
const section = ref<string | null>(null);
const index = ref(0);
const total = ref(0);
/** What the reader is actually hearing, for the bar to show. */
const voiceNote = ref('');
/** A refusal the reader needs to know about. Never a stack trace. */
const error = ref('');

let plan: ReadingPlan | null = null;

/* ------------------------------------------------------------------ *
 * WHERE THE VOICE REALLY IS
 *
 * A picture that follows the voice needs three facts the state above cannot give:
 * which passage is being HEARD (`index` moves while its audio is still being fetched),
 * where in its text the voice is, and when it has finished. `voiced` changes at the
 * moment sound starts and `position()` is read once per frame. How the place is found is
 * in `utils/speechClock.ts`.
 * ------------------------------------------------------------------ */
/** The passage whose sound has started, or -1. */
const voiced = ref(-1);
let place = 0;                               // the last known character of the voiced passage
let live: (() => number) | null = null;      // reads it while there is sound
let pending = 0;                             // where the passage being prepared will begin
let over = false;                            // the passage was said to its end: only its rest is left
let hold: { at: number; char: number } | null = null;   // where a pause left off
/** Weight a millisecond (speechClock.weigh), learned per voice from sentences already spoken. */
const PACES = 'sfs-voice-pace';
const paces = new Map<string, number>((() => { try { const x = JSON.parse(localStorage.getItem(PACES) || '[]'); return Array.isArray(x) ? x : []; } catch { return []; } })());
function learnPace(key: string, value: number): void {
    const old = paces.get(key);
    paces.set(key, old ? old * 0.6 + value * 0.4 : value);      // one odd sentence must not set the pace of the next
    try { localStorage.setItem(PACES, JSON.stringify([...paces].slice(-12))); } catch { /* private mode */ }
}
/** Voices that report their words. */
const reports = new Set<string>();
/** Awaited after each passage: the player lets its picture finish and rest. */
let between: ((index: number) => Promise<void> | void) | null = null;

const lengthOf = (i: number) => plan?.passages[i]?.text.length || 1;
function began(at: number, char: number, read: (() => number) | null): void { place = char; live = read; over = false; voiced.value = at; }

/** The character the voice is on, in the passage `voiced`. */
function position(): number {
    if (voiced.value < 0) return 0;
    if (live) place = Math.max(0, Math.min(lengthOf(voiced.value), live()));
    return place;
}
/** The same as 0..1 of the passage. */
const progress = (): number => (voiced.value < 0 ? 0 : position() / lengthOf(voiced.value));

/**
 * Bumped by every stop, pause and new read.
 *
 * A synthesis is a network round trip and a decode is asynchronous, so a
 * reader who presses Stop and then presses Play on another section has two
 * chains in flight. Without this the abandoned one resumes talking over the new
 * one -- and `speechSynthesis` has no AbortController, which is why this is a
 * counter rather than a signal. Same shape as the Newscast's and
 * `speechAudio`'s own.
 */
let turn = 0;

let keepAlive: ReturnType<typeof setInterval> | null = null;
let watchdog: ReturnType<typeof setTimeout> | null = null;
/** Held while it speaks: Chrome may garbage-collect an utterance nobody refers to, and then
 *  neither speaks the rest nor fires `onend`. */
let speakingNow: SpeechSynthesisUtterance | null = null;
/** When the engine was last cancelled. Speaking in the same instant is silently dropped by Chrome. */
let cancelledAt = 0;

/**
 * Web Audio, shared for the life of the tab.
 *
 * One instance rather than one per section: an `AudioContext` is a scarce
 * resource (browsers cap live ones at about six and then start silently killing
 * the OLDEST, which looks like the voice simply stopping) and the decoded-clip
 * cache inside it is what makes replaying a passage after a pause free.
 */
const audio = createSpeechAudio();

/* ------------------------------------------------------------------ *
 * Voices
 * ------------------------------------------------------------------ */

const voices = ref<VoiceLike[]>([]);

/**
 * App 36's capability payload, fetched ONCE and read per language.
 *
 * One request rather than one per language, because the answer for all three
 * arrives in the same body -- and this is a round trip to a PythonAnywhere
 * replica whose first answer of the day takes ~20 seconds, in front of a button
 * somebody has just pressed.
 *
 * `null` means "not asked yet"; a failed probe stores an empty payload so it is
 * not retried on every passage. `NO_SERVER` is then what `serverVoicesFor`
 * answers, and the platform route carries the read.
 */
let capabilities: SpeechCapabilities | null = null;
let probing: Promise<void> | null = null;
const PROBE_MS = 10000;

/**
 * THE NARRATOR IS FEMALE, and that is a practical decision rather than a
 * default nobody thought about.
 *
 * App 36's fallback provider -- which is what is in charge whenever `edge-tts`
 * is missing from the replica, and it has been for some time -- has exactly ONE
 * voice per language and it is female in all three. Asking for a female
 * narrator therefore makes `planSpeech` answer `matched` with nothing to
 * correct, and the whole pitch-reshaping pass is skipped on every passage.
 *
 * A male narrator would be reshaped clip by clip on that configuration: a
 * resample plus a WSOLA pass per passage, for a voice nobody asked to be male.
 * Where the platform grows a second narrator this becomes a preference; until
 * then it is the choice that costs a reader nothing.
 */
const NARRATOR = 'female' as const;
/** Published platform voices (app 27): the reader may read with one of the female voices. */
let platformVoices: VoiceCaster | null = null;
void platformCaster(0).then((c) => { platformVoices = c; });
const narratorVoice = () => (platformVoices ? platformVoices.voiceFor('reader', NARRATOR, 'reader') : null);

function loadVoices(): void {
    try {
        voices.value = (window.speechSynthesis?.getVoices() || []) as VoiceLike[];
    } catch {
        voices.value = [];
    }
}

/**
 * Read the device list and, ONLY IF IT IS NEEDED, ask app 36 what it can do.
 *
 * `getVoices()` is empty on its first synchronous call in every browser -- the
 * list arrives asynchronously and `voiceschanged` fills it in, and it can fire
 * more than once. Casting without this gets a null and the platform's default
 * robotic voice, in whatever language it happens to be.
 *
 * THE CAPABILITY PROBE IS SKIPPED WHEN THE DEVICE CAN ALREADY SPEAK EVERY
 * LANGUAGE IN THE PLAN, and that is the whole reason `deviceCanSpeak` exists in
 * `roomSpeech`: it is a round trip to a PythonAnywhere replica whose first
 * answer of the day takes ~20 seconds, and it sat in front of `run()` on an
 * `await`. So on a machine with a perfectly good local voice the reader spent
 * twenty seconds deciding not to use the server -- twenty seconds of silence
 * after a press, which is the one number `SPEECH_BUDGET` is tuned around and
 * the commonest reason somebody presses a play button twice.
 *
 * It is still awaited when it IS needed, because `planSpeech` cannot choose
 * between the server route and the platform route without the answer -- and
 * getting that wrong is a silent `speechSynthesis` call for a language the
 * machine has no voice for, which is the noise this whole module exists to
 * avoid.
 */
async function probe(languages: ReaderLang[]): Promise<void> {
    loadVoices();
    if (languages.every(lang => deviceCanSpeak(voices.value, lang))) return;
    // one request, awaited by everybody: a pause pressed while it runs must not lose its answer
    probing ||= newsService.speechCapabilities().then(c => { capabilities = c; }, () => { capabilities = null; probing = null; });
    // a sleeping server must not hold the Play button: the answer is still used when it comes
    await Promise.race([probing, new Promise<void>(r => setTimeout(r, PROBE_MS))]);
}

function serverFor(lang: ReaderLang): ServerVoices {
    if (!capabilities) return NO_SERVER;
    return serverVoicesFor(capabilities, lang);
}

/* ------------------------------------------------------------------ *
 * Reading speed
 * ------------------------------------------------------------------ */

const RATE_KEY = 'sfs-reader-rate';
export const RATES = [0.8, 1, 1.25, 1.5] as const;

function storedRate(): number {
    try {
        const raw = Number(window.localStorage.getItem(RATE_KEY));
        return RATES.includes(raw as (typeof RATES)[number]) ? raw : 1;
    } catch {
        // Safari in private mode throws on localStorage, and a reader who
        // cannot store a preference should still be able to listen.
        return 1;
    }
}

const rate = ref(storedRate());

function setRate(value: number): void {
    rate.value = RATES.includes(value as (typeof RATES)[number]) ? value : 1;
    try { window.localStorage.setItem(RATE_KEY, String(rate.value)); } catch { /* fine */ }
}

/* ------------------------------------------------------------------ *
 * Saying one passage
 * ------------------------------------------------------------------ */

/**
 * MARK THE DOCUMENT WHILE A BAR IS UP, so the page can reserve room for it.
 *
 * `.app-container > .main-content` is the scroll container and it reserves
 * `clamp(80px, 14vh, 110px)` of bottom padding. Measured, the bar is 115px tall
 * plus a 16px offset at 390px -- so without this the last ~20px of the final
 * element on the page sits underneath it, which on a lesson is the bottom of
 * the comment box and on a runbook is the last line of the last step. The rule
 * that consumes this lives in `default-layout.css`, which is the file that owns
 * that element's padding; a rule for `.main-content` in the control's own
 * stylesheet would be a page-layout decision taken by a button.
 *
 * An attribute rather than a class, so it cannot collide with anything, and on
 * `<html>` rather than `<body>` because that is where the theme system already
 * writes and the two are read together.
 */
function markReading(active: boolean): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (active) root.setAttribute('data-sfs-reading', '1');
    else root.removeAttribute('data-sfs-reading');
}

function clearTimers(): void {
    if (keepAlive) { clearInterval(keepAlive); keepAlive = null; }
    if (watchdog) { clearTimeout(watchdog); watchdog = null; }
}

function cancelSpeech(): void {
    clearTimers();
    position(); live = null;
    audio.stop();
    speakingNow = null;
    cancelledAt = Date.now();
    try { window.speechSynthesis?.cancel(); } catch { /* no engine here */ }
}

/**
 * Say one passage through `speechSynthesis`, from character `from`. Resolves when it has
 * finished: true if it was heard. Never rejects.
 *
 * SENTENCE BY SENTENCE. Each sentence is an utterance of its own, so its start is an event
 * the engine reports, whatever else it does not; and none is long enough for Chrome to cut.
 */
async function sayOnDevice(passage: Passage, mine: number, at: number, from: number): Promise<boolean> {
    const plan = planSpeech(voices.value, passage.lang, NARRATOR, 0, serverFor(passage.lang), audio.capable);
    voiceNote.value = describeSpeech(plan, getLocale(passage.lang).name);
    let heard = false;
    for (const piece of spokenPieces(passage.text, wordStart(passage.text, from))) {
        let said = await utter(piece, passage, plan, mine, at, 0);
        if (mine !== turn) return true;
        if (!said) { said = await utter(piece, passage, plan, mine, at, 1); if (mine !== turn) return true; }   // Chrome drops one now and then
        if (!said) return heard;
        heard = true;
    }
    return true;
}

/** One sentence. False when the engine never started it. */
function utter(piece: { at: number; text: string }, passage: Passage, plan: ReturnType<typeof planSpeech>, mine: number, at: number, attempt: number): Promise<boolean> {
    return new Promise<boolean>(resolve => {
        // Every binding a closure reads is declared before the closure (a `const` read
        // before its line is an error, and in a callback it is a promise that never settles).
        const key = `${plan.voice?.name || plan.lang}|${rate.value}`, weights = weigh(piece.text), total = Math.max(1, weights[weights.length - 1]!);
        const budget = estimateDurationMs(piece.text, passage.lang, rate.value), remote = !!plan.voice && (plan.voice as unknown as SpeechSynthesisVoice).localService === false;
        // THIS utterance's own timers: a cancelled one reports its end later, when the next is
        // already speaking, and must not take that one's watchdog with it.
        let settled = false, started = 0, mineAlive: ReturnType<typeof setInterval> | null = null, mineDog: ReturnType<typeof setTimeout> | null = null;
        let word = -1, when = 0;      // the word last reported, and when
        const finish = (said: boolean) => {
            if (settled) return;
            settled = true;
            if (mineAlive) clearInterval(mineAlive);
            if (mineDog) clearTimeout(mineDog);
            if (keepAlive === mineAlive) keepAlive = null;
            if (watchdog === mineDog) watchdog = null;
            resolve(said);
        };
        const where = () => {
            const pace = paces.get(key) || total / Math.max(300, budget), now = performance.now();
            if (word >= 0) return piece.at + Math.min(wordEnd(piece.text, word), atWeight(weights, weights[word]! + (now - when) * pace));
            const guess = atWeight(weights, (now - started) * pace);
            // a voice that reports its words is on the first one until it says otherwise
            return piece.at + Math.min(reports.has(key) ? wordEnd(piece.text, 0) : piece.text.length * 0.98, guess);
        };
        const start = () => {
            if (started || mine !== turn || settled) return;
            started = performance.now();
            began(at, piece.at, where);
            if (mineDog) clearTimeout(mineDog);
            // `onend` sometimes never comes: move on rather than stand still for ever
            mineDog = watchdog = setTimeout(() => finish(true), Math.max(5000, budget * 1.8 + 4000));
        };

        let utterance: SpeechSynthesisUtterance;
        try { utterance = new SpeechSynthesisUtterance(piece.text); } catch { finish(false); return; }
        utterance.lang = plan.lang;
        utterance.pitch = plan.pitch;
        utterance.rate = rate.value;
        { const tune = utteranceTune(utterance.pitch, utterance.rate, narratorVoice()); utterance.pitch = tune.pitch; utterance.rate = tune.rate; }
        // Left UNSET on the platform route: an assigned `voice` OVERRIDES `lang`, so leaving it
        // is what lets the platform reach an OS voice `getVoices()` never listed.
        if (plan.voice) utterance.voice = plan.voice as unknown as SpeechSynthesisVoice;
        // the second try uses a voice of this computer: an online one that stays silent stays silent
        if (attempt && remote) { const own = voices.value.find(v => (v as unknown as SpeechSynthesisVoice).localService && v.lang?.toLowerCase().startsWith(passage.lang)); if (own) utterance.voice = own as unknown as SpeechSynthesisVoice; }
        utterance.onstart = () => {
            // Stop was pressed between speak() and the first sound: some engines ignore a cancel
            // in that moment and read the sentence anyway
            if (mine !== turn && (!speakingNow || speakingNow === utterance)) { cancelledAt = Date.now(); try { window.speechSynthesis.cancel(); } catch { /* gone */ } return; }
            start();
        };
        utterance.onboundary = (e: SpeechSynthesisEvent) => {
            start();
            if (mine !== turn || settled || (e.name && e.name !== 'word')) return;
            reports.add(key);
            word = Math.max(0, Math.min(piece.text.length, e.charIndex || 0)); when = performance.now();
        };
        utterance.onend = () => {
            // a real ending teaches the pace of this voice; a cancelled one does not
            const took = performance.now() - started;
            if (started && !settled && mine === turn && piece.text.length > 20 && took > 600) learnPace(key, total / Math.max(300, took - 250));
            finish(started > 0);
        };
        utterance.onerror = (e: SpeechSynthesisErrorEvent) => {
            // somebody else silenced the engine: that is a pause, not a sentence to skip
            if (!settled && mine === turn && started && /interrupted|canceled/.test(e.error || '')) { pause(); finish(true); return; }
            finish(started > 0 && e.error !== 'synthesis-failed');
        };

        // Chrome stops its online voices after ~15 seconds unless they are paused and resumed
        if (remote) mineAlive = keepAlive = setInterval(() => {
            try { window.speechSynthesis.pause(); window.speechSynthesis.resume(); } catch { /* the watchdog moves us on */ }
        }, 9000);

        const speak = () => {
            if (mine !== turn) { finish(true); return; }
            try {
                speakingNow = utterance;
                // an engine left paused accepts speak() and says nothing
                window.speechSynthesis.resume();
                window.speechSynthesis.speak(utterance);
            } catch { finish(false); return; }
            // NOT started on a guess: a picture that moves with no sound is out of step from its
            // first second. An engine that has not begun is asked once more, then given up on.
            mineDog = watchdog = setTimeout(() => {
                if (started || settled) return;
                settled = true; cancelledAt = Date.now();
                try { window.speechSynthesis.cancel(); } catch { /* gone */ }
                resolve(false);
            }, (remote ? 5000 : 3500) + attempt * 1500);
        };
        const since = Date.now() - cancelledAt;
        if (since < 120) setTimeout(speak, 120 - since); else speak();
    });
}

/**
 * Say one passage through app 36. Resolves false when it could not.
 *
 * `false` rather than a throw, because the caller's answer to "the server could
 * not say this" is to try the device engine for the same passage rather than to
 * abandon the document -- and a partly-read section is the failure this whole
 * feature exists to avoid.
 */
async function sayOnServer(passage: Passage, mine: number, at: number, from: number): Promise<boolean> {
    const locale = getLocale(passage.lang);
    const server = serverFor(passage.lang);
    const spoken = planSpeech(voices.value, passage.lang, NARRATOR, 0,
                              server, audio.capable);
    if (spoken.route !== 'server') return false;

    try {
        const clip = await newsService.speech(
            passage.text, passage.lang, NARRATOR, rate.value, '', spoken.allowAnyVoice);
        if (mine !== turn) return true;
        voiceNote.value = describeSpeech(spoken, locale.name, clip.voice);
        // RESHAPE WHAT ACTUALLY ARRIVED, not what was asked for. `shapeRatio`
        // answers 1 for a direction it has no honest number for and `play`
        // skips the whole resynthesis pass on 1, so a correctly-voiced clip is
        // never bent -- bending one that did not need it only makes it sound
        // synthetic.
        const ratio = serverRatio(spoken.shapeTo ? shapeRatio(clip.gender, spoken.shapeTo) : 1, narratorVoice());
        let sounded = false, line: Timeline | null = null;
        await audio.play(clip.url, ratio, () => { sounded = true; if (mine === turn) began(at, from, () => line!.toChar(audio.progress())); },
            (quiet) => { line = timeline(passage.text, quiet); return line.toTime(from); });
        return sounded || mine !== turn;   // a clip that would not decode is said by the device instead
    } catch {
        return false;
    }
}

/**
 * Prefetch the next passage while this one is playing.
 *
 * `newsService.speech` caches per tab and de-duplicates in-flight requests, so
 * this is free to call and the real request is the one the loop makes a moment
 * later. Without it there is a synthesis round trip of silence between every
 * passage, which on a warm replica is a second and on a cold one is twenty --
 * and a gap that long reads as the reader having stopped.
 */
function prefetch(next: Passage | undefined): void {
    if (!next) return;
    const spoken = planSpeech(voices.value, next.lang, NARRATOR, 0,
                              serverFor(next.lang), audio.capable);
    if (spoken.route !== 'server') return;
    void newsService
        .speech(next.text, next.lang, NARRATOR, rate.value, '', spoken.allowAnyVoice)
        .catch(() => { /* the loop will report it if it matters */ });
}

/* ------------------------------------------------------------------ *
 * The loop
 * ------------------------------------------------------------------ */

/** Consecutive server failures before the read is abandoned with a message. */
const MAX_FAILURES = 3;

async function run(mine: number, from: number, char = 0): Promise<void> {
    if (!plan) return;
    let failures = 0;

    for (let at = from; at < plan.passages.length; at++) {
        if (mine !== turn) return;
        index.value = at;
        const passage = plan.passages[at]!, begin = at === from ? char : 0;
        pending = begin; over = false; live = null;

        state.value = 'playing';
        prefetch(plan.passages[at + 1]);

        const said = await sayOnServer(passage, mine, at, begin);
        if (mine !== turn) return;

        if (said) {
            failures = 0;
        } else {
            const spoken = planSpeech(voices.value, passage.lang, NARRATOR, 0,
                                      serverFor(passage.lang), audio.capable);
            // Only count a failure where the SERVER was the plan. A device or
            // platform route is not a failure at all, and counting it would
            // abandon the read after three passages on every machine that has
            // its own voices -- i.e. on the fast path.
            const heard = await sayOnDevice(passage, mine, at, begin);
            if (mine !== turn) return;
            if (!heard) {      // no engine will say it: stop HERE, so whoever draws can go on from this place
                error.value = 'speech-unavailable'; finishRead(); return;
            }
            if (spoken.route === 'server') failures++; else failures = 0;
        }
        // Said to the end: whatever is drawn may complete, and rests before the next passage.
        voiced.value = at; live = null; place = passage.text.length; over = true;
        if (between) { await between(at); if (mine !== turn) return; }

        if (failures >= MAX_FAILURES) {
            // Skipping one failed line is right; skipping silently through
            // forty of them reads as "the play button does nothing". Same rule
            // the Newscast follows.
            error.value = 'speech-unavailable';
            finishRead();
            return;
        }
    }

    if (mine === turn) finishRead();
}

function finishRead(): void {
    turn++;
    clearTimers();
    markReading(false);
    state.value = 'idle';
    section.value = null;
    index.value = 0;
    total.value = 0;
    voiced.value = -1; place = 0; pending = 0; live = null; over = false; hold = null; between = null;
    plan = null;
}

/* ------------------------------------------------------------------ *
 * The surface
 * ------------------------------------------------------------------ */

/**
 * Start reading a section, stopping whatever was reading before.
 *
 * MUST be called from inside a click. An `AudioContext` created outside a user
 * gesture starts `suspended` and every `start()` on it is silently ignored --
 * no error, no event, a section that reads in complete silence. `prime()` is
 * the unlock, and it is the first thing this does for that reason.
 */
async function read(id: string, next: ReadingPlan, from = 0, options: { between?: (index: number) => Promise<void> | void; char?: number } = {}): Promise<void> {
    cancelSpeech();
    turn++;
    const mine = turn;
    between = options.between || null;
    voiced.value = -1; place = 0; live = null; over = false; hold = null;

    audio.prime();
    error.value = '';
    voiceNote.value = '';

    if (!next.passages.length) {
        state.value = 'idle';
        section.value = null;
        return;
    }

    plan = next;
    section.value = id;
    markReading(true);
    // `from`: play again after a stop, or a jump to a step, carries on from there
    const first = Math.max(0, Math.min(from, next.passages.length - 1));
    index.value = first; pending = options.char || 0;
    total.value = next.passages.length;
    state.value = 'loading';

    await probe(next.languages);
    if (mine !== turn) return;
    await run(mine, first, pending);
}

/** Stop and forget. Safe to call when nothing is reading. */
function stop(): void {
    cancelSpeech();
    finishRead();
}

/** Hold, at the character the voice is on. */
function pause(): void {
    if (state.value !== 'playing' && state.value !== 'loading') return;
    const char = live ? position() : pending;
    hold = over ? { at: index.value + 1, char: 0 } : { at: index.value, char };
    turn++;
    cancelSpeech();
    state.value = 'paused';
}

/** Go on from exactly there. Must run in a click, like `read`. */
function resume(): void {
    if (state.value !== 'paused' || !plan) return;
    turn++;
    const mine = turn, from = hold || { at: index.value, char: 0 };
    hold = null;
    audio.prime();
    if (from.at >= plan.passages.length) { finishRead(); return; }
    index.value = from.at; pending = from.char; over = false;
    state.value = 'loading';
    void probe(plan.languages).then(() => { if (mine === turn) void run(mine, from.at, from.char); });
}

function toggle(id: string, next: () => ReadingPlan): void {
    if (section.value === id) {
        if (state.value === 'paused') { resume(); return; }
        if (state.value === 'playing' || state.value === 'loading') { pause(); return; }
    }
    void read(id, next());
}

/** Skip to the next passage. Stops at the end rather than wrapping. */
function next(): void {
    if (!plan || section.value === null) return;
    const at = index.value + 1;
    if (at >= plan.passages.length) { stop(); return; }
    turn++;
    const mine = turn;
    cancelSpeech();
    voiced.value = -1; hold = null;
    index.value = at;
    void run(mine, at);
}

/** Back to the start of the previous passage, or of this one. */
function previous(): void {
    if (!plan || section.value === null) return;
    const at = Math.max(0, index.value - 1);
    turn++;
    const mine = turn;
    cancelSpeech();
    voiced.value = -1; hold = null;
    index.value = at;
    void run(mine, at);
}

const active = computed(() => state.value !== 'idle');
const languages = computed<ReaderLang[]>(() => plan?.languages ?? []);
const currentLanguage = computed<ReaderLang | null>(
    () => plan?.passages[index.value]?.lang ?? null);
const remainingMs = computed(() => {
    if (!plan) return 0;
    return plan.passages.slice(index.value).reduce(
        (total, p) => total + estimateDurationMs(p.text, p.lang, rate.value), 0);
});

/**
 * Keep the device voice list fresh.
 *
 * `voiceschanged` can fire more than once and often fires well after the first
 * `getVoices()` returned nothing, so a list read only at the first press is a
 * list that is empty on the first press of the session -- which is the press
 * that decides whether anybody uses this feature.
 */
if (typeof window !== 'undefined' && window.speechSynthesis) {
    loadVoices();
    try {
        window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    } catch {
        // Older Safari exposes the handler property and not the event target.
        (window.speechSynthesis as unknown as {
            onvoiceschanged: (() => void) | null;
        }).onvoiceschanged = loadVoices;
    }
}

export function useReader() {
    return {
        /* state */
        state,
        section,
        index,
        total,
        active,
        voiceNote,
        error,
        languages,
        currentLanguage,
        remainingMs,
        rate,
        voiced,
        progress,
        position,

        /* actions */
        read,
        stop,
        pause,
        resume,
        toggle,
        next,
        previous,
        setRate,

        /** Is THIS section the one reading? What a button asks. */
        isReading: (id: string) => section.value === id,
        /** How long the whole plan would take. Exposed for the button's label. */
        estimateMs,
        dominantLanguage,
    };
}
