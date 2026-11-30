<template>
  <div class="rk-page rk-create">
    <aside class="rk-side">
      <section class="rk-card">
        <h3 class="rk-h">{{ $t('1. Pick a level type') }}</h3>
        <div v-if="!catalogue && !loadError" class="rk-skel" />
        <p v-if="loadError" class="rk-error">{{ loadError }} <button class="rk-link" @click="load">{{ $t('Retry') }}</button></p>
        <div class="rk-tiles rk-tiles--maps">
          <button v-for="b in catalogue?.maps || []" :key="b.id" type="button" class="rk-tile rk-tile--map" :class="{ 'is-on': bp?.id === b.id }" @click="pick(b.id)">
            <span class="rk-tile__icon">{{ b.icon }}</span>
            <span class="rk-tile__name">{{ b.name.replace(/ \(.*\)/, '') }}</span>
          </button>
        </div>
        <p v-if="bp" class="rk-hint">{{ bp.description }}</p>
      </section>

      <section class="rk-card">
        <h3 class="rk-h">{{ $t('2. Describe the level') }}</h3>
        <textarea v-model="prompt" data-g="kit.prompt" class="rk-input" rows="3" maxlength="600"
                  :placeholder="$t('e.g. a spooky maze with fog, or a hard neon obby with 30 stages')" @keydown.ctrl.enter="generate" />
        <div class="rk-row">
          <label class="rk-check"><input v-model="useAi" type="checkbox" /> {{ $t('Use AI') }}</label>
          <button type="button" class="rk-btn rk-btn--primary" data-g="kit.generate" :disabled="busy || !bp" @click="generate">✨ {{ $t('Generate map') }}</button>
        </div>
        <p v-if="source" class="rk-badge-line"><span class="rk-pill">{{ source === 'ai' ? $t('Settings chosen by AI') : source.startsWith('rules') ? $t('Settings read from your words (AI unavailable)') : $t('Your settings') }}</span></p>
      </section>

      <section v-if="bp" class="rk-card">
        <h3 class="rk-h">{{ $t('3. Settings') }}</h3>
        <KitParams :schema="bp.params" :model="params" :themes="catalogue?.themes" @update="setParam" />
        <div class="rk-row">
          <label class="rk-field rk-field--inline">{{ $t('Name') }} <input v-model="name" class="rk-input" maxlength="50" @change="rebuild" /></label>
          <button type="button" class="rk-btn" data-g="kit.seed" @click="seed = rnd(); rebuild()">🎲 {{ $t('New layout') }}</button>
        </div>
        <p class="rk-muted">{{ $t('Seed') }} {{ seed }} · {{ $t('the same seed always builds the same map') }}</p>
      </section>

      <section v-if="bp" class="rk-card">
        <h3 class="rk-h">{{ $t('Standards this map follows') }}</h3>
        <ul class="rk-standards">
          <li v-for="s in bp.standards" :key="s">✓ {{ s }}</li>
        </ul>
      </section>
    </aside>

    <main class="rk-main">
      <div class="rk-stagecard">
        <div class="rk-stagecard__head">
          <div>
            <h2 class="rk-title">{{ design?.name || $t('Map Builder') }}</h2>
            <p class="rk-muted">{{ design?.description }}</p>
          </div>
          <div class="rk-stats" v-if="design">
            <span class="rk-pill">{{ $t('{v0} parts', { v0: report?.parts ?? '…' }) }}</span>
            <span class="rk-pill">{{ $t('built in {v0} ms', { v0: design.meta.build_ms }) }}</span>
            <span v-if="design.meta.checkpoints" class="rk-pill">{{ $t('{v0} checkpoints', { v0: design.meta.checkpoints }) }}</span>
            <span v-if="design.meta.orbs" class="rk-pill">{{ $t('{v0} collectibles', { v0: design.meta.orbs }) }}</span>
          </div>
        </div>
        <KitViewport :design="design" :busy="busy" :busy-text="busyText" :baseplate="0" />
      </div>
      <div class="rk-grid2">
        <KitReport v-if="report" :report="report" />
        <section class="rk-card">
          <h3 class="rk-h">{{ $t('4. Export and publish') }}</h3>
          <div class="rk-actions" data-g="kit.export">
            <button type="button" class="rk-btn rk-btn--primary" :disabled="!design" @click="exp('rbxmx')">⬇ {{ $t('Export .rbxmx') }}</button>
            <button type="button" class="rk-btn" :disabled="!design" @click="exp('zip')">🗜 {{ $t('Kit (.zip)') }}</button>
            <button type="button" class="rk-btn" :disabled="!design" @click="exp('json')">🧾 {{ $t('Project .json') }}</button>
          </div>
          <p class="rk-hint">{{ $t('The map is one Model with Folders (Stages, Checkpoints, KillBricks…), its scripts and a LightingSetup script. Insert it into Workspace and press Play.') }}</p>
          <label class="rk-drop">
            <input type="file" accept=".rbxmx,.json" @change="onFile" />
            <span>📂 {{ $t('Open a map (.rbxmx or .json)') }}</span>
          </label>
          <div class="rk-actions">
            <button type="button" class="rk-btn" :disabled="!design" @click="emit('studio', design!)">🛠 {{ $t('Open in Studio') }}</button>
            <button type="button" class="rk-btn rk-btn--accent" :disabled="!design" @click="emit('guide', design!)">🚀 {{ $t('Publish & earn guide') }}</button>
          </div>
        </section>
      </div>
      <p v-if="error" class="rk-error" role="alert">{{ error }}</p>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, shallowRef } from 'vue';
