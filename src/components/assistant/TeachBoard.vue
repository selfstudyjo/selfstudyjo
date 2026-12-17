<template>
  <section class="tb" :aria-label="lesson.title">
    <header class="tb__head">
      <span class="tb__badge"><GraduationCap :size="16" /> {{ $t('Lesson') }}</span>
      <h3 class="tb__title">{{ lesson.title }}</h3>
    </header>

    <!-- the scene: keyed so every scene replays its entrance animation -->
    <div class="tb__stage" :class="'tb__stage--' + scene.layout" :key="index" dir="ltr">
      <p v-if="scene.title" class="tb__scene-title" :dir="dir">{{ scene.title }}</p>

      <pre v-if="scene.layout === 'code'" class="tb__code"><code>{{ scene.code }}</code></pre>

      <DemoScreen v-if="scene.layout === 'demo' && scene.demo" ref="demoEl" :demo="scene.demo" :dir="dir" />

      <div v-if="scene.layout === 'hero'" class="tb__hero tb__item" style="--d: 0">
        <span class="tb__ic tb__ic--hero" :style="{ '--h': hue(scene.items[0]?.icon || scene.title || 'info') }">
          <component :is="glyph(scene.items[0]?.icon || 'lightbulb')" :size="64" /></span>
        <span v-for="(it, i) in scene.items.slice(1)" :key="i" class="tb__chip tb__item" :style="{ '--d': i + 1 }">
          <component :is="glyph(it.icon)" :size="16" /> {{ it.label }}</span>
      </div>

      <div v-if="scene.layout === 'float' && scene.items.length" class="tb__float">
        <div v-for="(it, i) in scene.items" :key="i" class="tb__card tb__item" :style="{ '--d': i, '--fx': (i % 3) - 1, '--fy': i % 2 }">
          <span class="tb__ic" :style="{ '--h': hue(it.icon) }"><component :is="glyph(it.icon)" :size="24" /></span>
          <span class="tb__lbl" :dir="dir">{{ it.label }}</span>
        </div>
      </div>

      <template v-if="!['demo', 'hero', 'float'].includes(scene.layout)">
      <div v-if="scene.layout === 'compare' && scene.items.length" class="tb__compare">
        <div class="tb__col">
          <div v-for="(it, i) in halves[0]" :key="'a' + i" class="tb__item" :style="{ '--d': i }">
            <span class="tb__ic" :style="{ '--h': hue(it.icon) }"><component :is="glyph(it.icon)" :size="26" /></span>
            <span class="tb__lbl" :dir="dir">{{ it.label }}</span>
          </div>
        </div>
        <span class="tb__vs">VS</span>
        <div class="tb__col">
          <div v-for="(it, i) in halves[1]" :key="'b' + i" class="tb__item" :style="{ '--d': i + halves[0].length }">
            <span class="tb__ic" :style="{ '--h': hue(it.icon) }"><component :is="glyph(it.icon)" :size="26" /></span>
            <span class="tb__lbl" :dir="dir">{{ it.label }}</span>
          </div>
        </div>
      </div>

      <div v-else-if="scene.layout === 'hub' && scene.items.length" class="tb__hub">
        <div class="tb__hub-center tb__item" style="--d: 0">
          <span class="tb__ic tb__ic--big" :style="{ '--h': hue(scene.items[0].icon) }"><component :is="glyph(scene.items[0].icon)" :size="34" /></span>
          <span class="tb__lbl" :dir="dir">{{ scene.items[0].label }}</span>
        </div>
        <div v-for="(it, i) in scene.items.slice(1)" :key="i" class="tb__item tb__spoke"
             :style="{ '--d': i + 1, '--a': (360 / Math.max(1, scene.items.length - 1)) * i + 'deg' }">
          <span class="tb__ic" :style="{ '--h': hue(it.icon) }"><component :is="glyph(it.icon)" :size="24" /></span>
          <span class="tb__lbl" :dir="dir">{{ it.label }}</span>
        </div>
      </div>

      <div v-else-if="scene.layout === 'cycle' && scene.items.length" class="tb__cycle">
        <span class="tb__ring" aria-hidden="true" />
        <div v-for="(it, i) in scene.items" :key="i" class="tb__item tb__spoke"
             :style="{ '--d': i, '--a': (360 / scene.items.length) * i + 'deg' }">
          <span class="tb__ic" :style="{ '--h': hue(it.icon) }"><component :is="glyph(it.icon)" :size="24" /></span>
          <span class="tb__lbl" :dir="dir">{{ it.label }}</span>
        </div>
      </div>

      <ol v-else-if="(scene.layout === 'list' || scene.layout === 'steps' || scene.layout === 'stack') && scene.items.length"
          class="tb__rows" :class="'tb__rows--' + scene.layout">
        <li v-for="(it, i) in scene.items" :key="i" class="tb__row tb__item" :style="{ '--d': i }">
          <span v-if="scene.layout === 'steps'" class="tb__num">{{ i + 1 }}</span>
          <span class="tb__ic" :style="{ '--h': hue(it.icon) }"><component :is="glyph(it.icon)" :size="22" /></span>
          <span class="tb__lbl" :dir="dir">{{ it.label }}</span>
        </li>
      </ol>

      <div v-else-if="scene.items.length" class="tb__flow">
        <template v-for="(it, i) in scene.items" :key="i">
          <span v-if="i" class="tb__arrow" :style="{ '--d': i - 0.5 }" aria-hidden="true"><ArrowRight :size="22" /></span>
          <div class="tb__item" :style="{ '--d': i }">
            <span class="tb__ic" :style="{ '--h': hue(it.icon) }"><component :is="glyph(it.icon)" :size="28" /></span>
            <span class="tb__lbl" :dir="dir">{{ it.label }}</span>
          </div>
        </template>
      </div>
      </template>

      <p v-if="scene.say" class="tb__say" :dir="dir">{{ scene.say }}</p>
    </div>

    <div class="tb__progress" aria-hidden="true"><span :style="{ inlineSize: progress + '%' }" /></div>

    <div class="tb__controls">
      <button type="button" class="tb__btn" :disabled="index === 0" :aria-label="$t('Previous')" @click="goTo(index - 1)"><ChevronLeft :size="18" /></button>
      <button type="button" class="tb__btn tb__btn--play" :aria-label="playing ? $t('Pause') : $t('Play')" @click="togglePlay">
        <component :is="playing ? Pause : Play" :size="18" /> {{ playing ? $t('Pause') : $t('Play lesson') }}
      </button>
      <button type="button" class="tb__btn" :disabled="index >= lesson.scenes.length - 1" :aria-label="$t('Next')" @click="goTo(index + 1)"><ChevronRight :size="18" /></button>
      <span class="tb__dots" dir="ltr">
        <button v-for="(s, i) in lesson.scenes" :key="i" type="button" class="tb__dot" :class="{ 'is-on': i === index, 'is-seen': i < index }"
                :aria-label="$t('Scene {v0}', { v0: i + 1 })" @click="goTo(i)" />
      </span>
    </div>

    <div v-if="lesson.tips.length" class="tb__tips">
      <p class="tb__sub"><Lightbulb :size="16" /> {{ $t('Tips') }}</p>
      <ul><li v-for="(tip, i) in lesson.tips" :key="i" :dir="dir">{{ tip }}</li></ul>
    </div>
    <div v-if="lesson.docs.length" class="tb__docs">
      <p class="tb__sub"><BookOpen :size="16" /> {{ $t('Official documentation') }}</p>
      <a v-for="d in lesson.docs" :key="d.url" :href="d.url" target="_blank" rel="noopener noreferrer" class="tb__doc">
        <ExternalLink :size="14" /> {{ d.title }}
      </a>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, ExternalLink, GraduationCap, Lightbulb, Pause, Play } from 'lucide-vue-next';
