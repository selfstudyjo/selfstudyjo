<template>
  <section ref="root" class="exs" :class="{ 'is-open': open, 'is-full': fs.active.value, 'is-overlay': fs.active.value && !fs.native.value }">
    <div class="exs__bar">
      <span class="exs__title">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M4 5h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-6l-4 3v-3H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm6 3.5v6l5-3-5-3Z" /></svg>
        {{ heading || $t('Animated explanation') }}
      </span>
      <span class="exs__actions">
        <button type="button" class="exs__btn exs__btn--voice" :aria-pressed="voiceOn && mode === 'story'" @click="playWithVoice('story')">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4Zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4Zm-2.5-8.7v2.1a7 7 0 0 1 0 13.2v2.1a9 9 0 0 0 0-17.4Z" /></svg>
          {{ voiceOn && mode === 'story' ? $t('Stop voice') : $t('Listen and watch') }}
        </button>
        <button type="button" class="exs__btn" :class="{ 'is-on': open && mode === 'example' }" :aria-pressed="voiceOn && mode === 'example'" @click="playWithVoice('example')">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M3 5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-7v2h3v1.5H8V19h3v-2H4a1 1 0 0 1-1-1V5Zm3.2 3.3 2.6 2.4-2.6 2.4 1.1 1.2 3.9-3.6-3.9-3.6-1.1 1.2ZM12 13v1.5h5V13h-5Z" /></svg>
          {{ voiceOn && mode === 'example' ? $t('Stop voice') : $t('Watch a practical example') }}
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
        <canvas ref="canvas" class="exs__canvas" :style="{ aspectRatio: stageW + ' / ' + H, '--exs-ar': stageW / H }" role="img" :aria-label="caption" />
      </div>
      <p class="exs__caption" dir="auto" aria-live="polite">{{ caption }}</p>
      <div class="exs__controls">
        <button type="button" class="exs__ctl" :aria-label="$t('Previous step')" @click="step(-1)">‹</button>
        <button type="button" class="exs__ctl exs__ctl--play" :aria-label="running ? $t('Pause') : $t('Play')" @click="toggle">{{ running ? '❚❚' : '▶' }}</button>
        <button type="button" class="exs__ctl" :aria-label="$t('Next step')" @click="step(1)">›</button>
        <ol class="exs__dots">
          <li v-for="(b, i) in story?.beats || []" :key="i">
            <button type="button" class="exs__dot" :class="{ 'is-on': i === beat, 'is-done': i < beat }" :aria-label="b.caption" @click="jump(i)" />
          </li>
        </ol>
        <span class="exs__count">{{ beat + 1 }} / {{ story?.beats.length || 0 }}</span>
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
 * A narrated, animated explanation of any text (labDocs2d/story.ts), drawn with the
 * platform's teaching objects (eduObjects.ts). "Listen and watch" reads the steps
 * aloud through the ONE reader (useReader) and the picture follows the voice: the
 * current beat IS the passage being spoken, so they cannot drift apart. Without the
 * voice it plays on its own timer and can be stepped.
 *
 * TWO SHOWS, ONE PLAYER. `story` explains the page; `example` (labDocs2d/example.ts) solves
 * its problem step by step in a simulated terminal, query editor, file editor or browser.
 * The example replaced the live demo that drove the student's real playground inside the
 * page: nothing here contacts a server or loads a tool, and neither show starts the other.
 * A show is built on the first press, so a page nobody plays costs nothing.
 *
 * `translate` is for English-only sources (the lab glossary): the captions are put
 * into the reader's language through app 27 before they are drawn and spoken, and
 * cached; a failure keeps the English (an English sentence in an English voice,
 * never English words in another language's voice).
 */
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch as vwatch, nextTick } from 'vue';
import { Gfx, H, W, locate, beatStart, type Explainer } from '@/utils/labDocs2d/explainers';
import { buildStory } from '@/utils/labDocs2d/story';
import { buildExample, NARROW, type PracticalExample } from '@/utils/labDocs2d/example';
import type { StoryBlock } from '@/utils/labDocs2d/storyBlocks';
import type { Tool } from '@/utils/labDocs2d/scenes';
import { themePalette } from './themePalette';
import { useReader } from '@/composables/useReader';
import { useFullscreen } from '@/composables/useFullscreen';
import { plain, detectLang, emptyPlan, type ReadingPlan, type ReaderLang } from '@/utils/reader';
import { localeId, t } from '@/i18n/runtime';
import { languagesService } from '@/services/languages.service';
import { note as noteActivity } from '@/composables/useActivity';

