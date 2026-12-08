<template>
  <div class="rk-page rk-library rk-fx">
    <aside class="rk-side">
      <section class="rk-card">
        <h3 class="rk-h">🌪️ {{ $t('Parts & Animations') }}</h3>
        <p class="rk-hint">{{ $t('{v0} animated effects, each a finished Roblox model with its own built-in, tested animation: weather, traffic, characters, wildlife, water, fire and magic.', { v0: catalogue?.total || '1,000+' }) }}</p>
        <input v-model="q" class="rk-input" type="search" maxlength="120" :placeholder="$t('Search: tornado, storm, airplane, zombie, shower...')" @input="queueSearch" />
        <div class="rk-chips" role="group" :aria-label="$t('Category')">
          <button type="button" class="rk-chip" :class="{ 'is-on': !category }" @click="setCategory('')">{{ $t('All') }}</button>
          <button v-for="c in page?.categories || []" :key="c.id" type="button" class="rk-chip" :class="{ 'is-on': category === c.id }" @click="setCategory(c.id)">
            {{ $t(c.id) }} <span class="rk-muted">{{ c.count }}</span>
          </button>
        </div>
        <div class="rk-chips" role="group" :aria-label="$t('Size')">
          <button v-for="s in ['', 'Small', 'Medium', 'Large']" :key="s" type="button" class="rk-chip" :class="{ 'is-on': size === s }" @click="setSize(s)">{{ s ? $t(s) : $t('Any size') }}</button>
        </div>
      </section>
      <section class="rk-card">
        <div v-if="loading && !items.length" class="rk-skel" />
        <p v-if="loadError" class="rk-error">{{ loadError }} <button class="rk-link" @click="search(true)">{{ $t('Retry') }}</button></p>
        <p v-if="page && !loading" class="rk-muted">{{ $t('{v0} effects', { v0: page.total }) }}</p>
        <div class="rk-libgrid" role="listbox" :aria-label="$t('Parts & Animations')">
          <button v-for="e in items" :key="e.id" type="button" role="option" class="rk-libcard" :aria-selected="selected?.id === e.id"
                  :class="{ 'is-on': selected?.id === e.id }" @click="open(e.id)">
            <span class="rk-libcard__icon">{{ e.icon }}</span>
            <span class="rk-libcard__name">{{ e.name }}</span>
            <span class="rk-libcard__meta">
              <span class="rk-fx__sw" :style="{ background: e.colors?.[0] }" /><span class="rk-fx__sw" :style="{ background: e.colors?.[1] }" />
              {{ $t(e.category) }}<template v-if="e.source === 'mine'"> · {{ $t('mine') }}</template>
            </span>
          </button>
        </div>
        <button v-if="page && items.length < page.total" type="button" class="rk-btn rk-btn--ghost" :disabled="loading" @click="search(false)">{{ $t('Load more') }}</button>
      </section>
    </aside>

    <main class="rk-main">
      <div class="rk-stagecard">
        <div class="rk-stagecard__head">
          <div>
            <h2 class="rk-title">{{ entry ? entry.icon + ' ' + entry.name : $t('Pick an effect') }}</h2>
            <p class="rk-muted">{{ entry?.description }}</p>
          </div>
          <span v-if="entry" class="rk-rar-tag" :style="{ '--rk-rar': entry.colors?.[0] || '#9aa4b8' }">{{ $t(entry.size) }}</span>
        </div>
        <FxViewport :preview="preview" :values="live" :busy="busy" />
      </div>

      <div class="rk-grid2">
        <section class="rk-card">
          <h3 class="rk-h">🎚 {{ $t('Tune it') }}</h3>
          <p class="rk-hint">{{ $t('Only these values can change - the animation itself is locked, so it always works.') }}</p>
          <div v-if="arch" class="rk-fx__vals">
            <label v-for="k in numKeys" :key="k" class="rk-fx__val">
              <span>{{ $t(labelOf(k)) }} <b>{{ fmt(live[k]) }}</b></span>
              <input type="range" :min="rangeOf(k)[0]" :max="rangeOf(k)[1]" :step="stepOf(k)" :value="live[k]"
                     @input="setVal(k, Number(($event.target as HTMLInputElement).value))" @change="commit" />
            </label>
            <label v-if="arch.paths.length" class="rk-fx__val">
              <span>{{ $t('Route') }}</span>
              <select class="rk-input" :value="live.Path" @change="setVal('Path', ($event.target as HTMLSelectElement).value); commit()">
                <option v-for="p in arch.paths" :key="p" :value="p">{{ $t(p) }}</option>
              </select>
            </label>
            <label class="rk-fx__val">
              <span>{{ $t('When it happens') }}</span>
              <select class="rk-input" :value="live.Mode || 'always'" @change="setVal('Mode', ($event.target as HTMLSelectElement).value); commit()">
                <option value="always">{{ $t('Always - never stops') }}</option>
                <option value="periodic">{{ $t('Comes and goes - active, gone, back again') }}</option>
                <option value="event">{{ $t('One-off pass - crosses the map, gone, returns later') }}</option>
              </select>
              <small v-if="live.Mode && live.Mode !== 'always'" class="rk-muted">{{ $t('The preview shows it while it is active; in the game it fades out, disappears and returns on this timing.') }}</small>
            </label>
            <label class="rk-fx__val rk-fx__val--row">
              <span>{{ $t('Colours') }}</span>
              <input type="color" :value="live.ColorA" @change="setVal('ColorA', ($event.target as HTMLInputElement).value); commit()" />
              <input type="color" :value="live.ColorB" @change="setVal('ColorB', ($event.target as HTMLInputElement).value); commit()" />
            </label>
          </div>
          <p v-else class="rk-muted">{{ $t('Pick an effect first.') }}</p>
        </section>

        <section class="rk-card">
          <h3 class="rk-h">🤖 {{ $t('Improve with AI') }}</h3>
          <p class="rk-hint">{{ $t('Describe the change: "bigger and faster", "harmless", "higher in the sky", "purple and gold". The AI picks values only.') }}</p>
          <textarea v-model="request" class="rk-input" rows="2" maxlength="600" :placeholder="$t('Make it stronger and throw cars higher')" />
          <div class="rk-actions">
            <button type="button" class="rk-btn rk-btn--primary" :disabled="!entry || aiBusy || !request.trim()" @click="improve">{{ aiBusy ? $t('Working…') : $t('Improve this effect') }}</button>
          </div>
          <h3 class="rk-h rk-fx__sub">✨ {{ $t('Make a new one') }}</h3>
          <textarea v-model="prompt" class="rk-input" rows="2" maxlength="600" :placeholder="$t('Storm clouds with heavy rain high over the city')" />
          <div class="rk-actions">
            <button type="button" class="rk-btn" :disabled="aiBusy || !prompt.trim()" @click="createNew">{{ aiBusy ? $t('Working…') : $t('Create from my description') }}</button>
          </div>
          <p v-if="aiNote" class="rk-hint">{{ aiNote }}</p>
        </section>

        <section class="rk-card">
          <h3 class="rk-h">{{ $t('Use it') }}</h3>
          <div class="rk-actions">
            <button type="button" class="rk-btn rk-btn--primary" :disabled="!entry" @click="download('rbxmx')">⬇ {{ $t('Download .rbxmx') }}</button>
            <button type="button" class="rk-btn" :disabled="!entry" @click="download('lua')">📋 {{ $t('Command-bar .lua') }}</button>
            <button type="button" class="rk-btn" :disabled="!entry || !signedIn" @click="saveMine">💾 {{ $t('Save to my effects') }}</button>
            <button v-if="entry?.source === 'mine'" type="button" class="rk-btn rk-btn--ghost" @click="removeMine">🗑 {{ $t('Delete') }}</button>
            <button type="button" class="rk-btn rk-btn--accent" @click="emit('guide')">💰 {{ $t('Publish & sell guide') }}</button>
          </div>
          <ol class="rk-steps">
            <li>{{ $t('In Roblox Studio: right-click Workspace > Insert from File, pick the .rbxmx (or drag it into the viewport).') }}</li>
            <li>{{ $t('Move it where you want it. Sky effects use Height above that point; routes use Route size.') }}</li>
            <li>{{ $t('Press Play: the motion runs on every player\'s screen from the server clock, so everyone sees the same thing.') }}</li>
            <li>{{ $t('Change only the values in its Configuration folder - Speed, Intensity, Damage, Height, Radius, Path, colours.') }}</li>
          </ol>
          <p class="rk-hint">{{ $t('The whole library is also inside the free "Parts & Animations" Studio plugin (Plugins tab).') }}</p>
        </section>
      </div>
      <p v-if="error" class="rk-error" role="alert">{{ error }}</p>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, shallowRef, reactive, computed, onMounted } from 'vue';