import { TEACH_ICON_COMPONENTS } from './teachIcons';
import DemoScreen from './DemoScreen.vue';
import type { Lesson } from '@/utils/teachLesson';

const props = defineProps<{ lesson: Lesson; speak: (text: string) => Promise<void>; dir?: string; autoplay?: boolean }>();
const emit = defineEmits<{ (e: 'done'): void; (e: 'stop'): void }>();

const index = ref(0);
const playing = ref(false);
const demoEl = ref<InstanceType<typeof DemoScreen> | null>(null);
let run = 0;
/** Where the lesson is: scenes done plus the share of this scene already narrated. */
const sceneShare = ref(0);
const progress = computed(() => Math.min(100, ((index.value + sceneShare.value) / Math.max(1, props.lesson.scenes.length)) * 100));
let shareTimer: ReturnType<typeof setInterval> | null = null;

const scene = computed(() => props.lesson.scenes[Math.min(index.value, props.lesson.scenes.length - 1)]);
const halves = computed(() => {
    const items = scene.value.items;
    const cut = Math.ceil(items.length / 2);
    return [items.slice(0, cut), items.slice(cut)];
});
const glyph = (id: string) => TEACH_ICON_COMPONENTS[id] || TEACH_ICON_COMPONENTS.info;
const hue = (id: string) => [...id].reduce((h, c) => (h * 33 + c.charCodeAt(0)) % 360, 11);