import KitViewport from './KitViewport.vue';
import KitParams from './KitParams.vue';
import KitReport from './KitReport.vue';
import { robloxKit, type KitCatalogue, type MapBlueprint, type KitDesign, type KitReport as Report } from '@/services/robloxKit.service';
import { useI18n } from '@/i18n/runtime';

const emit = defineEmits<{ (e: 'studio', d: KitDesign): void; (e: 'guide', d: KitDesign): void }>();
const { t } = useI18n();
const catalogue = shallowRef<KitCatalogue | null>(null);
const loadError = ref('');
const bp = shallowRef<MapBlueprint | null>(null);
const prompt = ref('');
const useAi = ref(true);
const params = ref<Record<string, any>>({});
const name = ref('');
const seed = ref(rnd());
const design = shallowRef<KitDesign | null>(null);
const report = shallowRef<Report | null>(null);
const source = ref('');
const busy = ref(false);
const busyText = ref('');
const error = ref('');

function rnd() { return Math.floor(Math.random() * 1e6) + 1; }

async function load() {
  loadError.value = '';
  try { catalogue.value = await robloxKit.catalogue(); pick(catalogue.value.maps[0].id); }
  catch (e: any) { loadError.value = t('Could not reach the Roblox service.') + ' ' + (e?.message || ''); }
}

function pick(id: string) {
  bp.value = catalogue.value?.maps.find((m) => m.id === id) || null;
  params.value = {}; name.value = '';
  rebuild();
}

let timer = 0;
function setParam(k: string, v: unknown) { params.value = { ...params.value, [k]: v }; clearTimeout(timer); timer = window.setTimeout(rebuild, 300); }

let ticket = 0;
async function run(req: Parameters<typeof robloxKit.map>[0], label: string) {
  const mine = ++ticket;
  busy.value = true; busyText.value = label; error.value = '';
  try {
    const res = await robloxKit.map(req);
    if (mine !== ticket) return;
    design.value = res.design; report.value = res.report; source.value = res.source;
    params.value = { ...(res.design.meta.params || {}) };
    name.value = res.design.name;
    if (res.blueprint !== bp.value?.id) bp.value = catalogue.value?.maps.find((m) => m.id === res.blueprint) || bp.value;
  } catch (e: any) {
    if (mine === ticket) error.value = t('Generation failed:') + ' ' + (e?.message || e);
  } finally { if (mine === ticket) busy.value = false; }
}

function rebuild() {
  if (!bp.value) return;
  run({ blueprint: bp.value.id, params: params.value, seed: seed.value, name: name.value || undefined, use_ai: false }, t('Laying out the level…'));
}
function generate() {
  if (!prompt.value.trim()) return rebuild();
  params.value = {}; name.value = ''; seed.value = rnd();
  run({ prompt: prompt.value, seed: seed.value, use_ai: useAi.value }, useAi.value ? t('The AI is choosing the settings…') : t('Laying out the level…'));
}
async function exp(format: 'rbxmx' | 'zip' | 'json') {
  if (!design.value) return;
  try { robloxKit.save(await robloxKit.export(design.value, format)); } catch (e: any) { error.value = t('Export failed:') + ' ' + (e?.message || e); }
}
async function onFile(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const res = await robloxKit.import(await file.text());
    design.value = res.design; report.value = res.report; source.value = 'import';
  } catch (e: any) { error.value = t('Could not open that file:') + ' ' + (e?.message || e); }
}
onMounted(load);
</script>
