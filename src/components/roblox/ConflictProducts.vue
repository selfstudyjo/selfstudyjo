<template>
  <section class="cf-block cf-dp" :aria-label="$t('Developer products')">
    <h3 class="cf-dp__h">{{ $t('Developer products: fill the Roblox form fast') }}</h3>
    <p class="cf-dp__muted">
      {{ $t('On create.roblox.com open YOUR published experience > Monetization > Developer Products > Create. For each item below: upload its image, copy each field into the form, switch "Item for sale" on, save, then paste the new product ID here. When all IDs are in, copy the Studio script at the bottom and run it once in the Studio command bar, then publish.') }}
    </p>

    <div class="cf-dp__auto">
      <h4 class="cf-dp__h4">⚡ {{ $t('Create ALL products automatically (recommended)') }}</h4>
      <ol class="cf-dp__steps">
        <li>{{ $t('Universe ID: create.roblox.com > Creations > your experience > the "..." menu on its card > Copy Universe ID.') }}</li>
        <li>{{ $t('API key: create.roblox.com > Open Cloud > API Keys > Create API Key. Name it "Conflict products", Add API System: developer-product, tick read and write, choose your experience, Accepted IP Addresses: 0.0.0.0/0, Save & Generate, then Copy the key.') }}</li>
        <li>{{ $t('Paste both below and press Create. Every missing product is created with its name, description, price, image and "for sale" on, and its ID is filled in here. Then run the Studio script at the bottom.') }}</li>
      </ol>
      <div class="cf-dp__autoRow">
        <label class="cf-dp__autoField">
          <span class="cf-dp__label">{{ $t('Universe ID') }}</span>
          <input v-model.trim="universe" class="cf-dp__input" inputmode="numeric" placeholder="1234567890" @input="saveUniverse" />
        </label>
        <label class="cf-dp__autoField">
          <span class="cf-dp__label">{{ $t('Open Cloud API key (not saved)') }}</span>
          <input v-model.trim="apiKey" class="cf-dp__input" type="password" autocomplete="off" :placeholder="$t('paste the key')" />
        </label>
        <button type="button" class="cf-dp__btn cf-dp__btn--go" :disabled="autoBusy || !universe || !apiKey" @click="createAll">
          {{ autoBusy ? $t('Creating…') + ' ' + autoDone + '/' + autoTotal : $t('Create missing products') }}
        </button>
        <button v-if="autoBusy" type="button" class="cf-dp__btn" @click="autoStop = true">{{ $t('Stop') }}</button>
      </div>
      <p v-if="autoMsg" class="cf-dp__autoMsg" :class="{ 'cf-dp__bad': autoFailed }" role="status">{{ autoMsg }}</p>
      <ul v-if="autoErrors.length" class="cf-dp__errs">
        <li v-for="e in autoErrors" :key="e.id"><strong>{{ e.name }}</strong>: {{ e.error }}</li>
      </ul>
    </div>

    <div class="cf-dp__bar">
      <input v-model="q" class="cf-dp__search" type="search" :placeholder="$t('Search items')" :aria-label="$t('Search items')" />
      <span class="cf-dp__progress" role="status">{{ filled }} / {{ items.length }} {{ $t('IDs entered') }}</span>
      <button type="button" class="cf-dp__btn" @click="downloadAll" :disabled="zipBusy">{{ zipBusy ? $t('Preparing…') : $t('Download all images') }}</button>
    </div>

    <ol class="cf-dp__list">
      <li v-for="(it, i) in shown" :key="it.id" class="cf-dp__card">
        <div class="cf-dp__media">
          <img v-if="images[it.id]" :src="images[it.id]" :alt="it.name" width="128" height="128" class="cf-dp__img" />
          <button type="button" class="cf-dp__btn cf-dp__btn--small" @click="download(it)">⬇ {{ $t('Image 512×512') }}</button>
        </div>
        <div class="cf-dp__fields">
          <div class="cf-dp__title">{{ i + 1 }}. {{ it.icon }} {{ it.name }} <span class="cf-dp__tag" :data-cat="it.cat">{{ it.cat }}</span></div>

          <div class="cf-dp__field">
            <span class="cf-dp__label">{{ $t('Name') }} <small>({{ nameOf(it).length }}/50)</small></span>
            <code class="cf-dp__value">{{ nameOf(it) }}</code>
            <button type="button" class="cf-dp__copy" @click="copy(nameOf(it), it.id + 'n')">{{ copied === it.id + 'n' ? '✓' : $t('Copy') }}</button>
          </div>
          <div class="cf-dp__field cf-dp__field--top">
            <span class="cf-dp__label">{{ $t('Description') }}</span>
            <p class="cf-dp__value cf-dp__desc">{{ descOf(it) }}</p>
            <button type="button" class="cf-dp__copy" @click="copy(descOf(it), it.id + 'd')">{{ copied === it.id + 'd' ? '✓' : $t('Copy') }}</button>
          </div>
          <div class="cf-dp__field">
            <span class="cf-dp__label">{{ $t('Price (Robux)') }}</span>
            <code class="cf-dp__value">{{ it.robux }}</code>
            <button type="button" class="cf-dp__copy" @click="copy(String(it.robux), it.id + 'p')">{{ copied === it.id + 'p' ? '✓' : $t('Copy') }}</button>
          </div>
          <div class="cf-dp__field">
            <span class="cf-dp__label">{{ $t('Category') }}</span>
            <span class="cf-dp__value">{{ categoryOf(it) }} <small class="cf-dp__muted">({{ $t('optional - pick the closest one') }})</small></span>
          </div>
          <div class="cf-dp__field">
            <span class="cf-dp__label">{{ $t('Item for sale') }}</span>
            <span class="cf-dp__value cf-dp__on">ON</span>
            <span class="cf-dp__muted">{{ $t('Managed pricing: optional') }}</span>
          </div>
          <div class="cf-dp__field">
            <span class="cf-dp__label">{{ $t('Studio key') }}</span>
            <code class="cf-dp__value">ProductId_{{ it.id }}</code>
            <button type="button" class="cf-dp__copy" @click="copy('ProductId_' + it.id, it.id + 'k')">{{ copied === it.id + 'k' ? '✓' : $t('Copy') }}</button>
          </div>
          <label class="cf-dp__field">
            <span class="cf-dp__label">{{ $t('Product ID from Roblox') }}</span>
            <input v-model.trim="ids[it.id]" class="cf-dp__input" inputmode="numeric" :placeholder="$t('paste the ID after saving')"
                   :aria-invalid="!!ids[it.id] && !/^\d{5,}$/.test(ids[it.id])" @input="save" />
            <span v-if="ids[it.id] && !/^\d{5,}$/.test(ids[it.id])" class="cf-dp__bad">{{ $t('digits only') }}</span>
            <span v-else-if="ids[it.id]" class="cf-dp__ok">✓</span>
          </label>
        </div>
      </li>
    </ol>

    <div class="cf-dp__script">
      <h4 class="cf-dp__h4">{{ $t('Studio script (run once in View > Command Bar, then publish)') }}</h4>
      <p class="cf-dp__muted">{{ $t('It creates ServerStorage > ConflictProducts with one value per item. That folder survives every update of The Conflict.') }}
        <strong v-if="filled < items.length"> {{ $t('Items without an ID are skipped.') }}</strong></p>
      <textarea class="cf-dp__code" readonly :value="script" rows="8" spellcheck="false" :aria-label="$t('Studio script')"></textarea>
      <div class="cf-dp__row">
        <button type="button" class="cf-dp__btn" @click="copy(script, 'script')">{{ copied === 'script' ? '✓ ' + $t('Copied') : $t('Copy script') }}</button>
        <button type="button" class="cf-dp__btn" @click="downloadText(script, 'ConflictProducts.lua')">⬇ {{ $t('Download .lua') }}</button>
        <button type="button" class="cf-dp__btn" @click="downloadText(csv, 'conflict-products.csv')">⬇ CSV</button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { robloxKit, type ConflictItem } from '@/services/robloxKit.service';

