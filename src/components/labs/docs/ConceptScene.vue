<template>
  <figure class="scs" :aria-label="caption || labels">
    <div class="scs__stage" dir="ltr">
      <canvas v-if="explainer" ref="canvas" class="scs__canvas" role="img" :aria-label="currentCaption" />
      <!-- An unknown scene kind: the labels in order, never an empty box. -->
      <ol v-else class="scs__fallback">
        <li v-for="(item, at) in scene.labels" :key="at">{{ item }}</li>
      </ol>
    </div>
    <div v-if="explainer" class="scs__story">
      <!-- The narration: what the picture is showing right now. Content, like the
           rest of the glossary; rendered as text, never markup. -->
      <p class="scs__beat" dir="auto" aria-live="polite">{{ currentCaption }}</p>
      <div class="scs__controls">
        <button type="button" class="scs__btn" :aria-label="$t('Previous step')" @click="step(-1)">‹</button>
        <button type="button" class="scs__btn scs__btn--play" :aria-label="playing ? $t('Pause') : $t('Play')" @click="toggle">
          {{ playing ? '❚❚' : '▶' }}
        </button>
        <button type="button" class="scs__btn" :aria-label="$t('Next step')" @click="step(1)">›</button>
        <ol class="scs__dots">
          <li v-for="(b, i) in explainer.beats" :key="i">
            <button type="button" class="scs__dot" :class="{ 'is-on': i === beat, 'is-done': i < beat }"
                    :aria-label="b.caption" :aria-current="i === beat ? 'step' : undefined" @click="jump(i)">
              <span :style="i === beat ? { width: `${Math.round(progress * 100)}%` } : undefined" />
            </button>
          </li>
        </ol>
        <span class="scs__count">{{ beat + 1 }} / {{ explainer.beats.length }}</span>
      </div>
    </div>
    <figcaption v-if="caption" class="scs__caption">{{ caption }}</figcaption>
  </figure>
</template>

<script setup lang="ts">
/**
 * One concept illustration: a narrated 2D explainer (labDocs2d/explainers.ts).
 * A canvas, a caption saying what is happening, and step controls - the student
 * can pause, step back, or jump to a step. Under prefers-reduced-motion nothing
 * plays by itself: each step is drawn posed at its most telling moment and the
 * student moves through them with the buttons.
 */
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import type { SceneSpec } from '@/utils/labDocs';
import { Gfx, H, W, beatStart, buildExplainer, locate, type Explainer } from '@/utils/labDocs2d/explainers';
import { themePalette } from './themePalette';

const props = defineProps<{ scene: SceneSpec; caption?: string }>();

const canvas = ref<HTMLCanvasElement | null>(null);
const explainer = shallowRef<Explainer | null>(null);
const beat = ref(0);
const progress = ref(0);
const playing = ref(true);
const labels = computed(() => props.scene.labels.join(' → '));
const currentCaption = computed(() => explainer.value?.beats[beat.value]?.caption || labels.value);

const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let time = 0;
let last = 0;
let raf = 0;
let visible = true;
let gfx: Gfx | null = null;
let ro: ResizeObserver | null = null;
let io: IntersectionObserver | null = null;
let themeWatch: MutationObserver | null = null;

function setup() {
  explainer.value = buildExplainer(props.scene.kind, props.scene.labels);
  time = 0; beat.value = 0; progress.value = 0;
  playing.value = !reduced;
}

function makeGfx() {
  const el = canvas.value;
  if (!el) return;
  const ctx = el.getContext('2d');
  if (!ctx) return;
  gfx = new Gfx(ctx, themePalette());
}

function resize() {
  const el = canvas.value;
  if (!el) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(200, el.clientWidth);
  el.width = Math.round(w * dpr);
  el.height = Math.round(w * (H / W) * dpr);
  draw();
}

function draw() {
  const el = canvas.value, ex = explainer.value;
  if (!el || !ex) return;
  if (!gfx) makeGfx();
  if (!gfx) return;
  const ctx = gfx.ctx;
  const { beat: b, k } = locate(ex.beats, time);
  beat.value = b; progress.value = k;
  ctx.setTransform(el.width / W, 0, 0, el.height / H, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  gfx.background();
  try { ex.draw(gfx, { t: time, beat: b, k: reduced && !playing.value ? 0.82 : k }); } finally { ctx.restore(); }
}

function tick(now: number) {
  raf = 0;
  if (!playing.value || !visible || document.hidden) { last = 0; return; }
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
  last = now;
  time += dt;
  draw();
  raf = requestAnimationFrame(tick);
}
function start() { if (!raf && playing.value) { last = 0; raf = requestAnimationFrame(tick); } }
function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; }

