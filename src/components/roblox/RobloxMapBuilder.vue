<template>
  <div class="rk-page rk-create">
    <aside class="rk-side">
      <section class="rk-card">
        <div class="rk-chips" role="tablist" :aria-label="$t('Map Builder')">
          <button type="button" role="tab" class="rk-chip" :aria-selected="mode === 'library'" :class="{ 'is-on': mode === 'library' }" data-g="maps.mode.library" @click="setMode('library')">🧩 {{ $t('From the library') }}</button>
          <button type="button" role="tab" class="rk-chip" :aria-selected="mode === 'ready'" :class="{ 'is-on': mode === 'ready' }" data-g="maps.mode.ready" @click="setMode('ready')">🗺️ {{ $t('Ready-made maps') }} <span class="rk-muted">{{ readyTotal || '' }}</span></button>
          <button type="button" role="tab" class="rk-chip" :aria-selected="mode === 'blueprint'" :class="{ 'is-on': mode === 'blueprint' }" data-g="maps.mode.blueprint" @click="setMode('blueprint')">🧱 {{ $t('Level blueprints') }}</button>
        </div>
        <p class="rk-hint" v-if="mode === 'library'">{{ $t('Describe a map and it is built from the Asset Library: real houses with breakable walls, drivable cars and tanks, flyable helicopters, trees, NPCs and weapons - each with its own tested scripts.') }}</p>
        <p class="rk-hint" v-else-if="mode === 'ready'">{{ $t('Complete maps, ready to insert into Roblox Studio, use in your game or sell. Every one is built from library assets.') }}</p>
        <p class="rk-hint" v-else>{{ $t('Obby, arena, race, city, maze and island levels laid out from parts.') }}</p>
      </section>

      <!-- 1. built from the library -->
      <template v-if="mode === 'library'">
        <section class="rk-card">
          <h3 class="rk-h">{{ $t('1. Describe the map') }}</h3>
          <textarea v-model="cPrompt" data-g="maps.prompt" class="rk-input" rows="3" maxlength="600"
                    :placeholder="$t('e.g. a war-torn town with 4 tanks and 10 houses, or a snowy village with 6 cabins')" @keydown.ctrl.enter="compose(true)" />
          <div class="rk-row">
            <label class="rk-check"><input v-model="useAi" type="checkbox" /> {{ $t('Use AI') }}</label>
            <button type="button" class="rk-btn rk-btn--primary" data-g="maps.compose" :disabled="busy" @click="compose(true)">✨ {{ $t('Build map') }}</button>
          </div>
        </section>
        <section class="rk-card">
          <h3 class="rk-h">{{ $t('2. Or choose') }}</h3>
          <div class="rk-tiles rk-tiles--maps">
            <button type="button" class="rk-tile rk-tile--map" :class="{ 'is-on': !cTheme }" @click="cTheme = ''">
              <span class="rk-tile__icon">✨</span><span class="rk-tile__name">{{ $t('From my words') }}</span>
            </button>
            <button v-for="t in themes?.themes || []" :key="t.id" type="button" class="rk-tile rk-tile--map" :class="{ 'is-on': cTheme === t.id }" :title="t.about" @click="cTheme = t.id">
              <span class="rk-tile__icon">{{ t.icon }}</span><span class="rk-tile__name">{{ t.name }}</span>
            </button>
          </div>
          <div class="rk-chips" role="group" :aria-label="$t('Size')">
            <button type="button" class="rk-chip" :class="{ 'is-on': !cSize }" @click="cSize = ''">{{ $t('Auto size') }}</button>
            <button v-for="s in themes?.sizes || []" :key="s" type="button" class="rk-chip" :class="{ 'is-on': cSize === s }" @click="cSize = s">{{ $t(sizeLabel(s)) }}</button>
          </div>
          <div class="rk-counts">
            <label v-for="k in COUNT_KEYS" :key="k" class="rk-field rk-field--inline">
              {{ $t(countLabel(k)) }}
              <input v-model.number="cCounts[k]" class="rk-input rk-input--num" type="number" min="0" :max="themes?.max_count || 40" placeholder="–" />
            </label>
          </div>
          <div class="rk-row">
            <button type="button" class="rk-btn" :disabled="busy" @click="compose(false)">🧩 {{ $t('Build with these settings') }}</button>
            <button type="button" class="rk-btn" :disabled="busy || !plan" @click="cSeed = rnd(); compose(false, true)">🎲 {{ $t('New layout') }}</button>
          </div>
          <p v-if="source" class="rk-badge-line"><span class="rk-pill">{{ source === 'ai' ? $t('Plan chosen by AI') : source.startsWith('rules') ? $t('Plan read from your words') : $t('Your settings') }}</span></p>
        </section>
      </template>

      <!-- 2. ready-made maps -->
      <section v-else-if="mode === 'ready'" class="rk-card">
        <input v-model="rq" class="rk-input" type="search" maxlength="80" data-g="maps.search" :placeholder="$t('Search: fort, island, frost...')" @input="queueReady" />
        <div class="rk-chips" role="group" :aria-label="$t('Theme')">
          <button type="button" class="rk-chip" :class="{ 'is-on': !rTheme }" @click="rTheme = ''; loadReady()">{{ $t('All') }}</button>
          <button v-for="t in themes?.themes || []" :key="t.id" type="button" class="rk-chip" :class="{ 'is-on': rTheme === t.id }" @click="rTheme = t.id; loadReady()">{{ t.icon }} {{ t.name }}</button>
        </div>
        <div class="rk-chips" role="group" :aria-label="$t('Size')">
          <button type="button" class="rk-chip" :class="{ 'is-on': !rSize }" @click="rSize = ''; loadReady()">{{ $t('Any size') }}</button>
          <button v-for="s in themes?.sizes || []" :key="s" type="button" class="rk-chip" :class="{ 'is-on': rSize === s }" @click="rSize = s; loadReady()">{{ $t(sizeLabel(s)) }}</button>
        </div>
        <p v-if="readyError" class="rk-error">{{ readyError }} <button class="rk-link" @click="loadReady">{{ $t('Retry') }}</button></p>
        <div v-if="readyLoading && !ready.length" class="rk-skel" />
        <p v-else class="rk-muted">{{ $t('{v0} maps', { v0: ready.length }) }}</p>
        <div class="rk-libgrid" role="listbox" :aria-label="$t('Ready-made maps')">
          <div v-for="m in ready" :key="m.id" class="rk-libcardwrap">
            <button type="button" role="option" class="rk-libcard" :aria-selected="picked?.id === m.id"
                    :class="{ 'is-on': picked?.id === m.id }" :title="m.description" @click="openReady(m)">
              <span class="rk-libcard__icon">{{ m.icon }}</span>
              <span class="rk-libcard__name">{{ m.name }}</span>
              <span class="rk-libcard__meta">{{ m.theme_name }} · {{ $t(sizeLabel(m.size)) }} · {{ m.grid }}</span>
            </button>
            <button type="button" class="rk-libcard__studio" :disabled="busy" :title="$t('Open in Studio')" @click="openReadyInStudio(m)">🛠 {{ $t('Open in Studio') }}</button>
          </div>
        </div>
      </section>

      <!-- 3. the level blueprints (unchanged) -->
      <template v-else>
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
      </template>
    </aside>

    <main class="rk-main">
      <div class="rk-stagecard">
        <div class="rk-stagecard__head">
          <div>
            <h2 class="rk-title">{{ design?.name || $t('Map Builder') }}</h2>
            <p class="rk-muted">{{ design?.description }}</p>
          </div>
          <button v-if="design" type="button" class="rk-btn rk-btn--primary rk-studiobtn" @click="emit('studio', design!)">🛠 {{ $t('Open in Studio') }}</button>
          <div class="rk-stats" v-if="design">
            <span class="rk-pill">{{ $t('{v0} parts', { v0: report?.parts ?? '…' }) }}</span>
            <span class="rk-pill">{{ $t('built in {v0} ms', { v0: design.meta.build_ms }) }}</span>
            <span v-if="design.meta.assets_used" class="rk-pill">{{ $t('{v0} library assets', { v0: design.meta.assets_used }) }}</span>
            <span v-if="design.meta.size_studs" class="rk-pill">{{ design.meta.size_studs }} × {{ design.meta.size_studs }} {{ $t('studs') }}</span>
            <span v-if="design.meta.checkpoints" class="rk-pill">{{ $t('{v0} checkpoints', { v0: design.meta.checkpoints }) }}</span>
            <span v-if="design.meta.orbs" class="rk-pill">{{ $t('{v0} collectibles', { v0: design.meta.orbs }) }}</span>
          </div>
        </div>
        <KitViewport :design="design" :busy="busy" :busy-text="busyText" :baseplate="0" />
        <div v-if="design?.meta?.counts" class="rk-stats rk-stats--counts">
          <span v-for="(n, k) in design.meta.counts" :key="k"><b>{{ n }}</b> {{ $t(countLabel(String(k))) }}</span>
        </div>
      </div>
      <div class="rk-grid2">
        <KitReport v-if="report" :report="report" />
        <section class="rk-card">
          <h3 class="rk-h">{{ $t('Export and publish') }}</h3>
          <div v-if="effects.length" class="rk-fxlist">
          <h4 class="rk-h">🌪 {{ $t('Animated effects') }}</h4>
          <ul>
            <li v-for="(e, i) in effects" :key="i" class="rk-row">
              <span>{{ e.icon || '✨' }} <b>{{ e.name || e.effect }}</b> · {{ e.section }} · {{ timing(e) }}</span>
              <button type="button" class="rk-btn rk-btn--small" :aria-label="$t('Remove')" @click="effects.splice(i, 1)">✕</button>
            </li>
          </ul>
          <p class="rk-muted">{{ $t('Ask for them in words: "a tornado sweeps through the city for two minutes and returns five minutes later".') }}</p>
        </div>
          <div class="rk-actions" data-g="kit.export">
            <button type="button" class="rk-btn rk-btn--primary" :disabled="!design || exporting" @click="exp('rbxmx')">⬇ {{ exporting ? $t('Preparing…') : $t('Export .rbxmx') }}</button>
            <button type="button" class="rk-btn" :disabled="!design || exporting" @click="exp('zip')">🗜 {{ $t('Kit (.zip)') }}</button>
            <button type="button" class="rk-btn" :disabled="!design || exporting" @click="exp('json')">🧾 {{ $t('Project .json') }}</button>
          </div>
          <p class="rk-hint" v-if="isLibraryMap">{{ $t('The map is one Model: ground, roads, spawns, a LightingSetup script, and every asset as its own Model with its own scripts (vehicles drive and fire, buildings can be breached, trees topple). In Roblox Studio: right-click Workspace > Insert from File, then press Play.') }}</p>
          <p class="rk-hint" v-else>{{ $t('The map is one Model with Folders (Stages, Checkpoints, KillBricks…), its scripts and a LightingSetup script. Insert it into Workspace and press Play.') }}</p>
          <label v-if="mode === 'blueprint'" class="rk-drop">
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
import { ref, computed, onMounted, shallowRef, reactive } from 'vue';
import KitViewport from './KitViewport.vue';
import KitParams from './KitParams.vue';
import KitReport from './KitReport.vue';
import {
  robloxKit, type KitCatalogue, type MapBlueprint, type KitDesign, type KitReport as Report,
  type MapThemes, type MapCatalogueEntry, type MapPlan, type MapEffect,
} from '@/services/robloxKit.service';
import { useI18n } from '@/i18n/runtime';

