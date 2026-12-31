<!-- A cheat sheet: fixed codes, names and commands, with what each is, when to use it and an example.
     A window over the page, so nothing the student has written or opened is lost. -->
<template>
  <Teleport :to="teleportTo">
    <div v-if="open" class="csh-overlay" role="presentation" @click.self="$emit('close')">
      <div ref="dialog" class="csh" role="dialog" aria-modal="true" :aria-label="$t('Cheat sheet')" tabindex="-1" @keydown.esc.stop="$emit('close')">
        <header class="csh__head">
          <div class="csh__title">
            <p class="csh__kicker">{{ $t('Cheat sheet') }}</p>
            <h2>{{ sheet?.title }}</h2>
          </div>
          <button type="button" class="csh__close" :aria-label="$t('Close')" @click="$emit('close')">✕</button>
        </header>
        <div v-if="sheets.length > 1" class="csh__tabs" role="tablist">
          <button v-for="s in sheets" :key="s.id" type="button" role="tab" :aria-selected="s.id === sheet?.id" @click="current = s.id">{{ s.title }}</button>
        </div>
        <div ref="body" class="csh__body">
          <template v-if="sheet">
            <dl class="csh__how">
              <div><dt>{{ $t('Why') }}</dt><dd>{{ sheet.use }}</dd></div>
              <div><dt>{{ $t('Where') }}</dt><dd>{{ sheet.where }}</dd></div>
              <div><dt>{{ $t('How to use it') }}</dt><dd>{{ sheet.how }}</dd></div>
            </dl>
            <input v-model="query" type="search" class="csh__search" :placeholder="$t('Search this sheet')" :aria-label="$t('Search this sheet')">
            <section v-for="g in groups" :key="g.title" class="csh__group">
              <h3>{{ g.title }}</h3>
              <ul>
                <li v-for="(r, i) in g.rows" :key="i">
                  <code dir="ltr">{{ r.code }}</code>
                  <div>
                    <strong>{{ r.what }}</strong>
                    <span v-if="r.note">{{ r.note }}</span>
                    <code v-if="r.example" class="csh__ex" dir="ltr">{{ r.example }}</code>
                  </div>
                </li>
              </ul>
            </section>
            <p v-if="!groups.length" class="csh__none">{{ $t('Nothing on this sheet matches.') }}</p>
          </template>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useTeleportTarget } from '@/composables/useFullscreen';
import type { CheatSheet } from '@/services/labs.service';

const props = defineProps<{ open: boolean; sheets: CheatSheet[]; start?: string }>();
defineEmits<{ (event: 'close'): void }>();
const teleportTo = useTeleportTarget();
const dialog = ref<HTMLElement | null>(null);
const body = ref<HTMLElement | null>(null);
const current = ref('');
const query = ref('');
const sheet = computed(() => props.sheets.find(s => s.id === current.value) || props.sheets[0] || null);
const groups = computed(() => {
  const q = query.value.trim().toLowerCase();
  const all = sheet.value?.groups || [];
  if (!q) return all;
  return all.map(g => ({ ...g, rows: g.rows.filter(r => `${r.code} ${r.what} ${r.note} ${r.example}`.toLowerCase().includes(q)) }))
    .filter(g => g.rows.length);
});
watch(() => props.open, async on => {
  if (!on) return;
  if (props.start) current.value = props.start;
  query.value = '';
  await nextTick();
  dialog.value?.focus();
}, { immediate: true });
watch(current, () => { query.value = ''; body.value?.scrollTo?.({ top: 0 }); });
</script>

<style scoped>
.csh-overlay { position: fixed; inset: 0; z-index: 2450; display: flex; padding: clamp(0rem, 2vw, 1.5rem); background: var(--sfs-overlay, rgba(6, 8, 20, 0.62)); }
.csh { margin: auto; width: min(980px, 100%); height: min(90vh, 100%); display: flex; flex-direction: column; overflow: hidden; outline: none;
  background: var(--sfs-space, #0b0e1a); color: var(--sfs-text, #e5e7eb); border-radius: 16px; border: 1px solid rgb(var(--sfs-line-rgb, 148 163 184) / 0.25); }
.csh__head { display: flex; gap: 1rem; align-items: flex-start; padding: 1rem 1.25rem 0.7rem; }
.csh__title { flex: 1; min-width: 0; }
.csh__title h2 { margin: 0.15rem 0 0; font-size: 1.3rem; }
.csh__kicker { margin: 0; font-size: 0.85rem; font-weight: 700; color: var(--sfs-accent-text, #a5b4fc); }
.csh__close { background: none; border: 0; color: inherit; font-size: 1.1rem; min-width: 44px; min-height: 44px; cursor: pointer; border-radius: 8px; }
.csh__tabs { display: flex; gap: 0.4rem; padding: 0 1.25rem 0.7rem; overflow-x: auto; flex: none; }
.csh__tabs button { white-space: nowrap; font: inherit; font-size: 0.88rem; padding: 0.4rem 0.8rem; border-radius: 9px; cursor: pointer; color: inherit;
  border: 1px solid rgb(var(--sfs-line-rgb, 148 163 184) / 0.3); background: none; }
.csh__tabs button[aria-selected="true"] { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); border-color: transparent; font-weight: 600; }
.csh__body { flex: 1; min-height: 0; overflow-y: auto; padding: 0.3rem 1.25rem 2rem; }
.csh__how { margin: 0 0 1rem; display: grid; gap: 0.45rem; padding: 0.8rem 1rem; border-radius: 10px; background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.1); line-height: 1.55; }
.csh__how > div { display: grid; grid-template-columns: minmax(6.5rem, auto) minmax(0, 1fr); gap: 0.8rem; }
.csh__how dt { font-weight: 700; } .csh__how dd { margin: 0; }
.csh__search { width: 100%; padding: 0.6rem 0.8rem; border-radius: 9px; font: inherit; font-size: 16px; color: inherit;
  border: 1px solid rgb(var(--sfs-line-rgb, 148 163 184) / 0.35); background: rgb(var(--sfs-sink-rgb, 0 0 0) / 0.2); }
.csh__group h3 { font-size: 1.02rem; margin: 1.3rem 0 0.4rem; }
.csh__group ul { list-style: none; margin: 0; padding: 0; }
.csh__group li { display: grid; grid-template-columns: minmax(8rem, 15rem) minmax(0, 1fr); gap: 1rem; padding: 0.55rem 0; border-top: 1px solid rgb(var(--sfs-line-rgb, 148 163 184) / 0.16); }
.csh__group li > code { font-weight: 700; color: var(--sfs-accent-text, #a5b4fc); background: none; padding: 0; overflow-wrap: anywhere; text-align: start; }
.csh__group li strong, .csh__group li span { display: block; } .csh__group li strong { font-weight: 600; }
.csh__group li span { color: var(--sfs-text-muted, #94a3b8); font-size: 0.93rem; margin-top: 0.15rem; }
.csh__ex { display: block; margin-top: 0.35rem; padding: 0.35rem 0.6rem; border-radius: 7px; background: #10141f; color: #e6edf6; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 0.86rem; }
.csh__none { padding: 1.5rem 0; color: var(--sfs-text-muted, #94a3b8); }
@media (max-width: 640px) { .csh { height: 100%; border-radius: 0; } .csh__group li { grid-template-columns: minmax(0, 1fr); gap: 0.2rem; } .csh__how > div { grid-template-columns: minmax(0, 1fr); gap: 0; } }
</style>
