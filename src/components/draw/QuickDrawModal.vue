<template>
  <Teleport :to="teleportTo">
    <div class="qd-layer" role="dialog" aria-modal="true" :aria-label="$t('Quick drawing')"
         @keydown.esc.stop="cancel">
      <div class="qd">
        <header class="qd__head">
          <input v-if="editable" v-model="title" class="qd__title" maxlength="200"
                 :placeholder="$t('Untitled drawing')" :aria-label="$t('Title')">
          <strong v-else class="qd__title qd__title--static">{{ quickDraw.title || title }}</strong>
          <span class="qd__state">{{ editable ? stateLabel : mode === 'chart' ? $t('Graph') : $t('Explanation board - view only') }}</span>
          <button class="qd__x" :aria-label="$t('Close')" @click="cancel">×</button>
        </header>

        <DrawToolbar
          v-if="editable"
          v-model="toolState"
          :zoom="zoom"
          :can-undo="undoStack.length > 0"
          :can-redo="redoStack.length > 0"
          @undo="undo"
          @redo="redo"
          @clear="clearAll"
          @fit="canvas?.fit()"
          @zoom-in="canvas?.zoomIn()"
          @zoom-out="canvas?.zoomOut()"
        />

        <div class="qd__stage">
          <DrawCanvas
            ref="canvas"
            :elements="elements"
            :tool-state="toolState"
            :width="SKETCH_W"
            :height="SKETCH_H"
            background="grid"
            canvas-color="#ffffff"
            :author-id="userId"
            :author-username="username"
            :readonly="!editable"
            :cursors="penCursor"
            @commit="commit"
            @erase="erase"
            @update="applyLocal"
          />
        </div>

        <!-- The assistant's narration, step by step. -->
        <div v-if="sketchR || quickDraw.pending" class="qd__caption" aria-live="polite">
          <span v-if="sketchR" class="qd__step">{{ $t('Step {v0} of {v1}', { v0: Math.max(1, shown), v1: sketchR.steps.length }) }}</span>
          <span v-else class="qd__step qd__pulse">{{ $t('Preparing the drawing…') }}</span>
          <p>{{ caption }}</p>
          <div class="qd__capbtns">
            <button class="qd__btn ghost" :disabled="playing || shown <= 1" @click="prevStep">{{ $t('Previous') }}</button>
            <button class="qd__btn ghost" :disabled="playing" @click="replay">{{ $t('Replay') }}</button>
            <button class="qd__btn ghost" :disabled="playing || !sketchR || shown >= sketchR.steps.length" @click="nextStep">{{ $t('Next') }}</button>
          </div>
        </div>

        <p v-if="message" class="qd__msg" :class="{ bad: failed }">{{ message }}</p>

        <footer class="qd__foot">
          <button class="qd__btn ghost" @click="cancel">{{ saved || !editable ? $t('Close') : $t('Cancel') }}</button>
          <span class="qd__spacer" />
          <template v-if="editable && signedIn">
            <button v-if="savedPaper" class="qd__btn ghost" @click="openPaper">{{ $t('Open in Drawing papers') }}</button>
            <button v-if="savedPaper" class="qd__btn ghost" @click="showShare = true">{{ $t('Share') }}</button>
            <button class="qd__btn primary" :disabled="saving || !elements.length" @click="save">
              {{ saving ? $t('Saving…') : savedPaper ? $t('Save changes') : $t('Save to my papers') }}
            </button>
          </template>
          <span v-else-if="editable" class="qd__hint">{{ $t('Sign in to save or share this drawing.') }}</span>
        </footer>
      </div>

      <DrawShareDialog
        v-if="showShare && savedPaper"
        :paper="savedPaper"
        :user-id="userId"
        :username="username"
        @close="showShare = false"
        @changed="p => savedPaper && (savedPaper = { ...savedPaper, ...p })"
      />
    </div>
  </Teleport>
</template>

