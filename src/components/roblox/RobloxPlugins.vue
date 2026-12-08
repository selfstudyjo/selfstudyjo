<template>
  <div class="rk-page rk-library rk-plugins">
    <aside class="rk-side">
      <section class="rk-card">
        <h3 class="rk-h">🧩 {{ $t('Studio Plugins') }}</h3>
        <p class="rk-hint">{{ $t('{v0} Roblox Studio plugins. Each is one self-contained file: everything it needs - libraries, items, effects - is inside it, so it works offline.', { v0: plugins.length || 20 }) }}</p>
        <input v-model="q" class="rk-input" type="search" maxlength="80" :placeholder="$t('Search plugins')" />
      </section>
      <section v-for="g in groups" :key="g.cat" class="rk-card">
        <h4 class="rk-h rk-h--sm">{{ $t(g.cat) }}</h4>
        <div class="rk-libgrid">
          <button v-for="p in g.items" :key="p.id" type="button" class="rk-libcard" :class="{ 'is-on': sel?.id === p.id }" :aria-pressed="sel?.id === p.id" @click="pick(p)">
            <span class="rk-libcard__icon">{{ p.icon }}</span>
            <span class="rk-libcard__name">{{ $t(p.name) }}</span>
            <span class="rk-libcard__meta">{{ p.bundle ? $t('with bundled library') : $t('tool') }}</span>
          </button>
        </div>
      </section>
      <p v-if="loading" class="rk-muted">{{ $t('Loading…') }}</p>
      <p v-if="error" class="rk-error">{{ error }} <button class="rk-link" @click="load">{{ $t('Retry') }}</button></p>
    </aside>

    <main class="rk-main">
      <div v-if="sel" class="rk-grid2 rk-plugins__detail">
        <section class="rk-card">
          <h2 class="rk-title">{{ sel.icon }} {{ $t(sel.name) }}</h2>
          <p>{{ $t(sel.description) }}</p>
          <ul class="rk-plugins__feat">
            <li v-for="f in sel.features" :key="f">✔ {{ $t(f) }}</li>
          </ul>
          <p class="rk-muted">
            {{ $t('Version {v0}', { v0: sel.version }) }}
            <template v-if="detail?.stats"> · {{ kb(detail.stats.bytes) }}<template v-if="detail.stats.assets"> · {{ $t('{v0} bundled assets', { v0: detail.stats.assets }) }}</template></template>
          </p>
          <div class="rk-actions">
            <button type="button" class="rk-btn rk-btn--primary" :disabled="dl" @click="download">{{ dl ? $t('Preparing…') : '⬇ ' + $t('Download plugin (.rbxmx)') }}</button>
          </div>
          <h3 class="rk-h">{{ $t('Install') }}</h3>
          <ol class="rk-steps">
            <li>{{ $t('In Roblox Studio open the Plugins tab > Plugins Folder, and put the .rbxmx file there. Restart Studio.') }}</li>
            <li>{{ $t('Or: insert the file into a place, right-click its Script > Save as Local Plugin.') }}</li>
            <li>{{ $t('A "Self Study" button appears in the Plugins tab; it opens the panel shown on the right.') }}</li>
          </ol>
          <h3 class="rk-h">{{ $t('Publish or sell it') }}</h3>
          <ol class="rk-steps">
            <li>{{ $t('Insert the file into a place, right-click the plugin Script > Publish as Plugin.') }}</li>
            <li>{{ $t('In the Creator Hub, give it a thumbnail and a description, then turn on Distribute on Creator Store.') }}</li>
            <li>{{ $t('To sell it, set a price in USD (plugins are sold for real money; you need ID verification and a Roblox Creator Store seller account).') }}</li>
            <li>{{ $t('Roblox fees and rules change - check the Creator Hub before you set a price.') }}</li>
          </ol>
        </section>

        <section class="rk-card">
          <h3 class="rk-h">{{ $t('Preview') }}</h3>
          <p class="rk-hint">{{ $t('This is the plugin\'s own panel, drawn from the same layout file that is inside the plugin.') }}</p>
          <div class="rk-studio" role="img" :aria-label="$t('Preview of the plugin panel')">
            <div class="rk-studio__bar"><span>{{ $t(sel.name) }}</span><span aria-hidden="true">✕</span></div>
            <div class="rk-studio__body">
              <template v-for="(c, i) in sel.controls" :key="i">
                <div v-if="c.type === 'header'" class="rk-studio__h">{{ $t(c.text || '') }}</div>
                <div v-else-if="c.type === 'note'" class="rk-studio__note">{{ $t(c.text || '') }}</div>
                <div v-else-if="c.type === 'button'" class="rk-studio__btn" :class="{ 'is-primary': c.primary }">{{ $t(c.label || '') }}</div>
                <div v-else-if="c.type === 'list'" class="rk-studio__list" :style="{ blockSize: Math.min(140, c.height || 120) + 'px' }">
                  <div v-for="n in 4" :key="n" class="rk-studio__row">{{ sampleRow(n) }}</div>
                </div>
                <div v-else-if="c.type === 'status'" class="rk-studio__note">{{ $t('Ready.') }}</div>
                <div v-else class="rk-studio__field">
                  <span>{{ $t(c.label || c.id || '') }}</span>
                  <span v-if="c.type === 'choice'" class="rk-studio__in">‹ {{ c.default ?? c.options?.[0] ?? '…' }} ›</span>
                  <span v-else-if="c.type === 'toggle'" class="rk-studio__in" :class="{ 'is-on': c.default }">{{ c.default ? $t('On') : $t('Off') }}</span>
                  <span v-else-if="c.type === 'colour'" class="rk-studio__in"><i class="rk-studio__sw" :style="{ background: c.default }" />{{ c.default }}</span>
                  <span v-else class="rk-studio__in">{{ c.default ?? '' }}</span>
                </div>
              </template>
            </div>
          </div>
        </section>
      </div>
      <div v-else class="rk-card"><p class="rk-muted">{{ $t('Pick a plugin.') }}</p></div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, shallowRef, computed, onMounted } from 'vue';