const props = defineProps<{ id: string; title: string; text?: string; steps?: string[]; blocks?: StoryBlock[];
  example?: string; ask?: string; heading?: string; translate?: boolean;
  /** Start by itself, with the voice: the assistant opens an example the student chose. */
  autoplay?: 'story' | 'example' }>();
const emit = defineEmits<{ (e: 'done'): void }>();
const source = () => ({ title: props.title, text: props.text || '', steps: props.steps, blocks: props.blocks, example: props.example, ask: props.ask });

const reader = useReader();
const root = ref<HTMLElement | null>(null);
/** The whole player goes full screen, controls and caption included. */
const fs = useFullscreen(root);
const open = ref(false);
const playing = ref(false);
const beat = ref(0);
const note = ref('');
const canvas = ref<HTMLCanvasElement | null>(null);
const captions = ref<string[] | null>(null);
type Mode = 'story' | 'example';
const mode = ref<Mode>('story');
/** The show on screen. Null until something is played. */
const story = shallowRef<(Explainer & { tool: Tool | null }) | null>(null);
const built: Partial<Record<Mode, Explainer & { tool: Tool | null }>> = {};
/** The logical width drawn: a phone gets a narrower stage with larger words. */
const stageW = ref(W);
const stage = ref<HTMLElement | null>(null);
/** The tool this page is about: offered as a plain link, for practising afterwards. */
const liveTool = computed(() => { const x = story.value?.tool; return x && (x.route || x.playground) ? x : null; });
function exampleWords() {
  return {
    task: t('Practical example: {v0}.'), plan: t('This is our plan.'),
    command: t('We type the command in the terminal and press Enter.'), query: t('We write the query in the editor.'),
    file: t('We write the code in the file and save it.'), result: t('We run it and read the result.'),
    columns: t('We run the query. The result has these columns: {v0}.'), look: t('Look at the highlighted line: {v0}'),
    page: t('We open the page in the browser and check what the user sees.'),
    done: t('Done. These are the steps we followed. Now try it yourself.'),
    run: t('Run'), saved: t('Saved'), output: t('Output'), steps: t('Steps'),
  };
}
function load(m: Mode) {
  if (story.value && mode.value === m) return;
  mode.value = m;
  story.value = built[m] || (built[m] = m === 'example' ? buildExample(source(), exampleWords()) : buildStory(source()));
  captions.value = null; beat.value = 0; time = 0;
}
/** One id per show, so each button knows whether IT is the one being read. */
const readId = computed(() => (mode.value === 'example' ? props.id + '-example' : props.id));
const beats = () => story.value?.beats || [];
const caption = computed(() => (captions.value?.[beat.value]) || story.value?.beats[beat.value]?.caption || '');
/** The reader pressed something that ends the voice, as opposed to it finishing or failing. */
let asked = false;
/** This show was started WITH the voice, so Play after a pause or a stop brings the voice back. */
let withVoice = false;
const hush = () => { asked = true; reader.stop(); };
const running = computed(() => (voiceOn.value ? reader.state.value !== 'paused' : playing.value));
const voiceOn = computed(() => reader.isReading(readId.value) && reader.state.value !== 'idle');

vwatch(() => [props.title, props.text, props.steps, props.blocks, props.example, localeId.value], () => {
  delete built.story; delete built.example;
  if (!open.value) { story.value = null; return; }
  const m = mode.value; story.value = null; load(m); resize();
});

const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let time = 0, last = 0, raf = 0;
let gfx: Gfx | null = null;
let ro: ResizeObserver | null = null;
let io: IntersectionObserver | null = null;
let onScreen = true;