<script setup lang="ts">
/**
 * A drawing sheet in a modal, from anywhere on the platform.
 *
 * Nothing is stored until the student presses Save: a quick sketch to explain one
 * idea should cost nothing and leave nothing behind when they press Cancel. Save
 * creates a real paper (app 34) with the same elements, so it appears in Drawing
 * papers and can be shared like any other; later saves update that paper.
 *
 * The assistant opens the same sheet with a SKETCH and plays it step by step,
 * speaking each step's caption; the student can draw on top of it and keep it.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '@/store/auth';
import { useTeleportTarget } from '@/composables/useFullscreen';
import { quickDraw, quickDrawSpeaker, closeQuickDraw } from '@/composables/useQuickDraw';
import { drawService, type DrawPaper } from '@/services/draw.service';
import DrawCanvas, { type ToolState } from './DrawCanvas.vue';
import DrawToolbar from './DrawToolbar.vue';
import DrawShareDialog from './DrawShareDialog.vue';
import { applyDelta, type SceneElement } from './drawEngine';
import { durationOf, partialElement, tipAt } from '@/utils/penAnimation';
import { SKETCH_H, SKETCH_W } from '@/utils/assistantSketch';
import { t } from '@/i18n/runtime';

const router = useRouter();
const authStore = useAuthStore();
const teleportTo = useTeleportTarget();

const userId = computed(() => authStore.user?.id || '');
const username = computed(() => authStore.user?.username || '');
const signedIn = computed(() => !!authStore.isAuthenticated && !!userId.value);

const canvas = ref<InstanceType<typeof DrawCanvas> | null>(null);
const elements = ref<SceneElement[]>([]);
const title = ref(quickDraw.title);
const sketchR = computed(() => quickDraw.sketch);
const mode = quickDraw.mode;
/** Only the student's own sheet is editable; the assistant's board and graphs are view only. */
const editable = mode === 'draw';
const shown = ref(0);
const caption = ref('');
const playing = ref(false);
const saving = ref(false);
const saved = ref(false);
const failed = ref(false);
const message = ref('');
const savedPaper = ref<DrawPaper | null>(null);
const showShare = ref(false);
/** Ids already on the server, so a later save erases what the student rubbed out. */
let stored = new Set<string>();
let dirty = false;
let alive = true;

const toolState = ref<ToolState>({
    tool: 'pen', stroke: '#111827', fill: 'transparent', width: 3, fontSize: 22, opacity: 1,
});
const zoom = computed(() => canvas.value?.scale ?? 1);

type Action = { kind: 'add' | 'erase'; elements: SceneElement[] };
const undoStack = ref<Action[]>([]);
const redoStack = ref<Action[]>([]);

const stateLabel = computed(() => saving.value ? t('Saving…')
    : saved.value && !dirty ? t('Saved') : savedPaper.value ? t('Unsaved changes') : t('Not saved'));

function commit(incoming: SceneElement[]) {
    elements.value = applyDelta(elements.value, incoming);
    remember({ kind: 'add', elements: incoming });
}
function erase(ids: string[]) {
    const removed = elements.value.filter(e => ids.includes(e.element_id));
    elements.value = elements.value.filter(e => !ids.includes(e.element_id));
    if (removed.length) remember({ kind: 'erase', elements: removed });
}
function applyLocal(incoming: SceneElement[]) { elements.value = applyDelta(elements.value, incoming); }
function remember(a: Action) {
    undoStack.value = [...undoStack.value.slice(-59), a];
    redoStack.value = [];
    dirty = true; saved.value = false;
}
function reverse(a: Action, forward: boolean) {
    const adding = (a.kind === 'add') === forward;
    if (adding) elements.value = applyDelta(elements.value, a.elements);
    else { const ids = a.elements.map(e => e.element_id); elements.value = elements.value.filter(e => !ids.includes(e.element_id)); }
    dirty = true; saved.value = false;
}
function undo() { const a = undoStack.value.pop(); if (a) { reverse(a, false); redoStack.value = [...redoStack.value, a]; } }
function redo() { const a = redoStack.value.pop(); if (a) { reverse(a, true); undoStack.value = [...undoStack.value, a]; } }
function clearAll() {
    if (!elements.value.length) return;
    remember({ kind: 'erase', elements: [...elements.value] });
    elements.value = [];
}

/* ------------------------------ the sketch ------------------------------ */
async function playFrom(start: number) {
    if (!sketchR.value) return;
    playing.value = true;
    for (let i = start; i < sketchR.value.steps.length && alive; i++) {
        await showStep(i);
        if (!quickDrawSpeaker) await new Promise(r => setTimeout(r, 2200));
    }
    playing.value = false;
}
/**
 * One step: the caption is spoken WHILE the elements appear one by one, like a pen
 * on the board, and the next step starts when both are done.
 */