const emit = defineEmits<{ (e: 'studio', d: KitDesign): void; (e: 'guide', d: KitDesign): void }>();
const { t } = useI18n();
type Mode = 'library' | 'ready' | 'blueprint';
const mode = ref<Mode>('library');

// shared stage
const design = shallowRef<KitDesign | null>(null);
const report = shallowRef<Report | null>(null);
const source = ref('');
const busy = ref(false);
const busyText = ref('');
const error = ref('');
const exporting = ref(false);
const effects = ref<MapEffect[]>([]);
function timing(e: MapEffect) {
  if (e.mode === 'periodic') return t('{a}s on, back after {p}s', { a: Math.round(e.active || 0), p: Math.round(e.pause || 0) });
  if (e.mode === 'event') return t('one pass of {a}s, returns after {p}s', { a: Math.round(e.active || 0), p: Math.round(e.pause || 0) });
  return t('always on');
}
const useAi = ref(true);
const isLibraryMap = computed(() => !!design.value?.meta?.library_map);

function rnd() { return Math.floor(Math.random() * 1e6) + 1; }
const SIZE_LABELS: Record<string, string> = { small: 'Small', medium: 'Medium', large: 'Large' };
function sizeLabel(s: string) { return SIZE_LABELS[s] || s; }
const COUNT_LABELS: Record<string, string> = {
  houses: 'Houses', tanks: 'Tanks', apcs: 'APCs', cars: 'Cars', helicopters: 'Helicopters', planes: 'Planes', jets: 'Jets',
  trees: 'Trees', enemies: 'Enemies', guards: 'Guards', npcs: 'NPCs', weapons: 'Weapons', swords: 'Melee weapons',
  crates: 'Crates', barrels: 'Barrels', chests: 'Chests', lamps: 'Lamps', rocks: 'Rocks', boats: 'Boats', warships: 'Warships',
};
function countLabel(k: string) { return COUNT_LABELS[k] || k; }
const COUNT_KEYS = ['houses', 'cars', 'tanks', 'helicopters', 'planes', 'trees', 'npcs', 'enemies', 'weapons', 'crates', 'boats', 'warships'];

