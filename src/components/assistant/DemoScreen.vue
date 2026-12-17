<template>
  <!--
    THE ASSISTANT'S OWN SCREEN. A real-looking tool (assistantDemos.json) that
    only she operates: a visible cursor moves to what she names, clicks, and
    types. The student watches; `pointer-events: none` on the body and `inert`
    make it impossible to touch, so a demo can never be confused with the
    student's own playground or change anybody's work.

    Every string drawn here is a model's or the catalogue's, rendered with
    `{{ }}` - never `v-html` (working rule 13).
  -->
  <div ref="root" class="ds" :style="{ '--ds-brand': tool.brand || 'var(--sfs-accent, #667eea)' }" dir="ltr">
    <div class="ds__bar">
      <span class="ds__dots" aria-hidden="true"><i /><i /><i /></span>
      <span class="ds__title">{{ tool.title }}</span>
      <span v-if="tool.url" class="ds__url">{{ tool.url }}</span>
      <span class="ds__badge">{{ $t('Demonstration') }}</span>
    </div>

    <div class="ds__body" inert>
      <!-- terminal -->
      <div v-if="tool.kind === 'terminal'" class="ds__term" data-t="input">
        <div v-for="(l, i) in termLines" :key="i" class="ds__tl" :class="{ 'ds__tl--out': l.out }">{{ l.text }}</div>
        <div class="ds__tl"><span class="ds__prompt">{{ tool.prompt }}</span>{{ typing }}<span class="ds__caret" /></div>
      </div>

      <!-- editor / query -->
      <div v-else-if="tool.kind === 'editor' || tool.kind === 'query'" class="ds__ide">
        <div class="ds__tabs"><span class="ds__tab">{{ tool.file || (tool.kind === 'query' ? 'query.sql' : 'main') }}</span>
          <span class="ds__run" :class="{ 'is-hot': hot === 'run' }" data-t="run">▶ {{ tool.kind === 'query' ? $t('Run query') : $t('Run') }}</span></div>
        <pre class="ds__code" data-t="editor"><code>{{ code }}<span v-if="focus === 'editor'" class="ds__caret" /></code></pre>
        <div v-if="tool.kind === 'editor'" class="ds__out" data-t="output"><span class="ds__out-h">{{ $t('Output') }}</span>{{ output }}</div>
        <div v-else class="ds__grid" data-t="grid">
          <table v-if="grid.columns.length"><thead><tr><th v-for="c in grid.columns" :key="c">{{ c }}</th></tr></thead>
            <tbody><tr v-for="(r, i) in grid.rows" :key="i" class="ds__row-in" :style="{ '--d': i }"><td v-for="(c, j) in r" :key="j">{{ c }}</td></tr></tbody></table>
          <span v-else class="ds__muted">{{ $t('Results appear here') }}</span>
        </div>
      </div>

      <!-- browser -->
      <div v-else-if="tool.kind === 'browser'" class="ds__browser">
        <div class="ds__addr" data-t="address">{{ address }}</div>
        <div class="ds__page" data-t="page">{{ output || ' ' }}</div>
      </div>

      <!-- cloud portal -->
      <div v-else class="ds__portal">
        <div class="ds__ptop"><span class="ds__brand">{{ tool.title }}</span>
          <span class="ds__search" :class="{ 'is-hot': hot === 'search' }" data-t="search">🔍 {{ fields.search || tool.targets.search }}</span></div>
        <nav class="ds__nav">
          <span v-for="(label, id) in tool.nav" :key="id" class="ds__navi" :class="{ 'is-on': page === id, 'is-hot': hot === 'nav:' + id }" :data-t="'nav:' + id">{{ label }}</span>
        </nav>
        <main class="ds__main">
          <h4 class="ds__h">{{ pageTitle }}</h4>
          <template v-if="!form">
            <div class="ds__toolbar"><span class="ds__btn ds__btn--primary" :class="{ 'is-hot': hot === 'create' }" data-t="create">{{ tool.targets.create }}</span>
              <span class="ds__btn">{{ $t('Refresh') }}</span></div>
            <table class="ds__res"><thead><tr><th>{{ $t('Name') }}</th><th>{{ $t('Status') }}</th><th>{{ tool.targets.region }}</th></tr></thead>
              <tbody><tr v-for="r in resources" :key="r.name" class="ds__row-in"><td>{{ r.name }}</td><td>{{ r.status }}</td><td>{{ r.region }}</td></tr></tbody></table>
          </template>
          <div v-else class="ds__form">
            <label v-for="f in formFields" :key="f" class="ds__field" :class="{ 'is-hot': hot === f }">
              <span>{{ tool.targets[f] }}</span><span class="ds__input" :data-t="f">{{ fields[f] }}<span v-if="focus === f" class="ds__caret" /></span>
            </label>
            <div class="ds__toolbar">
              <span v-if="tool.targets.review" class="ds__btn" :class="{ 'is-hot': hot === 'review' }" data-t="review">{{ tool.targets.review }}</span>
              <span class="ds__btn ds__btn--primary" :class="{ 'is-hot': hot === 'deploy' }" data-t="deploy">{{ tool.targets.deploy }}</span>
            </div>
          </div>
          <p v-if="toast" class="ds__toast">✔ {{ toast }}</p>
        </main>
      </div>
    </div>

    <!-- the cursor and her callouts -->
    <svg class="ds__cursor" :class="{ 'is-click': clicking }" :style="{ transform: `translate(${cx}px, ${cy}px)` }"
         viewBox="0 0 24 24" aria-hidden="true"><path d="M3 2l7 19 2.6-7.4L20 11z" /></svg>
    <p v-if="note" class="ds__note" :style="{ insetInlineStart: noteX + 'px', insetBlockStart: noteY + 'px' }" :dir="dir">{{ note }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue';
import { DEMO_TOOLS, type Demo, type DemoTool } from '@/utils/teachLesson';

const props = defineProps<{ demo: Demo; dir?: string }>();

const root = ref<HTMLElement | null>(null);
const tool = computed<DemoTool>(() => DEMO_TOOLS[props.demo.tool] || DEMO_TOOLS.terminal);
const termLines = ref<Array<{ text: string; out: boolean }>>([]);
const typing = ref('');
const code = ref('');
const output = ref('');
const address = ref('');
const grid = reactive<{ columns: string[]; rows: string[][] }>({ columns: [], rows: [] });
const fields = reactive<Record<string, string>>({});
const page = ref('home');
const form = ref(false);
const toast = ref('');
const note = ref('');
const noteX = ref(20); const noteY = ref(20);
const focus = ref('');
const hot = ref('');
const cx = ref(40); const cy = ref(40);
const clicking = ref(false);
let run = 0;

const FORM_ORDER = ['rg', 'name', 'region', 'image', 'size'];
const formFields = computed(() => FORM_ORDER.filter(f => tool.value.targets[f]));
const pageTitle = computed(() => (tool.value.nav ? tool.value.nav[page.value] || tool.value.title : tool.value.title)
    + (form.value ? ` › ${tool.value.targets.create.replace(/^\+\s*/, '')}` : ''));
const resources = computed(() => (page.value === 'home' ? [] : [
    { name: `${page.value}-prod-01`, status: 'Running', region: 'West Europe' },
    { name: `${page.value}-dev-01`, status: 'Stopped', region: 'East US' },
]));

const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number, mine: number) => new Promise<boolean>(r => setTimeout(() => r(mine === run), reduced ? Math.min(ms, 60) : ms));

