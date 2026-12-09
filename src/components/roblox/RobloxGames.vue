<template>
  <div class="rk-page rk-library rk-games">
    <aside class="rk-side">
      <section class="rk-card">
        <h3 class="rk-h">🎮 {{ $t('Games') }}</h3>
        <p class="rk-hint">{{ $t('Complete multiplayer games built from the library: map, rules, scores, GUI and cameras in one file. Download one, open it in Roblox Studio, test it with friends and publish it.') }}</p>
        <input v-model="q" class="rk-input" type="search" maxlength="80" :placeholder="$t('Search games')" />
      </section>
      <section class="rk-card">
        <h4 class="rk-h rk-h--sm">✨ {{ $t('Build a game from a description') }}</h4>
        <textarea v-model="prompt" class="rk-input rk-games__prompt" maxlength="600" rows="4"
                  :placeholder="$t('e.g. a first-person war game in the desert with tanks, a nuke and tornadoes')" />
        <label class="rk-games__check"><input v-model="useAi" type="checkbox" /> {{ $t('Use the AI to read my description') }}</label>
        <button type="button" class="rk-btn rk-btn--primary" :disabled="building || !prompt.trim()" @click="build">
          {{ building ? $t('Building…') : $t('Build the game') }}
        </button>
      </section>
      <section class="rk-card">
        <h4 class="rk-h rk-h--sm">{{ $t('Ready-made games') }}</h4>
        <div class="rk-libgrid">
          <button v-for="g in shown" :key="g.id" type="button" class="rk-libcard" :class="{ 'is-on': sel?.id === g.id && !custom }"
                  :aria-pressed="sel?.id === g.id && !custom" @click="pick(g)">
            <span class="rk-libcard__icon">{{ g.icon }}</span>
            <span class="rk-libcard__name">{{ g.name }}</span>
            <span class="rk-libcard__meta">{{ $t(g.genre) }}</span>
          </button>
        </div>
      </section>
      <p v-if="loading" class="rk-muted">{{ $t('Loading…') }}</p>
      <p v-if="error" class="rk-error">{{ error }} <button class="rk-link" @click="load">{{ $t('Retry') }}</button></p>
    </aside>

    <main class="rk-main">
      <div v-if="sel" class="rk-grid2">
        <section class="rk-card">
          <h2 class="rk-title">{{ sel.icon }} {{ sel.name }}</h2>
          <p class="rk-muted">{{ $t(sel.genre) }} · {{ $t(sel.mode_name) }}<template v-if="custom"> · {{ $t('built from your description ({v0})', { v0: source }) }}</template></p>
          <p class="rk-games__about">{{ sel.about }}</p>
          <ul class="rk-games__facts">
            <li>🎥 {{ $t('Camera') }}: {{ cameraName(sel.camera) }}</li>
            <li v-if="sel.nuke">☢ {{ $t('Nuke: 5-minute launch countdown on every screen; destroy the silo to stop it. If it goes off, everyone loses.') }}</li>
            <li v-if="sel.disasters.length">🌪️ {{ $t('Disasters') }}: {{ sel.disasters.join(', ') }}</li>
            <li v-if="sel.levels">🧗 {{ $t('{v0} levels, easy to hard', { v0: sel.levels }) }}</li>
            <li v-if="report">✅ {{ $t('Quality {v0}/100', { v0: report.score }) }} · {{ $t('{v0} parts', { v0: parts }) }}</li>
          </ul>
          <h3 class="rk-h">{{ $t('How to play') }}</h3>
          <p class="rk-games__controls">{{ sel.controls }}</p>
          <h3 class="rk-h">{{ $t('GUI in this game') }}</h3>
          <p class="rk-chips"><span v-for="k in sel.guis" :key="k" class="rk-chip">{{ k.replace(/_/g, ' ') }}</span></p>
          <div class="rk-actions">
            <button type="button" class="rk-btn rk-btn--primary" :disabled="dl" @click="download">
              {{ dl ? $t('Preparing…') : '⬇ ' + $t('Download .rbxmx') }}
            </button>
          </div>
          <p class="rk-hint">{{ $t('The file can be several megabytes: the whole map and every locked script are inside it.') }}</p>
        </section>

        <section class="rk-card">
          <template v-if="guide">
            <h3 class="rk-h">1. {{ $t('Download') }}</h3>
            <ol class="rk-steps"><li v-for="s in guide.download" :key="s">{{ $t(s) }}</li></ol>
            <h3 class="rk-h">2. {{ $t('Test in Roblox Studio') }}</h3>
            <ol class="rk-steps"><li v-for="s in guide.studio" :key="s">{{ $t(s) }}</li></ol>
            <h3 class="rk-h">3. {{ $t('Publish') }}</h3>
            <ol class="rk-steps"><li v-for="s in guide.publish" :key="s">{{ $t(s) }}</li></ol>
            <h3 class="rk-h">4. {{ $t('Play with friends') }}</h3>
            <ol class="rk-steps"><li v-for="s in guide.friends" :key="s">{{ $t(s) }}</li></ol>
            <p class="rk-hint">{{ $t('Roblox rules and fees change - check the Creator Hub before you publish or sell.') }}</p>
          </template>
        </section>
      </div>
      <div v-else class="rk-card"><p class="rk-muted">{{ $t('Pick a game.') }}</p></div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, shallowRef, computed, onMounted } from 'vue';
