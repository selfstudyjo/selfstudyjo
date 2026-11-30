<template>
  <div class="rk-params">
    <div v-for="(spec, key) in schema" :key="key" class="rk-field" :class="{ 'rk-field--wide': spec.type === 'text' }">
      <label :for="uid + key">{{ label(String(key)) }}</label>
      <template v-if="spec.type === 'number' || spec.type === 'int'">
        <div class="rk-range">
          <input :id="uid + key" type="range" :min="spec.min" :max="spec.max" :step="spec.type === 'int' ? 1 : step(spec)"
                 :value="model[key] ?? spec.default" @input="set(String(key), Number(($event.target as HTMLInputElement).value))" />
          <output>{{ fmt(model[key] ?? spec.default) }}</output>
        </div>
      </template>
      <div v-else-if="spec.type === 'color'" class="rk-color">
        <input :id="uid + key" type="color" :value="model[key] ?? spec.default" @input="set(String(key), ($event.target as HTMLInputElement).value)" />
        <code>{{ model[key] ?? spec.default }}</code>
      </div>
      <select v-else-if="spec.type === 'choice'" :id="uid + key" :value="model[key] ?? spec.default" @change="set(String(key), ($event.target as HTMLSelectElement).value)">
        <option v-for="o in spec.options" :key="o" :value="o">{{ label(o) }}</option>
      </select>
      <div v-else-if="spec.type === 'theme'" class="rk-themes" role="radiogroup" :aria-label="label(String(key))">
        <button v-for="(th, id) in themes" :key="id" type="button" role="radio" :aria-checked="(model[key] ?? spec.default) === id"
                class="rk-theme" :class="{ 'is-on': (model[key] ?? spec.default) === id }" @click="set(String(key), String(id))">
          <span class="rk-theme__sw" :style="{ background: `linear-gradient(135deg, ${th.floor} 0 33%, ${th.primary} 33% 66%, ${th.accent} 66%)` }" />
          <span>{{ label(String(id)) }}</span>
        </button>
      </div>
      <input v-else :id="uid + key" type="text" :maxlength="(spec as any).max || 120" :value="model[key] ?? spec.default"
             @change="set(String(key), ($event.target as HTMLInputElement).value)" />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ParamSpec, KitCatalogue } from '@/services/robloxKit.service';

const props = defineProps<{ schema: Record<string, ParamSpec>; model: Record<string, any>; themes?: KitCatalogue['themes'] }>();
const emit = defineEmits<{ (e: 'update', key: string, value: unknown): void }>();
const uid = 'rkp' + Math.random().toString(36).slice(2, 7) + '-';

function set(key: string, value: unknown) { emit('update', key, value); }
function step(spec: ParamSpec) { const span = (spec.max ?? 1) - (spec.min ?? 0); return span > 20 ? 1 : span > 4 ? 0.1 : 0.05; }
function fmt(v: unknown) { const n = Number(v); return Number.isFinite(n) ? (Math.abs(n) >= 10 ? Math.round(n) : Math.round(n * 100) / 100) : String(v); }
/** camelCase -> "Camel case", leaves the word otherwise alone (it is a property name). */
function label(k: string) { const s = k.replace(/([a-z])([A-Z])/g, '$1 $2'); return s.charAt(0).toUpperCase() + s.slice(1); }
void props;
</script>
