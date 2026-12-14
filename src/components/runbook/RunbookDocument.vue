<template>
  <div class="rbd">
    <button type="button" class="rbd__open" @click="open" ref="opener">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
        <path d="M14 2v6h6M8 13h8M8 17h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      </svg>
      {{ $t('View the exam paper') }}
    </button>

    <!--
      The window teleports to <body>: the runbook page wraps its content in
      positioned boxes, and a dialog inside a stacking context paints under the
      sidebar however high its own z-index is.
    -->
    <Teleport to="body">
      <div v-if="shown" class="rbd-layer" @mousedown.self="pressedScrim = true"
           @mouseup.self="pressedScrim && close()">
        <div class="rbd-win" role="dialog" aria-modal="true" :aria-label="heading"
             ref="dialog" @keydown="onKey">
          <header class="rbd-win__head">
            <h2 class="rbd-win__title">{{ heading }}</h2>
            <div class="rbd-win__tabs" role="tablist">
              <button v-if="text" type="button" role="tab" class="rbd-tab"
                      :class="{ 'is-on': tab === 'text' }" :aria-selected="tab === 'text'"
                      @click="tab = 'text'">{{ $t('Questions') }}</button>
              <button v-if="url" type="button" role="tab" class="rbd-tab"
                      :class="{ 'is-on': tab === 'pdf' }" :aria-selected="tab === 'pdf'"
                      @click="tab = 'pdf'">{{ $t('Original PDF') }}</button>
            </div>
            <a v-if="url" class="rbd-win__ext" :href="url" target="_blank"
               rel="noopener noreferrer">{{ $t('Open in a new tab') }}</a>
            <button type="button" class="rbd-win__close" :aria-label="$t('Close')"
                    @click="close">✕</button>
          </header>

          <div class="rbd-win__body">
            <div v-if="tab === 'text' && text" class="rbd-win__text">
              <LabBrief :text="text" />
            </div>
            <iframe v-else-if="url" class="rbd-win__pdf" :src="url" :title="heading"></iframe>
          </div>

          <footer class="rbd-win__foot">
            <span>{{ $t('Close this window to follow the solution steps one by one.') }}</span>
            <button type="button" class="rbd-win__done" @click="close">{{ $t('Close') }}</button>
          </footer>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
/**
 * The exam paper a runbook solves, in a window over the runbook.
 *
 * Two views of one document: the ORIGINAL PDF (several of these papers are
 * phone photos of a printed sheet) and a clean TRANSCRIPTION of the questions,
 * which is what a student actually reads. The transcription goes through
 * `LabBrief`, the same safe block renderer the labs and lessons use - nothing
 * here reaches `v-html`.
 */
import { computed, nextTick, onBeforeUnmount, ref } from 'vue';
import LabBrief from '@/components/labs/LabBrief.vue';
import { t } from '@/i18n/runtime';

const props = defineProps<{ url?: string; title?: string; text?: string }>();

const shown = ref(false);
const tab = ref<'text' | 'pdf'>('text');
const pressedScrim = ref(false);
const dialog = ref<HTMLElement | null>(null);
const opener = ref<HTMLElement | null>(null);

const heading = computed(() => props.title || t('Exam paper'));

function open() {
  tab.value = props.text ? 'text' : 'pdf';
  shown.value = true;
  document.documentElement.classList.add('rbd-lock');
  nextTick(() => dialog.value?.querySelector<HTMLElement>('.rbd-win__close')?.focus());
}

function close() {
  pressedScrim.value = false;
  if (!shown.value) return;
  shown.value = false;
  document.documentElement.classList.remove('rbd-lock');
  nextTick(() => opener.value?.focus());
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') { event.preventDefault(); close(); return; }
  if (event.key !== 'Tab' || !dialog.value) return;
  const focusable = Array.from(dialog.value.querySelectorAll<HTMLElement>(
    'button, a[href], iframe, [tabindex]:not([tabindex="-1"])'));
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}

onBeforeUnmount(() => document.documentElement.classList.remove('rbd-lock'));
</script>

<style scoped>
.rbd { margin: 0 0 1.25rem; }
.rbd__open {
  display: inline-flex; align-items: center; gap: 0.5rem;
  min-height: max(2.75rem, 44px); padding: 0.6rem 1.1rem;
  border: 0; border-radius: 0.75rem; cursor: pointer; font: inherit; font-weight: 600;
  background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff);
}
.rbd__open:hover { filter: brightness(1.08); }
.rbd__open:focus-visible { outline: 3px solid var(--sfs-focus, #a5b4fc); outline-offset: 2px; }
</style>

<style>
/* Global on purpose: the layer is teleported to <body>, where scoped styles
   still apply, but the scroll lock is on <html>. Every name is `rbd-` prefixed. */
html.rbd-lock, html.rbd-lock body { overflow: hidden; }
.rbd-layer {
  position: fixed; inset: 0; z-index: 10020;
  display: flex; padding: max(0.75rem, env(safe-area-inset-top)) 0.75rem;
  background: rgb(var(--sfs-shade-rgb, 0 0 0) / 0.6);
}
.rbd-win {
  margin: auto; width: min(64rem, 100%); height: min(92dvh, 56rem);
  display: grid; grid-template-rows: auto minmax(0, 1fr) auto;
  border-radius: 1rem; overflow: hidden;
  background: var(--sfs-surface, #1b1f2e); color: var(--sfs-text, #f1f5f9);
  box-shadow: 0 1.5rem 4rem rgb(0 0 0 / 0.45);
}
.rbd-win__head {
  display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14);
}
.rbd-win__title { flex: 1 1 14rem; min-width: 0; margin: 0; font-size: 1.05rem; }
.rbd-win__tabs { display: flex; gap: 0.35rem; }
.rbd-tab {
  min-height: 2.25rem; padding: 0.35rem 0.85rem; cursor: pointer; font: inherit;
  border-radius: 0.6rem; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.2);
  background: transparent; color: inherit;
}
.rbd-tab.is-on { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); border-color: transparent; }
.rbd-win__ext { color: var(--sfs-accent-text, #a5b4fc); font-size: 0.9rem; }
.rbd-win__close {
  width: 2.5rem; height: 2.5rem; cursor: pointer; font-size: 1.1rem;
  border: 0; border-radius: 0.6rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08); color: inherit;
}
.rbd-win__body { min-height: 0; overflow: auto; }
.rbd-win__text { padding: 1rem 1.25rem 1.5rem; }
.rbd-win__text .sl-brief { max-width: none; }
.rbd-win__pdf { display: block; width: 100%; height: 100%; border: 0; background: #fff; }
.rbd-win__foot {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem;
  padding: 0.6rem 1rem; font-size: 0.9rem; color: var(--sfs-text-muted, #cbd5e1);
  border-top: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14);
}
.rbd-win__done {
  min-height: 2.5rem; padding: 0.45rem 1.1rem; cursor: pointer; font: inherit; font-weight: 600;
  border: 0; border-radius: 0.6rem; background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff);
}
@media (max-width: 640px) {
  .rbd-layer { padding: 0; }
  .rbd-win { height: 100dvh; border-radius: 0; }
}
</style>