import FxViewport from './FxViewport.vue';
import { robloxFxService, type FxEntry, type FxPage, type FxPreview, type FxArchetype, type FxItem } from '@/services/robloxFx.service';
import { useI18n } from '@/i18n/runtime';
import { useAuthStore } from '@/store/auth';

const emit = defineEmits<{ (e: 'guide'): void }>();
const { t } = useI18n();
const auth = useAuthStore();
const signedIn = computed(() => !!auth.user?.id);

const LABELS: Record<string, string> = { Scale: 'Size', Speed: 'Speed', Intensity: 'Intensity', Damage: 'Damage', Height: 'Height', Radius: 'Route size', Interval: 'Seconds between',
  ActiveSeconds: 'Active for (seconds)', PauseSeconds: 'Returns after (seconds)' };
// a tsunami or an earthquake covers an AREA: Radius is the width each side of the shore, Length how far inland
const DISASTER_LABELS: Record<string, string> = { Radius: 'Area width (each side)', Length: 'Reaches inland (0 = square)', Height: 'Wave height' };
function labelOf(k: string) {
  const b = arch.value?.behaviour || '';
  return (['tsunami', 'earthquake'].includes(b) && DISASTER_LABELS[k]) || LABELS[k] || k;
}
const q = ref(''); const category = ref(''); const size = ref('');
const page = shallowRef<FxPage | null>(null);
const items = ref<FxEntry[]>([]);
const loading = ref(false); const loadError = ref('');
const selected = shallowRef<FxEntry | null>(null);
const entry = shallowRef<FxEntry | null>(null);
const preview = shallowRef<FxPreview | null>(null);
const catalogue = shallowRef<{ total: number; archetypes: FxArchetype[] } | null>(null);
const live = reactive<Record<string, any>>({});
const busy = ref(false); const aiBusy = ref(false); const error = ref(''); const aiNote = ref('');
const request = ref(''); const prompt = ref('');

