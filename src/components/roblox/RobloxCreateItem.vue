<template>
  <div class="rk-page rk-create">
    <aside class="rk-side">
      <section class="rk-card">
        <h3 class="rk-h">🔎 {{ $t('Search the library') }}</h3>
        <input v-model="libQ" class="rk-input" type="search" maxlength="120" data-g="kit.libsearch"
               :aria-label="$t('Search the library')"
               :placeholder="$t('Search {v0} assets: gunship, katana, rain...', { v0: libSize || '1,000+' })" @input="queueLib" />
        <p v-if="libQ.trim() && !libBusy && !libHits.length" class="rk-hint">{{ $t('Nothing in the library matches. Describe it below and it will be built and added to the library.') }}</p>
        <div v-if="libHits.length" class="rk-libhits" role="listbox" :aria-label="$t('Search the library')">
          <button v-for="e in libHits" :key="e.id" type="button" role="option" class="rk-libhit" :aria-selected="false" :disabled="busy" @click="fromLibrary(e.id)">
            <span class="rk-libhit__icon">{{ e.icon }}</span>
            <span class="rk-libhit__name">{{ e.name }}</span>
            <span class="rk-libhit__meta">{{ e.type }}</span>
          </button>
        </div>
        <p v-if="libTotal > libHits.length" class="rk-muted">{{ $t('{v0} more - add words, or open the Library tab', { v0: libTotal - libHits.length }) }}</p>
      </section>

      <section class="rk-card">
        <h3 class="rk-h">{{ $t('1. Choose what to create') }}</h3>
        <div v-if="!catalogue && !loadError" class="rk-skel" />
        <p v-if="loadError" class="rk-error">{{ loadError }} <button class="rk-link" @click="load">{{ $t('Retry') }}</button></p>
        <div v-for="(list, group) in groups" :key="group" class="rk-group">
          <h4 class="rk-group__h">{{ $t(group) }}</h4>
          <div class="rk-tiles">
            <button v-for="b in list" :key="b.id" type="button" class="rk-tile" :class="{ 'is-on': bp?.id === b.id }" @click="pick(b.id)">
              <span class="rk-tile__icon">{{ b.icon }}</span>
              <span class="rk-tile__name">{{ b.name.replace(/ \(.*\)/, '') }}</span>
            </button>
          </div>
        </div>
      </section>

      <section class="rk-card">
        <h3 class="rk-h">{{ $t('2. Describe it to the AI') }}</h3>
        <textarea v-model="prompt" data-g="kit.prompt" class="rk-input" rows="3" maxlength="600"
                  :placeholder="$t('e.g. a legendary ice katana with a glowing blue blade')" @keydown.ctrl.enter="generate(true)" />
        <div class="rk-row">
          <label class="rk-check"><input v-model="useAi" type="checkbox" /> {{ $t('Use AI') }}</label>
          <button type="button" class="rk-btn rk-btn--primary" data-g="kit.generate" :disabled="busy || !bp" @click="generate(true)">
            ✨ {{ prompt.trim() ? $t('Generate') : $t('Build') }}
          </button>
        </div>
        <p class="rk-hint">{{ $t('The library of 1,000+ assets is searched first; the AI then only adjusts values inside a fixed, tested blueprint - so every result is a working Roblox object.') }}</p>
        <p v-if="source" class="rk-badge-line"><span class="rk-pill">{{ sourceLabel }}</span></p>
        <p v-if="origin" class="rk-hint">📚 {{ origin }}</p>
      </section>

      <section v-if="bp" class="rk-card">
        <h3 class="rk-h">{{ $t('3. Rarity and stats') }}</h3>
        <div class="rk-rarities">
          <button v-for="r in catalogue?.rules.rarities || []" :key="r.id" type="button" class="rk-rarity" :class="{ 'is-on': rarity === r.id }"
                  :style="{ '--rk-rar': r.accent }" @click="rarity = r.id; rebuild()">{{ $t(r.id) }}</button>
        </div>
        <template v-if="Object.keys(bp.stats || {}).length">
          <div v-for="(s, k) in bp.stats" :key="k" class="rk-field">
            <label>{{ k }} <span class="rk-muted">{{ s.lower_is_better ? $t('(lower is better)') : '' }}</span></label>
            <div class="rk-range">
              <input type="range" :min="s.min" :max="s.max" :step="s.max - s.min > 20 ? 1 : 0.05" :value="statValue(String(k))"
                     @input="setStat(String(k), Number(($event.target as HTMLInputElement).value))" />
              <output>{{ statValue(String(k)) }}</output>
            </div>
          </div>
          <div v-if="power" class="rk-power">
            <div class="rk-power__bar"><span :style="{ width: power.score + '%' }" /></div>
            <p>{{ $t('Power {v0}/100', { v0: power.score }) }} · <code>{{ power.formula }}</code> = {{ power.value }} / {{ power.cap }}
              <span v-if="power.adjusted" class="rk-warnText"> · {{ $t('balanced to the rarity cap') }}</span></p>
          </div>
        </template>
        <p v-else class="rk-muted">{{ $t('This object has no combat or economy stats - it is judged on looks and structure.') }}</p>
      </section>

      <section v-if="bp" class="rk-card">
        <h3 class="rk-h">{{ $t('4. Fine-tune the shape') }}</h3>
        <KitParams :schema="bp.params" :model="params" @update="setParam" />
        <div class="rk-row">
          <label class="rk-field rk-field--inline">{{ $t('Name') }} <input v-model="name" class="rk-input" maxlength="50" @change="rebuild()" /></label>
          <button type="button" class="rk-btn" data-g="kit.seed" :title="$t('New variation')" @click="seed = rnd(); rebuild()">🎲 {{ $t('Variation') }}</button>
        </div>
      </section>

      <section v-if="sounds.length" class="rk-card">
        <h3 class="rk-h">🔊 {{ $t('Sounds') }}</h3>
        <p class="rk-hint">{{ $t('Fixed by the kit for this kind of object (no AI). The locked scripts play them by name.') }}</p>
        <ul class="rk-sounds">
          <li v-for="s in sounds" :key="s.name" class="rk-sound">
            <b>{{ s.name }}</b>
            <span class="rk-muted rk-sound__lib">{{ s.library }}</span>
            <span class="rk-pill" :class="'rk-sound--' + s.status">{{ soundStatus(s.status) }}</span>
          </li>
        </ul>
        <p v-if="sounds.some((s) => s.status === 'needs_upload')" class="rk-hint">{{ $t('Roblox only plays audio uploaded to Roblox: upload the named file from the SelfStudy Sounds library (Asset Manager > Bulk Import) and paste its id into that Sound.') }}</p>
      </section>
    </aside>

    <main class="rk-main">
      <div class="rk-stagecard">
        <div class="rk-stagecard__head">
          <div>
            <h2 class="rk-title">{{ design?.name || $t('Create Item') }}</h2>
            <p class="rk-muted">{{ design?.description }}</p>
          </div>
          <span v-if="design?.meta?.rarity" class="rk-rar-tag" :style="{ '--rk-rar': rarityAccent }">{{ $t(design.meta.rarity) }}</span>
        </div>
        <KitViewport :design="imported ? null : design" :object="imported" :busy="busy" :busy-text="busyText" auto-rotate />
      </div>

      <div class="rk-grid2">
        <KitReport v-if="report && !imported" :report="report" />
        <KitEnhance v-if="!imported" :design="design" :catalogue="catalogue" :use-ai="useAi" @result="onEnhanced" />
        <section v-if="imported" class="rk-card">
          <h3 class="rk-h">{{ $t('Imported mesh') }}</h3>
          <p>{{ importedName }} · {{ $t('{v0} triangles', { v0: tris }) }}</p>
          <p :class="tris > 4000 ? 'rk-warnText' : 'rk-okText'">
            {{ tris > 4000 ? $t('Over the ~4,000 triangle budget for avatar accessories - simplify it before uploading as UGC.') : $t('Inside the accessory triangle budget.') }}
          </p>
          <label class="rk-field rk-field--inline">{{ $t('Height in studs') }}
            <input v-model.number="targetHeight" class="rk-input" type="number" min="0.2" max="200" step="0.1" @change="rescaleImport" />
          </label>
          <button type="button" class="rk-btn" @click="clearImport">{{ $t('Back to the generated item') }}</button>
        </section>

        <section class="rk-card">
          <h3 class="rk-h">{{ $t('5. Export for Roblox') }}</h3>
          <div class="rk-actions" data-g="kit.export">
            <button type="button" class="rk-btn rk-btn--primary" :disabled="!design || !!imported" @click="exp('rbxmx')">⬇ {{ $t('Export .rbxmx') }}</button>
            <button type="button" class="rk-btn" :disabled="!design || !!imported" @click="exp('zip')">🗜 {{ $t('Kit (.zip)') }}</button>
            <button type="button" class="rk-btn" :disabled="!design || !!imported" @click="exp('lua')">📜 {{ $t('Lua builder') }}</button>
            <button type="button" class="rk-btn" :disabled="!design || !!imported" @click="exp('json')">🧾 {{ $t('Project .json') }}</button>
          </div>
          <div class="rk-actions" data-g="kit.mesh">
            <button type="button" class="rk-btn" :disabled="!design && !imported" @click="mesh('glb')">🧊 {{ $t('Export GLB') }}</button>
            <button type="button" class="rk-btn" :disabled="!design && !imported" @click="mesh('obj')">🧊 {{ $t('Export OBJ') }}</button>
          </div>
          <p class="rk-hint">{{ $t('.rbxmx keeps scripts and stats: insert it with Explorer > Insert from File. GLB/OBJ are meshes for Import 3D (avatar items).') }}</p>
          <h4 class="rk-subh">{{ $t('Import') }}</h4>
          <label class="rk-drop">
            <input type="file" accept=".rbxmx,.json,.glb,.gltf,.obj,.fbx" @change="onFile" />
            <span>📂 {{ $t('Open .rbxmx / .json (this kit) or a 3D mesh (.glb .gltf .obj .fbx)') }}</span>
          </label>
          <div class="rk-actions">
            <button type="button" class="rk-btn" :disabled="!design || !!imported" @click="emit('studio', design!)">🛠 {{ $t('Open in Studio') }}</button>
            <button type="button" class="rk-btn rk-btn--accent" :disabled="!design || !!imported" @click="emit('guide', design!)">💰 {{ $t('Publish & sell guide') }}</button>
          </div>
        </section>
      </div>
      <p v-if="error" class="rk-error" role="alert">{{ error }}</p>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, shallowRef } from 'vue';
