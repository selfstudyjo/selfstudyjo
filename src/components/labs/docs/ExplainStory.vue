<template>
  <section ref="root" class="exs" :class="{ 'is-open': open, 'is-full': fs.active.value, 'is-overlay': fs.active.value && !fs.native.value }">
    <div class="exs__bar">
      <span class="exs__title">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M4 5h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-6l-4 3v-3H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm6 3.5v6l5-3-5-3Z" /></svg>
        {{ heading || $t('Animated explanation') }}
      </span>
      <span class="exs__actions">
        <button type="button" class="exs__btn exs__btn--voice" :aria-pressed="voiceMode === 'story'" @click="playWithVoice('story')">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4Zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4Zm-2.5-8.7v2.1a7 7 0 0 1 0 13.2v2.1a9 9 0 0 0 0-17.4Z" /></svg>
          {{ voiceMode === 'story' ? $t('Stop voice') : $t('Listen and watch') }}
        </button>
        <button type="button" class="exs__btn" :class="{ 'is-on': open && mode === 'example' }" :aria-pressed="voiceMode === 'example'" @click="playWithVoice('example')">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M3 5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-7v2h3v1.5H8V19h3v-2H4a1 1 0 0 1-1-1V5Zm3.2 3.3 2.6 2.4-2.6 2.4 1.1 1.2 3.9-3.6-3.9-3.6-1.1 1.2ZM12 13v1.5h5V13h-5Z" /></svg>
          {{ voiceMode === 'example' ? $t('Stop voice') : $t('Watch a practical example') }}
        </button>
        <button v-if="!open" type="button" class="exs__btn" @click="watch('story')">{{ $t('Watch') }}</button>
        <button v-if="open" type="button" class="exs__btn exs__btn--ghost" :aria-pressed="fs.active.value"
                :aria-label="fs.active.value ? $t('Exit full screen') : $t('Full screen')" :title="fs.active.value ? $t('Exit full screen') : $t('Full screen')" @click="fs.toggle()">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
            :d="fs.active.value ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'" /></svg>
        </button>
        <button v-if="open" type="button" class="exs__btn exs__btn--ghost" :aria-label="$t('Close')" @click="close">✕</button>
      </span>
    </div>
    <div v-if="open" class="exs__body">
      <div ref="stage" class="exs__stage" dir="ltr">
        <canvas ref="canvas" class="exs__canvas" :style="{ aspectRatio: stageW + ' / ' + H, '--exs-ar': stageW / H }" role="img" :aria-label="caption" @click="toggle" />
      </div>
      <p class="exs__caption" :class="{ 'is-waiting': waiting }" dir="auto" aria-hidden="true"><span class="exs__said">{{ caption.slice(0, spoken) }}</span><span class="exs__rest">{{ caption.slice(spoken) }}</span></p>
      <p class="exs__sr" aria-live="polite">{{ caption }}</p>
      <div class="exs__controls">
        <button type="button" class="exs__ctl" :aria-label="$t('Restart')" :title="$t('Restart')" @click="restart">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M4 5v5h5M4.6 10A8 8 0 1 1 4 13.5" /></svg>
        </button>
        <button type="button" class="exs__ctl" :aria-label="$t('Previous step')" @click="step(-1)">‹</button>
        <button type="button" class="exs__ctl exs__ctl--play" :aria-label="running ? $t('Pause') : $t('Play')" :title="running ? $t('Pause') : $t('Play')" @click="toggle">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" :d="running ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5v14l11-7z'" /></svg>
        </button>
        <button type="button" class="exs__ctl" :aria-label="$t('Next step')" @click="step(1)">›</button>
        <ol class="exs__dots" :class="{ 'is-many': (story?.beats.length || 0) > 24 }">
          <li v-for="(b, i) in story?.beats || []" :key="i">
            <button type="button" class="exs__dot" :class="{ 'is-on': i === beat, 'is-done': i < beat }" :style="i === beat ? { '--at': part } : undefined" :aria-label="b.caption" @click="jump(i)" />
          </li>
        </ol>
        <span class="exs__count">{{ beat + 1 }} / {{ story?.beats.length || 0 }}</span>
        <span class="exs__time">{{ clock(elapsed) }} / {{ clock(length) }}</span>
      </div>
      <div v-if="liveTool" class="exs__live">
        <router-link class="exs__try" :to="liveTool.route || '/playground/' + liveTool.playground">
          {{ $t('Try it in the {v0} playground', { v0: liveTool.name }) }} →
        </router-link>
      </div>
      <p v-if="note" class="exs__note">{{ note }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * A narrated, animated explanation of any page (labDocs2d/story.ts) or its practical
 * example (labDocs2d/example.ts), read aloud through the ONE reader (useReader).
 *
 * THE VOICE IS THE CLOCK. Each scene is drawn from `k`, how much of its sentence has been
 * HEARD (reader.progress), and everything in the scene enters at the word that names it
 * (labDocs2d/timing.ts). A scene appears when its sound starts, not while it is being
 * fetched; it completes with the last word; and the reader then waits a moment
 * (`between`) before the next passage, so no scene is cut off. Before this the picture ran on
 * a clock of its own and typed a whole file during one unrelated sentence. Without the
 * voice the same `k` runs at reading speed.
 *
 * TWO SHOWS, ONE PLAYER, neither starts the other, and nothing here opens a playground. A
 * show is built on the first press, so a page nobody plays costs nothing; the models and
 * icons (labDocs2d/art.ts) are downloaded then too, and a scene never waits for them.
 *
 * ONE BUTTON, ONE STATE. While the voice reads, the reader's own state decides what the
 * button shows and whether the picture moves (`follow the reader` below); the player keeps no
 * second opinion. Pause, stop, close and leaving the page keep the exact place (`goOn`, a
 * fraction of the scene, and localStorage), and Play goes on from it, not from the scene's start.
 *
 * `translate` is for English-only sources (the lab glossary): the TEXT is translated through
 * app 27 before the show is built, so the slides, the caption and the voice are one
 * language; a failure keeps the English, in an English voice.
 */
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch as vwatch, nextTick } from 'vue';
import { Gfx, H, W, type Beat, type Explainer } from '@/utils/labDocs2d/explainers';
import { buildStory, sentences, type StorySource } from '@/utils/labDocs2d/story';
import { buildExample, NARROW } from '@/utils/labDocs2d/example';
import { loadArt } from './loadArt';
import type { StoryBlock } from '@/utils/labDocs2d/storyBlocks';
import type { Tool } from '@/utils/labDocs2d/scenes';
import { themePalette } from './themePalette';
import { useReader } from '@/composables/useReader';
import { follow } from '@/utils/speechClock';
import { useFullscreen } from '@/composables/useFullscreen';
import { plain, detectLang, emptyPlan, type ReadingPlan, type ReaderLang } from '@/utils/reader';
import { localeId, t } from '@/i18n/runtime';
import { assistantService } from '@/services/assistant.service';
import { note as noteActivity } from '@/composables/useActivity';

