<template>
  <div class="lt">
    <!-- ===== setup: pick a topic ===== -->
    <section v-if="phase === 'setup'" class="lt-setup">
      <div class="lt-hero" :class="'lt-hero--' + mode">
        <span class="lt-hero__orb" aria-hidden="true"><span /></span>
        <div>
          <h3>{{ mode === 'test' ? $t('Speaking test') : $t('Live conversation with AI') }}</h3>
          <p v-if="mode === 'test'">{{ $t('The AI examiner asks {v0} questions that get a little harder each time. Answer by speaking. At the end you get a score out of 100 and a report.', { v0: questions }) }}</p>
          <p v-else>{{ $t('Talk freely, like a real call. When your microphone is on, the AI listens; when you stop speaking it answers. Mute the microphone whenever you want and the AI will not listen. End the session at any time to get your report.') }}</p>
        </div>
      </div>
      <h4 class="lt-h4">{{ $t('Choose a topic') }}</h4>
      <div class="lt-topics">
        <button v-for="tp in topics" :key="tp.id" class="lt-topic" :class="{ 'is-on': topicId === tp.id && !customTopic.trim() }"
                :aria-pressed="topicId === tp.id && !customTopic.trim()" @click="topicId = tp.id; customTopic = ''">
          <span aria-hidden="true">{{ tp.icon }}</span>{{ tp.title }}
        </button>
      </div>
      <label class="lt-field">
        <span>{{ $t('Or type your own topic') }}</span>
        <input v-model="customTopic" maxlength="100" :placeholder="$t('e.g. my favourite film, a job interview, planning a trip')">
      </label>
      <p v-if="micError" class="lt-warn" role="alert">{{ micError }}</p>
      <button class="lt-btn lt-btn--primary lt-btn--big" @click="start">
        {{ mode === 'test' ? '🎖️ ' + $t('Start the test') : '🎙️ ' + $t('Start talking') }}
      </button>
    </section>

    <!-- ===== live ===== -->
    <section v-else-if="phase === 'live'" class="lt-live">
      <div class="lt-stage" :class="{ 'is-speaking': aiSpeaking, 'is-thinking': busy, 'is-hearing': hearing }">
        <!-- The tutor: a Roblox-style teacher in a language-school classroom,
             built from Self-Study Roblox library models (stage3d/offices.ts). -->
        <PersonStage class="lt-teacher" :seats="teacherSeats" :speaking="aiSpeaking ? 'tutor' : null"
                     :energy="aiSpeaking ? 0.72 : 0" grid-class="lt-teacher__grid" tile-class="lt-teacher__tile" />
        <p class="lt-status" role="status" aria-live="polite">{{ statusText }}</p>
        <div class="lt-top">
          <span class="lt-pill">⏱ {{ clock }}</span>
          <span class="lt-pill">{{ topicTitle }}</span>
          <span v-if="mode === 'test'" class="lt-pill lt-pill--accent">{{ $t('Question {v0} of {v1}', { v0: Math.min(answered + 1, questions), v1: questions }) }}</span>
          <span class="lt-pill">{{ engine === 'browser' ? $t('Live speech recognition') : engine === 'server' ? $t('Server speech recognition') : $t('Typing only') }}</span>
        </div>
      </div>

      <div ref="logEl" class="lt-log" aria-live="polite">
        <div v-for="(m, i) in messages" :key="i" class="lt-msg" :class="'lt-msg--' + m.role">
          <p :dir="dirTarget" :lang="target">{{ m.content }}</p>
          <small v-if="m.translation && showTr" :dir="dirNative">{{ m.translation }}</small>
          <small v-if="m.correction" class="lt-fix">✏️ <span :lang="target" :dir="dirTarget">{{ m.correction }}</span></small>
          <small v-if="m.tip" class="lt-tip" :dir="dirNative">💡 {{ m.tip }}</small>
          <button v-if="m.role === 'assistant'" class="lt-icon" :aria-label="$t('Listen again')" @click="replay(m.content)">🔊</button>
        </div>
        <div v-if="pendingText" class="lt-msg lt-msg--user lt-msg--draft"><p :dir="dirTarget" :lang="target">{{ pendingText }}…</p></div>
      </div>
      <p v-if="error" class="lt-warn" role="alert">{{ error }}</p>

      <div class="lt-controls">
        <button class="lt-mic" :class="{ 'is-off': !micOn }" :aria-pressed="micOn" :style="{ '--lvl': level }"
                :aria-label="micOn ? $t('Mute microphone') : $t('Unmute microphone')" @click="toggleMic">
          <span aria-hidden="true">{{ micOn ? '🎙️' : '🔇' }}</span>
          <small>{{ micOn ? $t('Listening - tap to mute') : $t('Muted - the AI is not listening') }}</small>
        </button>
        <button v-if="aiSpeaking" class="lt-btn" @click="stopSpeaking">⏭ {{ $t('Skip') }}</button>
        <button v-if="pendingText && !busy" class="lt-btn" @click="commit">➤ {{ $t('Send now') }}</button>
        <button class="lt-btn lt-btn--end" :disabled="finishing" @click="finish">⏹ {{ $t('End and get report') }}</button>
      </div>
      <form class="lt-type" @submit.prevent="sendTyped">
        <input v-model="typed" :dir="dirTarget" :lang="target" maxlength="500" :placeholder="$t('Or type your answer…')">
        <button class="lt-btn lt-btn--primary" :disabled="busy || !typed.trim()">{{ $t('Send') }}</button>
      </form>
      <label v-if="mode === 'talk'" class="lt-toggle"><input v-model="showTr" type="checkbox"> {{ $t('Show translations') }}</label>
    </section>

    <!-- ===== report ===== -->
    <section v-else-if="phase === 'reporting'" class="lt-wait" role="status">
      <span class="lt-spinner" aria-hidden="true" />{{ $t('Preparing your report…') }}
    </section>
    <section v-else-if="record" class="lt-done">
      <TalkReport :report="record.report" :mode="mode" :topic="record.topic" :seconds="record.seconds"
                  :transcript="record.transcript" :target="target" :dir-target="dirTarget" :dir-native="dirNative" />
      <div class="lt-row">
        <button class="lt-btn lt-btn--primary" @click="reset">↻ {{ mode === 'test' ? $t('Take another test') : $t('New conversation') }}</button>
        <button class="lt-btn" @click="$emit('close')">{{ $t('Back to my path') }}</button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import { t } from '@/i18n/runtime';
