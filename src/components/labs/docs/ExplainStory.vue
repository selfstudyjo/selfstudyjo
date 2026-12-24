<template>
  <section class="exs" :class="{ 'is-open': open }">
    <div class="exs__bar">
      <span class="exs__title">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M4 5h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-6l-4 3v-3H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm6 3.5v6l5-3-5-3Z" /></svg>
        {{ heading || $t('Animated explanation') }}
      </span>
      <span class="exs__actions">
        <button type="button" class="exs__btn exs__btn--voice" :aria-pressed="voiceOn" @click="playWithVoice">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4Zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4Zm-2.5-8.7v2.1a7 7 0 0 1 0 13.2v2.1a9 9 0 0 0 0-17.4Z" /></svg>
          {{ voiceOn ? $t('Stop voice') : $t('Listen and watch') }}
        </button>
        <button v-if="!open" type="button" class="exs__btn" @click="watch">{{ $t('Watch') }}</button>
        <button v-else type="button" class="exs__btn exs__btn--ghost" :aria-label="$t('Close')" @click="close">✕</button>
      </span>
    </div>
    <div v-if="open" class="exs__body">
      <div class="exs__stage" dir="ltr">
        <canvas ref="canvas" class="exs__canvas" role="img" :aria-label="caption" />
      </div>
      <p class="exs__caption" dir="auto" aria-live="polite">{{ caption }}</p>
      <div class="exs__controls">
        <button type="button" class="exs__ctl" :aria-label="$t('Previous step')" @click="step(-1)">‹</button>
        <button type="button" class="exs__ctl exs__ctl--play" :aria-label="playing ? $t('Pause') : $t('Play')" @click="toggle">{{ playing ? '❚❚' : '▶' }}</button>
        <button type="button" class="exs__ctl" :aria-label="$t('Next step')" @click="step(1)">›</button>
        <ol class="exs__dots">
          <li v-for="(b, i) in story.beats" :key="i">
            <button type="button" class="exs__dot" :class="{ 'is-on': i === beat, 'is-done': i < beat }" :aria-label="b.caption" @click="jump(i)" />
          </li>
        </ol>
        <span class="exs__count">{{ beat + 1 }} / {{ story.beats.length }}</span>
      </div>
      <div class="exs__live">
        <button v-if="liveTool && (liveTool.playground || liveTool.netsim)" type="button" class="exs__btn exs__btn--voice" @click="startDemo">
          ▶ {{ $t('Show it in the real {v0}', { v0: liveTool.name }) }}
        </button>
        <router-link v-if="liveTool" class="exs__try" :to="liveTool.route || '/playground/' + liveTool.playground">
          {{ $t('Try it in the {v0} playground', { v0: liveTool.name }) }} →
        </router-link>
        <router-link class="exs__try" to="/draw">{{ $t('Draw it on Drawing Papers') }} →</router-link>
      </div>
      <!-- THE LIVE DEMO: the page's own commands running in the student's real playground
           (or the real Network Simulator), with the assistant's visible cursor. -->
      <div v-if="demo" class="exs__demo">
        <AssistantStage :show="demo" :speak="speakOnce" :autoplay="true" @close="demo = null" @done="onDemoDone" />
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
 * `translate` is for English-only sources (the lab glossary): the captions are put
 * into the reader's language through app 27 before they are drawn and spoken, and
 * cached; a failure keeps the English (an English sentence in an English voice,
 * never English words in another language's voice).
 */
import { computed, defineAsyncComponent, onBeforeUnmount, ref, shallowRef, watch as vwatch, nextTick } from 'vue';
import { demoScript } from '@/utils/labDocs2d/storyDemo';
import { labsService } from '@/services/labs.service';
import { familyLabel } from '@/utils/labCatalogue';
import { t } from '@/i18n/runtime';
import type { PgRow, PgTool } from '@/utils/realDemos';
import type { StageShow } from '@/components/assistant/AssistantStage.vue';
import { Gfx, H, W, locate, beatStart } from '@/utils/labDocs2d/explainers';
import { buildStory, type StoryBlock } from '@/utils/labDocs2d/story';
import { themePalette } from './themePalette';
import { useReader } from '@/composables/useReader';
import { plain, detectLang, emptyPlan, type ReadingPlan, type ReaderLang } from '@/utils/reader';
import { localeId } from '@/i18n/runtime';
import { languagesService } from '@/services/languages.service';

const AssistantStage = defineAsyncComponent(() => import('@/components/assistant/AssistantStage.vue'));
const props = defineProps<{ id: string; title: string; text?: string; steps?: string[]; blocks?: StoryBlock[];
  example?: string; ask?: string; heading?: string; translate?: boolean }>();
const source = () => ({ title: props.title, text: props.text || '', steps: props.steps, blocks: props.blocks, example: props.example, ask: props.ask });

const reader = useReader();
const open = ref(false);
const playing = ref(false);
const beat = ref(0);
const note = ref('');
const canvas = ref<HTMLCanvasElement | null>(null);
const captions = ref<string[] | null>(null);
const story = shallowRef(buildStory(source()));
/** The tool this page is about: its real playground runs the live demo. */
const liveTool = computed(() => story.value.tool);
const demo = shallowRef<StageShow | null>(null);
let rowsP: Promise<PgRow[]> | null = null;
let toolsP: Promise<Record<string, PgTool>> | null = null;
async function startDemo() {
  const tool = liveTool.value;
  if (!tool) return;
  if (voiceOn.value) reader.stop();
  void reader.read(props.id + '-demo', emptyPlan());   // prime audio inside the click
  rowsP = rowsP || labsService.getPlaygrounds().then((r) => r as unknown as PgRow[]).catch(() => { rowsP = null; return []; });
  toolsP = toolsP || labsService.getTools().then((l) => Object.fromEntries(l.map((x) => [x.id, { id: x.id, label: x.label, kind: x.kind, family: x.family } as PgTool])))
    .catch(() => { toolsP = null; return {}; });
  const [rows, catalogue] = await Promise.all([rowsP, toolsP]);
  const row = rows.find((r) => r.id === tool.playground) || null;
  const script = demoScript(story.value, row, catalogue, (f) => t(familyLabel(f)), {
    intro: t('Now the same steps in the real {v0}.', { v0: tool.name }),
    run: '', write: '', portal: t('And here it is in the {v0}.'),
  });
  if (!script) { note.value = t('This page has no live demo yet.'); return; }
  demo.value = { kind: script.target === 'netsim' ? 'netsim' : 'playground', title: tool.name, script } as StageShow;
}
function onDemoDone() { /* the stage stays open with Replay, so the student can watch it again */ }
/** One sentence through the one reader; resolves when it has been spoken. */
function speakOnce(text: string): Promise<void> {
  if (!text) return Promise.resolve();
  const lang = (localeId.value || 'en') as ReaderLang;
  const plan: ReadingPlan = { passages: [{ text: plain(text), lang: detectLang(text, lang) }], skippedCode: 0, languages: [lang], chars: text.length };
  const id = props.id + '-demo';
  return new Promise((resolve) => {
    void reader.read(id, plan).then(() => {
      const stop = vwatch(() => [reader.state.value, reader.section.value], ([st, sec]) => {
        if (st === 'idle' || sec !== id) { stop(); resolve(); }
      }, { immediate: true });
      setTimeout(() => { stop(); resolve(); }, 30000);
    });
  });
}
/** The real tool behind the step on screen: offered as "Try it in the playground". */
const tryTool = computed(() => {
  const tool = story.value.tool;
  const scene = story.value.beats[beat.value]?.scene;
  return tool && scene && ['portal', 'terminal', 'sql', 'editor'].includes(scene) ? tool : null;
});
const caption = computed(() => (captions.value?.[beat.value]) || story.value.beats[beat.value]?.caption || '');
const voiceOn = computed(() => reader.isReading(props.id) && reader.state.value !== 'idle');

vwatch(() => [props.title, props.text, props.steps, props.blocks, props.example], () => {
  story.value = buildStory(source());
  captions.value = null; beat.value = 0; time = 0;
});

const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let time = 0, last = 0, raf = 0;
let gfx: Gfx | null = null;
let ro: ResizeObserver | null = null;

function draw() {
  const el = canvas.value;
  if (!el) return;
  if (!gfx) { const ctx = el.getContext('2d'); if (!ctx) return; gfx = new Gfx(ctx, themePalette()); }
  const ctx = gfx.ctx;
  const beats = story.value.beats;
  let k: number;
  if (voiceOn.value) {
    k = Math.min(1, (time - beatStart(beats, beat.value)) / Math.max(1, beats[beat.value]?.dur || 3));
    k = Math.max(0, k);
  } else {
    const at = locate(beats, time); beat.value = at.beat; k = at.k;
  }
  ctx.setTransform(el.width / W, 0, 0, el.height / H, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  gfx.background();
  try { story.value.draw(gfx, { t: time, beat: beat.value, k: reduced && !playing.value ? 0.85 : k }); } finally { ctx.restore(); }
}

function tick(now: number) {
  raf = 0;
  if (!playing.value || document.hidden) { last = 0; return; }
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
  last = now;
  time += dt;
  if (voiceOn.value) {   // hold on the spoken beat; idle motion keeps going
    const b0 = beatStart(story.value.beats, beat.value), b1 = b0 + (story.value.beats[beat.value]?.dur || 3);
    if (time >= b1) time = b1 - 0.001;
    if (time < b0) time = b0;
  }
  draw();
  raf = requestAnimationFrame(tick);
}
function start() { if (!raf && playing.value) { last = 0; raf = requestAnimationFrame(tick); } }
function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

function resize() {
  const el = canvas.value;
  if (!el) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(220, el.clientWidth);
  el.width = Math.round(w * dpr); el.height = Math.round(w * (H / W) * dpr);
  draw();
}

async function show() {
  open.value = true;
  await nextTick();
  if (canvas.value && !ro) { ro = new ResizeObserver(resize); ro.observe(canvas.value); }
  resize();
}

async function watch() {
  await show();
  playing.value = !reduced;
  start();
}

function close() {
  if (voiceOn.value) reader.stop();
  playing.value = false; stopLoop(); open.value = false;
}

function toggle() {
  if (voiceOn.value) { reader.toggle(); return; }
  playing.value = !playing.value;
  if (playing.value) start(); else stopLoop();
}

function jump(i: number) {
  beat.value = i;
  time = beatStart(story.value.beats, i) + 0.01;
  if (voiceOn.value) reader.stop();
  draw();
}
function step(d: number) { jump(Math.max(0, Math.min(story.value.beats.length - 1, beat.value + d))); }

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

/** Must run from the click: the reader primes audio inside the gesture. */
async function playWithVoice() {
  if (voiceOn.value) { reader.stop(); return; }
  const lines = story.value.beats.map((b) => b.caption);
  // prime audio INSIDE the click (an empty plan does exactly that), then fetch the translation
  void reader.read(props.id, emptyPlan());
  await show();
  playing.value = true;
  start();
  const said = await localised(lines);
  captions.value = said === lines ? null : said;
  const fallback = (localeId.value || 'en') as ReaderLang;
  const passages = said.map((s) => ({ text: plain(s), lang: detectLang(s, fallback) }));
  const plan: ReadingPlan = { passages, skippedCode: 0, languages: Array.from(new Set(passages.map((p) => p.lang))),
                              chars: passages.reduce((n, p) => n + p.text.length, 0) };
  beat.value = 0; time = 0;
  await reader.read(props.id, plan);
}

// the picture follows the voice
vwatch(() => reader.index.value, (i) => {
  if (!voiceOn.value) return;
  if (i !== beat.value) { beat.value = Math.min(i, story.value.beats.length - 1); time = beatStart(story.value.beats, beat.value) + 0.01; }
});
vwatch(voiceOn, (on, was) => {
  if (was && !on && open.value) {
    playing.value = !reduced; start();
    // the narration finished on its last step: continue straight into the live demo
    if (beat.value >= story.value.beats.length - 1 && liveTool.value && !demo.value) void startDemo();
  }
});

onBeforeUnmount(() => { stopLoop(); ro?.disconnect(); if (voiceOn.value) reader.stop(); });
</script>

<style scoped>
.exs { border: 1px solid var(--sfs-border, rgba(127, 127, 127, 0.25)); border-radius: 14px; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.05); margin: 0.9rem 0; overflow: hidden; }
.exs__bar { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; justify-content: space-between; padding: 0.6rem 0.8rem; }
.exs__title { display: inline-flex; gap: 0.45rem; align-items: center; font-weight: 700; color: var(--sfs-text, inherit); min-width: 0; }
.exs__actions { display: inline-flex; gap: 0.4rem; flex-wrap: wrap; }
.exs__btn { display: inline-flex; gap: 0.35rem; align-items: center; min-height: max(2.25rem, 36px); padding: 0.35rem 0.8rem; border-radius: 999px; border: 1px solid var(--sfs-accent, #667eea); background: transparent; color: var(--sfs-accent-text, #667eea); font-weight: 700; cursor: pointer; }
.exs__btn--voice { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); }
.exs__btn--ghost { border-color: transparent; color: var(--sfs-text-muted, inherit); }
.exs__btn:focus-visible, .exs__ctl:focus-visible, .exs__dot:focus-visible { outline: 2px solid var(--sfs-accent, #667eea); outline-offset: 2px; }
.exs__body { padding: 0 0.8rem 0.8rem; }
.exs__stage { border-radius: 10px; overflow: hidden; }
.exs__canvas { display: block; width: 100%; aspect-ratio: 960 / 440; }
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
.exs__demo { margin-top: 0.8rem; min-height: min(70vh, 640px); display: grid; border-radius: 12px; overflow: hidden; border: 1px solid var(--sfs-border, rgba(127, 127, 127, 0.25)); }
.exs__demo :deep(.sfs-bot-stage) { position: relative; inset: auto; width: 100%; height: min(70vh, 640px); }
.exs__try { display: inline-block; margin-top: 0.5rem; font-weight: 700; color: var(--sfs-accent-text, #667eea); }
.exs__note { margin: 0.4rem 0 0; font-size: 0.85rem; color: var(--sfs-text-muted, inherit); }
@media (max-width: 560px) { .exs__caption { font-size: 0.95rem; } }
</style>