const themes = shallowRef<MapThemes | null>(null);
async function loadThemes() {
  try { themes.value = await robloxKit.mapThemes(); } catch { /* the picker simply stays empty; building still works */ }
}

// ---- 1. built from the library
const cPrompt = ref('');
const cTheme = ref('');
const cSize = ref('');
const cCounts = reactive<Record<string, number | ''>>({});
const cSeed = ref(rnd());
const plan = shallowRef<MapPlan | null>(null);
let ticket = 0;

function chosenCounts(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(cCounts)) if (typeof v === 'number' && v > 0) out[k] = Math.min(v, themes.value?.max_count || 40);
  return out;
}

async function compose(fromWords: boolean, keepPlan = false) {
  const mine = ++ticket;
  busy.value = true; busyText.value = t('Placing library assets…'); error.value = '';
  try {
    const counts = chosenCounts();
    const req = keepPlan && plan.value
      ? { theme: plan.value.theme, size: plan.value.size, counts: { ...plan.value.counts, ...counts }, seed: cSeed.value, use_ai: false, effects: effects.value }
      : {
          prompt: fromWords ? cPrompt.value.trim() || undefined : undefined,
          theme: cTheme.value || undefined, size: cSize.value || undefined,
          counts: Object.keys(counts).length ? counts : undefined, seed: (cSeed.value = keepPlan ? cSeed.value : rnd()), use_ai: useAi.value,
        };
    const res = await robloxKit.composeMap(req);
    if (mine !== ticket) return;
    design.value = res.design; report.value = res.report; plan.value = res.plan; cSeed.value = res.seed; source.value = res.source;
    effects.value = res.effects || [];
  } catch (e: any) {
    if (mine === ticket) error.value = t('Generation failed:') + ' ' + (e?.message || e);
  } finally { if (mine === ticket) busy.value = false; }
}

