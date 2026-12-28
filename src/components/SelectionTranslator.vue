<template>
  <Teleport :to="teleportTo">
    <div
      v-if="open"
      ref="box"
      class="sfs-sel"
      :style="{ left: pos.x + 'px', top: pos.y + 'px' }"
      role="dialog"
      :aria-label="$t('Translation')"
      @mousedown.stop
      @mouseup.stop
      @touchend.stop
    >
      <div class="sfs-sel__bar">
        <label class="sfs-sel__lang">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h9M8.5 3v2M6 5c1 3.5 3.5 6 7 7.5M11 5c-1 4-4 7-7.5 8.5M13 21l4.5-10L22 21M14.5 17.5h5" /></svg>
          <span>{{ $t('Translate') }} →</span>
          <select class="sfs-sel__select" :value="target" :aria-label="$t('Translate')" @change="pick">
            <option v-for="l in LOCALES" :key="l.id" :value="l.id">{{ l.nativeName }}</option>
          </select>
        </label>
        <button
          type="button"
          class="sfs-sel__btn"
          :class="{ 'is-on': speaking === 'source' }"
          :title="$t('Listen')"
          :aria-label="$t('Listen')"
          @click="speak(text, sourceLang, 'source')"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /></svg>
        </button>
        <button type="button" class="sfs-sel__btn sfs-sel__x" :aria-label="$t('Close')" @click="close">×</button>
      </div>

      <div class="sfs-sel__panel" aria-live="polite">
        <p v-if="loading && !result" class="sfs-sel__msg">{{ $t('Translating…') }}{{ percent ? ` ${percent}%` : '' }}</p>
        <p v-else-if="error" class="sfs-sel__msg sfs-sel__msg--err" role="alert">
          {{ error }}
          <button type="button" class="sfs-sel__btn" @click="translate">↻ {{ $t('Translate') }}</button>
        </p>
        <template v-else-if="result">
          <div class="sfs-sel__result" :lang="result.target" :dir="targetDir">
            <div class="sfs-sel__translation">{{ result.translation }}</div>
            <div v-if="result.part_of_speech || result.meaning" class="sfs-sel__meaning">
              <em v-if="result.part_of_speech">{{ result.part_of_speech }}</em>
              <span v-if="result.meaning"> {{ result.meaning }}</span>
            </div>
            <div v-if="result.alternatives && result.alternatives.length" class="sfs-sel__alts">
              <span class="sfs-sel__label">{{ $t('Other meanings') }}:</span>
              {{ result.alternatives.join(' · ') }}
            </div>
            <div v-if="result.note" class="sfs-sel__note">{{ result.note }}</div>
          </div>
          <div class="sfs-sel__actions">
            <button type="button" class="sfs-sel__btn" :class="{ 'is-on': speaking === 'target' }"
                    @click="speak(result.translation, result.target, 'target')">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zM16 8.5a5 5 0 0 1 0 7" /></svg>
              <span>{{ $t('Listen') }}</span>
            </button>
            <button type="button" class="sfs-sel__btn" @click="copy">
              <span>{{ copied ? $t('Copied') : $t('Copy') }}</span>
            </button>
            <span v-if="sourceName" class="sfs-sel__from">{{ $t('Translated from {v0}', { v0: sourceName }) }}</span>
          </div>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