function draw() {
  const el = canvas.value;
  if (!el || !story.value) return;
  if (!gfx) { const ctx = el.getContext('2d'); if (!ctx) return; gfx = new Gfx(ctx, themePalette()); }
  const ctx = gfx.ctx;
  const list = beats();
  let k: number;
  if (voiceOn.value) {
    k = Math.min(1, (time - beatStart(list, beat.value)) / Math.max(1, list[beat.value]?.dur || 3));
    k = Math.max(0, k);
  } else {
    const at = locate(list, time); beat.value = at.beat; k = at.k;
  }
  ctx.setTransform(el.width / stageW.value, 0, 0, el.height / H, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  gfx.background();
  try { story.value.draw(gfx, { t: time, beat: beat.value, k: reduced && !playing.value ? 0.85 : k }); } finally { ctx.restore(); }
}

function tick(now: number) {
  raf = 0;
  if (!playing.value || document.hidden || !onScreen) { last = 0; return; }   // wake() resumes
  // 30 pictures a second is smooth for this and half the work of 60
  if (last && now - last < 30) { raf = requestAnimationFrame(tick); return; }
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  last = now;
  if (!(voiceOn.value && reader.state.value === 'paused')) time += dt;
  if (voiceOn.value) {   // hold on the spoken beat; idle motion keeps going
    const b0 = beatStart(beats(), beat.value), b1 = b0 + (beats()[beat.value]?.dur || 3);
    if (time >= b1) time = b1 - 0.001;
    if (time < b0) time = b0;
  } else if (time >= length()) {   // the show ends on its last picture; Play starts it again
    time = length() - 0.001; playing.value = false; draw(); return;
  }
  draw();
  raf = requestAnimationFrame(tick);
}
const length = () => beatStart(beats(), beats().length);
const wake = () => start();
function start() { if (!raf && playing.value) { last = 0; raf = requestAnimationFrame(tick); } }
function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

function resize() {
  const el = canvas.value;
  if (!el) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(220, el.clientWidth);
  const logical = mode.value === 'example' && w < 600 ? NARROW : W;
  stageW.value = logical;
  if (mode.value === 'example') (story.value as PracticalExample | null)?.setWidth(logical);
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
}

async function watch(m: Mode) {
  withVoice = false;
  load(m);
  await show();
  playing.value = !reduced;
  start();
}

function close() {
  if (fs.active.value) void fs.exit();
  if (voiceOn.value) hush();
  playing.value = false; stopLoop(); release(); open.value = false;
}

function toggle() {
  if (voiceOn.value) {
    if (reader.state.value === 'paused') { reader.resume(); playing.value = true; start(); } else reader.pause();
    return;
  }
  if (withVoice) { void speakFrom(time >= length() - 0.01 ? 0 : beat.value); return; }
  playing.value = !playing.value;
  if (playing.value && time >= length() - 0.01) { time = 0; beat.value = 0; }
  if (playing.value) start(); else stopLoop();
}

function jump(i: number) {
  if (voiceOn.value) { void speakFrom(i); return; }   // the voice moves to the step, it does not stop
  beat.value = i;
  time = beatStart(beats(), i) + 0.01;
  draw();
}
function step(d: number) { jump(Math.max(0, Math.min(beats().length - 1, beat.value + d))); }

const CACHE = 'sfs-explain-tr:';
async function localised(lines: string[]): Promise<string[]> {
  const lang = localeId.value;
  if (!props.translate || lang === 'en') return lines;
  const key = CACHE + lang + ':' + lines.join('\u241e').slice(0, 400);
  try { const hit = localStorage.getItem(key); if (hit) { const v = JSON.parse(hit); if (Array.isArray(v) && v.length === lines.length) return v; } } catch { /* private mode */ }
  try {
    const out = (await languagesService.translate(lines.join('\n'), 'en', lang)).split('\n').map((s) => s.trim()).filter(Boolean);
    if (out.length !== lines.length) return lines;
    try { localStorage.setItem(key, JSON.stringify(out)); } catch { /* full */ }
    return out;
  } catch {
    note.value = '';
    return lines;
  }
}

/** Read the show aloud from one step. Called inside a click: the reader primes audio there. */
async function speakFrom(i: number) {
  const said = captions.value || beats().map((b) => b.caption);
  const fallback = (localeId.value || 'en') as ReaderLang;
  const passages = said.map((s) => ({ text: plain(s), lang: detectLang(s, fallback) }));
  const plan: ReadingPlan = { passages, skippedCode: 0, languages: Array.from(new Set(passages.map((p) => p.lang))),
                              chars: passages.reduce((n, p) => n + p.text.length, 0) };
  beat.value = i; time = beatStart(beats(), i) + 0.001;
  playing.value = true; start();
  await reader.read(readId.value, plan, i);
}

/** Must run from the click: the reader primes audio inside the gesture. */
async function playWithVoice(m: Mode) {
  if (voiceOn.value) { const same = mode.value === m; hush(); if (same) return; }
  withVoice = true;
  load(m);
  const id = readId.value;
  const lines = beats().map((b) => b.caption);
  // prime audio INSIDE the click (an empty plan does exactly that), then fetch the translation
  void reader.read(id, emptyPlan());
  await show();
  playing.value = true;
  start();
  const said = await localised(lines);
  if (mode.value !== m || !open.value) return;   // closed, or the other show was pressed meanwhile
  captions.value = said === lines ? null : said;
  await speakFrom(0);
}

// the picture follows the voice
vwatch(() => reader.index.value, (i) => {
  if (!voiceOn.value) return;
  if (i !== beat.value) { beat.value = Math.min(i, beats().length - 1); time = beatStart(beats(), beat.value) + 0.01; }
});
// The voice ended. Stopped by the reader, or finished: hold the picture - nothing else
// starts by itself. Failed half way (no voice for this language): play on in silence.
vwatch(voiceOn, (on, was) => {
  if (!was || on) return;
  const done = beat.value >= beats().length - 1, byReader = asked;
  asked = false;
  if (!done && !byReader) { start(); return; }
  if (done && !byReader) { time = length() - 0.001; emit('done'); }
  playing.value = false; stopLoop(); draw();
});

onMounted(() => { if (props.autoplay) void playWithVoice(props.autoplay); });
onBeforeUnmount(() => { stopLoop(); release(); if (voiceOn.value) reader.stop(); });
</script>

<style scoped>
.exs { border: 1px solid var(--sfs-border, rgba(127, 127, 127, 0.25)); border-radius: 14px; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.05); margin: 0.9rem 0; overflow: hidden; }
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
.exs__canvas { display: block; width: 100%; }
.exs__caption { margin: 0.6rem 0 0.4rem; font-size: 1.02rem; line-height: 1.5; color: var(--sfs-text, inherit); min-height: 3em; unicode-bidi: plaintext; }
.exs__controls { display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap; }
.exs__ctl { min-width: max(2.25rem, 36px); min-height: max(2.25rem, 36px); border-radius: 8px; border: 1px solid var(--sfs-border, rgba(127, 127, 127, 0.3)); background: transparent; color: var(--sfs-text, inherit); cursor: pointer; }
.exs__ctl--play { background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08); }
.exs__dots { display: flex; gap: 0.3rem; list-style: none; margin: 0 0.3rem; padding: 0; flex: 1 1 8rem; min-width: 0; }
.exs__dots li { flex: 1 1 0; min-width: 0.6rem; }
.exs__dot { width: 100%; height: 6px; border-radius: 3px; border: 0; padding: 0; background: rgb(var(--sfs-line-rgb, 127 127 127) / 0.3); cursor: pointer; }
.exs__dot.is-done { background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.55); }
.exs__dot.is-on { background: var(--sfs-accent, #667eea); }
.exs__count { font-variant-numeric: tabular-nums; color: var(--sfs-text-muted, inherit); direction: ltr; unicode-bidi: isolate; }
.exs__live { display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; align-items: center; margin-top: 0.6rem; }
.exs__try { display: inline-block; margin-top: 0.5rem; font-weight: 700; color: var(--sfs-accent-text, #667eea); }
/* full screen: the picture takes the room, the caption and controls stay on screen */
.exs.is-full { display: flex; flex-direction: column; margin: 0; border: 0; border-radius: 0; width: 100%; height: 100%; background: var(--sfs-space, #0b1020); overflow: auto; }
.exs.is-overlay { position: fixed; inset: 0; z-index: 2147483000; height: 100dvh; }
.exs.is-full .exs__body { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; justify-content: center; }
.exs.is-full .exs__stage { display: grid; justify-items: center; }
.exs.is-full .exs__canvas { width: min(100%, calc((100dvh - 15.5rem) * var(--exs-ar, 2.18))); min-width: min(100%, 16rem); }
.exs.is-full .exs__caption { text-align: center; font-size: clamp(1.02rem, 1.6vw, 1.7rem); min-height: 2.9em; }
.exs__note { margin: 0.4rem 0 0; font-size: 0.85rem; color: var(--sfs-text-muted, inherit); }
@media (max-width: 560px) { .exs__caption { font-size: 0.95rem; } }
</style>