import TalkReport from './TalkReport.vue';
import PersonStage from '@/components/stage3d/PersonStage.vue';
import { languagesService, errorText } from '@/services/languages.service';
import { newsService } from '@/services/news.service';
import { platformCaster, warmPlatformVoices } from '@/services/platformVoices.service';
import { serverRatio, utteranceTune, type PlatformVoice } from '@/utils/platformVoices';
import { createSpeechAudio } from '@/utils/speechAudio';
import { browserRecognizer } from '@/utils/webSpeech';
const pvAudio = createSpeechAudio();
warmPlatformVoices();
let partnerVoice: PlatformVoice | null = null;
void platformCaster().then(c => { partnerVoice = c.voiceFor('languages:partner', 'female', 'languages'); }).catch(() => undefined);
import { measuredReport, normaliseReport, type SessionRecord, type TalkMessage } from '@/utils/languagePath';
import type { LevelId } from '@/utils/languageLearning';

const props = defineProps<{
    mode: 'talk' | 'test'; target: string; native: string; level: LevelId; speechTag: string;
    dirTarget: string; dirNative: string; userId: string;
    topics: { id: string; title: string; icon: string }[]; initialTopic?: string;
}>();
const emit = defineEmits<{ (e: 'finish', rec: SessionRecord): void; (e: 'close'): void; (e: 'turn'): void }>();

const SILENCE_MS = 1500;          // a pause this long ends the learner's turn
const VAD_SILENCE_MS = 1200;
const questions = 6;

const phase = ref<'setup' | 'live' | 'reporting' | 'done'>('setup');
const topicId = ref(props.initialTopic || props.topics[0]?.id || '');
const customTopic = ref('');
const topicTitle = computed(() => customTopic.value.trim() || props.topics.find(x => x.id === topicId.value)?.title || '');
const messages = ref<TalkMessage[]>([]);
const typed = ref('');
const busy = ref(false);
const error = ref('');
const micError = ref('');
const micOn = ref(true);
const aiSpeaking = ref(false);
const hearing = ref(false);
const pendingText = ref('');
const showTr = ref(false);
const answered = ref(0);
const finishing = ref(false);
const record = ref<SessionRecord | null>(null);
const level = ref(0);
const engine = ref<'browser' | 'server' | 'none'>('none');
const startedAt = ref(0);
const now = ref(Date.now());
const logEl = ref<HTMLElement | null>(null);
let alive = false;