/** Narrate from the current scene to the end; any manual navigation cancels the run. */
async function play() {
    const mine = ++run;
    playing.value = true;
    while (mine === run && index.value < props.lesson.scenes.length) {
        const s = props.lesson.scenes[index.value];
        const text = [s.title, s.say].filter(Boolean).join('. ');
        const started = Date.now();
        // the reader's eye time for this scene; the bar fills over it
        const minMs = s.layout === 'demo' ? 1500 : 2500 + (s.items.length * 400) + (s.code ? 2500 : 0);
        sceneShare.value = 0;
        if (shareTimer) clearInterval(shareTimer);
        const est = Math.max(minMs, text.length * 70);
        shareTimer = setInterval(() => { sceneShare.value = Math.min(0.95, (Date.now() - started) / est); }, 120);
        // SPEECH AND THE DEMO TOGETHER: she talks while her cursor works, and the
        // slide only moves on when both have finished - no "Next" to press.
        await nextTick();
        const demoRun = s.layout === 'demo' && demoEl.value ? demoEl.value.play() : Promise.resolve();
        await Promise.all([text ? props.speak(text) : Promise.resolve(), demoRun]);
        const left = minMs - (Date.now() - started);
        if (left > 0) await new Promise(r => setTimeout(r, left));
        if (shareTimer) { clearInterval(shareTimer); shareTimer = null; }
        sceneShare.value = 1;
        if (mine !== run) return;
        if (index.value >= props.lesson.scenes.length - 1) break;
        await new Promise(r => setTimeout(r, 350));
        if (mine !== run) return;
        index.value++;
        sceneShare.value = 0;
    }
    if (mine === run) { playing.value = false; emit('done'); }
}
function stop() { run++; playing.value = false; demoEl.value?.stop(); if (shareTimer) { clearInterval(shareTimer); shareTimer = null; } emit('stop'); }
function togglePlay() { if (playing.value) stop(); else { if (index.value >= props.lesson.scenes.length - 1) index.value = 0; void play(); } }
function goTo(i: number) { stop(); index.value = Math.max(0, Math.min(props.lesson.scenes.length - 1, i)); }

watch(() => props.lesson, () => { stop(); index.value = 0; if (props.autoplay) void play(); }, { immediate: true });
// THE BUG THAT KEPT EVERY LESSON ON SLIDE 1: autoplay is switched on AFTER her
// introduction has been spoken, i.e. after this board mounted, and only the
// lesson was watched - so the slideshow never started on its own.
watch(() => props.autoplay, on => { if (on && !playing.value) { index.value = 0; void play(); } });
onBeforeUnmount(() => { run++; if (shareTimer) clearInterval(shareTimer); });
defineExpose({ stop, play });
</script>

<style scoped>
.tb { display: grid; gap: 0.7rem; padding: 0.9rem; border-radius: 1rem; color: var(--sfs-text, #f1f5f9);
  background: linear-gradient(160deg, rgb(var(--sfs-accent-rgb, 102 126 234) / 0.16), rgb(var(--sfs-tint-rgb, 255 255 255) / 0.05));
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14); }
.tb__head { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
.tb__badge { display: inline-flex; gap: 0.3rem; align-items: center; padding: 0.15rem 0.6rem; border-radius: 2rem; font-size: 0.78rem; font-weight: 700;
  background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); }
