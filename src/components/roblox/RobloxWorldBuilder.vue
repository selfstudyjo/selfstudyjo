<template>
  <div class="rk-page rk-create">
    <aside class="rk-side">
      <section class="rk-card">
        <h3 class="rk-h">🌍 {{ $t('World Builder') }}</h3>
        <p class="rk-hint">{{ $t('A full map made of several sub-maps that all exist at once in one game: an island, a farm, a city, a town... side by side, joined by roads and bridges, with one sky and one ocean.') }}</p>
      </section>

      <section class="rk-card">
        <h3 class="rk-h">{{ $t('1. Describe the whole world') }}</h3>
        <textarea v-model="wPrompt" class="rk-input" rows="3" maxlength="800" data-g="world.prompt"
                  :placeholder="$t('e.g. a tropical island with 4 boats, a farm, and a big city with 6 cars next to a snowy village')"
                  @keydown.ctrl.enter="buildFromWords" />
        <div class="rk-row">
          <label class="rk-check"><input v-model="useAi" type="checkbox" /> {{ $t('Use AI') }}</label>
          <button type="button" class="rk-btn rk-btn--primary" :disabled="busy || !wPrompt.trim()" data-g="world.compose" @click="buildFromWords">✨ {{ $t('Build world') }}</button>
        </div>
      </section>

      <section class="rk-card">
        <h3 class="rk-h">{{ $t('2. Sub-maps') }} <span class="rk-muted">{{ sections.length }} / {{ maxSections }}</span></h3>
        <p v-if="!sections.length" class="rk-muted">{{ $t('No sub-maps yet. Describe the world above, or add them one by one below.') }}</p>
        <ol class="wb-list">
          <li v-for="(s, i) in sections" :key="i" class="wb-sec" :class="{ 'is-open': openIdx === i }">
            <div class="wb-sec__head">
              <span class="wb-sec__icon">{{ themeIcon(themeOf(s)) }}</span>
              <input v-model="s.label" class="rk-input wb-sec__name" maxlength="40" :aria-label="$t('Name')" :placeholder="themeName(themeOf(s))" />
              <span class="rk-pill wb-sec__src">{{ $t(sourceLabel(s)) }}</span>
            </div>
            <p class="rk-muted wb-sec__meta">{{ themeName(themeOf(s)) }} · {{ $t(sizeLabel(sizeOf(s))) }}<template v-if="s.placed"> · {{ placedText(s) }}</template></p>
            <div class="rk-row wb-sec__tools">
              <button type="button" class="rk-btn rk-btn--sm" @click="openIdx = openIdx === i ? -1 : i">✏️ {{ $t('Edit') }}</button>
              <button type="button" class="rk-btn rk-btn--sm" :disabled="i === 0" :aria-label="$t('Move up')" @click="move(i, -1)">↑</button>
              <button type="button" class="rk-btn rk-btn--sm" :disabled="i === sections.length - 1" :aria-label="$t('Move down')" @click="move(i, 1)">↓</button>
              <button type="button" class="rk-btn rk-btn--sm" :aria-label="$t('Remove')" @click="remove(i)">🗑</button>
            </div>
            <div v-if="openIdx === i" class="wb-edit">
              <div class="rk-chips" role="group" :aria-label="$t('Theme')">
                <button v-for="t in themes?.themes || []" :key="t.id" type="button" class="rk-chip" :class="{ 'is-on': themeOf(s) === t.id }" @click="setPlan(s, { theme: t.id })">{{ t.icon }} {{ t.name }}</button>
              </div>
              <div class="rk-chips" role="group" :aria-label="$t('Size')">
                <button v-for="z in themes?.sizes || []" :key="z" type="button" class="rk-chip" :class="{ 'is-on': sizeOf(s) === z }" @click="setPlan(s, { size: z })">{{ $t(sizeLabel(z)) }}</button>
              </div>
              <div class="rk-counts">
                <label v-for="k in COUNT_KEYS" :key="k" class="rk-field rk-field--inline">
                  {{ $t(countLabel(k)) }}
                  <input class="rk-input rk-input--num" type="number" min="0" :max="themes?.max_count || 40" placeholder="–"
                         :value="countsOf(s)[k] ?? ''" @change="setCount(s, k, ($event.target as HTMLInputElement).value)" />
                </label>
              </div>
              <div class="rk-row">
                <button type="button" class="rk-btn" @click="newLayout(s)">🎲 {{ $t('New layout') }}</button>
                <button type="button" class="rk-btn rk-btn--primary" :disabled="busy" @click="build()">🔄 {{ $t('Rebuild world') }}</button>
              </div>
            </div>
          </li>
        </ol>
      </section>

      <section class="rk-card">
        <h3 class="rk-h">{{ $t('3. Add a sub-map') }}</h3>
        <div class="rk-chips" role="tablist">
          <button type="button" role="tab" class="rk-chip" :class="{ 'is-on': addMode === 'library' }" :aria-selected="addMode === 'library'" @click="addMode = 'library'; ensureReady()">🗺️ {{ $t('From the library') }}</button>
          <button type="button" role="tab" class="rk-chip" :class="{ 'is-on': addMode === 'custom' }" :aria-selected="addMode === 'custom'" @click="addMode = 'custom'">🧩 {{ $t('Custom') }}</button>
          <button type="button" role="tab" class="rk-chip" :class="{ 'is-on': addMode === 'words' }" :aria-selected="addMode === 'words'" @click="addMode = 'words'">✨ {{ $t('From words') }}</button>
        </div>
        <template v-if="addMode === 'library'">
          <p class="rk-hint">{{ $t('Pick a ready-made map; you can change its theme, size, counts or layout afterwards with Edit.') }}</p>
          <input v-model="rq" class="rk-input" type="search" maxlength="80" :placeholder="$t('Search: fort, island, frost...')" @input="queueReady" />
          <p v-if="readyError" class="rk-error">{{ readyError }} <button class="rk-link" @click="loadReady">{{ $t('Retry') }}</button></p>
          <div class="rk-libgrid wb-lib" role="listbox" :aria-label="$t('Ready-made maps')">
            <div v-for="m in ready" :key="m.id" class="rk-libcardwrap">
              <button type="button" role="option" :aria-selected="false" class="rk-libcard" :title="m.description"
                      :disabled="full" @click="add({ map_id: m.id, label: m.name })">
                <span class="rk-libcard__icon">{{ m.icon }}</span>
                <span class="rk-libcard__name">{{ m.name }}</span>
                <span class="rk-libcard__meta">{{ m.theme_name }} · {{ $t(sizeLabel(m.size)) }}</span>
              </button>
              <button type="button" class="rk-libcard__studio" :disabled="busy" :title="$t('Open in Studio')" @click="mapInStudio(m)">🛠 {{ $t('Open in Studio') }}</button>
            </div>
          </div>
        </template>
        <template v-else-if="addMode === 'custom'">
          <div class="rk-tiles rk-tiles--maps">
            <button v-for="t in themes?.themes || []" :key="t.id" type="button" class="rk-tile rk-tile--map" :disabled="full" :title="t.about"
                    @click="add({ theme: t.id, size: 'medium', label: t.name })">
              <span class="rk-tile__icon">{{ t.icon }}</span><span class="rk-tile__name">{{ t.name }}</span>
            </button>
          </div>
        </template>
        <template v-else>
          <textarea v-model="addPrompt" class="rk-input" rows="2" maxlength="400" :placeholder="$t('e.g. a war-torn town with 4 tanks')" />
          <button type="button" class="rk-btn" :disabled="full || !addPrompt.trim()" @click="add({ prompt: addPrompt.trim() }); addPrompt = ''">➕ {{ $t('Add') }}</button>
        </template>
        <p v-if="full" class="rk-muted">{{ $t('A world holds up to {v0} sub-maps.', { v0: maxSections }) }}</p>
      </section>

      <section class="rk-card">
        <h3 class="rk-h">{{ $t('4. Arrange') }}</h3>
        <div class="rk-chips" role="group" :aria-label="$t('Layout')">
          <button type="button" class="rk-chip" :class="{ 'is-on': layout === 'grid' }" @click="layout = 'grid'">▦ {{ $t('Grid') }}</button>
          <button type="button" class="rk-chip" :class="{ 'is-on': layout === 'row' }" @click="layout = 'row'">▭ {{ $t('In a row') }}</button>
        </div>
        <h4 class="rk-h">{{ $t('Connections between sub-maps') }}</h4>
        <div class="rk-chips" role="group" :aria-label="$t('Connections between sub-maps')">
          <button v-for="o in LINK_OPTIONS" :key="o.id" type="button" class="rk-chip" :class="{ 'is-on': links === o.id }" :title="$t(o.hint)" @click="links = o.id">{{ o.icon }} {{ $t(o.label) }}</button>
        </div>
        <p class="rk-hint">{{ $t('Random picks a mix: at sea high bridges (ships pass under), harbours, land bridges, mountain passes or open water; on land roads, mountain passes or a river with a bridge.') }}</p>
        <h4 class="rk-h">{{ $t('Player loadout') }}</h4>
        <p class="rk-hint">{{ $t('Weapons every player starts with (they fire, aim and swing in the game). Ask in words - "equip the player with a machine gun and a sword" - or add them here.') }}</p>
        <div class="rk-chips" role="group" :aria-label="$t('Player loadout')">
          <span v-for="(g, i) in loadout" :key="(g.id || g.identity || g.blueprint) + i" class="rk-chip is-on">
            {{ g.name || $t(weaponLabel(g.identity || g.blueprint)) }}
            <button type="button" class="rk-chip__x" :aria-label="$t('Remove')" @click="loadout = loadout.filter((_, j) => j !== i)">✕</button>
          </span>
          <span v-if="!loadout.length" class="rk-muted">{{ $t('No weapons yet.') }}</span>
        </div>
        <div class="rk-row">
          <select v-model="addWeapon" class="rk-input" :aria-label="$t('Add a weapon')" :disabled="loadout.length >= 6">
            <option value="">{{ $t('Add a weapon…') }}</option>
            <option v-for="w in WEAPONS" :key="w.id" :value="w.id">{{ $t(w.label) }}</option>
          </select>
          <button type="button" class="rk-btn" :disabled="!addWeapon || loadout.length >= 6" @click="pushWeapon">➕ {{ $t('Add') }}</button>
        </div>
        <label class="rk-check"><input v-model="clouds" type="checkbox" /> {{ $t('Clouds in the sky') }}</label>
        <label class="rk-check"><input v-model="nukes" type="checkbox" /> ☢ {{ $t('Nuclear weapons (a silo; M opens the map, N targets a strike)') }}</label>
        <p v-if="nukes && nukeSites.length" class="rk-note">☢ {{ $t('Nuclear silos in') }}: {{ nukeSites.join(', ') }}</p>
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
        <label class="rk-field">{{ $t('World name') }} <input v-model="worldName" class="rk-input" maxlength="50" /></label>
        <div class="rk-row">
          <button type="button" class="rk-btn rk-btn--primary" :disabled="busy || !sections.length" data-g="world.build" @click="build()">🌍 {{ $t('Build world') }}</button>
          <button type="button" class="rk-btn" :disabled="busy || !sections.length" @click="reroll">🎲 {{ $t('New layouts') }}</button>
        </div>
      </section>
    </aside>

    <main class="rk-main">
      <div class="rk-stagecard">
        <div class="rk-stagecard__head">
          <div>
            <h2 class="rk-title">{{ design?.name || $t('World Builder') }}</h2>
            <p class="rk-muted">{{ design?.description }}</p>
          </div>
          <button v-if="design" type="button" class="rk-btn rk-btn--primary rk-studiobtn" @click="emit('studio', design!)">🛠 {{ $t('Open in Studio') }}</button>
          <div v-if="design" class="rk-stats">
            <span class="rk-pill">{{ $t('{v0} sub-maps', { v0: design.meta.sections?.length || 0 }) }}</span>
            <span class="rk-pill">{{ $t('{v0} parts', { v0: design.meta.parts ?? report?.parts ?? '…' }) }}</span>
            <span class="rk-pill">{{ $t('built in {v0} ms', { v0: design.meta.build_ms }) }}</span>
            <span v-if="design.meta.size_studs" class="rk-pill">{{ design.meta.size_studs }} × {{ design.meta.size_studs }} {{ $t('studs') }}</span>
            <span v-if="linkKinds.length" class="rk-pill">{{ linkSummary }}</span>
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
          <div class="rk-actions">
            <button type="button" class="rk-btn rk-btn--primary" :disabled="!design" @click="emit('studio', design!)">🛠 {{ $t('Open in Studio') }}</button>
            <button type="button" class="rk-btn" :disabled="!design || exporting" @click="exp('rbxmx')">⬇ {{ exporting ? $t('Preparing…') : $t('Export .rbxmx') }}</button>
            <button type="button" class="rk-btn" :disabled="!design || exporting" @click="exp('zip')">🗜 {{ $t('Kit (.zip)') }}</button>
            <button type="button" class="rk-btn" :disabled="!design || exporting" @click="exp('json')">🧾 {{ $t('Project .json') }}</button>
          </div>
          <p class="rk-hint">{{ $t('The world is one Model: each sub-map is its own Model (with its ground, roads, assets and scripts), plus the roads and bridges between them, one ocean and one LightingSetup script. In Roblox Studio: right-click Workspace > Insert from File, then press Play.') }}</p>
          <div class="rk-actions">
            <button type="button" class="rk-btn rk-btn--accent" :disabled="!design" @click="emit('guide', design!)">🚀 {{ $t('Publish & earn guide') }}</button>
          </div>
        </section>
      </div>
      <p v-if="error" class="rk-error" role="alert">{{ error }}</p>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, shallowRef, computed, onMounted } from 'vue';