const props = defineProps<{ id: string; title: string; text?: string; steps?: string[]; blocks?: StoryBlock[];
  /** The same blocks in English when the page is translated: they choose the pictures. */
  en?: StoryBlock[];
  example?: string; ask?: string; heading?: string; translate?: boolean;
  /** Start by itself, with the voice: the assistant opens an example the student chose. */
  autoplay?: 'story' | 'example' }>();
const emit = defineEmits<{ (e: 'done'): void }>();
/** The source in the reader's language, once `translate` has brought it. */
let translated: Partial<StorySource> | null = null;
const source = (): StorySource => ({ title: props.title, text: props.text || '', steps: props.steps, blocks: props.blocks, en: props.en, example: props.example, ask: props.ask, ...(translated || {}) });

const reader = useReader();
const root = ref<HTMLElement | null>(null);
/** The whole player goes full screen, controls and caption included. */
const fs = useFullscreen(root);
const open = ref(false);
const playing = ref(false);
const beat = ref(0);
const note = ref('');
const canvas = ref<HTMLCanvasElement | null>(null);
/** Characters of the caption already said: they are marked as the voice passes them. */
const spoken = ref(0);
/** Rest at the end of a scene, everything on it said and drawn. */
const REST = 0.75;
/** A question is followed by a longer quiet, to think in (story.ts). */
const restOf = (i: number) => (beats()[i] as { rest?: number } | undefined)?.rest || REST;
type Mode = 'story' | 'example';
type Show = Explainer & { tool: Tool | null; setWidth?(w: number): void };
const mode = ref<Mode>('story');
/** The show on screen. Null until something is played. */
const story = shallowRef<Show | null>(null);
const built: Partial<Record<Mode, Show>> = {};
/** The logical width drawn: a phone gets a narrower stage with larger words. */
const stageW = ref(W);
const stage = ref<HTMLElement | null>(null);
/** The tool this page is about: offered as a plain link, for practising afterwards. */
const liveTool = computed(() => { const x = story.value?.tool; return x && (x.route || x.playground) ? x : null; });
/** What each kind of line in a listing does (labDocs2d/explainCode.ts). */
function codeWords() {
  return {
    import: t('We import {v0}.'), func: t('We define the function {v0}.'), cls: t('We define the class {v0}.'), set: t('We set {v0}.'), call: t('We call {v0}.'),
    when: t('This condition decides what happens next.'), loop: t('This loop repeats the lines inside it.'), ret: t('This line gives the result back.'),
    select: t('We choose the columns {v0}.'), from: t('The data comes from {v0}.'), join: t('We join it with {v0}.'), where: t('We keep only the rows that match this condition.'),
    group: t('We group the rows by {v0}.'), sort: t('We sort the result by {v0}.'), cmd: t('We run {v0}.'), block: t('This part configures {v0}.'),
    html: t('We add {v0} to the page.'), create: t('We create {v0}.'), insert: t('We add rows to {v0}.'), show: t('Look at these lines.'),
    lines: t('Then we write these lines.'), prints: t('It prints: {v0}'), row: t('The first row shows {v0}.'),
  };
}
const storyWords = () => ({ code: codeWords(), result: t('We run it and read the result.'), run: t('Run'), saved: t('Saved'), output: t('Output'), recap: t('That is the whole lesson. We covered these points.'),
  plan: t('Here is our plan for this lesson.'), part: t('Part {v0} of {v1}: {v2}'), ask: t('Quick check. What is {v0}? Think for a moment.'), askPart: t('Quick check. What is the main idea of this part: {v0}? Think for a moment.'), answer: t('The answer:') });