const arch = computed(() => catalogue.value?.archetypes.find((a) => a.id === entry.value?.archetype) || null);
const numKeys = computed(() => {
  const b = arch.value?.behaviour || '';
  const keys = ['Scale', 'Speed', 'Intensity'];
  const disaster = ['tsunami', 'earthquake'].includes(b);
  if (disaster || ['path', 'walker', 'drift', 'storm', 'tornado', 'slide', 'lightning'].includes(b) || arch.value?.paths.length) keys.push('Radius');
  if (disaster && preview.value?.config?.Length !== undefined) keys.push('Length');
  keys.push('Height');
  if (['tornado', 'storm', 'lightning', 'walker'].includes(b) || (preview.value?.config?.Damage ?? 0) > 0 || preview.value?.spec?.grab) keys.push('Damage');
  if (['storm', 'lightning', 'geyser', 'meteors', 'fireworks', 'daynight'].includes(b)) keys.push('Interval');
  if (live.Mode && live.Mode !== 'always') keys.push('ActiveSeconds', 'PauseSeconds');
  return keys;
});
function rangeOf(k: string): [number, number] {
  if (k === 'Scale') return [0.3, 4];
  if (k === 'ActiveSeconds') return [3, 1200];
  if (k === 'PauseSeconds') return [5, 1800];
  if (k === 'Length') return [0, 3000];
  return (arch.value?.ranges?.[k] as [number, number]) || [0, 10];
}
function stepOf(k: string) { const [a, b] = rangeOf(k); return b - a > 50 ? 1 : 0.05; }
function fmt(v: unknown) { return typeof v === 'number' ? (Math.abs(v) >= 10 ? Math.round(v) : Math.round(v * 100) / 100) : v; }

let timer = 0; let ticket = 0;
function queueSearch() { clearTimeout(timer); timer = window.setTimeout(() => search(true), 280); }
function setCategory(c: string) { category.value = c; search(true); }
function setSize(s: string) { size.value = s; search(true); }

async function search(reset: boolean) {
  const mine = ++ticket;
  loading.value = true; loadError.value = '';
  try {
    const res = await robloxFxService.library({ q: q.value.trim(), category: category.value, size: size.value, offset: reset ? 0 : items.value.length, limit: 60 });
    if (mine !== ticket) return;
    page.value = res;
    items.value = reset ? res.items : items.value.concat(res.items);
    if (reset && !selected.value && res.items[0]) open(res.items[0].id);
  } catch (e: any) {
    if (mine === ticket) loadError.value = t('Could not reach the Roblox service.') + ' ' + (e?.message || '');
  } finally { if (mine === ticket) loading.value = false; }
}

function show(res: FxItem) {
  entry.value = res.entry;
  preview.value = res.preview;
  for (const k of Object.keys(live)) delete live[k];
  Object.assign(live, res.preview.config);
}