import KitViewport from './KitViewport.vue';
import KitReport from './KitReport.vue';
import { robloxKit, type KitDesign, type KitReport as Report, type MapThemes, type MapCatalogueEntry, type WorldSection, type MapPlan, type WorldLink, type WorldLoadoutItem, type MapEffect } from '@/services/robloxKit.service';
import { useI18n } from '@/i18n/runtime';

const emit = defineEmits<{ (e: 'guide', d: KitDesign): void; (e: 'studio', d: KitDesign): void }>();
const { t } = useI18n();

const themes = shallowRef<MapThemes | null>(null);
const sections = ref<WorldSection[]>([]);
const maxSections = ref(8);
const full = computed(() => sections.value.length >= maxSections.value);
const openIdx = ref(-1);
const layout = ref<'grid' | 'row'>('grid');
const links = ref<WorldLink>('random');
const linkKinds = ref<string[]>([]);
const LINK_OPTIONS: Array<{ id: WorldLink; icon: string; label: string; hint: string }> = [
  { id: 'random', icon: '🎲', label: 'Random', hint: 'A different connection between each pair of sub-maps' },
  { id: 'bridge', icon: '🌉', label: 'Bridges', hint: 'High, wide bridges with ramps; boats and ships pass under' },
  { id: 'harbour', icon: '⚓', label: 'Harbours', hint: 'Piers with boats on both shores and open water between' },
  { id: 'land', icon: '🌳', label: 'Land', hint: 'A strip of dry land with a road' },
  { id: 'mountain', icon: '⛰️', label: 'Mountains', hint: 'A ridge of rock with a pass road through it' },
  { id: 'water', icon: '🌊', label: 'Open water', hint: 'Only sea between them: sail or swim across' },
  { id: 'river', icon: '🏞️', label: 'Rivers', hint: 'Inland worlds: a river with a bridge over it' },
];
const LINK_NAMES: Record<string, string> = { bridge: 'bridge', harbour: 'harbour', land: 'land', mountain: 'mountain', water: 'open water', road: 'road', river: 'river' };
const linkSummary = computed(() => {
  const n: Record<string, number> = {};
  for (const k of linkKinds.value) n[k] = (n[k] || 0) + 1;
  return Object.entries(n).map(([k, c]) => `${c} ${t(LINK_NAMES[k] || k)}`).join(' · ');
});
const worldName = ref('');
const seed = ref(rnd());
const wPrompt = ref('');
const addPrompt = ref('');
const addMode = ref<'library' | 'custom' | 'words'>('library');
const useAi = ref(true);
const design = shallowRef<KitDesign | null>(null);
const report = shallowRef<Report | null>(null);
const busy = ref(false);
const busyText = ref('');
const exporting = ref(false);
const error = ref('');

