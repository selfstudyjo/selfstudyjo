<!--
  A file the assistant made: its name, a preview, and a download in each format it can be saved
  as. The file is built in this browser from its source (utils/chatFiles), on the first press.
  A PDF preview shows the real pages; a web page runs in a sandbox with no access to this site.
-->
<template>
  <div class="cf">
    <div class="cf__row">
      <span class="cf__badge" :data-kind="file.kind" aria-hidden="true">{{ file.ext.toUpperCase().slice(0, 5) }}</span>
      <span class="cf__text">
        <strong class="cf__name" dir="auto">{{ file.name }}</strong>
        <small class="cf__info">{{ info }}</small>
      </span>
      <span class="cf__actions">
        <button type="button" class="cf__btn" :aria-expanded="open" @click="toggle">{{ open ? $t('Hide preview') : $t('Preview') }}</button>
        <button v-for="(f, i) in formats" :key="f" type="button" class="cf__btn" :class="{ 'cf__btn--main': i === 0 }" :disabled="!!busy" @click="save(f)">
          {{ busy === f ? $t('Preparing…') : i === 0 ? $t('Download') + ' ' + label(f) : label(f) }}
        </button>
      </span>
    </div>
    <p v-if="cut" class="cf__note">{{ $t('The answer was cut short, so this file may be incomplete. Ask for a shorter file, or for the rest of it.') }}</p>
    <p v-if="error" class="cf__note" role="alert">{{ error }}</p>
    <div v-if="open" class="cf__view" :class="{ 'is-tall': tall }">
      <template v-if="file.kind === 'sheet'">
        <div v-if="sheets.length > 1" class="cf__tabs" role="tablist">
          <button v-for="(s, i) in sheets" :key="s.name" type="button" role="tab" class="cf__tab" :aria-selected="i === tab" @click="tab = i">{{ s.name }}</button>
        </div>
        <div class="cf__scroll" tabindex="0"><table v-if="sheet" class="cf__table" :dir="sheet.rtl ? 'rtl' : 'ltr'">
          <thead><tr><th class="cf__n">1</th><th v-for="c in sheet.cols" :key="c" dir="auto">{{ showCell(sheet.rows[0]?.[c - 1]) }}</th></tr></thead>
          <tbody><tr v-for="(r, i) in sheet.rows.slice(1, SHOWN)" :key="i"><td class="cf__n">{{ i + 2 }}</td>
            <td v-for="c in sheet.cols" :key="c" dir="auto" :class="{ 'is-num': r[c - 1]?.t === 'n', 'is-err': r[c - 1]?.t === 'e' }" :title="r[c - 1]?.f ? '=' + r[c - 1]!.f : undefined">{{ showCell(r[c - 1]) }}</td></tr></tbody>
        </table></div>
        <p v-if="sheet && sheet.rows.length > SHOWN" class="cf__note">{{ $t('The first {v0} of {v1} rows are shown.', { v0: SHOWN - 1, v1: sheet.rows.length - 1 }) }}</p>
      </template>
      <div v-else-if="file.kind === 'slides'" class="cf__slides">
        <section v-for="(s, i) in slides" :key="i" class="cf__slide"><h4 dir="auto">{{ s.title }}</h4><DocBlocks :blocks="s.blocks" /><small>{{ i + 1 }} / {{ slides.length }}</small></section>
      </div>
      <iframe v-else-if="file.kind === 'web'" class="cf__frame" sandbox="allow-scripts" :srcdoc="file.source" :title="file.name"></iframe>
      <div v-else-if="file.ext === 'pdf'" class="cf__pages">
        <p v-if="!pages.length" class="cf__note">{{ $t('Preparing…') }}</p>
        <img v-for="(p, i) in pages" :key="i" :src="p" :alt="$t('Page {v0}', { v0: i + 1 })" />
        <p v-if="morePages" class="cf__note">{{ $t('The first pages are shown. Download the file to read all of it.') }}</p>
      </div>
      <div v-else class="cf__doc"><DocBlocks :blocks="blocks" /></div>
      <button type="button" class="cf__btn cf__more" @click="tall = !tall">{{ tall ? $t('Smaller') : $t('Larger') }}</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import DocBlocks from './DocBlocks.vue';
import { docBlocks, formatsFor, readSheets, readSlides, showCell, type ChatFile } from '@/utils/chatFiles/model';
import { localeId, t } from '@/i18n/runtime';

const props = defineProps<{ file: ChatFile; cut?: boolean }>();
const SHOWN = 101, PAGES = 6;
const open = ref(false), tall = ref(false), tab = ref(0), busy = ref(''), error = ref(''), pages = ref<string[]>([]), morePages = ref(false);
const formats = computed(() => formatsFor(props.file));
const sheets = computed(() => (props.file.kind === 'sheet' ? readSheets(props.file) : []));
const sheet = computed(() => sheets.value[Math.min(tab.value, sheets.value.length - 1)]);
const slides = computed(() => (props.file.kind === 'slides' ? readSlides(props.file.source) : []));
const blocks = computed(() => (open.value ? docBlocks(props.file) : []));
const NAMES: Record<string, string> = { xlsx: 'Excel', docx: 'Word', pptx: 'PowerPoint', md: 'Markdown' };
const label = (f: string) => NAMES[f] || f.toUpperCase();
const info = computed(() => {
  if (props.file.kind === 'sheet') return t('{v0} rows, {v1} columns', { v0: Math.max(0, sheets.value.reduce((n, s) => n + s.rows.length - 1, 0)), v1: Math.max(0, ...sheets.value.map(s => s.cols)) });
  if (props.file.kind === 'slides') return t('{v0} slides', { v0: slides.value.length });
  return t('{v0} words', { v0: props.file.source.split(/\s+/).filter(Boolean).length });
});
async function toggle() {
  open.value = !open.value;
  if (!open.value || props.file.ext !== 'pdf' || pages.value.length) return;
  try {
    const { drawPages } = await import('@/utils/chatFiles/pdf');
    const drawn = drawPages(docBlocks(props.file), PAGES + 1);
    morePages.value = drawn.length > PAGES;
    pages.value = drawn.slice(0, PAGES).map(p => p.canvas.toDataURL('image/jpeg', 0.85));
  } catch { error.value = t('The preview could not be made. You can still download the file.'); }
}
async function save(f: string) {
  busy.value = f; error.value = '';
  try { await (await import('@/utils/chatFiles')).saveFile(props.file, f, localeId.value); }
  catch (e) { console.error('file', e); error.value = t('The file could not be made. Try another format.'); }
  finally { busy.value = ''; }
}
</script>