function reset() {
    termLines.value = []; typing.value = ''; code.value = ''; output.value = '';
    address.value = tool.value.url || ''; grid.columns = []; grid.rows = [];
    for (const k of Object.keys(fields)) delete fields[k];
    page.value = 'home'; form.value = false; toast.value = ''; note.value = ''; focus.value = ''; hot.value = '';
    cx.value = 40; cy.value = 40;
}

/** Move the cursor to the element drawn for `target`. */
async function point(target: string, mine: number) {
    await nextTick();
    const box = root.value; if (!box) return;
    const el = box.querySelector<HTMLElement>(`[data-t="${CSS.escape(target)}"]`);
    if (!el) return;
    const a = box.getBoundingClientRect(), b = el.getBoundingClientRect();
    cx.value = b.left - a.left + Math.min(b.width / 2, 60);
    cy.value = b.top - a.top + Math.min(b.height / 2, 14);
    hot.value = target;
    await wait(650, mine);
}
async function click(mine: number) {
    clicking.value = true; await wait(220, mine); clicking.value = false;
}
async function typeInto(set: (s: string) => void, base: string, text: string, mine: number) {
    const per = Math.max(8, Math.min(45, 2400 / Math.max(1, text.length)));
    let s = base;
    for (const ch of text) {
        if (mine !== run) return;
        s += ch; set(s);
        await wait(ch === '\n' ? per * 3 : per, mine);
    }
}