function rnd() { return Math.floor(Math.random() * 1e6) + 1; }
const SIZE_LABELS: Record<string, string> = { small: 'Small', medium: 'Medium', large: 'Large' };
function sizeLabel(s: string) { return SIZE_LABELS[s] || s; }
const COUNT_LABELS: Record<string, string> = {
  houses: 'Houses', tanks: 'Tanks', apcs: 'APCs', cars: 'Cars', helicopters: 'Helicopters', planes: 'Planes', jets: 'Jets',
  trees: 'Trees', enemies: 'Enemies', guards: 'Guards', npcs: 'NPCs', weapons: 'Weapons', swords: 'Melee weapons',
  crates: 'Crates', barrels: 'Barrels', chests: 'Chests', lamps: 'Lamps', rocks: 'Rocks', boats: 'Boats', warships: 'Warships',
  skyscrapers: 'Skyscrapers', hospitals: 'Hospitals', armories: 'Armouries', lots: 'Empty plots',
};
/** Weapons a player can start with: [library blueprint, identity]. */
const WEAPONS: { id: string; label: string; blueprint: string; identity: string | null }[] = [
  { id: 'lmg', label: 'Machine gun', blueprint: 'blaster', identity: 'lmg' }, { id: 'pistol', label: 'Pistol', blueprint: 'blaster', identity: 'pistol' },
  { id: 'rifle', label: 'Rifle', blueprint: 'blaster', identity: 'rifle' }, { id: 'smg', label: 'SMG', blueprint: 'blaster', identity: 'smg' },
  { id: 'shotgun', label: 'Shotgun', blueprint: 'blaster', identity: 'shotgun' }, { id: 'sniper', label: 'Sniper rifle', blueprint: 'blaster', identity: 'sniper' },
  { id: 'rpg', label: 'Rocket launcher', blueprint: 'blaster', identity: 'rpg' }, { id: 'blaster', label: 'Laser blaster', blueprint: 'blaster', identity: 'blaster' },
  { id: 'straight', label: 'Sword', blueprint: 'sword', identity: 'straight' }, { id: 'katana', label: 'Katana', blueprint: 'sword', identity: 'katana' },
  { id: 'hammer', label: 'Hammer', blueprint: 'sword', identity: 'hammer' }, { id: 'axe', label: 'Axe', blueprint: 'sword', identity: 'axe' },
  { id: 'spear', label: 'Spear', blueprint: 'sword', identity: 'spear' }, { id: 'grenade', label: 'Grenades', blueprint: 'grenade', identity: null },
];
function weaponLabel(id: string) { return WEAPONS.find((w) => w.id === id)?.label || id; }
const loadout = ref<WorldLoadoutItem[]>([]);
const clouds = ref(false);
const nukes = ref(false);
const nukeSites = ref<string[]>([]);
const nukeThemes = ref<string[]>([]);
const effects = ref<MapEffect[]>([]);
function timing(e: MapEffect) {
  if (e.mode === 'periodic') return t('{a}s on, back after {p}s', { a: Math.round(e.active || 0), p: Math.round(e.pause || 0) });
  if (e.mode === 'event') return t('one pass of {a}s, returns after {p}s', { a: Math.round(e.active || 0), p: Math.round(e.pause || 0) });
  return t('always on');
}
const addWeapon = ref('');
function pushWeapon() {
  const w = WEAPONS.find((x) => x.id === addWeapon.value);
  if (!w || loadout.value.length >= 6) return;
  loadout.value = [...loadout.value, { blueprint: w.blueprint, identity: w.identity }];
  addWeapon.value = '';
  if (sections.value.length) build();
}
function countLabel(k: string) { return COUNT_LABELS[k] || k; }
const COUNT_KEYS = ['houses', 'skyscrapers', 'cars', 'tanks', 'helicopters', 'planes', 'trees', 'npcs', 'enemies', 'weapons', 'boats', 'warships', 'hospitals', 'armories', 'lots'];
const SOURCE_LABELS: Record<string, string> = {
  library: 'Library', 'library-edited': 'Library, edited', ai: 'AI', rules: 'From words', manual: 'Custom', saved: 'Edited', edited: 'Edited', new: 'New',
};
function sourceLabel(s: WorldSection) { return SOURCE_LABELS[s.source || (s.map_id ? 'library' : s.prompt ? 'rules' : 'new')] || 'Custom'; }

