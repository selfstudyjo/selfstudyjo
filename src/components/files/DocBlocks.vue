<!-- Typed blocks of a document or an answer. Nothing here is markup: text goes through RichText,
     which escapes, or {{ }}. -->
<template>
  <template v-for="(b, i) in blocks" :key="i">
    <pre v-if="b.kind === 'code'" class="db-code" dir="ltr"><code>{{ b.text }}</code></pre>
    <component :is="(b.level || 2) <= 1 ? 'h3' : 'h4'" v-else-if="b.kind === 'heading'" class="db-h" dir="auto">{{ b.text }}</component>
    <div v-else-if="b.kind === 'table'" class="db-scroll" tabindex="0"><table class="db-table" :dir="isRtl(b.head.join(' ')) ? 'rtl' : 'ltr'">
      <thead><tr><th v-for="(h, c) in b.head" :key="c" dir="auto"><Spans :text="h" /></th></tr></thead>
      <tbody><tr v-for="(r, n) in b.rows" :key="n"><td v-for="(t, c) in r" :key="c" dir="auto"><Spans :text="t" /></td></tr></tbody>
    </table></div>
    <ul v-else-if="b.kind === 'list'" class="db-list"><li v-for="(t, n) in b.items" :key="n" dir="auto"><Spans :text="t" /></li></ul>
    <ol v-else-if="b.kind === 'ordered'" class="db-list" :start="b.start"><li v-for="(t, n) in b.items" :key="n" dir="auto"><Spans :text="t" /></li></ol>
    <blockquote v-else-if="b.kind === 'quote'" class="db-quote" dir="auto"><Spans :text="b.text" /></blockquote>
    <p v-else class="db-p" dir="auto"><Spans :text="b.text" /></p>
  </template>
</template>

<script setup lang="ts">
import { h, type FunctionalComponent } from 'vue';
import RichText from '@/components/RichText.vue';
import { inlineSpans, type MdBlock } from '@/utils/aichatMarkdown';
import { isRtl } from '@/utils/chatFiles/model';

defineProps<{ blocks: MdBlock[] }>();
/** `code` and **strong** inside a line, as elements. */
const Spans: FunctionalComponent<{ text: string }> = (p) => inlineSpans(p.text).map(s => (s.kind === 'code' ? h('code', { class: 'db-in', dir: 'ltr' }, s.text)
  : s.kind === 'strong' ? h('strong', s.text) : h(RichText, { text: s.text, tag: 'span', mentions: false })));
Spans.props = ['text'];
</script>

<style scoped>
.db-code { overflow-x: auto; padding: 0.7rem 0.85rem; border-radius: 0.5rem; font-size: 0.88em; line-height: 1.5; background: rgb(var(--sfs-sink-rgb, 0 0 0) / 0.28); color: var(--sfs-text, #e5e7eb); }
.db-h { margin: 0.9rem 0 0.35rem; line-height: 1.3; }
.db-p { margin: 0.4rem 0; line-height: 1.6; }
.db-list { margin: 0.4rem 0; padding-inline-start: 1.4rem; line-height: 1.55; }
.db-quote { margin: 0.5rem 0; padding: 0.2rem 0.9rem; border-inline-start: 3px solid var(--sfs-accent, #667eea); color: var(--sfs-text-muted, #9ca3af); }
.db-scroll { overflow-x: auto; margin: 0.5rem 0; }
.db-table { border-collapse: collapse; min-width: 50%; font-size: 0.92em; }
.db-table th, .db-table td { padding: 0.4rem 0.65rem; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.16); text-align: start; vertical-align: top; }
.db-table th { background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.18); }
:deep(.db-in) { padding: 0.05em 0.35em; border-radius: 0.3em; font-size: 0.92em; background: rgb(var(--sfs-sink-rgb, 0 0 0) / 0.25); }
</style>
