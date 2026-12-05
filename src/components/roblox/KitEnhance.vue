<template>
  <section class="rk-card" data-g="kit.enhance">
    <h3 class="rk-h">✨ {{ $t('Enhance inside the rules') }}</h3>
    <p class="rk-hint">{{ $t('Adjust it step by step, or describe the change for the AI. The mechanics stay locked, and an edit that would lower the quality score is rolled back.') }}</p>

    <details v-if="view?.locked?.length" class="rk-locked">
      <summary>🔒 {{ $t('What never changes ({v0})', { v0: view.label }) }}</summary>
      <ul><li v-for="(l, i) in view.locked" :key="i">{{ l }}</li></ul>
    </details>

    <div v-if="intentList.length" class="rk-steppers">
      <div v-for="it in intentList" :key="it.id" class="rk-stepper">
        <span class="rk-stepper__label" :title="it.ops">{{ it.label }}</span>
        <button type="button" class="rk-iconbtn" :aria-label="$t('Less')" :disabled="steps[it.id] <= -3" @click="bump(it.id, -1)">−</button>
        <output :class="{ 'is-up': steps[it.id] > 0, 'is-down': steps[it.id] < 0 }">{{ steps[it.id] > 0 ? '+' : '' }}{{ steps[it.id] }}</output>
        <button type="button" class="rk-iconbtn" :aria-label="$t('More')" :disabled="steps[it.id] >= 3" @click="bump(it.id, 1)">+</button>
      </div>
    </div>
    <p v-else class="rk-muted">{{ $t('This object has no tunable mechanics - enhance its design instead.') }}</p>

    <div v-if="view?.decal_parts?.length" class="rk-row rk-row--wrap">
      <label class="rk-field rk-field--inline">{{ $t('Image on') }}
        <select v-model="decalPart" class="rk-input">
          <option v-for="p in view.decal_parts" :key="p" :value="p">{{ p }}</option>
        </select>
      </label>
      <label class="rk-field rk-field--inline">{{ $t('Roblox image id') }}
        <input v-model="decalId" class="rk-input" inputmode="numeric" maxlength="24" placeholder="1234567890" />
      </label>
    </div>

    <textarea v-model="request" class="rk-input" rows="2" maxlength="600"
              :placeholder="$t('e.g. make it gold, a bit stronger and give the window a round glass')" />
    <div class="rk-actions">
      <button type="button" class="rk-btn" :disabled="busy || !design || !hasSteps" @click="apply(false)">⚙ {{ $t('Apply adjustments') }}</button>
      <button type="button" class="rk-btn rk-btn--primary" :disabled="busy || !design || !request.trim()" @click="apply(true)">✨ {{ $t('Enhance with AI') }}</button>
      <span v-if="busy" class="rk-spinner" aria-hidden="true" />
    </div>

    <div v-if="last" class="rk-changes" aria-live="polite">
      <p class="rk-muted">{{ $t('Quality {v0} (floor {v1})', { v0: last.report.score, v1: last.floor }) }}</p>
      <ul>
        <li v-for="(c, i) in last.changes" :key="'c' + i" :class="c.status === 'capped' || c.status === 'refused' ? 'rk-warnText' : 'rk-okText'">
          {{ changeText(c) }}
        </li>
        <li v-for="(r, i) in last.rejected" :key="'r' + i" class="rk-warnText">↩ {{ r.what }}: {{ r.reason }}</li>
        <li v-if="!last.changes.length && !last.rejected.length" class="rk-muted">{{ $t('Nothing needed changing.') }}</li>
      </ul>
    </div>
    <p v-if="error" class="rk-error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, reactive, watch } from 'vue';
import { robloxKit, type KitDesign, type KitClassView, type KitCreateResult, type KitCatalogue, type KitChange } from '@/services/robloxKit.service';
import { useI18n } from '@/i18n/runtime';