function themeOf(s: WorldSection) { return s.plan?.theme || s.theme || 'town'; }
function sizeOf(s: WorldSection) { return s.plan?.size || s.size || 'medium'; }
function countsOf(s: WorldSection): Record<string, number> { return s.plan?.counts || s.counts || {}; }
function themeIcon(id: string) { return themes.value?.themes.find((x) => x.id === id)?.icon || '🗺️'; }
function themeName(id: string) { return themes.value?.themes.find((x) => x.id === id)?.name || id; }
function placedText(s: WorldSection) {
  return Object.entries(s.placed || {}).slice(0, 4).map(([k, n]) => `${n} ${t(countLabel(k)).toLowerCase()}`).join(', ');
}

/** An edit turns the section into a plan of its own (kept as is by the service). */
function ensurePlan(s: WorldSection): MapPlan {
  if (!s.plan) s.plan = { theme: themeOf(s), size: sizeOf(s), counts: { ...countsOf(s) } };
  return s.plan;
}
function setPlan(s: WorldSection, change: Partial<MapPlan>) {
  const p = ensurePlan(s);
  Object.assign(p, change);
  s.source = s.map_id ? 'library-edited' : 'edited';
  delete s.prompt;
}
function setCount(s: WorldSection, k: string, raw: string) {
  const p = ensurePlan(s);
  const n = Math.max(0, Math.min(themes.value?.max_count || 40, Math.floor(Number(raw) || 0)));
  const counts = { ...(p.counts || {}) };
  if (n > 0) counts[k] = n; else delete counts[k];
  setPlan(s, { counts });
}
function newLayout(s: WorldSection) { ensurePlan(s); s.seed = rnd(); s.source = s.map_id ? 'library-edited' : 'edited'; build(); }
function move(i: number, d: number) {
  const list = sections.value.slice();
  const [x] = list.splice(i, 1);
  list.splice(i + d, 0, x);
  sections.value = list;
  openIdx.value = -1;
}
function remove(i: number) { sections.value = sections.value.filter((_, j) => j !== i); openIdx.value = -1; if (sections.value.length) build(); else { design.value = null; report.value = null; } }
function add(s: WorldSection) {
  if (full.value) return;
  sections.value = [...sections.value, { ...s, source: s.map_id ? 'library' : s.prompt ? 'rules' : 'manual' }];
  build();
}
function reroll() {
  sections.value = sections.value.map((s) => ({ ...s, plan: s.plan || { theme: themeOf(s), size: sizeOf(s), counts: { ...countsOf(s) } }, seed: rnd() }));
  build();
}