// ---- 2. ready-made maps
const ready = shallowRef<MapCatalogueEntry[]>([]);
const readyTotal = ref(0);
const readyLoading = ref(false);
const readyError = ref('');
const rq = ref('');
const rTheme = ref('');
const rSize = ref('');
const picked = shallowRef<MapCatalogueEntry | null>(null);
async function loadReady() {
  readyLoading.value = true; readyError.value = '';
  try {
    const res = await robloxKit.mapLibrary(rq.value.trim(), rTheme.value, rSize.value);
    ready.value = res.maps; readyTotal.value = res.library_size;
  } catch (e: any) { readyError.value = t('Could not reach the Roblox service.') + ' ' + (e?.message || ''); }
  finally { readyLoading.value = false; }
}
let qTimer = 0;
function queueReady() { clearTimeout(qTimer); qTimer = window.setTimeout(loadReady, 300); }
/** A ready-made map straight into Studio (it replaces what Studio holds). */
async function openReadyInStudio(m: MapCatalogueEntry) {
  if (design.value && picked.value?.id === m.id) { emit('studio', design.value); return; }
  await openReady(m);
  if (design.value && picked.value?.id === m.id) emit('studio', design.value);
}
async function openReady(m: MapCatalogueEntry) {
  picked.value = m;
  const mine = ++ticket;
  busy.value = true; busyText.value = t('Building {v0}…', { v0: m.name }); error.value = '';
  try {
    const res = await robloxKit.mapLibraryItem(m.id);
    if (mine !== ticket) return;
    design.value = res.design; report.value = res.report; source.value = '';
  } catch (e: any) {
    if (mine === ticket) error.value = t('Could not open that map:') + ' ' + (e?.message || e);
  } finally { if (mine === ticket) busy.value = false; }
}