function exampleWords() {
  return {
    task: t('Practical example: {v0}.'), plan: t('This is our plan.'),
    command: t('We type the command in the terminal and press Enter.'), query: t('We write the query in the editor.'),
    file: t('We write the code in the file and save it.'), result: t('We run it and read the result.'),
    columns: t('We run the query. The result has these columns: {v0}.'), look: t('Look at the highlighted line: {v0}'),
    page: t('We open the page in the browser and check what the user sees.'),
    done: t('Done. These are the steps we followed. Now try it yourself.'),
    run: t('Run'), saved: t('Saved'), output: t('Output'), steps: t('Steps'), code: codeWords(),
  };
}
function load(m: Mode) {
  if (story.value && mode.value === m) return;
  mode.value = m; place = placeKey();
  story.value = built[m] || (built[m] = m === 'example' ? buildExample(source(), exampleWords()) : buildStory(source(), storyWords()));
  setBeat(0);
}
/** One id per show, so each button knows whether IT is the one being read. */
const readId = computed(() => (mode.value === 'example' ? props.id + '-example' : props.id));
const beats = (): Beat[] => story.value?.beats || [];
const caption = computed(() => story.value?.beats[beat.value]?.caption || '');
/** The reader pressed something that ends the voice, as opposed to it finishing or failing. */
let asked = false;
/** This show was started WITH the voice, so Play after a pause or a stop brings the voice back. */
let withVoice = false;
/** The id this player gave the reader. NOT `readId`: that one follows the page, and when the page
 *  moved to another lesson the voice of the old one was still speaking with no button to stop it. */
const owner = ref('');
const voiceOn = computed(() => !!owner.value && reader.isReading(owner.value) && reader.state.value !== 'idle');
const hush = () => { asked = true; reader.stop(); asked = false; };
/** Pressed, and the show is still being prepared (a translation may come first). */
const starting = ref<Mode | null>(null);
const running = computed(() => !!starting.value || (voiceOn.value ? reader.state.value !== 'paused' : playing.value));
/** Which of the two shows the voice belongs to now, for the two large buttons. */
const voiceMode = computed<Mode | null>(() => starting.value || (voiceOn.value ? mode.value : null));
/** The timeline: how much of the current scene is over, and the time of the whole show. */
const part = ref(0);
const length = computed(() => beats().reduce((n, b, i) => n + b.dur + restOf(i), 0));
const elapsed = computed(() => beats().slice(0, beat.value).reduce((n, b, i) => n + b.dur + restOf(i), 0) + (beats()[beat.value]?.dur || 0) * part.value);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Pressed, but no sound yet: the picture waits for the voice. */
const waiting = computed(() => voiceOn.value && reader.voiced.value < 0);