function toggle() { playing.value = !playing.value; if (playing.value) start(); else stop(); }
function jump(i: number) {
  const ex = explainer.value; if (!ex) return;
  const n = ex.beats.length;
  time = beatStart(ex.beats, ((i % n) + n) % n) + 0.001;
  draw();
}
function step(d: number) { jump(beat.value + d); }

function onVisibility() { if (document.hidden) stop(); else start(); }

function mount() {
  stop();
  setup();
  gfx = null;
  requestAnimationFrame(() => { resize(); start(); });
}

onMounted(() => {
  mount();
  ro = new ResizeObserver(() => resize());
  watch(canvas, (el) => { if (el) { ro?.observe(el); io?.observe(el); gfx = null; resize(); } }, { immediate: true });
  if (typeof IntersectionObserver === 'function') {
    io = new IntersectionObserver((entries) => { visible = entries.some(e => e.isIntersecting); if (visible) start(); else stop(); });
    if (canvas.value) io.observe(canvas.value);
  }
  document.addEventListener('visibilitychange', onVisibility);
  // A canvas cannot read a CSS custom property: re-read the theme when it changes.
  themeWatch = new MutationObserver(() => { gfx = null; draw(); });
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-mode'] });
});
watch(() => [props.scene.kind, props.scene.labels.join('|')], () => mount());
onBeforeUnmount(() => {
  stop();
  ro?.disconnect(); io?.disconnect(); themeWatch?.disconnect();
  document.removeEventListener('visibilitychange', onVisibility);
});
</script>

<style scoped>
.scs { margin: 0.75rem 0; }
.scs__stage {
  position: relative; width: 100%; border-radius: 12px; overflow: hidden;
  box-shadow: inset 0 0 0 1px rgb(var(--sfs-line-rgb, 148 163 184) / 0.25);
}
.scs__canvas { display: block; width: 100%; aspect-ratio: 960 / 440; height: auto; }
.scs__fallback { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; justify-content: center;
  min-height: 8rem; margin: 0; padding: 1rem; list-style: none; }
.scs__fallback li { padding: 0.4rem 0.75rem; border-radius: 8px; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.1); }
.scs__story { margin-top: 0.5rem; display: grid; gap: 0.4rem; }
.scs__beat { margin: 0; min-height: 2.8em; font-size: 0.95rem; line-height: 1.4; color: var(--sfs-text, #e5e7eb);
  unicode-bidi: plaintext; }
.scs__controls { display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap; direction: ltr; }
.scs__btn { min-width: 2.2rem; min-height: 2.2rem; border-radius: 999px; cursor: pointer; font-size: 1rem; line-height: 1;
  border: 1px solid rgb(var(--sfs-line-rgb, 148 163 184) / 0.4); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08);
  color: var(--sfs-text, #e5e7eb); }
.scs__btn--play { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); border-color: transparent; }
.scs__btn:focus-visible, .scs__dot:focus-visible { outline: 2px solid var(--sfs-accent, #667eea); outline-offset: 2px; }
.scs__dots { display: flex; gap: 0.3rem; flex: 1 1 8rem; min-width: 0; margin: 0; padding: 0; list-style: none; }
.scs__dots li { flex: 1 1 0; min-width: 0; }
.scs__dot { display: block; width: 100%; height: 0.45rem; padding: 0; border: 0; border-radius: 999px; cursor: pointer; overflow: hidden;
  background: rgb(var(--sfs-line-rgb, 148 163 184) / 0.35); }
.scs__dot span { display: block; height: 100%; width: 0; background: var(--sfs-accent, #667eea); }
.scs__dot.is-done { background: var(--sfs-accent, #667eea); }
.scs__count { font-size: 0.8rem; color: var(--sfs-text-muted, #94a3b8); font-variant-numeric: tabular-nums; }
.scs__caption { text-align: center; font-size: 0.85rem; color: var(--sfs-text-muted, #94a3b8); margin-top: 0.35rem; }
@media (pointer: coarse) { .scs__btn { min-width: 44px; min-height: 44px; } }
</style>