async function showStep(i: number) {
    if (!sketchR.value) return;
    const step = sketchR.value.steps[i];
    shown.value = i + 1;
    caption.value = step.say;
    const speech = quickDrawSpeaker && step.say ? quickDrawSpeaker(step.say).catch(() => undefined) : Promise.resolve();
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    for (const element of step.elements) {
        if (!alive) return;
        if (reduce) { elements.value = applyDelta(elements.value, [element]); continue; }
        await penDraw(element);
    }
    penCursor.value = [];
    await speech;
}

/** The assistant's pen: drawn at the tip of the stroke being written. */
const penCursor = ref<Array<{ user_id: string; username: string; colour: string; cursor: { x: number; y: number }; pen: boolean }>>([]);

/**
 * Trace one element with the pen, live: every frame shows the part drawn so far and the
 * pen at its tip. The finished element replaces the partial one at the end.
 */
function penDraw(element: SceneElement): Promise<void> {
    const total = durationOf(element);
    const before = elements.value.filter(e => e.element_id !== element.element_id);
    const colour = String(element.data?.stroke || '#111827');
    const start = performance.now();
    return new Promise(resolve => {
        const frame = (now: number) => {
            if (!alive) { resolve(); return; }
            const t = Math.min(1, (now - start) / total);
            const part = partialElement(element, t);
            elements.value = part ? [...before, part] : before;
            penCursor.value = [{ user_id: 'assistant-pen', username: '', colour, cursor: tipAt(element, t), pen: true }];
            if (t < 1) requestAnimationFrame(frame); else resolve();
        };
        requestAnimationFrame(frame);
    });
}
function replay() {
    if (!sketchR.value) return;
    const ids = new Set(sketchR.value.steps.flatMap(s => s.elements.map(e => e.element_id)));
    elements.value = elements.value.filter(e => !ids.has(e.element_id));
    shown.value = 0;
    void playFrom(0);
}
function nextStep() { if (sketchR.value && shown.value < sketchR.value.steps.length) void showStep(shown.value); }
/** Back one step: redraw the sheet with only the steps before it. */
function prevStep() {
    if (!sketchR.value || shown.value <= 1) return;
    const keep = shown.value - 1;
    elements.value = sketchR.value.steps.slice(0, keep).flatMap(s => s.elements);
    shown.value = keep;
    caption.value = sketchR.value.steps[keep - 1].say;
}

/* -------------------------------- saving -------------------------------- */
async function save() {
    if (!signedIn.value || !elements.value.length) return;
    saving.value = true; failed.value = false; message.value = '';
    try {
        if (!savedPaper.value) {
            savedPaper.value = await drawService.createPaper(userId.value, username.value, {
                title: title.value.trim() || t('Quick drawing'),
                background: 'grid', width: SKETCH_W, height: SKETCH_H,
            });
            stored = new Set();
        } else if (title.value.trim() && title.value.trim() !== savedPaper.value.title) {
            savedPaper.value = { ...savedPaper.value, ...(await drawService.updatePaper(userId.value, savedPaper.value.paper_id, { title: title.value.trim() })) };
        }
        const pid = savedPaper.value.paper_id;
        const all = elements.value;
        for (let i = 0; i < all.length; i += 400) {
            await drawService.saveElements(userId.value, username.value, pid, all.slice(i, i + 400) as any);
        }
        const now = new Set(all.map(e => e.element_id));
        const gone = [...stored].filter(id => !now.has(id));
        if (gone.length) await drawService.eraseElements(userId.value, pid, gone);
        stored = now;
        const image = canvas.value?.thumbnail(480);
        if (image) void drawService.saveThumbnail(userId.value, pid, image);
        saved.value = true; dirty = false;
        message.value = t('Saved to your Drawing papers. You can share it from here or open it there.');
    } catch (err: any) {
        failed.value = true;
        message.value = err?.message || t('Could not save the drawing.');
    } finally {
        saving.value = false;
    }
}

function openPaper() {
    if (!savedPaper.value) return;
    const id = savedPaper.value.paper_id;
    closeQuickDraw();
    void router.push({ name: 'DrawBoard', params: { id } });
}

function cancel() {
    if (editable && dirty && elements.value.length && !saved.value
        && !window.confirm(t('Discard this drawing? It has not been saved.'))) return;
    closeQuickDraw();
}

// A board opened BEFORE its drawing arrived starts playing the moment it does.
watch(sketchR, (next, prev) => { if (next && !prev && !playing.value) void playFrom(0); });