const props = defineProps<{ items: ConflictItem[] }>();
const STORE = 'sfs-conflict-product-ids';
const q = ref('');
const copied = ref('');
const zipBusy = ref(false);
const ids = reactive<Record<string, string>>({});
const images = reactive<Record<string, string>>({});

const items = computed(() => props.items.filter((i) => !i.free && i.robux > 0));
const UNI = 'sfs-conflict-universe';
const universe = ref('');
const apiKey = ref('');
const autoBusy = ref(false);
const autoStop = ref(false);
const autoDone = ref(0);
const autoTotal = ref(0);
const autoMsg = ref('');
const autoFailed = ref(false);
const autoErrors = ref<{ id: string; name: string; error: string }[]>([]);
function saveUniverse() { try { localStorage.setItem(UNI, universe.value); } catch { /* ignore */ } }
async function createAll() {
  const todo = items.value.filter((i) => !/^\d{5,}$/.test(ids[i.id] || ''));
  autoErrors.value = []; autoFailed.value = false; autoStop.value = false;
  if (!todo.length) { autoMsg.value = 'Every item already has a product ID.'; return; }
  autoBusy.value = true; autoDone.value = 0; autoTotal.value = todo.length;
  autoMsg.value = '';
  for (const it of todo) {
    if (autoStop.value) break;
    try {
      const r = await robloxKit.conflictCreateProduct({ universe_id: universe.value, api_key: apiKey.value, item_id: it.id, image: images[it.id] || draw(it) });
      if (r.product_id) { ids[it.id] = String(r.product_id); save(); }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      autoErrors.value.push({ id: it.id, name: it.name, error: msg });
      // a wrong key / universe fails the same way for every item: stop after two in a row
      if (autoErrors.value.length >= 2 && autoDone.value === 0) { autoFailed.value = true; break; }
    }
    autoDone.value += 1;
    await new Promise((r) => setTimeout(r, 450)); // Roblox allows a few requests per second
  }
  autoBusy.value = false;
  const made = items.value.filter((i) => /^\d{5,}$/.test(ids[i.id] || '')).length;
  autoMsg.value = autoFailed.value
    ? 'Stopped: Roblox refused the first requests - check the Universe ID, the API key and its developer-product read + write permission.'
    : `Done: ${made} of ${items.value.length} items have a product ID. ${autoErrors.value.length ? 'Fix the errors below and press Create again (only missing ones are created).' : 'Now copy the Studio script below.'}`;
  apiKey.value = '';
}
const shown = computed(() => {
  const s = q.value.trim().toLowerCase();
  return s ? items.value.filter((i) => (i.name + ' ' + i.id + ' ' + i.cat).toLowerCase().includes(s)) : items.value;
});
const filled = computed(() => items.value.filter((i) => /^\d{5,}$/.test(ids[i.id] || '')).length);