/**
 * Highlight any text on the platform -> it is translated at once, into the language in the box:
 * the one picked there last, else the learner's native language (their profile), else the
 * interface's. And hear it pronounced.
 *
 * TWO TRANSLATORS. The offline one (utils/translate: Mozilla's models on this device) answers in
 * milliseconds. The AI (app 27) knows the subject, so on the website it is asked as well for a
 * single term (it adds the meaning), for text with commands in it, and for everything until the
 * offline language has been downloaded. In the desktop app the AI is this computer's own model,
 * 10-20 s a word, so it is only the last resort.
 *
 * Mounted once in DefaultLayout, so it covers every page of the website and of the E-Learning
 * desktop app (which runs this same build). Nothing reaches `v-html`: a translation is model
 * output and is rendered as text. Signed-out readers get no box at all.
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { useAuthStore } from '@/store/auth';
import { localeId, t } from '@/i18n/runtime';
import { getLocale, isLocaleId, LOCALES } from '@/i18n/locales';
import { useTeleportTarget } from '@/composables/useFullscreen';
import {
  selectionTranslateService, MAX_SELECTION_CHARS,
  type SelectionTranslation,
} from '@/services/selectionTranslate.service';
import { guessLanguage, hasCode, isTerm, isTranslatable, kindForPath, surroundingText, targetLanguage } from '@/utils/selectionContext';
import { term } from '@/utils/translate/terms';
import { IS_DESKTOP } from '@/utils/desktop';
import { countryFromTimeZone, languageForCountry } from '@/utils/nativeLanguage';
import { newsService } from '@/services/news.service';

const auth = useAuthStore();
const route = useRoute();
const teleportTo = useTeleportTarget();

const open = ref(false);
const loading = ref(false);
const error = ref('');
const copied = ref(false);
const percent = ref(0);
const speaking = ref<'' | 'source' | 'target'>('');
const text = ref('');
const result = ref<SelectionTranslation | null>(null);
const box = ref<HTMLElement | null>(null);
const pos = reactive({ x: 0, y: 0 });
let context = { kind: 'page' as ReturnType<typeof kindForPath>, title: '', surrounding: '' };
let anchorRect: DOMRect | null = null;
let anchorRange: Range | null = null;
let audio: HTMLAudioElement | null = null;
let seq = 0;
let keepTimer: ReturnType<typeof setTimeout> | undefined;

const zoneLanguage = languageForCountry(countryFromTimeZone());
const PICKED = 'sfs-translate-to';
const picked = ref('');
try { picked.value = localStorage.getItem(PICKED) || ''; } catch { /* private mode */ }
if (!isLocaleId(picked.value)) picked.value = '';
const target = computed<string>(() => targetLanguage({
  picked: picked.value, profile: String(auth.user?.native_language || ''),
  page: localeId.value, zone: zoneLanguage, text: guessLanguage(text.value, 'en'),
}));
const targetDir = computed(() => (result.value ? getLocale(result.value.target).direction : 'ltr'));
const sourceLang = computed(() => result.value?.source_language || guessLanguage(text.value, 'en'));
const sourceName = computed(() => {
  const s = result.value?.source_language;
  const loc = s ? LOCALES.find((l) => l.id === s) : null;
  return loc ? loc.nativeName : (s || '').toUpperCase();
});

const SKIP = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], .cm-editor, .monaco-editor, .xterm, canvas, .sfs-sel';

function closestElement(node: Node | null): Element | null {
  if (!node) return null;
  return node.nodeType === 1 ? (node as Element) : node.parentElement;
}

function readSelection() {
  if (!auth.isAuthenticated) return;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
  const value = sel.toString().trim();
  if (!isTranslatable(value, MAX_SELECTION_CHARS)) return;
  const el = closestElement(sel.anchorNode);
  if (!el || el.closest(SKIP)) return;
  const range = sel.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  if (!rect || (rect.width === 0 && rect.height === 0)) return;

  const block = el.closest('p, li, td, th, pre, blockquote, h1, h2, h3, h4, h5, h6, dd, figcaption, section, article') || el;
  const heading = document.querySelector('main h1, h1');
  context = {
    kind: kindForPath(route.path),
    title: (heading?.textContent || document.title || '').trim().slice(0, 160),
    surrounding: surroundingText(block.textContent || '', value),
  };
  if (value !== text.value) {
    result.value = null;
    error.value = '';
  }
  text.value = value;
  anchorRect = rect;
  anchorRange = range.cloneRange();
  open.value = true;
  place();
  if (!result.value) translate();
}

function place() {
  if (!anchorRect) return;
  const w = Math.min(380, window.innerWidth - 16);
  const x = Math.min(Math.max(8, anchorRect.left + anchorRect.width / 2 - w / 2), window.innerWidth - w - 8);
  pos.x = Math.round(x);
  pos.y = Math.round(Math.min(anchorRect.bottom + 8, window.innerHeight - 60));
  requestAnimationFrame(() => {
    const el = box.value;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.bottom > window.innerHeight - 8) pos.y = Math.max(8, anchorRect!.top - r.height - 8);
    if (r.right > window.innerWidth - 8) pos.x = Math.max(8, window.innerWidth - r.width - 8);
  });
}

function onPointerUp(e: Event) {
  if (!box.value?.contains(e.target as Node)) setTimeout(readSelection, 10);
}
// A phone selects by a long press and moves two handles, often without a touchend: there the
// selection itself is watched, and read once it has been still for a moment.
const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
let still: ReturnType<typeof setTimeout> | undefined;
function onSelectionChange() {
  clearTimeout(still);
  still = setTimeout(() => {
    if (!open.value || window.getSelection()?.toString().trim() !== text.value) readSelection();
  }, 450);
}
function onKeyUp(e: KeyboardEvent) {
  if (e.key === 'Escape') { close(); return; }
  if (e.shiftKey || e.key === 'Shift') setTimeout(readSelection, 10);
}
function onPointerDown(e: Event) {
  if (open.value && box.value && !box.value.contains(e.target as Node)) close();
}
function onScroll() {
  // Every scroll on the page arrives here, a console scrolling by itself included. The box goes
  // with its text, and closes once that text is off the screen.
  const now = open.value ? anchorRange?.getBoundingClientRect() : null;
  if (!now || !anchorRect || (!now.width && !now.height)) return;
  if (now.bottom < 0 || now.top > window.innerHeight) { close(); return; }
  if (now.top !== anchorRect.top || now.left !== anchorRect.left) { anchorRect = now; place(); }
}