/** Play every step; resolves when done (or stopped). */
async function play(): Promise<void> {
    const mine = ++run;
    reset();
    await wait(300, mine);
    for (const st of props.demo.steps) {
        if (mine !== run) return;
        note.value = '';
        if (st.do === 'click') {
            await point(st.target, mine); await click(mine);
            if (st.target.startsWith('nav:')) { page.value = st.target.slice(4); form.value = false; toast.value = ''; }
            else if (st.target === 'create') form.value = true;
            else if (st.target === 'deploy') { toast.value = 'Deployment succeeded'; form.value = false; }
            else if (st.target === 'review') toast.value = 'Validation passed';
            else focus.value = st.target;
        } else if (st.do === 'type') {
            await point(st.target, mine); await click(mine); focus.value = st.target;
            if (st.target === 'editor') await typeInto(s => { code.value = s; }, code.value, st.text, mine);
            else if (st.target === 'address') await typeInto(s => { address.value = s; }, '', st.text, mine);
            else await typeInto(s => { fields[st.target] = s; }, '', st.text, mine);
        } else if (st.do === 'run') {
            await point('input', mine);
            await typeInto(s => { typing.value = s; }, '', st.text, mine);
            await wait(250, mine);
            termLines.value.push({ text: (tool.value.prompt || '$ ') + typing.value, out: false });
            typing.value = '';
            await wait(350, mine);
            for (const line of st.output.split('\n').filter(x => x.length)) termLines.value.push({ text: line, out: true });
        } else if (st.do === 'output') {
            focus.value = '';
            await point(tool.value.kind === 'browser' ? 'page' : 'output', mine);
            output.value = st.text;
        } else if (st.do === 'grid') {
            focus.value = ''; await point('grid', mine);
            grid.columns = st.columns; grid.rows = st.rows;
        } else if (st.do === 'note') {
            noteX.value = Math.max(8, Math.min(cx.value + 18, (root.value?.clientWidth || 400) - 240));
            noteY.value = Math.max(40, cy.value + 22);
            note.value = st.text;
            await wait(1400 + st.text.length * 35, mine);
            continue;
        }
        await wait(450, mine);
    }
    hot.value = ''; focus.value = '';
}
function stop() { run++; }

watch(() => props.demo, () => { stop(); reset(); }, { immediate: true });
onBeforeUnmount(stop);
defineExpose({ play, stop });
</script>

<style scoped>
.ds { position: relative; inline-size: 100%; border-radius: 0.8rem; overflow: hidden; text-align: start;
  background: #0f172a; color: #e2e8f0; border: 1px solid rgb(255 255 255 / 0.14); box-shadow: 0 0.8rem 2rem rgb(0 0 0 / 0.35);
  font-size: 0.8rem; animation: ds-in 0.35s ease-out both; user-select: none; }