async function open(id: string) {
  busy.value = true; error.value = '';
  try {
    const res = await robloxFxService.item(id);
    selected.value = res.entry;
    show(res);
  } catch (e: any) { error.value = t('Could not open that effect:') + ' ' + (e?.message || e); } finally { busy.value = false; }
}

function setVal(k: string, v: unknown) { live[k] = v; }
// size and colours change the model itself, so the server rebuilds it; the rest plays live
let commitTimer = 0;
function commit() {
  clearTimeout(commitTimer);
  commitTimer = window.setTimeout(async () => {
    if (!entry.value) return;
    const values: Record<string, unknown> = {};
    for (const k of ['Scale', 'Speed', 'Intensity', 'Damage', 'Height', 'Radius', 'Length', 'Interval', 'Path', 'ColorA', 'ColorB', 'Mode', 'ActiveSeconds', 'PauseSeconds']) if (live[k] !== undefined) values[k] = live[k];
    busy.value = true;
    try { show(await robloxFxService.enhance({ entry: entry.value, values, use_ai: false })); } catch (e: any) { error.value = String(e?.message || e); } finally { busy.value = false; }
  }, 250);
}

async function improve() {
  if (!entry.value) return;
  aiBusy.value = true; error.value = ''; aiNote.value = '';
  try {
    const res = await robloxFxService.enhance({ entry: entry.value, request: request.value.trim() });
    show(res);
    aiNote.value = res.source === 'ai' ? t('Improved by the AI (values only).') : res.source === 'rules' ? t('Improved from your words (the AI was not needed or not available).') : t('Nothing to change in that request.');
  } catch (e: any) { error.value = String(e?.message || e); } finally { aiBusy.value = false; }
}

async function createNew() {
  aiBusy.value = true; error.value = ''; aiNote.value = '';
  try {
    const res = await robloxFxService.create(prompt.value.trim(), signedIn.value);
    show(res);
    selected.value = res.entry;
    aiNote.value = t('Made from the "{v0}" effect type and tuned to your description.', { v0: arch.value?.name || res.entry.archetype });
    if (signedIn.value) search(true);
  } catch (e: any) { error.value = String(e?.message || e); } finally { aiBusy.value = false; }
}

async function saveMine() {
  if (!entry.value) return;
  try {
    const res = await robloxFxService.enhance({ entry: { ...entry.value, values: { ...entry.value.values, ...pickValues() } }, use_ai: false, save: true });
    show(res); aiNote.value = t('Saved to your effects.'); search(true);
  } catch (e: any) { error.value = String(e?.message || e); }
}
function pickValues() {
  const v: Record<string, unknown> = {};
  for (const k of ['Scale', 'Speed', 'Intensity', 'Damage', 'Height', 'Radius', 'Length', 'Interval', 'Path', 'ColorA', 'ColorB', 'Mode', 'ActiveSeconds', 'PauseSeconds']) if (live[k] !== undefined) v[k] = live[k];
  return v;
}
async function removeMine() {
  if (!entry.value) return;
  try { await robloxFxService.remove(entry.value.id); entry.value = null; preview.value = null; selected.value = null; search(true); } catch (e: any) { error.value = String(e?.message || e); }
}
async function download(format: 'rbxmx' | 'lua') {
  if (!entry.value) return;
  try { await robloxFxService.exportEntry({ ...entry.value, values: { ...(entry.value.values || {}), ...pickValues() } }, format); }
  catch (e: any) { error.value = t('Export failed:') + ' ' + (e?.message || e); }
}

onMounted(() => {
  search(true);
  robloxFxService.catalogue().then((c) => { catalogue.value = c; }).catch(() => {});
});
</script>

<style scoped>
.rk-fx__sw { display: inline-block; inline-size: 0.7em; block-size: 0.7em; border-radius: 50%; margin-inline-end: 0.2em; vertical-align: -0.05em; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.3); }
.rk-fx__vals { display: grid; gap: 0.6rem; }
.rk-fx__val { display: grid; gap: 0.25rem; font-size: 0.9rem; min-width: 0; }
.rk-fx__val > span { display: flex; justify-content: space-between; gap: 0.5rem; }
.rk-fx__val input[type='range'] { inline-size: 100%; }
.rk-fx__val--row { grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; }
.rk-fx__val input[type='color'] { inline-size: 2.4rem; block-size: 2rem; border: 0; background: none; padding: 0; }
.rk-fx__sub { margin-block-start: 1rem; }
</style>