// by CONTENT: a parent that redraws hands over new arrays with the same words in them, and that
// must not send a running lesson back to its first scene
vwatch(() => JSON.stringify([props.id, props.title, props.text, props.steps, props.blocks, props.example, localeId.value]), () => {
  if (voiceOn.value) hush();
  halt(); starting.value = null; press += 1; note.value = '';
  translated = null; delete built.story; delete built.example;
  if (!open.value) { story.value = null; return; }
  const m = mode.value; story.value = null; load(m); resize();
});

const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** `time` only turns gears and blinks lights. What is ON the picture comes from `k`. */
let time = 0, last = 0, raf = 0;
/** Seconds the voice has stood still although it should be speaking, and where. */
let still = 0, stoodAt = '';
const STILL = 16;
/** 0..1 of the current sentence; seconds into it when nobody is speaking; the cut between scenes. */
let k = 0, since = 0, cutAt = 1;
/** Where Play goes on: how much of the current scene has been taught. */
let goOn = 0;
function setBeat(i: number, at = 0) {
  const a = beats()[beat.value] as { stage?: { code?: unknown } } | undefined, b = beats()[i] as typeof a;
  if (i !== beat.value && !(a?.stage && a.stage.code === b?.stage?.code)) cutAt = 0;      // the same window simply goes on
  beat.value = i; k = at; goOn = at; since = 0; mark();
}
/** Letters of the text being read -> letters of the caption, for the scene being heard. */
let shown: { of: string; map: (at: number) => number } | null = null;
const spokenText = (i: number) => plain(beats()[i]?.caption || '');
/** The place of the voice, as part of the scene it is in. Null before its first sound. */
function voicePlace(): { beat: number; k: number } | null {
  const i = Math.min(reader.voiced.value, beats().length - 1);
  if (i < 0) return null;
  const c = beats()[i]!.caption, at = reader.position(), said = spokenText(i);
  if (shown?.of !== c) shown = { of: c, map: follow(said, c) };
  return { beat: i, k: at >= said.length ? 1 : Math.min(0.999, shown.map(at) / Math.max(1, c.length)) };
}
/** Brings the picture to where the voice is, at once. */
function catchUp() {
  const v = voicePlace();
  if (!v) return;
  if (v.beat !== beat.value) setBeat(v.beat);
  k = v.k; goOn = v.k; mark();
}
/** Moves the mark in the caption, a whole word at a time. */
function mark() {
  const s = caption.value, n = k >= 1 ? s.length : Math.floor(s.length * k);
  const end = n <= 0 ? 0 : n >= s.length ? s.length : (s.indexOf(' ', n) + 1 || (/\s/.test(s) ? s.length : n));
  if (end !== spoken.value) spoken.value = end;
  const p = Math.round(k * 50) / 50; if (p !== part.value) part.value = p;
}
let gfx: Gfx | null = null;
let ro: ResizeObserver | null = null;
let io: IntersectionObserver | null = null;
let onScreen = true;