function nameOf(it: ConflictItem): string { return it.name.slice(0, 50); }
function descOf(it: ConflictItem): string {
  const how = it.kind === 'tool'
    ? 'Owned forever: buy it once, it is saved to your account and in your hotbar every match.'
    : it.kind === 'nuke'
      ? 'Owned forever: launch it from your Arsenal (key 0) from a working launch site; it recharges after each launch.'
      : 'Owned forever: deploy it from your Arsenal (key 0), and again whenever it is destroyed.';
  return `${it.about} ${how} - The Conflict.`.slice(0, 1000);
}
function categoryOf(it: ConflictItem): string {
  if (it.kind === 'tool') return 'Weapons / Gear';
  if (it.kind === 'nuke') return 'Power-ups / Abilities';
  return 'Vehicles';
}

async function copy(text: string, key: string) {
  try { await navigator.clipboard.writeText(text); } catch {
    const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); } finally { t.remove(); }
  }
  copied.value = key;
  window.setTimeout(() => { if (copied.value === key) copied.value = ''; }, 1500);
}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(ids)); } catch { /* private mode */ }
}

const script = computed(() => {
  const lines = [
    '-- The Conflict: developer product ids (run once in the Studio command bar, then publish)',
    'local f = game.ServerStorage:FindFirstChild("ConflictProducts") or Instance.new("Folder")',
    'f.Name = "ConflictProducts"; f.Parent = game.ServerStorage',
    'local function set(n, v) local x = f:FindFirstChild(n) or Instance.new("IntValue"); x.Name = n; x.Value = v; x.Parent = f end',
  ];
  for (const it of items.value) {
    const v = ids[it.id] || '';
    if (/^\d{5,}$/.test(v)) lines.push(`set("ProductId_${it.id}", ${v}) -- ${it.name}`);
  }
  lines.push('print("ConflictProducts: " .. #f:GetChildren() .. " product ids saved")');
  return lines.join('\n');
});
const csv = computed(() => {
  const esc = (s: string) => '"' + s.replace(/"/g, '""') + '"';
  const rows = [['key', 'name', 'description', 'price', 'category', 'product_id'].join(',')];
  for (const it of items.value) rows.push([`ProductId_${it.id}`, esc(nameOf(it)), esc(descOf(it)), it.robux, esc(categoryOf(it)), ids[it.id] || ''].join(','));
  return rows.join('\n');
});

// ---- the product image: 512x512, drawn here (no upload, no network) ----
const CAT_COL: Record<string, [string, string]> = {
  Light: ['#1b5e20', '#66bb6a'], Explosives: ['#bf360c', '#ffa726'], Heavy: ['#0d47a1', '#42a5f5'], Strategic: ['#4a0010', '#ff1744'],
};
function draw(it: ConflictItem): string {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  if (!g) return '';
  const [a, b] = CAT_COL[it.cat] || ['#263238', '#90a4ae'];
  const grad = g.createRadialGradient(256, 210, 40, 256, 256, 380);
  grad.addColorStop(0, b); grad.addColorStop(1, a);
  g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 2;
  for (let x = 32; x < 512; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(512, x); g.stroke(); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '230px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
  g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 24;
  g.fillText(it.icon || '⭐', 256, 225);
  g.shadowBlur = 0;
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 392, 512, 120);
  g.fillStyle = '#ffffff';
  let size = 54;
  g.font = `900 ${size}px "Segoe UI",Arial,sans-serif`;
  while (g.measureText(it.name).width > 470 && size > 26) { size -= 2; g.font = `900 ${size}px "Segoe UI",Arial,sans-serif`; }
  g.fillText(it.name, 256, 440);
  g.font = '700 24px "Segoe UI",Arial,sans-serif'; g.fillStyle = '#ffd28a';
  g.fillText('THE CONFLICT', 256, 486);
  g.font = '700 22px "Segoe UI",Arial,sans-serif'; g.fillStyle = 'rgba(255,255,255,0.85)'; g.textAlign = 'left';
  g.fillText(it.cat.toUpperCase(), 22, 30);
  return c.toDataURL('image/png');
}
function download(it: ConflictItem) {
  const url = images[it.id] || draw(it);
  const a = document.createElement('a'); a.href = url; a.download = `conflict-${it.id}-512.png`; a.click();
}
async function downloadAll() {
  zipBusy.value = true;
  for (const it of items.value) { download(it); await new Promise((r) => setTimeout(r, 350)); }
  zipBusy.value = false;
}
function downloadText(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function render() { for (const it of items.value) if (!images[it.id]) images[it.id] = draw(it); }

onMounted(() => {
  try { Object.assign(ids, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* ignore */ }
  try { universe.value = localStorage.getItem(UNI) || ''; } catch { /* ignore */ }
  render();
});
watch(items, render);
</script>

<style scoped>
.cf-dp__h { margin: 0 0 0.4rem; font-size: clamp(1.1rem, 2.5vw, 1.4rem); }
.cf-dp__h4 { margin: 0 0 0.3rem; }
.cf-dp__muted { color: var(--sfs-text-muted, #9aa4bc); font-size: 0.9rem; }
.cf-dp__bar { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; margin: 0.8rem 0; }
.cf-dp__search { flex: 1 1 14rem; min-inline-size: 0; padding: 0.55rem 0.8rem; border-radius: 0.6rem; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.2);
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06); color: inherit; }
.cf-dp__progress { font-weight: 700; }
.cf-dp__list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.8rem; }
.cf-dp__card { display: grid; grid-template-columns: minmax(0, 9rem) minmax(0, 1fr); gap: 0.9rem; padding: 0.9rem; border-radius: 0.9rem;
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06); border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.12); }
@media (max-width: 640px) { .cf-dp__card { grid-template-columns: minmax(0, 1fr); } }
.cf-dp__media { display: grid; gap: 0.4rem; justify-items: center; align-content: start; }
.cf-dp__img { inline-size: 100%; max-inline-size: 8rem; block-size: auto; border-radius: 0.7rem; }
.cf-dp__fields { display: grid; gap: 0.35rem; min-inline-size: 0; }
.cf-dp__title { font-weight: 800; font-size: 1.05rem; }
.cf-dp__tag { font-size: 0.75rem; padding: 0.1rem 0.5rem; border-radius: 1rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.12); margin-inline-start: 0.3rem; }
.cf-dp__field { display: grid; grid-template-columns: minmax(0, 9rem) minmax(0, 1fr) auto; gap: 0.5rem; align-items: center; }
.cf-dp__field--top { align-items: start; }
@media (max-width: 520px) { .cf-dp__field { grid-template-columns: minmax(0, 1fr) auto; } .cf-dp__label { grid-column: 1 / -1; } }
.cf-dp__label { font-size: 0.85rem; color: var(--sfs-text-muted, #9aa4bc); }
.cf-dp__value { overflow-wrap: anywhere; min-inline-size: 0; }
.cf-dp__desc { margin: 0; font-size: 0.9rem; unicode-bidi: plaintext; }
.cf-dp__on { font-weight: 800; color: var(--sfs-success-text, #4cc778); }
.cf-dp__copy, .cf-dp__btn { padding: 0.4rem 0.8rem; border-radius: 0.55rem; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.25);
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.1); color: inherit; font-weight: 700; cursor: pointer; min-block-size: 2.2rem; }
.cf-dp__copy:hover, .cf-dp__btn:hover { background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.18); }
.cf-dp__btn--small { font-size: 0.8rem; padding: 0.3rem 0.6rem; }
.cf-dp__input { min-inline-size: 0; padding: 0.45rem 0.7rem; border-radius: 0.55rem; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.25);
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06); color: inherit; font-family: ui-monospace, monospace; }
.cf-dp__bad { color: var(--sfs-danger-text, #ff6b6b); font-size: 0.8rem; }
.cf-dp__ok { color: var(--sfs-success-text, #4cc778); font-weight: 800; }
.cf-dp__script { margin-block-start: 1.2rem; }
.cf-dp__auto { margin: 0.8rem 0 1rem; padding: 0.9rem 1rem; border-radius: 0.9rem; border: 2px solid var(--sfs-accent, #ff8a1f);
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.07); }
.cf-dp__steps { margin: 0.3rem 0 0.7rem; padding-inline-start: 1.2rem; display: grid; gap: 0.3rem; font-size: 0.92rem; }
.cf-dp__autoRow { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: end; }
.cf-dp__autoField { display: grid; gap: 0.25rem; flex: 1 1 14rem; min-inline-size: 0; }
.cf-dp__btn--go { background: var(--sfs-accent, #ff8a1f); color: var(--sfs-on-accent, #1a0e04); border-color: transparent; }
.cf-dp__btn:disabled { opacity: 0.55; cursor: not-allowed; }
.cf-dp__autoMsg { margin: 0.6rem 0 0; font-weight: 700; }
.cf-dp__errs { margin: 0.4rem 0 0; padding-inline-start: 1.2rem; font-size: 0.85rem; color: var(--sfs-danger-text, #ff8a8a); }
.cf-dp__code { inline-size: 100%; box-sizing: border-box; font-family: ui-monospace, monospace; font-size: 0.8rem; padding: 0.7rem; border-radius: 0.6rem;
  background: #0f1422; color: #d7e3ff; border: 1px solid rgb(255 255 255 / 0.15); direction: ltr; resize: vertical; }
.cf-dp__row { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-block-start: 0.5rem; }
</style>