import * as THREE from 'three';
import KitViewport from './KitViewport.vue';
import KitParams from './KitParams.vue';
import KitReport from './KitReport.vue';
import KitEnhance from './KitEnhance.vue';
import { robloxKit, type KitCreateResult, saveBlob, type KitCatalogue, type ItemBlueprint, type KitDesign, type KitReport as Report, type KitLibraryEntry, type KitSound } from '@/services/robloxKit.service';
import { designGroup, triangleCount } from '@/utils/robloxScene';
import { useI18n } from '@/i18n/runtime';

const props = defineProps<{ initial?: KitDesign | null }>();
const emit = defineEmits<{ (e: 'studio', d: KitDesign): void; (e: 'guide', d: KitDesign): void }>();
const { t } = useI18n();

const catalogue = shallowRef<KitCatalogue | null>(null);
const loadError = ref('');
const bp = shallowRef<ItemBlueprint | null>(null);
const prompt = ref('');
const useAi = ref(true);
const rarity = ref('Common');
const params = ref<Record<string, any>>({});
const stats = ref<Record<string, number>>({});
const name = ref('');
const seed = ref(rnd());
const design = shallowRef<KitDesign | null>(null);
const report = shallowRef<Report | null>(null);
const source = ref('');
const origin = ref('');
const busy = ref(false);
const busyText = ref('');
const error = ref('');
const imported = shallowRef<THREE.Object3D | null>(null);
const importedName = ref('');
const tris = ref(0);
const targetHeight = ref(4);