onMounted(async () => {
    document.documentElement.classList.add('sfs-qd-lock');
    await nextTick();
    canvas.value?.fit();
    if (sketchR.value) void playFrom(0);
});
onBeforeUnmount(() => {
    alive = false;
    document.documentElement.classList.remove('sfs-qd-lock');
    try { window.speechSynthesis?.cancel(); } catch { /* none */ }
});
</script>

<style scoped>
.qd-layer {
  position: fixed; inset: 0; z-index: 10020;
  display: grid; place-items: center;
  padding: max(0.5rem, env(safe-area-inset-top)) 0.5rem 0.5rem;
  background: rgb(var(--sfs-overlay-rgb, 2 6 23) / 0.62);
}
.qd {
  width: min(1240px, 100%); height: min(860px, 100%);
  min-height: 0;
  /* A flex COLUMN, not a fixed grid: in board mode the toolbar is not rendered, and a fixed
     six-row grid then put the canvas in an auto row with zero height - the board was blank. */
  display: flex; flex-direction: column;
  background: var(--sfs-surface, #0f172a); color: var(--sfs-text, #f8fafc);
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.12);
  border-radius: var(--sfs-radius-lg, 16px);
  box-shadow: 0 24px 60px rgb(0 0 0 / 0.35);
  overflow: hidden;
}
.qd__head { display: flex; align-items: center; gap: 0.5rem; padding: 0.6rem 0.8rem; min-width: 0; }
.qd__title {
  flex: 1 1 auto; min-width: 0; font: inherit; font-weight: 700; font-size: 1.05rem;
  background: var(--sfs-field, transparent); color: var(--sfs-field-text, inherit);
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14); border-radius: 8px; padding: 0.35rem 0.6rem;
}
.qd__pulse { animation: qd-pulse 1.2s ease-in-out infinite; }
@keyframes qd-pulse { 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .qd__pulse { animation: none; } }
.qd__title--static { border-color: transparent; background: none; overflow-wrap: anywhere; }
.qd__state { font-size: 0.8rem; color: var(--sfs-text-muted, #94a3b8); white-space: nowrap; }
.qd__x { font-size: 1.5rem; line-height: 1; background: none; border: 0; color: inherit; cursor: pointer; padding: 0 0.4rem; min-height: 44px; min-width: 44px; }
.qd__head, .qd__caption, .qd__msg, .qd__foot { flex: 0 0 auto; }
.qd__stage { position: relative; flex: 1 1 auto; min-height: 220px; overflow: hidden; }
.qd__stage > * { position: absolute; inset: 0; }
.qd__caption {
  display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;
  padding: 0.55rem 0.8rem; border-top: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.1);
}
.qd__caption p { flex: 1 1 18rem; margin: 0; min-width: 0; overflow-wrap: anywhere; }
.qd__step { font-size: 0.78rem; font-weight: 700; color: var(--sfs-accent-text, #a5b4fc); white-space: nowrap; }
.qd__capbtns { display: flex; gap: 0.4rem; }
.qd__msg { margin: 0; padding: 0.4rem 0.8rem; font-size: 0.85rem; color: var(--sfs-success-text, #6ee7b7); }
.qd__msg.bad { color: var(--sfs-danger-text, #fca5a5); }
.qd__foot { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; padding: 0.6rem 0.8rem; border-top: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.1); }
.qd__spacer { flex: 1 1 auto; }
.qd__hint { font-size: 0.85rem; color: var(--sfs-text-muted, #94a3b8); }
.qd__btn {
  font: inherit; font-weight: 600; font-size: 0.9rem; cursor: pointer;
  padding: 0.5rem 0.95rem; border-radius: 10px; min-height: max(2.5rem, 40px);
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.16);
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06); color: var(--sfs-text, inherit);
}
.qd__btn.primary { background: var(--sfs-accent, #4f46e5); color: var(--sfs-on-accent, #fff); border-color: transparent; }
.qd__btn:disabled { opacity: 0.55; cursor: not-allowed; }
@media (max-width: 640px) {
  .qd-layer { padding: 0; }
  .qd { border-radius: 0; height: 100%; }
  .qd__btn { flex: 1 1 auto; }
}
</style>

<style>
html.sfs-qd-lock, html.sfs-qd-lock body { overflow: hidden; }
</style>