// ---- 3. level blueprints
const catalogue = shallowRef<KitCatalogue | null>(null);
const loadError = ref('');
const bp = shallowRef<MapBlueprint | null>(null);
const prompt = ref('');
const params = ref<Record<string, any>>({});
const name = ref('');
const seed = ref(rnd());

async function load() {
  loadError.value = '';
  try { catalogue.value = await robloxKit.catalogue(); if (!bp.value) pick(catalogue.value.maps[0].id, false); }
  catch (e: any) { loadError.value = t('Could not reach the Roblox service.') + ' ' + (e?.message || ''); }
}
function pick(id: string, build = true) {
  bp.value = catalogue.value?.maps.find((m) => m.id === id) || null;
  params.value = {}; name.value = '';
  if (build) rebuild();
}
let timer = 0;
function setParam(k: string, v: unknown) { params.value = { ...params.value, [k]: v }; clearTimeout(timer); timer = window.setTimeout(rebuild, 300); }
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

function setMode(m: Mode) {
  mode.value = m;
  source.value = '';
  if (m === 'ready' && !ready.value.length) loadReady();
  if (m === 'blueprint') { if (!catalogue.value) load(); else if (bp.value && !design.value?.meta?.blueprint) rebuild(); }
}

// export: a library map is rebuilt on the server (the browser only holds a preview)
async function exp(format: 'rbxmx' | 'zip' | 'json') {
  const d = design.value;
  if (!d) return;
  exporting.value = true; error.value = '';
  try {
    let file;
    if (d.meta?.catalogue_id) file = await robloxKit.mapLibraryExport(d.meta.catalogue_id, format);
    else if (d.meta?.library_map) file = await robloxKit.composeExport(d.meta.plan, d.meta.seed, format, d.name, effects.value);
    else file = await robloxKit.export(d, format);
    robloxKit.save(file);
  } catch (e: any) { error.value = t('Export failed:') + ' ' + (e?.message || e); }
  finally { exporting.value = false; }
}

onMounted(() => {
  loadThemes();
  robloxKit.mapLibrary().then((r) => { readyTotal.value = r.library_size; }).catch(() => {});
  compose(false);
});
</script>