function draw() {
  const el = canvas.value;
  if (!el || !story.value) return;
  if (!gfx) { const ctx = el.getContext('2d'); if (!ctx) return; gfx = new Gfx(ctx, themePalette()); }
  const ctx = gfx.ctx;
  ctx.setTransform(el.width / stageW.value, 0, 0, el.height / H, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  gfx.background();
  try { story.value.draw(gfx, { t: time, beat: beat.value, k: reduced && !playing.value ? 1 : k }); } finally { ctx.restore(); }
  if (cutAt < 1 && !reduced) { ctx.save(); ctx.globalAlpha = 1 - cutAt; gfx.background(); ctx.restore(); }   // a soft cut between scenes
}

function tick(now: number) {
  raf = 0;
  if (!playing.value || document.hidden || !(onScreen || fs.active.value)) { last = 0; return; }   // wake() resumes
  // 30 pictures a second is smooth for this and half the work of 60
  if (last && now - last < 30) { raf = requestAnimationFrame(tick); return; }
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  last = now;
  if (voiceOn.value) {
    if (reader.state.value !== 'paused') {
      time += dt; cutAt = Math.min(1, cutAt + dt * 5);
      const at = `${reader.voiced.value}:${Math.round(reader.position())}`;
      if (at !== stoodAt) { stoodAt = at; still = 0; } else still += dt;
      // An engine or a server that says nothing at all: the lesson goes on in text, it never hangs
      if (still > STILL) { still = 0; hush(); goSilent(); return; }
      const v = voicePlace();
      if (v) {
        if (v.beat !== beat.value) setBeat(v.beat);
        // follows the voice within a tenth of a second; small steps back are waited out
        if (v.k < k - 0.08) k = v.k; else if (v.k >= 1) k = Math.min(1, k + Math.max(dt * 3, (1 - k) * dt * 14)); else if (v.k > k) k += (v.k - k) * Math.min(1, dt * 14);
        goOn = v.k;
      }
    }
  } else {
    time += dt; since += dt; cutAt = Math.min(1, cutAt + dt * 5);
    const dur = Math.max(2, beats()[beat.value]?.dur || 3);
    if (since >= dur + restOf(beat.value)) {
      if (beat.value >= beats().length - 1) { k = goOn = 1; playing.value = false; mark(); draw(); save(); return; }   // it ends on its last picture; Play starts it again
      setBeat(beat.value + 1);
    }
    k = Math.min(1, since / dur); goOn = k;
  }
  mark();
  draw();
  raf = requestAnimationFrame(tick);
}
const ended = () => beat.value >= beats().length - 1 && goOn >= 1;
/** Holds the picture where it is. */
function halt() { playing.value = false; stopLoop(); }
const wake = () => start();
function start() { if (!raf && playing.value) { last = 0; raf = requestAnimationFrame(tick); } }
function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

function resize() {
  const el = canvas.value;
  if (!el) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(220, el.clientWidth);
  const logical = story.value?.setWidth && w < 600 ? NARROW : W;      // a lesson film is drawn for the wide stage only
  stageW.value = logical;
  story.value?.setWidth?.(logical);
  const px = Math.min(Math.round(w * dpr), 1920);   // a 4K screen must not mean a 4K canvas
  el.width = px; el.height = Math.round(px * (H / logical));
  draw();
}

function release() {
  ro?.disconnect(); io?.disconnect(); ro = null; io = null; gfx = null; onScreen = true;
  document.removeEventListener('visibilitychange', wake);
}

async function show() {
  if (!open.value) noteActivity({ kind: 'watch', text: `${mode.value === 'example' ? 'the practical example of' : 'the animated lesson'} "${props.title}"`, to: window.location.pathname });
  open.value = true;
  await nextTick();
  release();   // the canvas is a new element each time the panel opens
  if (canvas.value) {
    ro = new ResizeObserver(resize); ro.observe(canvas.value);
    io = new IntersectionObserver((e) => { onScreen = e[e.length - 1]!.isIntersecting; if (onScreen) wake(); });
    io.observe(stage.value || canvas.value);
    document.addEventListener('visibilitychange', wake);
  }
  resize();
  void loadArt().then(() => { if (open.value && !raf) draw(); });
}

/* ---- the place in the lesson, kept for a later visit ---- */
const PLACES = 'sfs-lesson-places';
let place = '';      // set when a show is loaded: by the time the page is left, its address has changed
const placeKey = () => `${window.location.pathname}|${props.id}|${mode.value}|${localeId.value}`;
type Place = [key: string, beat: number, part: number, beats: number];
function places(): Place[] { try { const x = JSON.parse(localStorage.getItem(PLACES) || '[]'); return Array.isArray(x) ? x : []; } catch { return []; } }
function save() {
  if (!story.value) return;
  const key = place, rest = places().filter((p) => p[0] !== key);
  if (!ended() && (beat.value || goOn > 0.02)) rest.push([key, beat.value, Math.round(goOn * 1000) / 1000, beats().length]);
  try { localStorage.setItem(PLACES, JSON.stringify(rest.slice(-60))); } catch { /* private mode */ }
}
/** Goes to the place left last time, if the lesson is still the same one. */
function recall() {
  const p = places().find((x) => x[0] === place);
  if (p && p[3] === beats().length && p[1] < p[3]) { setBeat(p[1], p[2]); }
}

async function watch(m: Mode) {
  withVoice = false; note.value = '';
  const mine = ++press;
  await localise();
  if (mine !== press) return;
  load(m); recall();
  await show();
  if (reduced) { draw(); return; }
  playSilent();
}
/** The voice failed: the lesson goes on without it, and says so. */
function goSilent() {
  withVoice = false; note.value = t('The voice is not available right now. The lesson goes on with text.');
  playSilent();
}
/** Without the voice, from where it was left. */
function playSilent() {
  if (goOn >= 1) { if (ended()) setBeat(0); else setBeat(beat.value + 1); }
  k = goOn; since = k * Math.max(2, beats()[beat.value]?.dur || 3);
  playing.value = true; start();
}

function close() {
  if (fs.active.value) void fs.exit();
  press += 1; starting.value = null;
  if (voiceOn.value) hush();
  halt(); save(); release(); open.value = false;
}

/** The one Play / Pause: the button, the picture and the space bar. */
function toggle() {
  if (starting.value) { press += 1; starting.value = null; return; }
  if (voiceOn.value) { if (reader.state.value === 'paused') reader.resume(); else reader.pause(); return; }
  if (playing.value) { halt(); goOn = k; save(); return; }
  if (withVoice) { if (ended()) setBeat(0); void speakFrom(beat.value, goOn); } else playSilent();
}

function jump(i: number) {
  if (voiceOn.value) {
    if (reader.state.value !== 'paused') { void speakFrom(i); return; }   // the voice moves to the step, it does not stop
    hush();                                                               // paused stays paused: Play begins at this step
  }
  const on = playing.value;
  setBeat(i, on ? 0 : 1); goOn = 0;      // stepping by hand shows the finished scene
  if (!on) cutAt = 1;
  draw(); save();
}
function step(d: number) { jump(Math.max(0, Math.min(beats().length - 1, beat.value + d))); }
function restart() {
  if (starting.value) return;
  if (voiceOn.value || withVoice) { void speakFrom(0); return; }
  setBeat(0); playSilent();
}

/* Full screen has no page to scroll, so the keys belong to the lesson: space or K plays and
   pauses, the arrows step, F leaves. Without this the space bar pressed whichever button was
   used last - most often Full screen itself, so "pause" closed the full screen. */
let eaten = false;
function onKey(e: KeyboardEvent) {
  if (!open.value || !fs.active.value || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.toLowerCase(), act = key === ' ' || key === 'k' ? toggle : key === 'arrowright' ? () => step(1) : key === 'arrowleft' ? () => step(-1) : key === 'f' ? () => { void fs.toggle(); } : null;
  if (!act) return;
  e.preventDefault(); e.stopPropagation(); eaten = key === ' ';
  if (!e.repeat) act();
}
function onKeyUp(e: KeyboardEvent) { if (eaten && e.key === ' ') { e.preventDefault(); eaten = false; } }   // Firefox presses a button on key UP
vwatch(fs.active, () => { onScreen = true; void nextTick(() => { resize(); wake(); }); });

const CACHE = 'sfs-explain-tr:';
/** A press must be answered: a translation that takes longer is kept for the next time. */
const TRANSLATE_MS = 9000;
async function localise(): Promise<void> {
  const lang = localeId.value;
  if (!props.translate || lang === 'en' || translated) return;
  const text = sentences(props.text || ''), lines = [...text, ...(props.example ? [props.example] : [])];
  if (!lines.length) return;
  const use = (out: string[]) => { translated = { text: out.slice(0, text.length).join(' '), ...(props.example ? { example: out[out.length - 1] } : {}) }; delete built.story; delete built.example; story.value = null; };
  const key = CACHE + lang + ':' + lines.join('\u241e').slice(0, 400);
  try { const hit = JSON.parse(localStorage.getItem(key) || 'null'); if (Array.isArray(hit) && hit.length === lines.length) { use(hit); return; } } catch { /* private mode */ }
  const job = assistantService.translateLines(lines, lang).catch(() => [] as string[]).then((out) => {
    if (out.length !== lines.length) return [];
    try { localStorage.setItem(key, JSON.stringify(out)); } catch { /* full */ }
    return out;
  });
  const out = await Promise.race([job, new Promise<string[]>((r) => setTimeout(() => r([]), TRANSLATE_MS))]);
  if (out.length && localeId.value === lang) use(out);
}

/** Read the show aloud from a place in it. Called inside a click: the reader primes audio there. */
async function speakFrom(i: number, at = 0) {
  if (at >= 1) { i = Math.min(i + 1, beats().length - 1); at = 0; }
  const said = beats().map((b) => b.caption);
  const fallback = (localeId.value || 'en') as ReaderLang;
  const passages = said.map((s) => ({ text: plain(s), lang: detectLang(s, fallback) }));
  const plan: ReadingPlan = { passages, skippedCode: 0, languages: Array.from(new Set(passages.map((p) => p.lang))),
                              chars: passages.reduce((n, p) => n + p.text.length, 0) };
  const c = said[i] || '', char = at > 0 ? follow(c, passages[i]!.text)(at * c.length) : 0;
  setBeat(i, at);
  withVoice = true; playing.value = true; still = 0; stoodAt = ''; owner.value = readId.value; start();
  // the scene completes and rests before the next sentence begins
  await reader.read(owner.value, plan, i, { char, between: (i) => { save(); return new Promise((r) => setTimeout(r, restOf(i) * 1000)); } });
}

/** Counts presses: a show still being prepared gives way to whatever is pressed next. */
let press = 0;
/** Must run from the click: the reader primes audio inside the gesture. */
async function playWithVoice(m: Mode, fresh = false) {
  const mine = ++press;
  if (starting.value) { const same = starting.value === m; starting.value = null; if (same) return; }
  if (voiceOn.value) { const same = mode.value === m; hush(); if (same) return; }
  halt();
  starting.value = m; withVoice = true; note.value = '';
  // prime audio INSIDE the click (an empty plan does exactly that); a translation may come first
  void reader.read(props.id, emptyPlan());
  await localise();
  if (mine !== press) return;
  const going = open.value && !!story.value && mode.value === m;      // stopped a moment ago: go on from there
  load(m);
  if (!going && !fresh) recall();
  if (ended()) setBeat(0);
  await show();
  if (mine !== press) return;
  starting.value = null;
  if (!open.value) return;
  await speakFrom(beat.value, goOn);
}

// FOLLOW THE READER. Paused (here, or because something else silenced the engine): the picture
// holds at the letter the voice stopped on. Going on: it moves again.
vwatch(() => (voiceOn.value ? reader.state.value : 'off'), (now, was) => {
  if (now === 'paused') { catchUp(); halt(); draw(); save(); return; }
  if (now !== 'off') { playing.value = true; start(); return; }
  if (was === 'off') return;
  // The voice ended. Stopped by the reader, or finished: hold the picture - nothing else
  // starts by itself. Failed half way (no voice for this language): play on in silence.
  // Stopped from anywhere else (the page's own Read aloud bar, another lesson): that is a stop
  // too. Only a voice that FAILED lets the picture go on; before this it went on after every
  // such stop, silently, and the next Play had no voice.
  const byReader = asked, failed = reader.error.value === 'speech-unavailable';
  if (was !== 'paused') catchUp();
  if (!byReader && failed && !ended()) { goSilent(); return; }
  if (!byReader && !failed && ended()) { k = 1; cutAt = 1; emit('done'); }
  mark(); halt(); draw(); save();
}, { flush: 'sync' });      // before the next frame, or one frame would be drawn with no clock

const leaving = () => { if (open.value) save(); };
onMounted(() => {
  document.addEventListener('keydown', onKey, true); document.addEventListener('keyup', onKeyUp, true); window.addEventListener('pagehide', leaving);
  if (props.autoplay) void playWithVoice(props.autoplay, true);
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey, true); document.removeEventListener('keyup', onKeyUp, true); window.removeEventListener('pagehide', leaving);
  press += 1;
  if (voiceOn.value) hush(); else leaving();
  stopLoop(); release();
});
</script>

<style scoped>
.exs { position: relative; border: 1px solid var(--sfs-border, rgba(127, 127, 127, 0.25)); border-radius: 14px; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.05); margin: 0.9rem 0; overflow: hidden; }
.exs__bar { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; justify-content: space-between; padding: 0.6rem 0.8rem; }
.exs__title { display: inline-flex; gap: 0.45rem; align-items: center; font-weight: 700; color: var(--sfs-text, inherit); min-width: 0; }
.exs__actions { display: inline-flex; gap: 0.4rem; flex-wrap: wrap; }
.exs__btn { display: inline-flex; gap: 0.35rem; align-items: center; min-height: max(2.25rem, 36px); padding: 0.35rem 0.8rem; border-radius: 999px; border: 1px solid var(--sfs-accent, #667eea); background: transparent; color: var(--sfs-accent-text, #667eea); font-weight: 700; cursor: pointer; }
.exs__btn--voice { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); }
.exs__btn.is-on { background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.16); }
.exs__btn--ghost { border-color: transparent; color: var(--sfs-text-muted, inherit); }
.exs__btn:focus-visible, .exs__ctl:focus-visible, .exs__dot:focus-visible { outline: 2px solid var(--sfs-accent, #667eea); outline-offset: 2px; }
.exs__body { padding: 0 0.8rem 0.8rem; }
.exs__stage { border-radius: 10px; overflow: hidden; }
.exs__canvas { display: block; width: 100%; cursor: pointer; }
.exs__caption { margin: 0.6rem 0 0.4rem; font-size: 1.02rem; line-height: 1.5; color: var(--sfs-text, inherit); min-height: 3em; unicode-bidi: plaintext; }
.exs__said { color: var(--sfs-text, inherit); }
.exs__rest { color: var(--sfs-text-muted, inherit); }
.exs__caption.is-waiting { animation: exs-wait 1.2s ease-in-out infinite; }
@keyframes exs-wait { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
.exs__sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); margin: 0; }
.exs__controls { display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap; }
.exs__ctl { display: inline-grid; place-items: center; min-width: max(2.25rem, 36px); min-height: max(2.25rem, 36px); border-radius: 8px; border: 1px solid var(--sfs-border, rgba(127, 127, 127, 0.3)); background: transparent; color: var(--sfs-text, inherit); cursor: pointer; }
.exs__ctl--play { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); border-color: transparent; min-width: max(2.75rem, 44px); min-height: max(2.75rem, 44px); }
.exs__dots { display: flex; gap: 0.3rem; list-style: none; margin: 0 0.3rem; padding: 0; flex: 1 1 8rem; min-width: 0; }
.exs__dots li { flex: 1 1 0; min-width: 0.6rem; }
.exs__dots.is-many { gap: 1px; }
.exs__dots.is-many li { min-width: 1px; }
.exs__dots.is-many .exs__dot { border-radius: 0; }
.exs__dot { width: 100%; height: 6px; border-radius: 3px; border: 0; padding: 0; background: rgb(var(--sfs-line-rgb, 127 127 127) / 0.3); cursor: pointer; }
.exs__dot.is-done { background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.55); }
/* the current scene fills as it is spoken */
.exs__dot.is-on { position: relative; overflow: hidden; }
.exs__dot.is-on::after { content: ''; position: absolute; inset-block: 0; inset-inline-start: 0; width: max(4px, calc(var(--at, 0) * 100%)); background: var(--sfs-accent, #667eea); }
.exs__count, .exs__time { font-variant-numeric: tabular-nums; color: var(--sfs-text-muted, inherit); direction: ltr; unicode-bidi: isolate; }
.exs__live { display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; align-items: center; margin-top: 0.6rem; }
.exs__try { display: inline-block; margin-top: 0.5rem; font-weight: 700; color: var(--sfs-accent-text, #667eea); }
/* full screen: the picture takes the room, the caption and controls stay on screen */
.exs.is-full { display: flex; flex-direction: column; margin: 0; border: 0; border-radius: 0; width: 100%; height: 100%; background: var(--sfs-space, #0b1020); overflow: auto; }
/* one control for one thing: in full screen Play / Pause is the only one */
.exs.is-full .exs__btn:not(.exs__btn--ghost) { display: none; }
.exs.is-overlay { position: fixed; inset: 0; z-index: 2147483000; height: 100dvh; }
.exs.is-full .exs__body { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; justify-content: center; }
.exs.is-full .exs__stage { display: grid; justify-items: center; }
.exs.is-full .exs__canvas { width: min(100%, calc((100dvh - 15.5rem) * var(--exs-ar, 2.18))); min-width: min(100%, 16rem); }
.exs.is-full .exs__caption { text-align: center; font-size: clamp(1.02rem, 1.6vw, 1.7rem); min-height: 2.9em; }
.exs__note { margin: 0.4rem 0 0; font-size: 0.85rem; color: var(--sfs-text-muted, inherit); }
@media (max-width: 560px) { .exs__caption { font-size: 0.95rem; } }
</style>
