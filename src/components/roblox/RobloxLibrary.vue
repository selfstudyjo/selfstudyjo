<template>
  <div class="rk-page rk-library">
    <aside class="rk-side">
      <section class="rk-card">
        <h3 class="rk-h">📚 {{ $t('Asset Library') }}</h3>
        <p class="rk-hint">{{ $t('{v0} ready-to-use Roblox assets. Every one carries its own tested scripts and passes the quality check.', { v0: page?.library_size || '1,000+' }) }}</p>
        <input v-model="q" class="rk-input" type="search" maxlength="120" data-g="lib.search"
               :placeholder="$t('Search: katana, police car, rain, double door...')" @input="queueSearch" />
        <div class="rk-chips" role="group" :aria-label="$t('Category')">
          <button type="button" class="rk-chip" :class="{ 'is-on': !category }" @click="setCategory('')">{{ $t('All') }}</button>
          <button v-for="(n, c) in page?.categories || {}" :key="c" type="button" class="rk-chip" :class="{ 'is-on': category === c }" @click="setCategory(String(c))">
            {{ $t(String(c)) }} <span class="rk-muted">{{ n }}</span>
          </button>
        </div>
        <div class="rk-rarities">
          <button type="button" class="rk-rarity" :class="{ 'is-on': !rarity }" :style="{ '--rk-rar': '#9aa4b8' }" @click="setRarity('')">{{ $t('Any rarity') }}</button>
          <button v-for="r in rarities" :key="r" type="button" class="rk-rarity" :class="{ 'is-on': rarity === r }" :style="{ '--rk-rar': accent(r) }" @click="setRarity(r)">{{ $t(r) }}</button>
        </div>
      </section>
      <section class="rk-card">
        <div v-if="loading && !items.length" class="rk-skel" />
        <p v-if="loadError" class="rk-error">{{ loadError }} <button class="rk-link" @click="search(true)">{{ $t('Retry') }}</button></p>
        <p v-if="page && !loading" class="rk-muted">{{ $t('{v0} assets', { v0: page.total }) }}</p>
        <div class="rk-libgrid" role="listbox" :aria-label="$t('Asset Library')">
          <button v-for="e in items" :key="e.id" type="button" role="option" class="rk-libcard" :aria-selected="selected?.id === e.id"
                  :class="{ 'is-on': selected?.id === e.id }" @click="open(e.id)">
            <span class="rk-libcard__icon">{{ e.icon }}</span>
            <span class="rk-libcard__name">{{ e.name }}</span>
            <span class="rk-libcard__meta">{{ e.type }}<template v-if="e.source === 'user'"> · {{ $t('made by a student') }}</template></span>
          </button>
        </div>
        <button v-if="page && items.length < page.total" type="button" class="rk-btn rk-btn--ghost" :disabled="loading" @click="more">{{ $t('Load more') }}</button>
      </section>
    </aside>

    <main class="rk-main">
      <div class="rk-stagecard">
        <div class="rk-stagecard__head">
          <div>
            <h2 class="rk-title">{{ design?.name || $t('Pick an asset') }}</h2>
            <p class="rk-muted">{{ design?.description }}</p>
          </div>
          <span v-if="design?.meta?.rarity" class="rk-rar-tag" :style="{ '--rk-rar': accent(design.meta.rarity) }">{{ $t(design.meta.rarity) }}</span>
        </div>
        <KitViewport :design="design" :busy="busy" :busy-text="$t('Building…')" auto-rotate />
      </div>
      <div class="rk-grid2">
        <KitReport v-if="report" :report="report" />
        <KitEnhance :design="design" :cls="cls" :catalogue="catalogue" @result="onEnhanced" />
        <section class="rk-card">
          <h3 class="rk-h">{{ $t('Use it') }}</h3>
          <div class="rk-actions">
            <button type="button" class="rk-btn rk-btn--primary" :disabled="!design" @click="exp('rbxmx')">⬇ {{ $t('Export .rbxmx') }}</button>
            <button type="button" class="rk-btn" :disabled="!design" @click="exp('zip')">🗜 {{ $t('Kit (.zip)') }}</button>
            <button type="button" class="rk-btn" :disabled="!design" @click="emit('studio', design!)">🛠 {{ $t('Open in Studio') }}</button>
            <button type="button" class="rk-btn rk-btn--accent" :disabled="!design" @click="emit('guide', design!)">💰 {{ $t('Publish & sell guide') }}</button>
          </div>
          <p class="rk-hint">{{ $t('In Roblox Studio: right-click Workspace (StarterPack for weapons) > Insert from File. Tune only the values in its Configuration folder.') }}</p>
          <div v-if="design?.config" class="rk-stats">
            <span v-for="(v, k) in design.config" :key="k"><b>{{ k }}</b> {{ v === '' ? '—' : v }}</span>
          </div>
        </section>
      </div>
      <p v-if="error" class="rk-error" role="alert">{{ error }}</p>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, shallowRef, onMounted } from 'vue';
