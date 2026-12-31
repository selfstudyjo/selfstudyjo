<!--
  "Definitions" and "Cheat sheet" for a page: a lesson, a runbook, a quiz, an exam or a lab.
  One request for both (app 11 /api/labs/study/), sent once the page has its text. The cheat sheet
  button is drawn only when there is a sheet; during a paper the definitions are not offered.
-->
<template>
  <span class="sth">
    <button v-if="definitions" type="button" class="sth__btn sth__btn--main" @click="defsMounted = defsOpen = true">
      <BookMarked class="sth__i" aria-hidden="true" /> {{ $t('Definitions') }}
    </button>
    <button v-if="sheets.length" type="button" class="sth__btn" :title="sheets.map(s => s.title).join(' · ')" @click="openSheet()">
      <ScrollText class="sth__i" aria-hidden="true" /> {{ $t('Cheat sheet') }}
    </button>
    <CheatSheetWindow :open="sheetOpen" :sheets="sheets" :start="sheetStart" @close="sheetOpen = false" />
    <LabDefinitions v-if="defsMounted" :open="defsOpen" :page="page" :preloaded="help?.definitions || null" @close="defsOpen = false" />
  </span>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, ref, watch } from 'vue';
import { BookMarked, ScrollText } from 'lucide-vue-next';
import CheatSheetWindow from './CheatSheetWindow.vue';
import { labsService, type CheatSheet, type StudyHelp } from '@/services/labs.service';
import type { StudyPage } from '@/utils/labDocs';
const LabDefinitions = defineAsyncComponent(() => import('@/components/labs/docs/LabDefinitions.vue'));

const props = withDefaults(defineProps<{
  page: StudyPage;
  /** A lab's own sheets, by its id, instead of by the text. */
  labId?: string;
  definitions?: boolean;
  questions?: Array<{ id: string; text: string }>;
}>(), { definitions: true });
const emit = defineEmits<{ (event: 'permitted', value: Record<string, string>): void; (event: 'sheets', value: CheatSheet[]): void }>();

const help = ref<StudyHelp | null>(null);
const sheets = ref<CheatSheet[]>([]);
const sheetOpen = ref(false);
const sheetStart = ref('');
const defsMounted = ref(false);
const defsOpen = ref(false);
const key = computed(() => props.labId || `${props.page.title}|${props.page.text.length}|${props.questions?.length || 0}`);
let run = 0;

/** A cold server answers late or not at all: asked again, twice, while the page is still open. */
async function load(attempt = 0) {
  const mine = ++run;
  help.value = null;
  sheets.value = [];
  if (props.labId) {
    const rows = await labsService.getLabCheatSheets(props.labId);
    if (mine !== run) return;
    if (!rows.length && attempt < 2) { again(attempt, mine); return; }
    sheets.value = rows;
    emit('sheets', rows);
    return;
  }
  if (!props.page.title || !props.page.text) return;
  const got = await labsService.getStudyHelp({ title: props.page.title, text: props.page.text, track: props.page.track,
    course: props.page.course, questions: props.questions, sheets_only: !props.definitions });
  if (mine !== run) return;
  if (!got) { if (attempt < 2) again(attempt, mine); return; }
  help.value = got;
  sheets.value = got.cheatsheets || [];
  emit('sheets', sheets.value);
  emit('permitted', got.permitted || {});
}
function again(attempt: number, mine: number) { setTimeout(() => { if (mine === run) void load(attempt + 1); }, 4000 * (attempt + 1)); }
function openSheet(id = '') { sheetStart.value = id; sheetOpen.value = true; }
watch(key, () => { void load(); }, { immediate: true });
onBeforeUnmount(() => { run++; });
defineExpose({ openSheet });
</script>

<style scoped>
.sth { display: contents; }
.sth__btn { display: inline-flex; align-items: center; gap: 0.45rem; min-height: max(2.5rem, 40px); padding: 0.5rem 0.95rem; border-radius: 10px; cursor: pointer;
  font: inherit; font-weight: 600; font-size: 0.93rem; color: var(--sfs-text, #e5e7eb);
  border: 1px solid rgb(var(--sfs-line-rgb, 148 163 184) / 0.4); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08); }
.sth__btn:hover { background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.15); }
.sth__btn--main { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); border-color: transparent; }
.sth__btn--main:hover { background: var(--sfs-accent, #667eea); filter: brightness(1.08); }
.sth__i { width: 1.05em; height: 1.05em; flex: none; }
</style>