const clock = computed(() => {
    const s = Math.max(0, Math.round((now.value - startedAt.value) / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
});
const statusText = computed(() => {
    if (busy.value) return t('Thinking…');
    if (aiSpeaking.value) return t('The AI is speaking…');
    if (!micOn.value) return t('Microphone muted. Unmute to speak, or type below.');
    if (hearing.value || pendingText.value) return t('Listening to you…');
    return t('Your turn - speak when you are ready.');
});

// ---------------------------------------------------------------- audio in
let stream: MediaStream | null = null;
let ctx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let raf = 0;
let tick = 0;
let recog: any = null;
let silenceTimer = 0;
let finals = '';

async function openMic(): Promise<boolean> {
    if (!navigator.mediaDevices?.getUserMedia) return false;
    try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
        ctx.createMediaStreamSource(stream).connect(analyser);
        const buf = new Float32Array(analyser.fftSize);
        const loop = () => {
            if (!analyser) return;
            analyser.getFloatTimeDomainData(buf);
            let sum = 0; for (const v of buf) sum += v * v;
            const rms = Math.sqrt(sum / buf.length);
            level.value = micOn.value ? Math.min(1, rms * 12) : 0;
            if (engine.value === 'server') vadStep(rms);
            raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
        return true;
    } catch { return false; }
}

const canListen = () => alive && micOn.value && !aiSpeaking.value && !busy.value && phase.value === 'live';

function startBrowserRecognition(): boolean {
    const Rec: any = browserRecognizer();
    if (!Rec) return false;
    try {
        recog = new Rec();
        recog.lang = props.speechTag || props.target; recog.continuous = true; recog.interimResults = true;
        recog.onresult = (ev: any) => {
            if (!canListen()) return;
            let interim = '';
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
                const txt = String(ev.results[i][0]?.transcript || '');
                if (ev.results[i].isFinal) finals = `${finals} ${txt}`.trim(); else interim += txt;
            }
            pendingText.value = `${finals} ${interim}`.trim();
            hearing.value = true;
            clearTimeout(silenceTimer);
            silenceTimer = window.setTimeout(commit, SILENCE_MS);
        };
        recog.onerror = (ev: any) => {
            const code = String(ev?.error || '');
            if (code === 'no-speech' || code === 'aborted') return;
            // Electron and some browsers expose the API but cannot reach a recogniser
            if (['network', 'service-not-allowed', 'language-not-supported', 'not-allowed'].includes(code)) {
                recog = null; engine.value = stream ? 'server' : 'none';
            }
        };
        recog.onend = () => { hearing.value = false; if (recog && canListen()) setTimeout(() => { try { canListen() && recog?.start(); } catch { /* already running */ } }, 250); };
        recog.start();
        engine.value = 'browser';
        return true;
    } catch { recog = null; return false; }
}
function pauseListening() {
    clearTimeout(silenceTimer);
    try { recog?.stop(); } catch { /* idle */ }
    if (mrec && mrec.state !== 'inactive') { discardSegment = true; mrec.stop(); }
    hearing.value = false;
}
function resumeListening() {
    if (!canListen()) return;
    if (engine.value === 'browser') { try { recog?.start(); } catch { /* already running */ } }
}

// server mode: a simple voice-activity detector cuts segments for Whisper
let mrec: MediaRecorder | null = null;
let chunks: Blob[] = [];
let voiceAt = 0;
let quietSince = 0;
let discardSegment = false;
let roomNoise = 0.008;
function vadStep(rms: number) {
    if (!stream || typeof MediaRecorder === 'undefined') return;
    const t0 = performance.now();
    if (!canListen()) return;
    // Speech stands well above the room, however quiet the microphone is.
    roomNoise = rms < roomNoise ? rms : Math.min(0.012, roomNoise * 1.002 + 1e-6);
    const loud = rms > Math.max(0.005, roomNoise * 3);
    if (loud) {
        quietSince = 0;
        if (!mrec || mrec.state === 'inactive') {
            chunks = []; discardSegment = false; voiceAt = t0;
            mrec = new MediaRecorder(stream);
            mrec.ondataavailable = e => e.data.size && chunks.push(e.data);
            mrec.onstop = onSegment;
            mrec.start(250); hearing.value = true;
        }
    } else if (mrec && mrec.state === 'recording') {
        if (!quietSince) quietSince = t0;
        else if (t0 - quietSince > VAD_SILENCE_MS) mrec.stop();
    }
}
async function onSegment() {
    hearing.value = false;
    const long = performance.now() - voiceAt > 600;
    if (discardSegment || !long || !chunks.length) return;
    try {
        const text = await languagesService.transcribe(props.userId, new Blob(chunks, { type: chunks[0]?.type || 'audio/webm' }), props.target);
        if (text && alive) { pendingText.value = `${pendingText.value} ${text}`.trim(); commit(); }
    } catch (e) { error.value = errorText(e); engine.value = 'none'; }
}

function toggleMic() {
    micOn.value = !micOn.value;
    if (!micOn.value) { pendingText.value = ''; finals = ''; pauseListening(); }
    else resumeListening();
}

/** One seat: the tutor, in the classroom. Noor is the platform's guide. */
const teacherSeats = [{ key: 'tutor', figure: 'noor', label: t('Your tutor'), office: 'classroom' }];

// ---------------------------------------------------------------- audio out
let voices: SpeechSynthesisVoice[] = [];
let keepAlive = 0;
let audioEl: HTMLAudioElement | null = null;
let speakDone: (() => void) | null = null;
function loadVoices() { try { voices = window.speechSynthesis?.getVoices() || []; } catch { voices = []; } }
function speakWait(text: string): Promise<void> {
    return new Promise(resolve => {
        let settled = false;
        const finishSpeak = () => {
            if (settled) return; settled = true;
            clearInterval(keepAlive); clearTimeout(watch); speakDone = null; resolve();
        };
        speakDone = finishSpeak;
        const watch = window.setTimeout(finishSpeak, Math.min(60_000, 4000 + text.length * 95));
        const synth = window.speechSynthesis;
        const lang = props.target.toLowerCase();
        const voice = voices.find(v => v.lang?.toLowerCase().startsWith(lang));
        const viaSynth = (withVoice: boolean) => {
            synth.cancel();
            const u = new SpeechSynthesisUtterance(text);
            if (withVoice && voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = props.speechTag || props.target;
            const tune = utteranceTune(1, 0.95, partnerVoice);
            u.rate = tune.rate; u.pitch = tune.pitch; u.onend = finishSpeak; u.onerror = finishSpeak;
            (window as any).__sfsLtUtter = u;     // keep a reference so it is not collected mid-sentence
            synth.speak(u);
            keepAlive = window.setInterval(() => { try { synth.pause(); synth.resume(); } catch { /* none */ } }, 9000);
        };
        if (synth && voice) { viaSynth(true); return; }
        if (['ar', 'en', 'zh'].includes(lang)) {
            newsService.speech(text, lang as any, 'female', partnerVoice ? partnerVoice.rate : 1, '', true).then(clip => {
                if (settled) return;
                const ratio = serverRatio(1, partnerVoice);
                if (ratio !== 1 && pvAudio.capable) { pvAudio.play(clip.url, ratio).then(finishSpeak, finishSpeak); return; }
                audioEl?.pause(); audioEl = new Audio(clip.url);
                audioEl.onended = finishSpeak; audioEl.onerror = finishSpeak;
                audioEl.play().catch(finishSpeak);
            }).catch(() => (synth ? viaSynth(false) : finishSpeak()));
            return;
        }
        if (synth) viaSynth(false); else finishSpeak();
    });
}
function stopSpeaking() {
    try { window.speechSynthesis?.cancel(); } catch { /* none */ }
    audioEl?.pause();
    speakDone?.();
}
async function say(text: string) {
    pauseListening();
    aiSpeaking.value = true;
    try { await speakWait(text); } finally { aiSpeaking.value = false; finals = ''; pendingText.value = ''; resumeListening(); }
}
function replay(text: string) { if (!aiSpeaking.value && !busy.value) say(text); }

// ---------------------------------------------------------------- the conversation
async function scroll() { await nextTick(); logEl.value?.scrollTo({ top: logEl.value.scrollHeight, behavior: 'smooth' }); }

async function aiTurn() {
    busy.value = true; error.value = ''; pauseListening();
    try {
        const history = messages.value.map(m => ({ role: m.role, content: m.content }));
        let r: Awaited<ReturnType<typeof languagesService.live>> | null = null;
        for (let attempt = 0; ; attempt++) {
            try {
                r = await languagesService.live(props.target, props.native, props.level, topicTitle.value, props.mode, history);
                break;
            } catch (e) {
                // A busy free AI tier answers 503 for a few seconds: wait and ask again.
                if (attempt >= 2 || !alive) throw e;
                await new Promise(res => setTimeout(res, 1500 + attempt * 2500));
            }
        }
        if (!r) return;
        if (!alive) return;
        const last = [...messages.value].reverse().find(m => m.role === 'user');
        if (last && r.correction && r.correction !== last.content) last.correction = r.correction;
        if (last && r.tip) last.tip = r.tip;
        messages.value.push({ role: 'assistant', content: r.reply, translation: r.translation });
        answered.value = r.answered || answered.value;
        emit('turn');
        busy.value = false; scroll();
        await say(r.reply);
        if (r.done && alive) finish();
    } catch (e) {
        error.value = errorText(e) || t('Your AI partner is unavailable right now. Try again shortly.');
    } finally { busy.value = false; resumeListening(); }
}
function commit() {
    clearTimeout(silenceTimer);
    const text = pendingText.value.trim();
    pendingText.value = ''; finals = '';
    if (!text || busy.value || phase.value !== 'live') return;
    messages.value.push({ role: 'user', content: text });
    answered.value = messages.value.filter(m => m.role === 'user').length;
    scroll();
    aiTurn();
}
function sendTyped() {
    const text = typed.value.trim();
    if (!text || busy.value) return;
    typed.value = ''; stopSpeaking();
    pendingText.value = text; commit();
}

async function start() {
    micError.value = '';
    loadVoices();
    try { window.speechSynthesis?.addEventListener?.('voiceschanged', loadVoices); } catch { /* none */ }
    const micOk = await openMic();
    try { await ctx?.resume(); } catch { /* fine */ }
    alive = true; phase.value = 'live'; startedAt.value = Date.now(); now.value = Date.now();
    tick = window.setInterval(() => { now.value = Date.now(); }, 1000);
    if (!startBrowserRecognition()) engine.value = micOk && typeof MediaRecorder !== 'undefined' ? 'server' : 'none';
    if (!micOk) { micOn.value = false; micError.value = t('Allow the microphone to talk. You can still type your answers.'); error.value = micError.value; }
    messages.value = []; answered.value = 0;
    aiTurn();
}

function stopAll() {
    alive = false;
    clearTimeout(silenceTimer); clearInterval(tick); cancelAnimationFrame(raf);
    stopSpeaking();
    try { if (recog) { recog.onend = null; recog.stop(); } } catch { /* idle */ }
    recog = null;
    if (mrec && mrec.state !== 'inactive') { discardSegment = true; mrec.stop(); }
    stream?.getTracks().forEach(tr => tr.stop()); stream = null;
    try { ctx?.close(); } catch { /* closed */ }
    ctx = null; analyser = null; level.value = 0;
}

async function finish() {
    if (finishing.value) return;
    finishing.value = true;
    const seconds = Math.round((Date.now() - startedAt.value) / 1000);
    stopAll();
    phase.value = 'reporting';
    const transcript = messages.value.map(m => ({ ...m }));
    const fallback = measuredReport(transcript, props.mode);
    let report = fallback;
    if (fallback.turns) {
        try {
            report = normaliseReport(await languagesService.report(props.target, props.native, props.level, topicTitle.value,
                props.mode, transcript.map(m => ({ role: m.role, content: m.content }))), fallback);
        } catch { report = fallback; }
    }
    record.value = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, at: Date.now(), mode: props.mode,
        level: props.level, topic: topicTitle.value, seconds, report, transcript: transcript.slice(-60) };
    phase.value = 'done'; finishing.value = false;
    emit('finish', record.value);
}
function reset() { record.value = null; phase.value = 'setup'; messages.value = []; error.value = ''; micOn.value = true; }

onBeforeUnmount(stopAll);
onBeforeRouteLeave(() => { stopAll(); });
</script>

<style scoped>
.lt { display: grid; gap: 1rem; color: var(--sfs-text, #f1f5f9); }
.lt-setup, .lt-live, .lt-done { display: grid; gap: 0.9rem; }
.lt-hero { display: flex; gap: 1rem; align-items: center; padding: 1.1rem 1.25rem; border-radius: 1.1rem;
  background: linear-gradient(135deg, rgb(var(--sfs-accent-rgb, 102 126 234) / 0.22), rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06));
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14); }
.lt-hero h3 { margin: 0 0 0.3rem; font-size: 1.3rem; }
.lt-hero p { margin: 0; color: var(--sfs-text-muted, #94a3b8); line-height: 1.55; }
.lt-hero__orb { flex: 0 0 4rem; block-size: 4rem; border-radius: 50%; display: grid; place-items: center;
  background: radial-gradient(circle at 35% 30%, #fff8, transparent 40%), linear-gradient(140deg, var(--sfs-accent, #667eea), var(--sfs-accent-2, #a855f7));
  box-shadow: 0 0 2rem rgb(var(--sfs-accent-rgb, 102 126 234) / 0.45); }
.lt-hero__orb span { inline-size: 40%; block-size: 40%; border-radius: 50%; border: 3px solid #fffc; }
.lt-h4 { margin: 0.2rem 0 0; }
.lt-topics { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.lt-topic { display: inline-flex; gap: 0.4rem; align-items: center; padding: 0.55rem 0.9rem; border-radius: 2rem; cursor: pointer; font: inherit;
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.18); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08); color: inherit; }
.lt-topic.is-on { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); border-color: transparent; }
.lt-field { display: grid; gap: 0.35rem; font-weight: 600; }
.lt-field input, .lt-type input { inline-size: 100%; padding: 0.7rem 0.8rem; border-radius: 0.7rem; font: inherit;
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.2); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08); color: inherit; }
.lt-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.35rem; padding: 0.65rem 1.05rem; border-radius: 0.75rem;
  min-block-size: max(2.75rem, 44px); font: inherit; font-weight: 600; cursor: pointer; color: inherit;
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.2); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.1); }
.lt-btn:disabled { opacity: 0.5; cursor: default; }
.lt-btn--primary { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); border-color: transparent; }
.lt-btn--big { justify-self: start; padding: 0.85rem 1.6rem; font-size: 1.05rem; }
.lt-btn--end { background: var(--sfs-danger, #ef4444); color: var(--sfs-on-danger, #fff); border-color: transparent; }
.lt-warn { margin: 0; color: var(--sfs-warning-text, #fbbf24); }
.lt-row { display: flex; flex-wrap: wrap; gap: 0.6rem; }

.lt-stage { position: relative; display: grid; justify-items: center; gap: 0.6rem; padding: 1.4rem 1rem 1rem; border-radius: 1.2rem; overflow: hidden;
  background: radial-gradient(ellipse at 50% 0%, rgb(var(--sfs-accent-rgb, 102 126 234) / 0.28), transparent 70%), rgb(var(--sfs-sink-rgb, 0 0 0) / 0.22);
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.12); }
.lt-teacher { inline-size: min(100%, 40rem); }
.lt-teacher :deep(.lt-teacher__grid) { display: block; }
.lt-teacher :deep(.lt-teacher__tile) { aspect-ratio: 16 / 10; border-radius: 1rem; overflow: hidden; position: relative;
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14); }
.lt-stage.is-speaking .lt-teacher :deep(.lt-teacher__tile) { box-shadow: 0 0 0 2px var(--sfs-accent, #667eea); }
.lt-ai { position: relative; inline-size: 7.5rem; block-size: 7.5rem; display: grid; place-items: center; }
.lt-ai__core { position: relative; z-index: 1; inline-size: 5.4rem; block-size: 5.4rem; border-radius: 50%; display: grid; grid-template-columns: 1fr 1fr;
  place-items: center; padding: 1.4rem 1.1rem 1.1rem; gap: 0 0.2rem; box-shadow: 0 0 2.4rem rgb(var(--sfs-accent-rgb, 102 126 234) / 0.5);
  background: radial-gradient(circle at 35% 28%, #ffffff66, transparent 45%), linear-gradient(150deg, var(--sfs-accent, #667eea), var(--sfs-accent-2, #a855f7)); }
.lt-ai__eye { inline-size: 0.6rem; block-size: 0.6rem; border-radius: 50%; background: #fff; }
.lt-ai__mouth { grid-column: 1 / -1; inline-size: 1.6rem; block-size: 0.25rem; border-radius: 1rem; background: #fff; transform-origin: center; }
.lt-ai__ring { position: absolute; inset: 0; border-radius: 50%; border: 2px solid rgb(var(--sfs-accent-rgb, 102 126 234) / 0.45); opacity: 0; }
.lt-status { margin: 0; font-weight: 600; text-align: center; }
.lt-top { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.4rem; }
.lt-pill { padding: 0.25rem 0.7rem; border-radius: 2rem; font-size: 0.82rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.1); color: var(--sfs-text-muted, #cbd5e1); }
.lt-pill--accent { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); }

.lt-log { display: grid; gap: 0.6rem; max-block-size: min(48dvh, 26rem); overflow-y: auto; padding: 0.4rem; overscroll-behavior: contain; }
.lt-msg { position: relative; display: grid; gap: 0.2rem; max-inline-size: min(36rem, 88%); padding: 0.65rem 2.4rem 0.65rem 0.9rem; border-radius: 1rem;
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.09); animation: lt-in 0.3s ease-out both; }
.lt-msg p { margin: 0; line-height: 1.5; unicode-bidi: plaintext; }
.lt-msg small { color: var(--sfs-text-muted, #94a3b8); unicode-bidi: plaintext; }
.lt-msg--user { justify-self: end; background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.24); }
.lt-msg--draft { opacity: 0.7; border: 1px dashed rgb(var(--sfs-line-rgb, 255 255 255) / 0.3); }
.lt-fix { color: var(--sfs-success-text, #34d399) !important; }
.lt-icon { position: absolute; inset-block-start: 0.4rem; inset-inline-end: 0.4rem; border: 0; background: none; cursor: pointer; font-size: 1rem; }

.lt-controls { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; justify-content: center; }
.lt-mic { --lvl: 0; display: inline-flex; align-items: center; gap: 0.6rem; padding: 0.7rem 1.2rem; border-radius: 3rem; font: inherit; cursor: pointer;
  border: 0; color: var(--sfs-on-success, #062); background: var(--sfs-success, #34d399);
  box-shadow: 0 0 0 calc(var(--lvl) * 0.9rem) rgb(var(--sfs-success-rgb, 52 211 153) / 0.3); transition: box-shadow 0.08s linear; }
.lt-mic span { font-size: 1.5rem; }
.lt-mic small { font-weight: 700; font-size: 0.9rem; }
.lt-mic.is-off { background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.14); color: var(--sfs-text, #f1f5f9); box-shadow: none; }
.lt-type { display: flex; gap: 0.5rem; }
.lt-toggle { color: var(--sfs-text-muted, #94a3b8); font-size: 0.9rem; }
.lt-wait { display: flex; gap: 0.7rem; align-items: center; justify-content: center; padding: 3rem 1rem; color: var(--sfs-text-muted, #94a3b8); }
.lt-spinner { inline-size: 1.4rem; block-size: 1.4rem; border-radius: 50%; border: 3px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.2);
  border-block-start-color: var(--sfs-accent, #667eea); animation: lt-spin 0.9s linear infinite; }

@media (prefers-reduced-motion: no-preference) {
  .lt-stage.is-speaking .lt-ai__ring--1 { animation: lt-ring 1.6s ease-out infinite; }
  .lt-stage.is-speaking .lt-ai__ring--2 { animation: lt-ring 1.6s ease-out 0.8s infinite; }
  .lt-stage.is-speaking .lt-ai__mouth { animation: lt-talk 0.32s ease-in-out infinite alternate; }
  .lt-stage.is-thinking .lt-ai__core { animation: lt-think 1.2s ease-in-out infinite; }
  .lt-stage.is-hearing .lt-ai__eye { animation: lt-blink 2.6s ease-in-out infinite; }
  .lt-ai__core { animation: lt-float 4s ease-in-out infinite; }
}
@keyframes lt-ring { 0% { transform: scale(0.75); opacity: 0.8; } 100% { transform: scale(1.3); opacity: 0; } }
@keyframes lt-talk { from { transform: scaleY(1); } to { transform: scaleY(3.2); } }
@keyframes lt-think { 0%, 100% { filter: brightness(1); } 50% { filter: brightness(1.35); } }
@keyframes lt-blink { 0%, 92%, 100% { transform: scaleY(1); } 95% { transform: scaleY(0.1); } }
@keyframes lt-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
@keyframes lt-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@keyframes lt-spin { to { transform: rotate(360deg); } }
</style>
