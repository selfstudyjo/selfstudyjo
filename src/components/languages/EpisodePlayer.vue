<template>
  <div class="ep-layer" role="dialog" aria-modal="true" :aria-label="$t('Educational episode')" @keydown.esc="close">
    <div class="ep">
      <header class="ep__bar">
        <div class="ep__title">
          <span class="ep__badge">🎬 {{ $t('Episode') }}</span>
          <strong :dir="dirNative">{{ episode.title }}</strong>
        </div>
        <button class="ep__x" :aria-label="$t('Close')" @click="close">✕</button>
      </header>

      <div ref="hostEl" class="ep__stage">
        <canvas v-if="supported" ref="canvasEl" class="ep__canvas" />
        <div v-if="!ready" class="ep__poster">
          <span class="ep__poster-icon">🎬</span>
          <p>{{ supported ? $t('Building the scene…') : $t('3D is not available on this device; the episode plays as subtitles.') }}</p>
        </div>
        <!-- Subtitles: the line in the language being learned, and its translation. -->
        <div v-if="current" class="ep__subs" aria-live="polite">
          <p class="ep__sub ep__sub--target" :dir="dirTarget" :lang="target">
            <b>{{ speakerName(current.speaker) }}:</b> {{ current.text }}</p>
          <p v-if="showTr && current.translation" class="ep__sub ep__sub--native" :dir="dirNative" :lang="native">{{ current.translation }}</p>
        </div>
        <button v-if="!started && ready" class="ep__play" @click="play">▶ {{ $t('Watch the episode') }}</button>
      </div>

      <div class="ep__progress" aria-hidden="true"><span :style="{ inlineSize: progress + '%' }" /></div>

      <div class="ep__controls">
        <button class="ep-btn" :disabled="index <= 0" :aria-label="$t('Previous line')" @click="seek(index - 1)">⏮</button>
        <button class="ep-btn ep-btn--main" @click="playing ? pause() : play()">{{ playing ? '⏸ ' + $t('Pause') : '▶ ' + $t('Play') }}</button>
        <button class="ep-btn" :disabled="index >= episode.lines.length - 1" :aria-label="$t('Next line')" @click="seek(index + 1)">⏭</button>
        <button class="ep-btn" :disabled="!current" @click="replayLine">🔁 {{ $t('Repeat line') }}</button>
        <label class="ep-toggle"><input v-model="showTr" type="checkbox"> {{ $t('Translation') }}</label>
        <label class="ep-toggle"><input v-model="sound" type="checkbox"> {{ $t('Sound effects') }}</label>
        <span class="ep__count">{{ Math.max(0, index + 1) }} / {{ episode.lines.length }}</span>
      </div>

      <section v-if="episode.words.length" class="ep__vocab">
        <h4>{{ $t('Words in this episode') }}</h4>
        <div class="ep__chips">
          <button v-for="w in episode.words" :key="w.id" class="ep-chip" :class="{ 'is-on': current?.word?.id === w.id }"
                  @click="sayWord(w)">
            <span>{{ w.emoji }}</span> <span :dir="dirTarget" :lang="target">{{ w.text[target] }}</span>
            <small :dir="dirNative">{{ w.text[native] }}</small>
          </button>
        </div>
      </section>
      <p v-if="finished" class="ep__done" role="status">👏 {{ $t('Episode complete! Watch it again, or practise the words above.') }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { Episode, EpisodeLine } from '@/utils/episode';
import type { Word } from '@/utils/languageLearning';
import type { EpisodeStage } from '@/stage3d/episodeStage';
import { figureById } from '@/stage3d/figures';
import { hasWebGL } from '@/stage3d/loader';
import { newsService } from '@/services/news.service';
import { pickVoice, voiceGender } from '@/i18n/speech';
import { bestVoice, GOOD_VOICE, prefetchPronunciation, voiceQuality } from '@/i18n/pronounce';
import { createSpeechAudio } from '@/utils/speechAudio';
import { MALE_RATIO } from '@/components/newscast/voiceShaper';
const shaped = createSpeechAudio();

const props = defineProps<{
    episode: Episode;
    target: string;
    native: string;
    dirTarget: 'ltr' | 'rtl';
    dirNative: 'ltr' | 'rtl';
    /** BCP-47 tag for the platform speech engine. */
    speechTag?: string;
    /** Start playing as soon as the set is built. */
    autoplay?: boolean;
}>();
const emit = defineEmits<{ (e: 'close'): void; (e: 'done'): void }>();

const hostEl = ref<HTMLElement | null>(null);
const canvasEl = ref<HTMLCanvasElement | null>(null);
const stage = shallowRef<EpisodeStage | null>(null);
const supported = ref(true);
const ready = ref(false);
const started = ref(false);
const playing = ref(false);
const finished = ref(false);
const index = ref(-1);
const showTr = ref(true);
const sound = ref(true);
const current = computed<EpisodeLine | null>(() => props.episode.lines[index.value] ?? null);
const progress = computed(() => props.episode.lines.length ? Math.round(((index.value + 1) / props.episode.lines.length) * 100) : 0);

const cast = props.episode.cast.map(id => { try { return figureById(id); } catch { return null; } });
function speakerName(s: 'A' | 'B') { return props.episode.names?.[s === 'A' ? 0 : 1] || cast[s === 'A' ? 0 : 1]?.name || s; }
function genderOf(s: 'A' | 'B') { return cast[s === 'A' ? 0 : 1]?.gender ?? 'female'; }

/* ---- sound library: ambience and effects (public/sounds/episodes, CC0) ---- */
const base = (import.meta as any).env?.BASE_URL || '/';
const sfx = (name: string) => `${base}sounds/episodes/${name}.ogg`;
let ambience: HTMLAudioElement | null = null;
/**
 * A quiet bed for sets the screenplay left silent, varied from episode to
 * episode (the forest is wind one time, a river the next). Ducked under speech.
 */
const AMBIENCE_VARIANTS: Partial<Record<Episode['set'], string[]>> = {
    forest: ['nature', 'river'], park: ['nature', 'river', 'sports'], clinic: ['clinic'], meeting: ['office'],
    livingroom: ['clinic'], classroom: ['school'], kitchen: ['clinic'],
};
function ambienceFor(ep: Episode): string | null {
    const list = AMBIENCE_VARIANTS[ep.set];
    if (!list?.length) return null;
    let h = 0; for (const ch of ep.title + ep.lines.length) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return list[h % list.length]!;
}
function startAmbience() {
    const amb = props.episode.ambience ?? ambienceFor(props.episode);
    if (!sound.value || !amb) return;
    if (!ambience) { ambience = new Audio(sfx(amb)); ambience.loop = true; ambience.volume = 0.1; }
    ambience.play().catch(() => { /* autoplay refused until a click */ });
}
function stopAmbience() { ambience?.pause(); }
/** Background sound drops almost to nothing while somebody speaks. */
function duck(on: boolean) { if (ambience) ambience.volume = on ? 0.025 : 0.1; }
function effect(name: string, volume = 0.35) {
    if (!sound.value) return;
    const a = new Audio(sfx(name)); a.volume = volume; a.play().catch(() => {});
}

/* ---- voices: two actors, two voices ---- */
/** Languages app 36 can voice (its Google route speaks all of them). */
const SERVER_LANGS = ['ar', 'en', 'zh', 'ru', 'tr', 'ja', 'ko', 'fr', 'de', 'es', 'pt', 'hi', 'pl', 'ms', 'th'];
// Vowelled text for lines the screenplay did not vowel already (Arabic), fetched while the set builds.
void prefetchPronunciation(props.target, props.episode.lines.filter(l => !l.say).map(l => l.text));
let voices: SpeechSynthesisVoice[] = [];
const loadVoices = () => { try { voices = window.speechSynthesis?.getVoices() || []; } catch { voices = []; } };
const FEMALE = /female|woman|zira|aria|jenny|salma|zariyah|hoda|xiaoxiao|samantha|victoria|karen|moira|tessa|fiona|amelie|anna|helena|elsa|paulina|yuna|kyoko/i;
let token = 0;
/** The voice each actor was cast with, kept for the whole episode. */
const castVoice: { A: SpeechSynthesisVoice | null; B: SpeechSynthesisVoice | null } = { A: null, B: null };
let audio: HTMLAudioElement | null = null;
function speakLine(text: string, speaker: 'A' | 'B'): Promise<void> {
    const my = ++token;
    return new Promise(resolve => {
        let done = false;
        const finish = () => { if (done) return; done = true; clearTimeout(watch); clearInterval(keep); resolve(); };
        const watch = window.setTimeout(finish, Math.min(30000, 2500 + text.length * 110));
        let keep = 0;
        const synth = window.speechSynthesis;
        const lang = props.target.toLowerCase();
        const gender = genderOf(speaker);
        /*
          CASTING: a voice is used only if it is KNOWN to be this character's
          gender. The two actors never share a voice when two are available.
            1. a device voice confirmed to be the right gender;
            2. the server's gendered voice (ar, en, zh); a stand-in of the other
               gender is reshaped into the right register, never played as is;
            3. a voice in the right language, pitched into the right register.
        */
        const otherVoice = speaker === 'A' ? castVoice.B : castVoice.A;
        let pick = castVoice[speaker];
        if (!pick) {
            const cand = pickVoice(voices, lang, gender, otherVoice);
            pick = cand && voiceGender(cand) === gender ? cand : null;
            if (pick && otherVoice && pick.name === otherVoice.name) {
                const alt = pickVoice(voices.filter(v => v.name !== otherVoice.name), lang, gender);
                if (alt && voiceGender(alt) === gender) pick = alt;
            }
            castVoice[speaker] = pick;
        }
        const viaSynth = (voice: SpeechSynthesisVoice | null, pitch: number) => {
            synth.cancel();
            const u = new SpeechSynthesisUtterance(text);
            if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = props.speechTag || props.target;
            u.rate = 0.92; u.pitch = pitch;
            u.onend = finish; u.onerror = finish;
            u.onboundary = () => { pulse = performance.now(); };
            (window as any).__sfsEpUtter = u;
            synth.speak(u);
            keep = window.setInterval(() => { try { synth.pause(); synth.resume(); } catch { /* none */ } }, 9000);
        };
        // A device voice is used only if it pronounces this language well (English
        // device voices are fine); otherwise the server's voice, which speaks all 15.
        const goodDevice = !!pick && (lang.startsWith('en') || voiceQuality(pick) >= GOOD_VOICE);
        if (synth && pick && goodDevice) { viaSynth(pick as SpeechSynthesisVoice, 1); return; }
        if (SERVER_LANGS.includes(lang.split('-')[0]!)) {
            newsService.speech(text, lang as any, gender, 1, '', true).then(clip => {
                if (my !== token || done) return finish();
                const wrong = clip.gender && clip.gender !== gender;
                if (wrong && gender === 'male' && shaped.capable) { shaped.play(clip.url, MALE_RATIO).then(finish, finish); return; }
                if (wrong) throw new Error('wrong-gender clip');
                audio?.pause(); audio = new Audio(clip.url);
                audio.onended = finish; audio.onerror = finish;
                audio.play().catch(finish);
            }).catch(() => (synth && pick ? viaSynth(pick as SpeechSynthesisVoice, 1) : fallbackPitch()));
            return;
        }
        fallbackPitch();
        function fallbackPitch() {
            if (!synth) return finish();
            // No voice of this gender here: a voice in the right language, pitched into the right register.
            // The best-pronouncing voice in the language, bent only slightly: a strong
            // pitch shift distorts the sounds of the words far more than it changes the gender.
            const any = bestVoice(voices, lang) || null;
            const g = voiceGender(any);
            const pitch = gender === 'male' ? (g === 'male' ? 1 : 0.86) : (g === 'female' ? 1 : 1.14);
            viaSynth(any as SpeechSynthesisVoice | null, pitch);
        }
    });
}
function stopSpeech() {
    token++;
    shaped.stop?.();
    try { window.speechSynthesis?.cancel(); } catch { /* none */ }
    audio?.pause();
}

/* ---- the mouth: word boundaries pulse the energy (speechSynthesis exposes no audio) ---- */
let pulse = 0;
let energyTimer = 0;
function startEnergy(speaker: 'A' | 'B') {
    clearInterval(energyTimer);
    energyTimer = window.setInterval(() => {
        const since = (performance.now() - pulse) / 1000;
        const e = since < 0.22 ? 0.95 : 0.7;
        stage.value?.setSpeaking(speaker, e);
    }, 60);
}
function stopEnergy() { clearInterval(energyTimer); stage.value?.setSpeaking(null, 0); }

/* ---- playback ---- */
let runId = 0;
async function run(from: number) {
    const my = ++runId;
    playing.value = true; started.value = true; finished.value = false;
    startAmbience();
    for (let i = from; i < props.episode.lines.length; i++) {
        if (my !== runId) return;
        index.value = i;
        const line = props.episode.lines[i]!;
        stage.value?.cut(line.shot);
        // The scene acts first: walk to the fridge, make the coffee, sit down, get in the car...
        if (line.word) stage.value?.showWord(line.word.emoji, line.word.text[props.target] || '', line.word.text[props.native] || '');
        await stage.value?.perform(line.beats.filter(b => b.phase !== 'during'));
        if (my !== runId) return;
        // Close on the speaker once the walking is done (wide shots stay wide).
        if (line.shot === 'wide' && i > 0 && i < props.episode.lines.length - 1) stage.value?.cut(line.speaker === 'A' ? 'a' : 'b');
        if (line.word) effect('word', 0.25);
        startEnergy(line.speaker);
        duck(true);
        const during = stage.value?.perform(line.beats.filter(b => b.phase === 'during')) ?? Promise.resolve();
        await Promise.all([speakLine(line.say || line.text, line.speaker), during]);
        duck(false);
        stopEnergy();
        if (my !== runId) return;
        await new Promise(r => setTimeout(r, 420));
    }
    if (my !== runId) return;
    playing.value = false; finished.value = true;
    stage.value?.cut('wide');
    stage.value?.showTitle(props.episode.title);
    effect('applause', 0.3);
    stopAmbience();
    emit('done');
}
function play() {
    if (playing.value) return;
    const from = finished.value || index.value < 0 ? 0 : index.value;
    run(from);
}
function pause() { runId++; playing.value = false; stopSpeech(); stopEnergy(); stopAmbience(); }
function seek(i: number) {
    const n = Math.max(0, Math.min(props.episode.lines.length - 1, i));
    pause(); index.value = n; run(n);
}
function replayLine() { if (index.value >= 0) seek(index.value); }
function sayWord(w: Word) {
    pause();
    stage.value?.showWord(w.emoji, w.text[props.target] || '', w.text[props.native] || '');
    startEnergy('A');
    speakLine(w.text[props.target] || '', 'A').then(stopEnergy);
}
function close() { pause(); emit('close'); }

let ro: ResizeObserver | null = null;
onMounted(async () => {
    loadVoices();
    window.speechSynthesis?.addEventListener?.('voiceschanged', loadVoices);
    supported.value = hasWebGL();
    if (!supported.value) { ready.value = true; return; }
    await nextTick();
    if (!canvasEl.value || !hostEl.value) return;
    try {
        const { createEpisodeStage } = await import('@/stage3d/episodeStage');
        if (!canvasEl.value || !hostEl.value) return;
        stage.value = await createEpisodeStage(canvasEl.value, {
            set: props.episode.set, cast: props.episode.cast, hostEl: hostEl.value,
            entering: (props.episode.lines[0]?.beats ?? []).filter(b => b.kind === 'enter').map(b => b.actor),
            onSound: name => effect(name, 0.3),
        });
        stage.value.showTitle(props.episode.title);
    } catch (e) {
        console.warn('[episode] 3D stage failed', e);
        supported.value = false;
    }
    ready.value = true;
    if (props.autoplay) play();
    ro = new ResizeObserver(() => stage.value?.resize());
    ro.observe(hostEl.value!);
});
onBeforeUnmount(() => {
    pause();
    ro?.disconnect();
    window.speechSynthesis?.removeEventListener?.('voiceschanged', loadVoices);
    stage.value?.dispose();
    ambience = null;
});
</script>

<style scoped>
.ep-layer { position: fixed; inset: 0; z-index: 10020; display: grid; place-items: center; padding: max(0.6rem, env(safe-area-inset-top)) 0.6rem;
  background: rgb(var(--sfs-shade-rgb, 0 0 0) / 0.72); overflow-y: auto; }
.ep { inline-size: min(100%, 72rem); max-block-size: calc(100dvh - 1.2rem); overflow-y: auto; display: grid; gap: 0.6rem; padding: 0.8rem;
  border-radius: 1.1rem; background: var(--sfs-surface, #141a2b); color: var(--sfs-text, #fff);
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14); box-shadow: 0 24px 60px rgb(0 0 0 / 0.45); }
.ep__bar { display: flex; align-items: center; gap: 0.6rem; justify-content: space-between; }
.ep__title { display: flex; align-items: center; gap: 0.6rem; min-inline-size: 0; flex-wrap: wrap; }
.ep__title strong { font-size: 1.05rem; overflow-wrap: anywhere; }
.ep__badge { padding: 0.2rem 0.55rem; border-radius: 999px; font-size: 0.78rem; font-weight: 700;
  background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); }
