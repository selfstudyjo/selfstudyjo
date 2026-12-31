<!-- What an interviewer's question is about: a query, a command, code or a table, exactly as in the lesson.
     Always left to right (code is not mirrored), numbered so "line 3" means the same to both. -->
<template>
  <figure class="sx">
    <figcaption class="sx__cap">
      <span><bdi v-if="example.title">{{ example.title }}</bdi><template v-else>{{ $t('Look at this') }}</template></span>
      <span v-if="example.lang && example.lang !== 'table'" class="sx__lang">{{ example.lang }}</span>
    </figcaption>
    <div class="sx__scroll" tabindex="0">
      <table v-if="rows" class="sx__table" dir="auto">
        <thead><tr><th v-for="(c, i) in rows[0]" :key="i">{{ c }}</th></tr></thead>
        <tbody><tr v-for="(r, i) in rows.slice(1)" :key="i"><td v-for="(c, k) in r" :key="k">{{ c }}</td></tr></tbody>
      </table>
      <ol v-else class="sx__code" dir="ltr"><li v-for="(l, i) in lines" :key="i"><code>{{ l || ' ' }}</code></li></ol>
    </div>
  </figure>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { ShownExample } from '@/services/jobinterview.service';
const props = defineProps<{ example: ShownExample }>();
const lines = computed(() => String(props.example.code || '').split('\n'));
const rows = computed(() => {
  if (props.example.lang !== 'table') return null;
  const all = lines.value.filter(l => l.trim().startsWith('|') && !/^\s*\|?[\s:|-]+$/.test(l))
    .map(l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim().replace(/[`*]/g, '')));
  return all.length > 1 ? all : null;
});
</script>

<style scoped>
.sx { margin: 0.6rem 0; border: 1px solid rgb(var(--sfs-line-rgb, 148 163 184) / 0.3); border-radius: 10px; overflow: hidden; }
.sx__cap { display: flex; justify-content: space-between; gap: 0.75rem; padding: 0.4rem 0.75rem; font-size: 0.85rem; font-weight: 600;
  background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.14); color: var(--sfs-text, #e5e7eb); }
.sx__lang { font-weight: 500; opacity: 0.85; }
.sx__scroll { overflow: auto; max-height: min(42vh, 22rem); background: #10141f; color: #e6edf6; }
.sx__code { margin: 0; padding: 0.6rem 0.75rem 0.6rem 2.9rem; font-family: ui-monospace, Consolas, monospace; font-size: 0.88rem; line-height: 1.55; text-align: left; }
.sx__code li::marker { color: #8a97ab; }
.sx__code code { white-space: pre; background: none; color: inherit; padding: 0; font: inherit; }
.sx__table { border-collapse: collapse; width: 100%; font-size: 0.88rem; }
.sx__table th, .sx__table td { padding: 0.4rem 0.65rem; border-bottom: 1px solid #2a3244; text-align: start; vertical-align: top; }
.sx__table th { color: #b9c6da; }
</style>