function rnd() { return Math.floor(Math.random() * 1e6) + 1; }

// library search: every request can start from one of the 1,000+ ready assets
const libQ = ref('');
const libHits = shallowRef<KitLibraryEntry[]>([]);
const libTotal = ref(0);
const libSize = ref(0);
const libBusy = ref(false);
let libTimer = 0;
let libTicket = 0;
function queueLib() { clearTimeout(libTimer); libTimer = window.setTimeout(searchLib, 220); }
async function searchLib() {
  const q = libQ.value.trim();
  const mine = ++libTicket;
  if (!q) { libHits.value = []; libTotal.value = 0; return; }
  libBusy.value = true;
  try {
    const page = await robloxKit.library({ q, limit: 8 });
    if (mine !== libTicket) return;
    libHits.value = page.items; libTotal.value = page.total; libSize.value = page.library_size;
  } catch { if (mine === libTicket) { libHits.value = []; libTotal.value = 0; } }
  finally { if (mine === libTicket) libBusy.value = false; }
}
async function fromLibrary(id: string) {
  const mine = ++ticket;
  busy.value = true; busyText.value = t('Opening from the library…'); error.value = '';
  try {
    const res = await robloxKit.libraryItem(id);
    if (mine !== ticket) return;
    clearImport();
    const b = catalogue.value?.items.find((x) => x.id === res.design.meta?.blueprint);
    if (b) bp.value = b;
    adopt(res.design, res.report);
    source.value = '';
    origin.value = t('From the library: {v0}', { v0: res.entry.name });
  } catch (e: any) {
    if (mine === ticket) error.value = t('Could not open that asset:') + ' ' + (e?.message || e);
  } finally {
    if (mine === ticket) busy.value = false;
  }
}
const sounds = computed<KitSound[]>(() => ((design.value?.meta as any)?.sounds || []) as KitSound[]);
function soundStatus(s: string) { return s === 'needs_upload' ? t('upload the library file') : s === 'builtin' ? t('Roblox built-in') : t('ready'); }
const groups = computed(() => {
  const out: Record<string, ItemBlueprint[]> = {};
  for (const b of catalogue.value?.items || []) (out[b.group] ||= []).push(b);
  return out;
});
const power = computed(() => design.value?.meta?.power || null);
const rarityAccent = computed(() => catalogue.value?.rules.rarities.find((r) => r.id === design.value?.meta?.rarity)?.accent || '#999');
const sourceLabel = computed(() => source.value === 'ai' ? t('Values chosen by AI') : source.value.startsWith('rules') ? t('Values read from your words (AI unavailable)') : t('Your settings'));