import KitViewport from './KitViewport.vue';
import KitReport from './KitReport.vue';
import KitEnhance from './KitEnhance.vue';
import { robloxKit, type KitDesign, type KitReport as Report, type KitLibraryEntry, type KitLibraryPage, type KitClassView,
         type KitCatalogue, type KitCreateResult } from '@/services/robloxKit.service';
import { useI18n } from '@/i18n/runtime';

const emit = defineEmits<{ (e: 'studio', d: KitDesign): void; (e: 'guide', d: KitDesign): void }>();
const { t } = useI18n();
const rarities = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic'];

const q = ref('');
const category = ref('');
const rarity = ref('');
const page = shallowRef<KitLibraryPage | null>(null);
const items = ref<KitLibraryEntry[]>([]);
const loading = ref(false);
const loadError = ref('');
const selected = shallowRef<KitLibraryEntry | null>(null);
const design = shallowRef<KitDesign | null>(null);
const report = shallowRef<Report | null>(null);
const cls = shallowRef<KitClassView | null>(null);
const catalogue = shallowRef<KitCatalogue | null>(null);
const busy = ref(false);
const error = ref('');

let timer = 0;
let ticket = 0;
function queueSearch() { clearTimeout(timer); timer = window.setTimeout(() => search(true), 280); }
function setCategory(c: string) { category.value = c; search(true); }
function setRarity(r: string) { rarity.value = r; search(true); }
const FALLBACK: Record<string, string> = { Common: '#b5b5b5', Uncommon: '#4caf50', Rare: '#2f80ed', Epic: '#9b51e0', Legendary: '#f2c94c', Mythic: '#eb5757' };
function accent(r: string) { return catalogue.value?.rules.rarities.find((x) => x.id === r)?.accent || FALLBACK[r] || '#9aa4b8'; }

async function search(reset: boolean) {
  const mine = ++ticket;
  loading.value = true; loadError.value = '';
  try {
    const res = await robloxKit.library({ q: q.value.trim(), category: category.value, rarity: rarity.value, offset: reset ? 0 : items.value.length, limit: 60 });
    if (mine !== ticket) return;
    page.value = res;
    items.value = reset ? res.items : items.value.concat(res.items);
    if (reset && !selected.value && res.items[0]) open(res.items[0].id);
  } catch (e: any) {
    if (mine === ticket) loadError.value = t('Could not reach the Roblox service.') + ' ' + (e?.message || '');
  } finally {
    if (mine === ticket) loading.value = false;
  }
}
function more() { search(false); }

async function open(id: string) {
  busy.value = true; error.value = '';
  try {
    const res = await robloxKit.libraryItem(id);
    selected.value = res.entry;
    design.value = res.design;
    report.value = res.report;
    cls.value = res.class;
  } catch (e: any) {
    error.value = t('Could not open that asset:') + ' ' + (e?.message || e);
  } finally {
    busy.value = false;
  }
}

function onEnhanced(res: KitCreateResult) {
  design.value = res.design;
  report.value = res.report;
  if (res.class) cls.value = res.class;
}

async function exp(format: 'rbxmx' | 'zip') {
  if (!design.value) return;
  try { robloxKit.save(await robloxKit.export(design.value, format)); } catch (e: any) { error.value = t('Export failed:') + ' ' + (e?.message || e); }
}

onMounted(() => {
  search(true);
  robloxKit.catalogue().then((c) => { catalogue.value = c; }).catch(() => {});
});
</script>