const engine = () => import('@/utils/translate/engine');
const AI_WAIT_MS = 15000;

function askAi(value: string, to: string): Promise<SelectionTranslation> {
  return Promise.race([
    selectionTranslateService.translate(value, to, context),
    new Promise<never>((_, no) => { if (!IS_DESKTOP) setTimeout(() => no(new Error('slow')), AI_WAIT_MS); }),
  ]);
}

async function translate() {
  const mine = ++seq;
  const value = text.value;
  const to = target.value;
  const from = guessLanguage(value, 'en');
  const word = isTerm(value);
  const here = () => mine === seq && open.value;
  result.value = null;
  error.value = '';
  percent.value = 0;
  loading.value = true;
  // The offline answer never replaces the AI's.
  let best = 0;
  const show = (rank: number, out: SelectionTranslation) => {
    if (!here() || rank <= best) return;
    best = rank;
    result.value = out;
    loading.value = false;
    place();
  };
  const plain = (translation: string): SelectionTranslation => ({
    translation, mode: word ? 'word' : 'passage', source_language: from, target: to, via: 'device',
  });
  const known = from === 'en' && word ? term(value, to) : '';
  if (known) show(2, plain(known));

  const device = (async () => {
    const e = await engine();
    if (!e.route(from, to).length) throw new Error('not on this device');
    const tick = setInterval(() => { if (here()) percent.value = Math.min(99, e.progress(from, to)); }, 300);
    try { show(1, plain(await e.translateHere(value, from, to))); } finally { clearInterval(tick); }
  })();
  device.catch(() => { /* handled below */ });
  const ready = await engine().then((e) => e.isReady(from, to), () => false);
  // A drag that goes on selects again at once: only the last selection reaches the AI.
  await new Promise((r) => setTimeout(r, 200));
  if (!here()) { device.catch(() => { /* closed */ }); return; }
  const ai = async () => show(3, await askAi(value, to));
  const jobs = IS_DESKTOP
    ? [device.catch(() => (known ? undefined : ai()))]
    : [device, ...(!ready || word || hasCode(value) ? [ai()] : [])];
  await Promise.allSettled(jobs);
  if (!here()) return;
  loading.value = false;
  if (!result.value) error.value = t('Translation is unavailable right now. Please try again.');
  place();
}

function pick(e: Event) {
  picked.value = (e.target as HTMLSelectElement).value;
  try { localStorage.setItem(PICKED, picked.value); } catch { /* private mode */ }
  translate();
}

function stopSpeech() {
  // ONLY this popup's own voice. `cancel()` silences the whole browser, and this runs on every
  // scroll and resize: it was stopping an animated lesson each time it went full screen.
  if (speaking.value) { try { window.speechSynthesis?.cancel(); } catch { /* none */ } }
  if (audio) { audio.pause(); audio = null; }
  speaking.value = '';
}

function deviceVoice(lang: string): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis?.getVoices?.() || [];
  return voices.find((v) => v.lang?.toLowerCase().startsWith(lang)) || null;
}

async function speak(value: string, lang: string, which: 'source' | 'target') {
  if (speaking.value === which) { stopSpeech(); return; }
  stopSpeech();
  const tag = getLocale(lang).tag || lang;
  speaking.value = which;
  const done = () => { if (speaking.value === which) speaking.value = ''; };
  const voice = 'speechSynthesis' in window ? deviceVoice(lang) : null;
  if (!voice) {
    // No device voice for this language (common for Arabic on Windows): the
    // platform's server voice, then the platform engine with only `lang` set.
    try {
      const clip = await newsService.speech(value.slice(0, 1100), lang as any, 'female', 1, '', true);
      if (speaking.value !== which) return;
      audio = new Audio(clip.url);
      audio.onended = done;
      audio.onerror = done;
      await audio.play();
      return;
    } catch { /* fall through */ }
  }
  if (!('speechSynthesis' in window)) { done(); return; }
  const u = new SpeechSynthesisUtterance(value);
  u.lang = voice?.lang || tag;
  if (voice) u.voice = voice;
  u.rate = 0.95;
  u.onend = done;
  u.onerror = done;
  window.speechSynthesis.cancel();      // the reader asked for this word now: a lesson being read pauses
  window.speechSynthesis.speak(u);
}