let ticket = 0;
async function run(req: Parameters<typeof robloxKit.composeWorld>[0], label: string) {
  const mine = ++ticket;
  busy.value = true; busyText.value = label; error.value = '';
  try {
    const res = await robloxKit.composeWorld(req);
    if (mine !== ticket) return;
    design.value = res.design; report.value = res.report; sections.value = res.sections; seed.value = res.seed;
    linkKinds.value = res.link_kinds || [];
    loadout.value = res.loadout || [];
    clouds.value = !!res.clouds;
    nukes.value = !!res.nukes;
    nukeSites.value = res.nuke_sites || [];
    nukeThemes.value = res.nuke_themes || [];
    effects.value = res.effects || [];
    maxSections.value = res.max_sections || 8;
  } catch (e: any) {
    if (mine === ticket) error.value = t('Generation failed:') + ' ' + (e?.message || e);
  } finally { if (mine === ticket) busy.value = false; }
}
function buildFromWords() {
  if (!wPrompt.value.trim()) return;
  openIdx.value = -1;
  run({ prompt: wPrompt.value.trim(), layout: layout.value, seed: (seed.value = rnd()), use_ai: useAi.value, name: worldName.value || undefined, links: links.value },
    useAi.value ? t('The AI is planning each sub-map…') : t('Placing library assets…'));
}
function build() {
  if (!sections.value.length) return;
  run({ sections: sections.value, layout: layout.value, seed: seed.value, use_ai: useAi.value, name: worldName.value || undefined, links: links.value,
    loadout: loadout.value, clouds: clouds.value, effects: effects.value, nukes: nukes.value, nuke_sites: nukeThemes.value }, t('Placing library assets…'));
}