.tb__title { margin: 0; font-size: 1.05rem; }
.tb__stage { position: relative; display: grid; gap: 0.7rem; justify-items: center; min-block-size: 15rem; padding: 1rem 0.6rem; border-radius: 0.9rem;
  background: radial-gradient(ellipse at 50% 0%, rgb(var(--sfs-accent-rgb, 102 126 234) / 0.2), transparent 70%), rgb(var(--sfs-sink-rgb, 0 0 0) / 0.2); overflow: hidden; }
.tb__scene-title { margin: 0; font-weight: 800; font-size: 1rem; text-align: center; animation: tb-in 0.4s ease-out both; }
.tb__say { margin: 0; text-align: center; line-height: 1.55; max-inline-size: 34rem; color: var(--sfs-text, #f1f5f9); unicode-bidi: plaintext;
  animation: tb-in 0.5s ease-out 0.25s both; }

.tb__item { display: grid; justify-items: center; gap: 0.35rem; animation: tb-pop 0.5s cubic-bezier(.2,1.4,.4,1) both; animation-delay: calc(var(--d, 0) * 180ms + 120ms); }
.tb__ic { --h: 220; display: grid; place-items: center; inline-size: 3.4rem; block-size: 3.4rem; border-radius: 1rem; color: #fff;
  background: linear-gradient(145deg, hsl(var(--h) 72% 56%), hsl(calc(var(--h) + 45) 70% 40%)); box-shadow: 0 0.45rem 1.1rem rgb(0 0 0 / 0.28); }
.tb__ic--big { inline-size: 4.6rem; block-size: 4.6rem; border-radius: 50%; }
.tb__lbl { max-inline-size: 7.5rem; text-align: center; font-size: 0.82rem; font-weight: 600; line-height: 1.25; unicode-bidi: plaintext; overflow-wrap: anywhere; }

.tb__flow { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.4rem 0.3rem; }
.tb__arrow { color: var(--sfs-accent-text, #a5b4fc); animation: tb-arrow 0.5s ease-out both; animation-delay: calc(var(--d, 0) * 180ms + 120ms); }

.tb__compare { display: grid; grid-template-columns: 1fr auto 1fr; gap: 0.7rem; align-items: center; inline-size: 100%; }
.tb__col { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.7rem; }
.tb__vs { font-weight: 900; font-size: 0.95rem; color: var(--sfs-accent-text, #a5b4fc); animation: tb-pop 0.5s ease-out 0.3s both; }

.tb__hub, .tb__cycle { position: relative; inline-size: min(100%, 19rem); aspect-ratio: 1; }
.tb__hub-center { position: absolute; inset-inline-start: 50%; inset-block-start: 50%; transform: translate(-50%, -50%); z-index: 1; }
.tb__spoke { position: absolute; inset-inline-start: 50%; inset-block-start: 50%;
  transform: translate(-50%, -50%) rotate(var(--a)) translateY(-7.3rem) rotate(calc(-1 * var(--a))); }
.tb__ring { position: absolute; inset: 1.6rem; border-radius: 50%; border: 2px dashed rgb(var(--sfs-accent-rgb, 102 126 234) / 0.55); }

.tb__rows { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; inline-size: min(100%, 26rem); }
.tb__row { grid-template-columns: auto auto 1fr; justify-items: start; align-items: center; gap: 0.7rem; padding: 0.4rem 0.6rem; border-radius: 0.8rem;
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08); animation-name: tb-slide; }
.tb__rows--stack .tb__row { grid-template-columns: auto 1fr; justify-content: center; }
.tb__rows--stack .tb__row:nth-child(odd) { background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.16); }
.tb__row .tb__ic { inline-size: 2.4rem; block-size: 2.4rem; border-radius: 0.7rem; }
.tb__row .tb__lbl { max-inline-size: none; text-align: start; font-size: 0.92rem; }
.tb__num { display: grid; place-items: center; inline-size: 1.6rem; block-size: 1.6rem; border-radius: 50%; font-weight: 800; font-size: 0.85rem;
  background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); }

.tb__code { margin: 0; inline-size: 100%; max-block-size: 14rem; overflow: auto; padding: 0.8rem; border-radius: 0.7rem; text-align: start;
  background: #0b1020; color: #e2e8f0; font-size: 0.82rem; line-height: 1.5; animation: tb-in 0.4s ease-out both; }

.tb__progress { block-size: 0.3rem; border-radius: 1rem; overflow: hidden; background: rgb(var(--sfs-line-rgb, 255 255 255) / 0.15); }
.tb__progress span { display: block; block-size: 100%; background: var(--sfs-accent, #667eea); transition: inline-size 0.2s linear; }
.tb__hero { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 0.6rem; }
.tb__ic--hero { inline-size: 7rem; block-size: 7rem; border-radius: 2rem; animation: tb-float 4s ease-in-out infinite; }
.tb__chip { display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.3rem 0.7rem; border-radius: 2rem; font-weight: 600; font-size: 0.85rem;
  background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.2); }
.tb__float { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.8rem 1rem; padding: 0.5rem; }
.tb__card { padding: 0.7rem 0.8rem; border-radius: 1rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.1); border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.16);
  box-shadow: 0 0.6rem 1.4rem rgb(0 0 0 / 0.25); }
.tb__card .tb__ic { animation: tb-float 3.6s ease-in-out infinite; animation-delay: calc(var(--d, 0) * -0.7s); }
@keyframes tb-float { 0%, 100% { translate: 0 0; } 50% { translate: 0 -0.45rem; } }
.tb__controls { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
.tb__btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.35rem; min-block-size: 2.4rem; min-inline-size: 2.4rem; padding: 0 0.7rem;
  border-radius: 0.7rem; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.2); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08);
  color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
.tb__btn:disabled { opacity: 0.4; cursor: default; }
.tb__btn--play { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); border-color: transparent; }
.tb__dots { display: inline-flex; gap: 0.3rem; margin-inline-start: auto; }
.tb__dot { inline-size: 0.6rem; block-size: 0.6rem; padding: 0; border-radius: 50%; border: 0; cursor: pointer; background: rgb(var(--sfs-line-rgb, 255 255 255) / 0.3); }
.tb__dot.is-seen { background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.55); }
.tb__dot.is-on { background: var(--sfs-accent, #667eea); transform: scale(1.35); }
.tb__sub { display: flex; gap: 0.35rem; align-items: center; margin: 0 0 0.3rem; font-weight: 700; font-size: 0.9rem; }
.tb__tips ul { margin: 0; padding-inline-start: 1.2rem; display: grid; gap: 0.25rem; line-height: 1.5; }
.tb__docs { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
.tb__docs .tb__sub { flex-basis: 100%; }
.tb__doc { display: inline-flex; gap: 0.3rem; align-items: center; padding: 0.3rem 0.7rem; border-radius: 2rem; font-size: 0.85rem; text-decoration: none;
  color: var(--sfs-accent-text, #a5b4fc); background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.14); }

@keyframes tb-pop { from { opacity: 0; scale: 0.4; } to { opacity: 1; scale: 1; } }
@keyframes tb-slide { from { opacity: 0; translate: -1rem 0; } to { opacity: 1; translate: 0 0; } }
@keyframes tb-in { from { opacity: 0; translate: 0 0.5rem; } to { opacity: 1; translate: 0 0; } }
@keyframes tb-arrow { from { opacity: 0; translate: -0.6rem 0; } to { opacity: 1; translate: 0 0; } }
@media (prefers-reduced-motion: reduce) {
  .tb__item, .tb__arrow, .tb__say, .tb__scene-title, .tb__code, .tb__vs, .tb__ic--hero, .tb__card .tb__ic { animation: none; }
}
@media (max-width: 480px) { .tb__spoke { transform: translate(-50%, -50%) rotate(var(--a)) translateY(-6rem) rotate(calc(-1 * var(--a))); } .tb__ic { inline-size: 2.9rem; block-size: 2.9rem; } }
</style>