.ep__x { inline-size: 2.4rem; block-size: 2.4rem; border-radius: 50%; border: 0; cursor: pointer; font-size: 1rem;
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.1); color: inherit; flex: none; }
.ep__stage { position: relative; aspect-ratio: 16 / 9; inline-size: 100%; max-block-size: 62dvh; border-radius: 0.8rem; overflow: hidden; background: #0b1020; }
.ep__canvas { position: absolute; inset: 0; inline-size: 100%; block-size: 100%; display: block; }
.ep__poster { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; gap: 0.4rem; color: #cfd8ff; padding: 1rem; }
.ep__poster-icon { font-size: 3rem; }
.ep__subs { position: absolute; inset-inline: 0; inset-block-end: 0; padding: 0.8rem 1rem 0.9rem; display: grid; gap: 0.2rem; text-align: center;
  background: linear-gradient(transparent, rgb(0 0 0 / 0.78)); }
.ep__sub { margin: 0; color: #fff; text-shadow: 0 1px 3px rgb(0 0 0 / 0.9); unicode-bidi: plaintext; }
.ep__sub--target { font-size: clamp(1rem, 2.4vw, 1.5rem); font-weight: 600; }
.ep__sub--native { font-size: clamp(0.85rem, 1.8vw, 1.1rem); color: #d7e2ff; }
.ep__play { position: absolute; inset: 0; margin: auto; inline-size: fit-content; block-size: fit-content; padding: 0.9rem 1.6rem; border: 0; border-radius: 999px;
  cursor: pointer; font-size: 1.1rem; font-weight: 700; background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); box-shadow: 0 8px 24px rgb(0 0 0 / 0.4); }
.ep__progress { block-size: 0.3rem; border-radius: 999px; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.1); overflow: hidden; }
.ep__progress span { display: block; block-size: 100%; background: var(--sfs-accent, #667eea); transition: inline-size 0.3s; }
.ep__controls { display: flex; flex-wrap: wrap; align-items: center; gap: 0.45rem; }
.ep-btn { min-block-size: max(2.5rem, 40px); padding: 0 0.85rem; border-radius: 0.6rem; cursor: pointer; font: inherit;
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.18); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06); color: inherit; }
.ep-btn:disabled { opacity: 0.45; cursor: default; }
.ep-btn--main { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); border-color: transparent; font-weight: 700; }
.ep-toggle { display: inline-flex; align-items: center; gap: 0.3rem; font-size: 0.9rem; }
.ep__count { margin-inline-start: auto; font-variant-numeric: tabular-nums; color: var(--sfs-text-muted, #b8c0d8); direction: ltr; unicode-bidi: isolate; }
.ep__vocab h4 { margin: 0.2rem 0 0.4rem; font-size: 0.95rem; }
.ep__chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.ep-chip { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.35rem 0.7rem; border-radius: 999px; cursor: pointer; font: inherit;
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.18); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06); color: inherit; }
.ep-chip small { color: var(--sfs-text-muted, #b8c0d8); }
.ep-chip.is-on { border-color: var(--sfs-accent, #667eea); box-shadow: 0 0 0 2px var(--sfs-accent, #667eea) inset; }
.ep__done { margin: 0; text-align: center; font-weight: 600; }
@media (max-width: 640px) {
  .ep { padding: 0.5rem; border-radius: 0.8rem; }
  .ep__stage { max-block-size: 48dvh; }
  .ep-toggle { font-size: 0.82rem; }
}
@media (prefers-reduced-motion: reduce) { .ep__progress span { transition: none; } }
</style>