async function copy() {
  if (!result.value) return;
  try {
    await navigator.clipboard.writeText(result.value.translation);
    copied.value = true;
    setTimeout(() => { copied.value = false; }, 1500);
  } catch { /* clipboard refused */ }
}

function close() {
  open.value = false;
  seq++;
  loading.value = false;
  stopSpeech();
}

onMounted(() => {
  document.addEventListener('mouseup', onPointerUp, true);
  document.addEventListener('touchend', onPointerUp, true);
  if (TOUCH) document.addEventListener('selectionchange', onSelectionChange);
  document.addEventListener('keyup', onKeyUp);
  document.addEventListener('mousedown', onPointerDown, true);
  window.addEventListener('scroll', onScroll, true);
  window.addEventListener('resize', close);
  // The desktop app works without internet later: the reader's language is fetched while there is some.
  if (IS_DESKTOP) keepTimer = setTimeout(() => engine().then((e) => e.keep('en', target.value)).catch(() => { /* next start */ }), 45000);
});
onBeforeUnmount(() => {
  document.removeEventListener('mouseup', onPointerUp, true);
  document.removeEventListener('touchend', onPointerUp, true);
  document.removeEventListener('selectionchange', onSelectionChange);
  clearTimeout(still);
  document.removeEventListener('keyup', onKeyUp);
  document.removeEventListener('mousedown', onPointerDown, true);
  window.removeEventListener('scroll', onScroll, true);
  window.removeEventListener('resize', close);
  clearTimeout(keepTimer);
  stopSpeech();
});
</script>

<style scoped>
.sfs-sel {
  position: fixed;
  z-index: 2147483600;
  width: min(380px, calc(100vw - 16px));
  background: var(--sfs-paper, #ffffff);
  color: var(--sfs-on-paper, #1f2937);
  border: 1px solid rgb(var(--sfs-line-rgb, 0 0 0) / 0.18);
  border-radius: 12px;
  box-shadow: 0 10px 30px rgb(0 0 0 / 0.28);
  font-size: 0.9rem;
  line-height: 1.45;
  direction: ltr;
}
.sfs-sel__bar { display: flex; align-items: center; gap: 4px; padding: 4px; }
.sfs-sel__btn {
  display: inline-flex; align-items: center; gap: 6px;
  min-height: 34px; padding: 4px 10px;
  border: 0; border-radius: 8px; cursor: pointer;
  background: transparent; color: inherit; font: inherit;
}
.sfs-sel__btn:hover, .sfs-sel__btn.is-on { background: rgb(0 0 0 / 0.07); }
.sfs-sel__btn:focus-visible { outline: 2px solid var(--sfs-accent, #4f46e5); outline-offset: 1px; }
.sfs-sel__btn svg {
  width: 18px; height: 18px; fill: none; stroke: currentColor;
  stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round;
}
.sfs-sel__lang { display: inline-flex; align-items: center; gap: 6px; min-width: 0; padding-inline-start: 8px; font-weight: 600; }
.sfs-sel__lang svg { flex: none; width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.sfs-sel__select {
  min-width: 0; max-width: 9.5rem; min-height: 34px; padding: 4px 8px; cursor: pointer; font: inherit;
  border: 1px solid rgb(0 0 0 / 0.18); border-radius: 8px;
  background: var(--sfs-accent, #4f46e5); color: var(--sfs-on-accent, #ffffff);
}
.sfs-sel__select option { background: #ffffff; color: #1f2937; }
.sfs-sel__x { margin-inline-start: auto; font-size: 1.2rem; padding: 4px 8px; }
.sfs-sel__panel {
  border-top: 1px solid rgb(var(--sfs-line-rgb, 0 0 0) / 0.12);
  padding: 10px 12px 8px; max-height: min(50vh, 420px); overflow-y: auto;
}
.sfs-sel__result { unicode-bidi: plaintext; }
.sfs-sel__translation { font-size: 1.05rem; font-weight: 600; white-space: pre-wrap; overflow-wrap: anywhere; }
.sfs-sel__meaning, .sfs-sel__alts, .sfs-sel__note { margin-top: 6px; overflow-wrap: anywhere; }
.sfs-sel__note { opacity: 0.85; font-size: 0.85rem; }
.sfs-sel__label { font-weight: 600; }
.sfs-sel__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-top: 8px; }
.sfs-sel__from { margin-inline-start: auto; font-size: 0.78rem; opacity: 0.75; }
.sfs-sel__msg { margin: 0; }
.sfs-sel__msg--err { color: var(--sfs-danger-on-paper, #b91c1c); }
@media (pointer: coarse) { .sfs-sel__btn { min-height: max(2.75rem, 44px); } }
</style>