import { robloxKit, type GameEntry, type GameGuide, type GameSpec, type KitReport } from '@/services/robloxKit.service';
import { useI18n } from '@/i18n/runtime';

const { t } = useI18n();
const games = ref<GameEntry[]>([]);
const sel = shallowRef<GameEntry | null>(null);
const spec = shallowRef<GameSpec | null>(null);
const guide = shallowRef<GameGuide | null>(null);
const report = shallowRef<KitReport | null>(null);
const parts = ref(0);
const custom = ref(false);
const source = ref('');
const q = ref('');
const prompt = ref('');
const useAi = ref(true);
const loading = ref(false); const building = ref(false); const dl = ref(false); const error = ref('');

const shown = computed(() => {
  const s = q.value.trim().toLowerCase();
  return games.value.filter((g) => !s || (g.name + ' ' + g.genre + ' ' + g.mode_name + ' ' + g.about).toLowerCase().includes(s));
});
function cameraName(c: string) {
  return c === 'fps' ? t('First person (arms only)') : c === 'topdown' ? t('Top-down strategy') : t('Third person');
}
function countParts(d: any): number {
  let n = (d?.parts || []).length;
  for (const m of d?.models || []) n += countParts(m);
  return n;
}

async function load() {
  loading.value = true; error.value = '';
  try {
    const r = await robloxKit.games();
    games.value = r.games;
    guide.value = r.guide;
    if (!sel.value && r.games[0]) pick(r.games[0]);
  } catch (e: any) { error.value = t('Could not reach the Roblox service.') + ' ' + (e?.message || ''); } finally { loading.value = false; }
}
async function pick(g: GameEntry) {
  sel.value = g; custom.value = false; spec.value = null; report.value = null; parts.value = 0;
  try {
    const r = await robloxKit.game(g.id);
    if (sel.value?.id === g.id && !custom.value) { report.value = r.report; parts.value = countParts(r.design); }
  } catch { /* the quality line is a nicety */ }
}
async function build() {
  building.value = true; error.value = '';
  try {
    const r = await robloxKit.buildGame(prompt.value.trim(), useAi.value);
    sel.value = r.game; spec.value = r.spec; custom.value = true; source.value = r.source;
    report.value = r.report; parts.value = countParts(r.design); guide.value = r.guide;
  } catch (e: any) { error.value = String(e?.message || e); } finally { building.value = false; }
}
async function download() {
  if (!sel.value) return;
  dl.value = true; error.value = '';
  try {
    const ex = custom.value && spec.value ? await robloxKit.buildGameExport(spec.value) : await robloxKit.gameExport(sel.value.id);
    robloxKit.save(ex);
  } catch (e: any) { error.value = String(e?.message || e); } finally { dl.value = false; }
}
onMounted(load);
</script>

<style scoped>
.rk-h--sm { font-size: 0.95rem; }
.rk-games__prompt { inline-size: 100%; min-block-size: 5rem; resize: vertical; }
.rk-games__check { display: flex; gap: 0.4rem; align-items: center; margin-block: 0.4rem; font-size: 0.9rem; }
.rk-games__about { margin-block: 0.5rem; }
.rk-games__facts { list-style: none; padding: 0; margin: 0.5rem 0; display: grid; gap: 0.3rem; }
.rk-games__controls { white-space: pre-line; }
.rk-chips { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.rk-chip { padding: 0.15rem 0.55rem; border-radius: 999px; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.1); font-size: 0.85rem; }
</style>
