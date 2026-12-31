<template>
  <!-- The free online models, each with what it is good at. Hidden while there is nothing to choose. -->
  <div v-if="models.length" ref="box" class="mdl" @keydown.esc.stop="close(true)">
    <button ref="opener" type="button" class="mdl__btn" :aria-expanded="open" aria-haspopup="dialog" @click="open ? close() : show()">
      <span class="mdl__lbl">{{ $t('Model') }}</span>
      <bdi class="mdl__now">{{ nameOf(current) }}</bdi>
      <span class="mdl__best">{{ $t(current.best) }}</span>
      <span aria-hidden="true">▾</span>
    </button>
    <div v-if="open" class="mdl__pop" role="dialog" :aria-label="$t('Choose a model')">
      <button v-for="m in all" :key="m.id" type="button" class="mdl__item" :class="{ on: m.id === current.id }"
              :aria-current="m.id === current.id" @click="pick(m.id)">
        <span class="mdl__head"><bdi>{{ nameOf(m) }}</bdi><span class="mdl__chip">{{ $t(m.best) }}</span></span>
        <span class="mdl__line"><b>{{ $t('Best for:') }}</b> {{ $t(m.use) }}</span>
        <span class="mdl__line"><b>{{ $t('Strength:') }}</b> {{ $t(m.strength) }}</span>
        <span v-if="m.limits || m.vision" class="mdl__facts">{{ [m.vision ? $t('Reads pictures') : '', m.limits ? $t(m.limits) : ''].filter(Boolean).join(' · ') }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from '@/i18n/runtime';
import { AUTO_MODEL, type OnlineModel } from '@/utils/modelGuide';

const props = defineProps<{ models: OnlineModel[]; modelValue: string }>();
const emit = defineEmits<{ 'update:modelValue': [string] }>();
const { t } = useI18n();

const open = ref(false);
const box = ref<HTMLElement | null>(null);
const opener = ref<HTMLButtonElement | null>(null);
const all = computed(() => [AUTO_MODEL, ...props.models]);
const current = computed(() => all.value.find((m) => m.id === props.modelValue) || AUTO_MODEL);
const nameOf = (m: OnlineModel) => (m.id === 'auto' ? t(m.label) : m.label);

function show() { open.value = true; }
function close(focus = false) { if (!open.value) return; open.value = false; if (focus) opener.value?.focus(); }
function pick(id: string) { emit('update:modelValue', id); close(true); }
const outside = (e: PointerEvent) => { if (open.value && !box.value?.contains(e.target as Node)) close(); };
onMounted(() => document.addEventListener('pointerdown', outside));
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside));
</script>

<style scoped>
.mdl { position: relative; min-width: 0; margin-block-end: .5rem; }
.mdl__btn { display: inline-flex; align-items: center; gap: .5rem; max-width: 100%; min-width: 0; padding: .4rem .75rem; border-radius: 999px;
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / .18); background: rgb(var(--sfs-tint-rgb, 255 255 255) / .08); color: var(--sfs-text, #fff); font-size: .85rem; cursor: pointer; }
.mdl__lbl, .mdl__best { color: var(--sfs-text-muted, #94a3b8); }
.mdl__now { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.mdl__best { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mdl__pop { position: absolute; inset-block-end: calc(100% + .4rem); inset-inline-start: 0; z-index: 30; width: min(30rem, 100%); max-height: min(26rem, 55dvh); overflow-y: auto; overscroll-behavior: contain;
  display: grid; gap: .25rem; padding: .5rem; border-radius: 14px; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / .2); background: var(--sfs-space, #0b1020); box-shadow: 0 1rem 3rem rgb(var(--sfs-shade-rgb, 0 0 0) / .4); }
.mdl__item { display: grid; gap: .2rem; width: 100%; padding: .6rem .75rem; border-radius: 10px; border: 1px solid transparent; background: transparent; color: var(--sfs-text, #fff); text-align: start; font-size: .85rem; font-weight: 400; line-height: 1.5; cursor: pointer; overflow-wrap: anywhere; }
.mdl__item:hover, .mdl__item:focus-visible { background: rgb(var(--sfs-tint-rgb, 255 255 255) / .08); }
.mdl__item.on { border-color: var(--sfs-accent, #667eea); }
.mdl__head { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; font-weight: 700; font-size: .95rem; }
.mdl__chip { font-weight: 500; font-size: .75rem; padding: .1rem .6rem; border-radius: 999px; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / .2); color: var(--sfs-text-muted, #94a3b8); }
.mdl__facts { color: var(--sfs-text-muted, #94a3b8); font-size: .78rem; }
@media (max-width: 480px) { .mdl__lbl, .mdl__best { display: none; } }
</style>