function statValue(k: string) { const v = stats.value[k] ?? design.value?.config?.[k]; return typeof v === 'number' ? v : Number(v) || 0; }

async function load() {
  loadError.value = '';
  try {
    catalogue.value = await robloxKit.catalogue();
    robloxKit.library({ limit: 1 }).then((p) => { libSize.value = p.library_size; }).catch(() => {});
    if (props.initial?.meta?.blueprint && catalogue.value.items.some((b) => b.id === props.initial!.meta.blueprint)) {
      bp.value = catalogue.value.items.find((b) => b.id === props.initial!.meta.blueprint) || null;
      adopt(props.initial, null);
    } else {
      pick(catalogue.value.items[0].id);
    }
  } catch (e: any) {
    loadError.value = t('Could not reach the Roblox service.') + ' ' + (e?.message || '');
  }
}

function pick(id: string) {
  const b = catalogue.value?.items.find((x) => x.id === id) || null;
  bp.value = b;
  params.value = {};
  stats.value = {};
  name.value = '';
  clearImport();
  rebuild();
}

function adopt(d: KitDesign, r: Report | null) {
  design.value = d;
  report.value = r;
  params.value = { ...(d.meta?.params || {}) };
  stats.value = { ...(d.meta?.stats || {}) };
  rarity.value = d.meta?.rarity || 'Common';
  name.value = d.name;
  if (d.meta?.seed) seed.value = d.meta.seed;
  if (!r) robloxKit.validate(d).then((x) => { report.value = x; }).catch(() => {});
}

let timer = 0;
function setParam(k: string, v: unknown) { params.value = { ...params.value, [k]: v }; queue(); }
function setStat(k: string, v: number) { stats.value = { ...stats.value, [k]: v }; queue(); }
function queue() { clearTimeout(timer); timer = window.setTimeout(rebuild, 250); }

let ticket = 0;
async function run(req: Parameters<typeof robloxKit.item>[0], label: string) {
  const mine = ++ticket;
  busy.value = true; busyText.value = label; error.value = '';
  try {
    const res = await robloxKit.item(req);
    if (mine !== ticket) return;
    adopt(res.design, res.report);
    source.value = res.source;
    if (res.blueprint !== bp.value?.id) bp.value = catalogue.value?.items.find((b) => b.id === res.blueprint) || bp.value;
  } catch (e: any) {
    if (mine === ticket) error.value = t('Generation failed:') + ' ' + (e?.message || e);
  } finally {
    if (mine === ticket) busy.value = false;
  }
}

function rebuild() {
  if (!bp.value) return;
  run({ blueprint: bp.value.id, params: params.value, stats: stats.value, rarity: rarity.value, seed: seed.value, name: name.value || undefined, use_ai: false }, t('Building…'));
}

/** Library first: the request is looked up among the 1,000+ assets; found -> retrieved and
 *  enhanced to match the words; not found -> built from the closest blueprint and added. */