import { robloxFxService, type StudioPlugin } from '@/services/robloxFx.service';
import { useI18n } from '@/i18n/runtime';

const { t } = useI18n();
const plugins = ref<StudioPlugin[]>([]);
const sel = shallowRef<StudioPlugin | null>(null);
const detail = shallowRef<StudioPlugin | null>(null);
const q = ref('');
const loading = ref(false); const error = ref(''); const dl = ref(false);

const groups = computed(() => {
  const s = q.value.trim().toLowerCase();
  const out: Array<{ cat: string; items: StudioPlugin[] }> = [];
  for (const p of plugins.value) {
    if (s && !(p.name + ' ' + p.description).toLowerCase().includes(s)) continue;
    let g = out.find((x) => x.cat === p.category);
    if (!g) out.push(g = { cat: p.category, items: [] });
    g.items.push(p);
  }
  return out;
});

const SAMPLES: Record<string, string[]> = {
  'parts-animations': ['🌪️ Tornado', '⛈️ Storm Cloud with Rain & Thunder', '✈️ Airliner on a Flight Path', '🧟 Zombie that Chases Players'],
  'create-item': ['⚔️ Katana', '🚗 Sports Car', '🏠 Cottage', '🌳 Oak Tree'],
  'script-snippets': ['Day and Night Cycle', 'Round System', 'Kill Part', 'Click Door'],
  'sound-browser': ['Rain', 'Thunder', 'Wind', 'Heli Rotor'],
  'performance-auditor': ['Parts: 4,210   Scripts: 38', 'Loose unanchored parts: 3', 'Heavy model: City - 2,140 parts', 'Shadow-casting lights: 6'],
  'workspace-cleaner': ['empty Model: Workspace.Model', 'duplicate script: Door.Script', 'below the world: Part', 'invisible and does nothing: Part'],
};
function sampleRow(n: number) { return (SAMPLES[sel.value?.id || ''] || ['…', '…', '…', '…'])[n - 1]; }
function kb(b: number) { return b > 1024 * 1024 ? (b / 1024 / 1024).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB'; }

async function load() {
  loading.value = true; error.value = '';
  try {
    plugins.value = (await robloxFxService.plugins()).plugins;
    if (!sel.value && plugins.value[0]) pick(plugins.value[0]);
  } catch (e: any) { error.value = t('Could not reach the Roblox service.') + ' ' + (e?.message || ''); } finally { loading.value = false; }
}
async function pick(p: StudioPlugin) {
  sel.value = p; detail.value = null;
  try { detail.value = (await robloxFxService.plugin(p.id)).plugin; } catch { /* the size is a nicety */ }
}
async function download() {
  if (!sel.value) return;
  dl.value = true; error.value = '';
  try { await robloxFxService.downloadPlugin(sel.value); } catch (e: any) { error.value = String(e?.message || e); } finally { dl.value = false; }
}
onMounted(load);
</script>

<style scoped>
.rk-plugins__feat { list-style: none; padding: 0; margin: 0.5rem 0; display: grid; gap: 0.25rem; }
.rk-h--sm { font-size: 0.95rem; }
.rk-studio { border-radius: 8px; overflow: hidden; background: #2e2e2e; color: #e6e6e6; font: 14px/1.3 'Source Sans Pro', system-ui, sans-serif; max-inline-size: 22rem; border: 1px solid #1f1f1f; direction: ltr; }
.rk-studio__bar { display: flex; justify-content: space-between; padding: 0.35rem 0.6rem; background: #252525; font-weight: 600; font-size: 13px; }
.rk-studio__body { display: grid; gap: 6px; padding: 10px 12px 14px; max-block-size: 34rem; overflow-y: auto; }
.rk-studio__h { font-size: 17px; font-weight: 700; }
.rk-studio__note { color: #9a9a9a; font-size: 13px; }
.rk-studio__btn { background: #3a3a3a; border-radius: 6px; text-align: center; padding: 6px; font-weight: 700; }
.rk-studio__btn.is-primary { background: #00a2ff; color: #fff; }
.rk-studio__field { display: grid; grid-template-columns: 45% minmax(0, 1fr); align-items: center; gap: 4px; }
.rk-studio__in { background: #252525; border-radius: 4px; padding: 3px 6px; min-block-size: 22px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rk-studio__in.is-on { background: #2eb85c; color: #fff; }
.rk-studio__sw { display: inline-block; inline-size: 12px; block-size: 12px; border-radius: 3px; margin-inline-end: 4px; vertical-align: -1px; }
.rk-studio__list { background: #252525; border-radius: 6px; padding: 2px; overflow: hidden; display: grid; align-content: start; gap: 2px; }
.rk-studio__row { padding: 3px 6px; background: #2b2b2b; border-radius: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