.ds__bar { display: flex; gap: 0.5rem; align-items: center; padding: 0.4rem 0.6rem; background: #1e293b; border-block-end: 1px solid rgb(255 255 255 / 0.08); }
.ds__dots { display: inline-flex; gap: 0.25rem; } .ds__dots i { inline-size: 0.55rem; block-size: 0.55rem; border-radius: 50%; background: #ef4444; }
.ds__dots i:nth-child(2) { background: #f59e0b; } .ds__dots i:nth-child(3) { background: #22c55e; }
.ds__title { font-weight: 700; } .ds__url { color: #94a3b8; font-size: 0.72rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-inline-size: 0; }
.ds__badge { margin-inline-start: auto; padding: 0.05rem 0.5rem; border-radius: 1rem; font-size: 0.68rem; font-weight: 700; background: var(--ds-brand); color: #fff; white-space: nowrap; }
.ds__body { pointer-events: none; min-block-size: 15rem; }
.ds__term { padding: 0.7rem; font-family: ui-monospace, Consolas, monospace; line-height: 1.5; min-block-size: 15rem; max-block-size: 22rem; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-end; }
.ds__tl { white-space: pre-wrap; overflow-wrap: anywhere; } .ds__tl--out { color: #a7f3d0; } .ds__prompt { color: #7dd3fc; }
.ds__caret { display: inline-block; inline-size: 0.5em; block-size: 1.05em; vertical-align: text-bottom; background: #e2e8f0; animation: ds-blink 1s steps(1) infinite; }
.ds__ide { display: grid; grid-template-rows: auto 1fr auto; min-block-size: 15rem; }
.ds__tabs { display: flex; align-items: center; justify-content: space-between; padding: 0.3rem 0.6rem; background: #111827; }
.ds__tab { padding: 0.15rem 0.6rem; border-radius: 0.4rem 0.4rem 0 0; background: #0f172a; color: #cbd5e1; }
.ds__run { padding: 0.2rem 0.7rem; border-radius: 0.4rem; background: #16a34a; color: #fff; font-weight: 700; transition: transform 0.15s; }
.ds__code { margin: 0; padding: 0.7rem; min-block-size: 8rem; font-family: ui-monospace, Consolas, monospace; line-height: 1.5; white-space: pre-wrap; color: #e0e7ff; }
.ds__out { padding: 0.5rem 0.7rem; min-block-size: 3.5rem; background: #020617; white-space: pre-wrap; font-family: ui-monospace, Consolas, monospace; color: #a7f3d0; }
.ds__out-h, .ds__muted { display: block; color: #64748b; font-size: 0.7rem; margin-block-end: 0.2rem; }
.ds__grid { padding: 0.5rem; background: #020617; min-block-size: 4rem; }
.ds__grid table, .ds__res { inline-size: 100%; border-collapse: collapse; }
.ds__grid th, .ds__grid td, .ds__res th, .ds__res td { padding: 0.3rem 0.5rem; text-align: start; border-block-end: 1px solid rgb(255 255 255 / 0.08); }
.ds__grid th, .ds__res th { color: #94a3b8; font-weight: 600; }
.ds__row-in { animation: ds-in 0.3s ease-out both; animation-delay: calc(var(--d, 0) * 90ms); }
.ds__browser { display: grid; grid-template-rows: auto 1fr; min-block-size: 15rem; }
.ds__addr { margin: 0.4rem; padding: 0.3rem 0.7rem; border-radius: 1rem; background: #1e293b; color: #cbd5e1; }
.ds__page { margin: 0 0.4rem 0.4rem; padding: 1rem; border-radius: 0.4rem; background: #fff; color: #111827; white-space: pre-wrap; font-size: 0.95rem; }
.ds__portal { display: grid; grid-template-columns: 9.5rem 1fr; grid-template-rows: auto 1fr; min-block-size: 17rem; background: #f8fafc; color: #1e293b; }
.ds__ptop { grid-column: 1 / -1; display: flex; gap: 0.8rem; align-items: center; padding: 0.4rem 0.7rem; background: var(--ds-brand); color: #fff; }
.ds__brand { font-weight: 800; white-space: nowrap; }
.ds__search { flex: 1; max-inline-size: 18rem; padding: 0.2rem 0.6rem; border-radius: 0.3rem; background: rgb(255 255 255 / 0.9); color: #475569; }
.ds__nav { display: grid; align-content: start; gap: 0.1rem; padding: 0.4rem; background: #eef2f7; border-inline-end: 1px solid #dbe2ea; overflow: hidden; }
.ds__navi { padding: 0.25rem 0.45rem; border-radius: 0.3rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ds__navi.is-on { background: #fff; color: var(--ds-brand); font-weight: 700; box-shadow: inset 3px 0 0 var(--ds-brand); }
.ds__main { padding: 0.7rem; display: grid; gap: 0.6rem; align-content: start; position: relative; }
.ds__h { margin: 0; font-size: 1rem; }
.ds__toolbar { display: flex; gap: 0.4rem; flex-wrap: wrap; }
.ds__btn { padding: 0.25rem 0.7rem; border-radius: 0.3rem; border: 1px solid #cbd5e1; background: #fff; }
.ds__btn--primary { background: var(--ds-brand); color: #fff; border-color: transparent; font-weight: 700; }
.ds__res { background: #fff; } .ds__res td, .ds__res th { border-color: #e2e8f0; } .ds__res th { color: #64748b; }
.ds__form { display: grid; gap: 0.45rem; animation: ds-in 0.3s ease-out both; }
.ds__field { display: grid; grid-template-columns: 8rem 1fr; gap: 0.5rem; align-items: center; }
.ds__input { min-block-size: 1.6rem; padding: 0.2rem 0.5rem; border: 1px solid #cbd5e1; border-radius: 0.3rem; background: #fff; color: #0f172a; }
.ds__input .ds__caret { background: #0f172a; }
.ds__toast { margin: 0; padding: 0.4rem 0.7rem; border-radius: 0.4rem; background: #dcfce7; color: #166534; font-weight: 700; animation: ds-in 0.3s ease-out both; }
.is-hot { outline: 2px solid #fbbf24; outline-offset: 2px; transition: outline-color 0.2s; }
.ds__cursor { position: absolute; inset-inline-start: 0; inset-block-start: 0; inline-size: 1.5rem; block-size: 1.5rem; z-index: 3; pointer-events: none;
  fill: #fff; stroke: #0f172a; stroke-width: 1.5; filter: drop-shadow(0 2px 3px rgb(0 0 0 / 0.5)); transition: transform 0.6s cubic-bezier(0.3, 0.8, 0.3, 1); }
.ds__cursor.is-click { scale: 0.82; }
.ds__note { position: absolute; z-index: 4; margin: 0; max-inline-size: 15rem; padding: 0.45rem 0.7rem; border-radius: 0.7rem; background: #fde68a; color: #422006;
  font-weight: 600; line-height: 1.35; box-shadow: 0 0.4rem 1rem rgb(0 0 0 / 0.3); animation: ds-in 0.3s ease-out both; unicode-bidi: plaintext; }
@keyframes ds-in { from { opacity: 0; translate: 0 0.4rem; } to { opacity: 1; translate: 0 0; } }
@keyframes ds-blink { 50% { opacity: 0; } }
@media (max-width: 520px) { .ds__portal { grid-template-columns: 1fr; } .ds__nav { display: flex; overflow-x: auto; } .ds__field { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .ds, .ds__row-in, .ds__form, .ds__toast, .ds__note { animation: none; } .ds__cursor { transition: none; } .ds__caret { animation: none; } }
</style>