async function generate(withPrompt: boolean) {
  if (!withPrompt || !prompt.value.trim()) return rebuild();
  const mine = ++ticket;
  busy.value = true; busyText.value = t('Searching the library…'); error.value = ''; origin.value = '';
  try {
    const res = await robloxKit.create({ prompt: prompt.value, use_ai: useAi.value });
    if (mine !== ticket) return;
    clearImport();
    const b = catalogue.value?.items.find((x) => x.id === res.design.meta?.blueprint);
    if (b) bp.value = b;
    adopt(res.design, res.report);
    source.value = res.source;
    origin.value = res.source_kind === 'library'
      ? t('From the library: {v0}', { v0: res.entry?.name || '' }) + (res.changes.length ? ' · ' + t('enhanced to match your words') : '')
      : (res.added_to_library ? t('Not in the library yet - built new and added to the library') : t('Built new from the closest blueprint'));
  } catch (e: any) {
    if (mine === ticket) error.value = t('Generation failed:') + ' ' + (e?.message || e);
  } finally {
    if (mine === ticket) busy.value = false;
  }
}

function onEnhanced(res: KitCreateResult) {
  adopt(res.design, res.report);
  origin.value = res.changes.length ? t('Enhanced inside the class rules') : origin.value;
}

async function exp(format: 'rbxmx' | 'zip' | 'lua' | 'json') {
  if (!design.value) return;
  try { robloxKit.save(await robloxKit.export(design.value, format)); } catch (e: any) { error.value = t('Export failed:') + ' ' + (e?.message || e); }
}

async function mesh(kind: 'glb' | 'obj') {
  const obj = imported.value || (design.value ? designGroup(design.value) : null);
  if (!obj) return;
  const base = ((imported.value ? importedName.value : design.value?.name) || 'mesh').replace(/[^A-Za-z0-9_-]+/g, '_');
  if (kind === 'obj') {
    const { OBJExporter } = await import('three/examples/jsm/exporters/OBJExporter.js');
    saveBlob(new Blob([new OBJExporter().parse(obj)], { type: 'text/plain' }), base + '.obj');
  } else {
    const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
    new GLTFExporter().parse(obj, (out) => saveBlob(new Blob([out as ArrayBuffer], { type: 'model/gltf-binary' }), base + '.glb'),
      (err) => { error.value = String(err); }, { binary: true });
  }
}

async function onFile(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  error.value = '';
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  try {
    if (ext === 'rbxmx' || ext === 'json') {
      const res = await robloxKit.import(await file.text());
      clearImport();
      adopt(res.design, res.report);
      source.value = 'import';
      return;
    }
    if (file.size > 40 * 1024 * 1024) throw new Error(t('That file is larger than 40 MB.'));
    const url = URL.createObjectURL(file);
    let obj: THREE.Object3D;
    try {
      if (ext === 'obj') { const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js'); obj = await new OBJLoader().loadAsync(url); }
      else if (ext === 'fbx') { const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js'); obj = await new FBXLoader().loadAsync(url); }
      else { const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js'); obj = (await new GLTFLoader().loadAsync(url)).scene; }
    } finally { URL.revokeObjectURL(url); }
    obj.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const wrap = new THREE.Group();
    wrap.add(obj);
    importedName.value = file.name.replace(/\.[^.]+$/, '');
    imported.value = wrap;
    rescaleImport();
    tris.value = triangleCount(wrap);
  } catch (e: any) {
    error.value = t('Could not open that file:') + ' ' + (e?.message || e);
  }
}

/** Scale an imported mesh to a height in studs and stand it on the ground. */
function rescaleImport() {
  const wrap = imported.value;
  if (!wrap) return;
  const inner = wrap.children[0];
  inner.position.set(0, 0, 0); inner.scale.set(1, 1, 1); inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  const size = box.getSize(new THREE.Vector3());
  const k = Math.max(0.2, Number(targetHeight.value) || 4) / Math.max(1e-6, size.y || size.length());
  inner.scale.setScalar(k);
  inner.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(inner);
  const c = b2.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, -b2.min.y, -c.z);
  // a NEW group, so the viewport sees a new object (a shallowRef set to the same
  // object does not trigger); the old empty wrapper is simply dropped
  const next = new THREE.Group();
  next.add(inner);
  imported.value = next;
}

function clearImport() { imported.value = null; importedName.value = ''; tris.value = 0; }

onMounted(load);
</script>