const props = defineProps<{ design: KitDesign | null; cls?: KitClassView | null; catalogue?: KitCatalogue | null; useAi?: boolean }>();
const emit = defineEmits<{ (e: 'result', r: KitCreateResult): void }>();
const { t } = useI18n();

const request = ref('');
const busy = ref(false);
const error = ref('');
const last = ref<KitCreateResult | null>(null);
const steps = reactive<Record<string, number>>({});
const decalPart = ref('');
const decalId = ref('');
const learned = ref<KitClassView | null>(null);

/** The class view: given, learned from the last answer, or derived from the catalogue. */
const view = computed<KitClassView | null>(() => {
  if (props.cls) return props.cls;
  if (learned.value) return learned.value;
  const bid = props.design?.meta?.blueprint;
  const cat = props.catalogue;
  if (!bid || !cat?.classes) return null;
  const bp = cat.items.find((b) => b.id === bid);
  const c = cat.classes.find((x) => x.blueprints.includes(bid));
  if (!bp || !c) return null;
  const stats = new Set(Object.keys(bp.stats || {}));
  const intents: KitClassView['intents'] = {};
  for (const [k, v] of Object.entries(c.intents || {})) {
    const ops = v.ops.filter((o) => stats.has(o[0]));
    if (ops.length) intents[k] = { label: v.label, ops };
  }
  return { id: c.id, label: c.label, locked: c.locked, design: c.design, intents,
           design_params: Object.keys(bp.params).filter((k) => !(bp.params[k] as any).identity), decal_parts: (bp as any).decal_parts || [] };
});
const intentList = computed(() => Object.entries(view.value?.intents || {}).map(([id, v]) => ({
  id, label: v.label, ops: v.ops.map((o) => `${o[0]} ${o[1]} ${o[2]}`).join(', ') })));
const hasSteps = computed(() => Object.values(steps).some((v) => v) || !!decalId.value.trim());

watch(() => props.design?.meta?.blueprint, () => {
  for (const k of Object.keys(steps)) delete steps[k];
  for (const it of intentList.value) steps[it.id] = 0;
  decalPart.value = view.value?.decal_parts?.[0] || '';
  last.value = null;
}, { immediate: true });
watch(intentList, (l) => { for (const it of l) if (steps[it.id] === undefined) steps[it.id] = 0; });

function bump(id: string, d: number) { steps[id] = Math.max(-3, Math.min(3, (steps[id] || 0) + d)); }

function changeText(c: KitChange): string {
  if (c.what.startsWith('intent:')) {
    const parts = Object.entries(c.stats || {}).map(([k, [a, b]]) => `${k} ${a} → ${b}`).join(', ');
    const head = `${c.label || c.what.slice(7)} ${c.steps && c.steps > 0 ? '+' : ''}${c.steps ?? ''}`;
    if (c.status === 'refused') return `✖ ${head}: ${t('not allowed for this class')}`;
    return `${c.status === 'capped' ? '⚠' : '✔'} ${head}${parts ? ': ' + parts : ''}${c.reason ? ' (' + c.reason + ')' : ''}`;
  }
  if (c.what === 'images') return '🖼 ' + t('Image applied');
  return `✔ ${c.what}: ${String(c.from ?? '')} → ${String(c.to ?? '')}`;
}

async function apply(withAi: boolean) {
  if (!props.design) return;
  busy.value = true; error.value = '';
  try {
    const plan = withAi ? undefined : {
      intents: Object.fromEntries(Object.entries(steps).filter(([, v]) => v)),
      decals: decalId.value.trim() ? [{ part: decalPart.value, face: 'Front', asset: decalId.value.trim() }] : [],
    };
    const res = await robloxKit.enhance({ design: props.design, request: request.value, plan, use_ai: withAi && props.useAi !== false });
    last.value = res;
    if (res.class) learned.value = res.class;
    for (const k of Object.keys(steps)) steps[k] = 0;
    emit('result', res);
  } catch (e: any) {
    error.value = t('Enhancement failed:') + ' ' + (e?.message || e);
  } finally {
    busy.value = false;
  }
}
</script>