// ready-made maps for "add from the library"
const ready = shallowRef<MapCatalogueEntry[]>([]);
const rq = ref('');
const readyError = ref('');
async function loadReady() {
  readyError.value = '';
  try { ready.value = (await robloxKit.mapLibrary(rq.value.trim())).maps; }
  catch (e: any) { readyError.value = t('Could not reach the Roblox service.') + ' ' + (e?.message || ''); }
}
/** One ready-made map on its own, straight into Studio. */
async function mapInStudio(m: MapCatalogueEntry) {
  busy.value = true; busyText.value = t('Building {v0}…', { v0: m.name });
  try { const res = await robloxKit.mapLibraryItem(m.id); emit('studio', res.design); }
  catch (e: any) { error.value = t('Could not open that map:') + ' ' + (e?.message || e); }
  finally { busy.value = false; }
}
function ensureReady() { if (!ready.value.length) loadReady(); }
let qTimer = 0;
function queueReady() { clearTimeout(qTimer); qTimer = window.setTimeout(loadReady, 300); }

async function exp(format: 'rbxmx' | 'zip' | 'json') {
  if (!design.value) return;
  exporting.value = true; error.value = '';
  try { robloxKit.save(await robloxKit.worldExport(sections.value, seed.value, layout.value, format, worldName.value || undefined, links.value, loadout.value, clouds.value, effects.value, nukes.value, nukeThemes.value)); }
  catch (e: any) { error.value = t('Export failed:') + ' ' + (e?.message || e); }
  finally { exporting.value = false; }
}

onMounted(async () => {
  try { themes.value = await robloxKit.mapThemes(); } catch { /* pickers stay empty; building still works */ }
  ensureReady();
});
</script>

<style scoped>
.wb-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
.wb-sec { border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14); border-radius: 10px; padding: 0.5rem 0.6rem; min-width: 0; }
.wb-sec.is-open { border-color: var(--sfs-accent, #667eea); }
.wb-sec__head { display: flex; align-items: center; gap: 0.4rem; min-width: 0; }
.wb-sec__icon { font-size: 1.2rem; flex: none; }
.wb-sec__name { flex: 1 1 auto; min-width: 0; }
.wb-sec__src { flex: none; }
.wb-sec__meta { margin: 0.25rem 0; overflow-wrap: anywhere; }
.wb-sec__tools { flex-wrap: wrap; gap: 0.3rem; }
.wb-edit { margin-top: 0.4rem; display: grid; gap: 0.4rem; min-width: 0; }
.wb-lib { max-height: min(44dvh, 26rem); overflow-y: auto; }
</style>