<style scoped>
.cf { margin: 0.6rem 0; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.18); border-radius: 0.8rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06); overflow: hidden; min-width: 0; max-width: 100%; }
.cf__row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 0.75rem; padding: 0.65rem 0.75rem; }
.cf__badge { flex: none; display: grid; place-items: center; width: 2.8rem; height: 2.8rem; border-radius: 0.55rem; font-size: 0.72rem; font-weight: 800; background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); }
.cf__badge[data-kind='sheet'] { background: #1d6f42; color: #fff; }
.cf__badge[data-kind='doc'] { background: #b3261e; color: #fff; }
.cf__badge[data-kind='slides'] { background: #b7472a; color: #fff; }
.cf__text { flex: 1 1 9rem; min-width: 0; display: flex; flex-direction: column; }
.cf__name { overflow-wrap: anywhere; line-height: 1.3; }
.cf__info, .cf__note { color: var(--sfs-text-muted, #9ca3af); font-size: 0.82rem; }
.cf__note { margin: 0; padding: 0.35rem 0.75rem; }
.cf__actions { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.cf__btn { min-height: max(2.1rem, 34px); padding: 0.3rem 0.7rem; border-radius: 999px; font: inherit; font-size: 0.84rem; font-weight: 600; cursor: pointer; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.24); background: transparent; color: var(--sfs-text, #e5e7eb); }
.cf__btn:hover:not(:disabled) { background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.16); }
.cf__btn:disabled { opacity: 0.6; cursor: progress; }
.cf__btn:focus-visible, .cf__tab:focus-visible, .cf__scroll:focus-visible { outline: 2px solid var(--sfs-focus, #a5b4fc); outline-offset: 2px; }
.cf__btn--main { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); border-color: transparent; }
.cf__view { position: relative; border-top: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14); max-height: min(26rem, 60dvh); overflow: auto; }
.cf__view.is-tall { max-height: 85dvh; }
.cf__more { position: sticky; inset-inline-start: 0.6rem; bottom: 0.5rem; margin: 0.3rem 0.6rem 0.5rem; background: var(--sfs-surface, #161a2e); }
.cf__tabs { display: flex; flex-wrap: wrap; gap: 0.25rem; padding: 0.4rem 0.6rem 0; }
.cf__tab { padding: 0.25rem 0.7rem; border-radius: 0.5rem 0.5rem 0 0; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.18); background: transparent; color: var(--sfs-text, #e5e7eb); font: inherit; font-size: 0.82rem; cursor: pointer; }
.cf__tab[aria-selected='true'] { background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.2); font-weight: 700; }
.cf__scroll { overflow-x: auto; }
/* paper in every galaxy: it is what the file looks like when it is opened */
.cf__table { border-collapse: collapse; min-width: 100%; font-size: 0.86rem; background: var(--sfs-paper, #fff); color: var(--sfs-on-paper, #1f2937); }
.cf__table th, .cf__table td { padding: 0.3rem 0.6rem; border: 1px solid #d5dbe4; text-align: start; vertical-align: top; max-width: 22rem; overflow-wrap: anywhere; }
.cf__table thead th { position: sticky; top: 0; background: #1f4e79; color: #fff; }
.cf__table .cf__n { width: 2.4rem; text-align: center; background: #eef1f5; color: #475569; font-size: 0.75rem; }
.cf__table .is-num { text-align: end; font-variant-numeric: tabular-nums; }
.cf__table .is-err { color: #b91c1c; font-weight: 700; }
.cf__pages { display: grid; gap: 0.8rem; justify-items: center; padding: 0.8rem; background: rgb(var(--sfs-sink-rgb, 0 0 0) / 0.3); }
.cf__pages img { width: min(100%, 44rem); height: auto; background: #fff; box-shadow: 0 2px 12px rgb(0 0 0 / 0.35); }
.cf__doc { padding: 0.5rem 1rem 0.9rem; }
.cf__slides { display: grid; gap: 0.8rem; padding: 0.8rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr)); }
.cf__slide { aspect-ratio: 16 / 9; overflow: auto; padding: 0.8rem 1rem; border-radius: 0.5rem; border-top: 5px solid #1f4e79; background: var(--sfs-paper, #fff); color: var(--sfs-on-paper, #1f2937); font-size: 0.86rem; }
.cf__slide h4 { margin: 0 0 0.4rem; font-size: 1.15rem; color: #1f4e79; }
.cf__slide small { color: #64748b; }
.cf__frame { width: 100%; height: min(24rem, 56dvh); border: 0; background: #fff; }
</style>
