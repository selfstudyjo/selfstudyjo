<template>
  <section class="cf" :aria-label="$t('The Conflict')">
    <!-- not an administrator -->
    <div v-if="!isAdmin" class="cf-lock">
      <div class="cf-lock__icon" aria-hidden="true">🔒</div>
      <h2>{{ $t('The Conflict') }}</h2>
      <p>{{ $t('This game is a commercial product of Self Study. Only administrators can download it and open its guides.') }}</p>
    </div>

    <template v-else>
      <!-- hero -->
      <header class="cf-hero">
        <div class="cf-hero__text">
          <p class="cf-kicker">{{ $t('Roblox multiplayer fighting game') }}</p>
          <h2 class="cf-title">THE CONFLICT</h2>
          <p class="cf-lead">{{ $t('Four modes, thirty worlds, bots or real players, weapon shops that earn Robux, weapons saved to each player forever, free weapon halls and free nukes, an arsenal on key 0, a world map, disasters and a lobby where every round is voted.') }}</p>
          <ul class="cf-stats">
            <li><b>{{ info?.modes.length ?? 4 }}</b><span>{{ $t('modes') }}</span></li>
            <li><b>{{ info?.worlds.length ?? 30 }}</b><span>{{ $t('worlds') }}</span></li>
            <li><b>{{ totalMaps }}</b><span>{{ $t('maps') }}</span></li>
            <li><b>{{ info?.shop.length ?? 0 }}</b><span>{{ $t('shop items') }}</span></li>
          </ul>
          <div class="cf-actions">
            <button type="button" class="cf-btn cf-btn--primary" :disabled="busy || !info" @click="download">
              {{ busy ? (building ? $t('Building the game file… (1-2 min)') : $t('Downloading…')) : $t('Download The Conflict') }}
            </button>
            <a class="cf-btn" href="#cf-guides" @click.prevent="scrollTo('cf-guides')">{{ $t('Open the guides') }}</a>
          </div>
          <p class="cf-note">{{ $t('One file (about 25 MB) holds the whole game and all 30 worlds. The first download after an update is built on the server, which takes a minute or two.') }}</p>
        </div>
        <div class="cf-hero__art" aria-hidden="true">
          <div class="cf-art__sky"></div>
          <div class="cf-art__nuke"></div>
          <div class="cf-art__city"><i v-for="n in 9" :key="n" :style="{ '--h': (20 + (n * 37) % 60) + '%' }"></i></div>
          <div class="cf-art__jet">✈️</div>
          <div class="cf-art__flag cf-art__flag--red"></div>
          <div class="cf-art__flag cf-art__flag--blue"></div>
        </div>
      </header>

      <p v-if="error" class="cf-error" role="alert">{{ error }}</p>
      <p v-if="loading" class="cf-muted">{{ $t('Loading…') }}</p>

      <template v-if="info">
        <!-- modes -->
        <section class="cf-block">
          <h3 class="cf-h">{{ $t('Game modes') }}</h3>
          <div class="cf-grid">
            <article v-for="m in info.modes" :key="m.id" class="cf-card cf-mode">
              <div class="cf-mode__top">
                <span class="cf-mode__icon" aria-hidden="true">{{ MODE_ICON[m.id] }}</span>
                <span class="cf-pill" :class="m.team ? 'cf-pill--team' : 'cf-pill--solo'">{{ m.team ? $t('Team') : $t('Solo') }}</span>
              </div>
              <h4>{{ m.name }}</h4>
              <p>{{ m.about }}</p>
              <p class="cf-muted">{{ m.minutes }} {{ $t('min match') }}</p>
            </article>
          </div>
        </section>

        <!-- worlds -->
        <section class="cf-block">
          <div class="cf-head">
            <h3 class="cf-h">{{ $t('Worlds (stages)') }}</h3>
            <div class="cf-filters">
              <input v-model="q" type="search" class="cf-input" :placeholder="$t('Search worlds, terrain, weather…')" :aria-label="$t('Search worlds')" />
              <select v-model="mapsFilter" class="cf-input" :aria-label="$t('Number of maps')">
                <option value="">{{ $t('Any size') }}</option>
                <option value="4">4 {{ $t('maps') }}</option>
                <option value="6">6 {{ $t('maps') }}</option>
                <option value="8">8 {{ $t('maps') }}</option>
              </select>
            </div>
          </div>
          <p class="cf-muted">{{ $t('Every world is inside the game file. Each round, players vote between four of them; a tie or no vote picks at random.') }}</p>
          <div class="cf-grid cf-grid--worlds">
            <article v-for="w in worlds" :key="w.id" class="cf-card cf-world">
              <div class="cf-world__top">
                <span class="cf-world__icon" aria-hidden="true">{{ w.icon }}</span>
                <div>
                  <h4>{{ w.name }}</h4>
                  <p class="cf-muted">{{ w.maps }} {{ $t('maps') }} · {{ w.weather }}<template v-if="w.events"> · {{ w.events }}</template></p>
                </div>
              </div>
              <p>{{ w.tagline }}</p>
              <ul class="cf-chips"><li v-for="(t, i) in w.theme_names" :key="w.id + i">{{ t }}</li></ul>
              <div class="cf-world__foot" v-if="w.free">
                <span class="cf-pill cf-pill--solo">{{ $t('Free weapons') }}: {{ w.free.tier }}</span>
                <span class="cf-pill cf-pill--team">{{ w.free.vehicles }} {{ $t('free vehicles') }}</span>
                <span v-if="w.free.nukes" class="cf-pill cf-pill--nuke">☢ {{ w.free.nukes }} {{ $t('free nukes') }}</span>
              </div>
            </article>
          </div>
          <p v-if="!worlds.length" class="cf-muted">{{ $t('No world matches.') }}</p>
        </section>

        <!-- shop -->
        <section class="cf-block">
          <h3 class="cf-h">{{ $t('Weapon shops') }}</h3>
          <p class="cf-muted">{{ $t('Every item is a library asset with a rotating 3D preview in the game. Weapons are saved to the player forever (never sold twice); vehicles, aircraft and nukes go to the Arsenal (key 0). Free weapons are not sold: they stand on tables in FREE WEAPONS halls. Create one developer product per item on the Creator Hub and paste its ID into Armory > Configuration > ProductId_<item>. The nuke is Robux only.') }}</p>
          <div class="cf-shop">
            <div v-for="cat in CATS" :key="cat" class="cf-card">
              <h4 class="cf-shop__cat" :data-cat="cat">{{ cat }}</h4>
              <table class="cf-table">
                <thead><tr><th>{{ $t('Item') }}</th><th>R$</th><th>{{ $t('Coins') }}</th><th>{{ $t('Product key') }}</th></tr></thead>
                <tbody>
                  <tr v-for="it in shopBy(cat)" :key="it.id">
                    <td><span aria-hidden="true">{{ it.icon }}</span> {{ it.name }}</td>
                    <td class="cf-num">{{ it.robux }}</td>
                    <td class="cf-num">{{ it.coins || '—' }}</td>
                    <td><code>ProductId_{{ it.id }}</code></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- developer products: every field of the Roblox form, ready to copy -->
        <ConflictProducts :items="info.shop || []" />

        <!-- guides -->
        <section id="cf-guides" class="cf-block">
          <h3 class="cf-h">{{ $t('Guides') }}</h3>
          <div class="cf-tabs" role="tablist" :aria-label="$t('Guides')">
            <button v-for="(g, key) in info.guide" :key="key" type="button" role="tab" :aria-selected="guideKey === key"
                    :class="['cf-tab', { 'is-on': guideKey === key }]" @click="openGuide(String(key))">
              <span aria-hidden="true">{{ g.icon }}</span> {{ g.title }}
            </button>
          </div>
          <div v-if="guide" class="cf-tutor cf-card">
            <div class="cf-screen" aria-hidden="true">
              <div class="cf-screen__bar"><i></i><i></i><i></i><span>{{ guide.title }}</span></div>
              <div class="cf-screen__body">
                <div class="cf-screen__big" :key="guideKey + step">{{ guide.icon }}</div>
                <div class="cf-screen__cursor" :key="'c' + guideKey + step"></div>
                <div class="cf-screen__panel" :key="'p' + guideKey + step">{{ step + 1 }} / {{ guide.steps.length }}</div>
              </div>
            </div>
            <div class="cf-tutor__text">
              <div class="cf-progress" role="progressbar" :aria-valuenow="step + 1" aria-valuemin="1" :aria-valuemax="guide.steps.length">
                <i :style="{ inlineSize: ((step + 1) / guide.steps.length * 100) + '%' }"></i>
              </div>
              <p class="cf-step" aria-live="polite"><b>{{ $t('Step') }} {{ step + 1 }}.</b> {{ guide.steps[step] }}</p>
              <div class="cf-tutor__ctl">
                <button type="button" class="cf-btn cf-btn--sm" :disabled="step === 0" @click="go(-1)">{{ $t('Back') }}</button>
                <button type="button" class="cf-btn cf-btn--sm" @click="playing = !playing">{{ playing ? $t('Pause') : $t('Play') }}</button>
                <button type="button" class="cf-btn cf-btn--sm cf-btn--primary" :disabled="step >= guide.steps.length - 1" @click="go(1)">{{ $t('Next') }}</button>
              </div>
              <ol class="cf-steps">
                <li v-for="(s, i) in guide.steps" :key="i" :class="{ 'is-on': i === step }"><button type="button" @click="step = i; playing = false">{{ s }}</button></li>
              </ol>
            </div>
          </div>
        </section>

        <!-- settings -->
        <section class="cf-block">
          <h3 class="cf-h">{{ $t('Settings you can change in Studio') }}</h3>
          <p class="cf-muted">{{ $t('The Conflict > Configuration. The scripts are locked; change these values instead.') }}</p>
          <ul class="cf-config"><li v-for="(v, k) in info.config" :key="k"><code>{{ k }}</code><span>{{ v }}</span></li></ul>
        </section>
      </template>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useAuthStore } from '@/store/auth';
import { robloxKit, type ConflictInfo, type ConflictItem } from '@/services/robloxKit.service';
import ConflictProducts from './ConflictProducts.vue';

const auth = useAuthStore();
const isAdmin = computed(() => !!auth.user?.is_admin);
const info = ref<ConflictInfo | null>(null);
const loading = ref(false);
const error = ref('');
const busy = ref(false);
const building = ref(false);
const q = ref('');
const mapsFilter = ref('');
const guideKey = ref('install');
const step = ref(0);
const playing = ref(false);
const CATS = ['Light', 'Explosives', 'Heavy', 'Strategic'];
const MODE_ICON: Record<string, string> = { ffa: '💥', ctf: '🚩', nuke: '☢️', hostage: '🛟' };

const totalMaps = computed(() => (info.value?.worlds || []).reduce((n, w) => n + w.maps, 0));
const worlds = computed(() => {
  const term = q.value.trim().toLowerCase();
  return (info.value?.worlds || []).filter((w) => {
    if (mapsFilter.value && String(w.maps) !== mapsFilter.value) return false;
    if (!term) return true;
    return [w.name, w.tagline, w.weather, w.events, ...w.theme_names].join(' ').toLowerCase().includes(term);
  });
});
const guide = computed(() => info.value?.guide?.[guideKey.value] || null);
function shopBy(cat: string): ConflictItem[] { return (info.value?.shop || []).filter((i) => i.cat === cat); }

async function load() {
  if (!isAdmin.value) return;
  loading.value = true; error.value = '';
  try { info.value = await robloxKit.conflict(); }
  catch (e: any) { error.value = String(e?.message || e); }
  finally { loading.value = false; }
}
let alive = true;
async function download() {
  busy.value = true; building.value = false; error.value = '';
  try {
    // the server builds the file once per version (1-2 minutes); poll until it is ready
    for (let i = 0; i < 60 && alive; i++) {
      const r = await robloxKit.conflictExport();
      if (r.building) {
        building.value = true;
        if (r.build?.state === 'failed') throw new Error(r.build.error || 'The build failed.');
        await new Promise((ok) => setTimeout(ok, 6000));
        continue;
      }
      building.value = false;
      robloxKit.save(r);
      return;
    }
    if (alive) throw new Error('The game file is still being built. Try again in a minute.');
  } catch (e: any) { error.value = String(e?.message || e); }
  finally { busy.value = false; building.value = false; }
}
function openGuide(k: string) { guideKey.value = k; step.value = 0; playing.value = true; }
function go(d: number) {
  const n = guide.value?.steps.length || 1;
  step.value = Math.max(0, Math.min(n - 1, step.value + d));
}
function scrollTo(id: string) { document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }

let timer: number | undefined;
watch(playing, (on) => {
  window.clearInterval(timer);
  if (!on) return;
  timer = window.setInterval(() => {
    const n = guide.value?.steps.length || 1;
    if (step.value >= n - 1) { playing.value = false; return; }
    step.value += 1;
  }, 5200);
});
watch(isAdmin, (v) => { if (v && !info.value) load(); });
onMounted(load);
onBeforeUnmount(() => { alive = false; window.clearInterval(timer); });
</script>

<style scoped>
.cf { --cf-accent: #ff7a1a; --cf-red: #e53935; --cf-blue: #1e88e5; display: grid; gap: 1.25rem; min-inline-size: 0; padding-block-end: 2rem; }
.cf-lock { text-align: center; padding: 3rem 1rem; border-radius: 1rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06); border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.12); }
.cf-lock__icon { font-size: 2.5rem; }
.cf-hero { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 1.25rem; align-items: stretch;
  padding: clamp(1rem, 3vw, 2rem); border-radius: 1.1rem; background: linear-gradient(135deg, #10172a, #1c1320 60%, #2a1810); color: #eef2fa; overflow: hidden; }
.cf-kicker { margin: 0; text-transform: uppercase; letter-spacing: 0.14em; font-size: 0.78rem; color: #ffb27a; }
.cf-title { margin: 0.2rem 0 0.4rem; font-size: clamp(2rem, 6vw, 3.6rem); font-weight: 900; letter-spacing: 0.04em; line-height: 1;
  background: linear-gradient(90deg, #ffd27a, var(--cf-accent) 45%, #ff4d4d); -webkit-background-clip: text; background-clip: text; color: transparent; }
.cf-lead { margin: 0 0 0.9rem; color: #cfd7e6; max-inline-size: 60ch; }
.cf-stats { list-style: none; padding: 0; margin: 0 0 1rem; display: flex; flex-wrap: wrap; gap: 0.6rem; }
.cf-stats li { display: grid; padding: 0.45rem 0.8rem; border-radius: 0.6rem; background: rgb(255 255 255 / 0.08); min-inline-size: 5.5rem; }
.cf-stats b { font-size: 1.35rem; color: #fff; }
.cf-stats span { font-size: 0.78rem; color: #b8c2d6; }
.cf-actions { display: flex; flex-wrap: wrap; gap: 0.6rem; }
.cf-note { margin: 0.7rem 0 0; font-size: 0.85rem; color: #aab4c8; }
.cf-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; min-block-size: max(2.5rem, 40px); padding: 0.5rem 1rem;
  border-radius: 0.6rem; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.25); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08);
  color: inherit; font-weight: 700; cursor: pointer; text-decoration: none; }
.cf-hero .cf-btn { color: #eef2fa; border-color: rgb(255 255 255 / 0.3); background: rgb(255 255 255 / 0.08); }
.cf-btn--primary, .cf-hero .cf-btn--primary { background: var(--cf-accent); border-color: var(--cf-accent); color: #1a0e04; }
.cf-btn--sm { min-block-size: max(2.1rem, 34px); padding: 0.3rem 0.7rem; font-size: 0.88rem; }
.cf-btn:disabled { opacity: 0.55; cursor: progress; }
.cf-btn:focus-visible, .cf-tab:focus-visible { outline: 2px solid var(--cf-accent); outline-offset: 2px; }

.cf-hero__art { position: relative; min-block-size: 15rem; border-radius: 0.9rem; overflow: hidden; background: #0c1222; }
.cf-art__sky { position: absolute; inset: 0; background: radial-gradient(circle at 70% 25%, #ff9b4a55, transparent 45%), linear-gradient(#141c33, #2b1b1f); }
.cf-art__nuke { position: absolute; inset-inline-start: 62%; inset-block-start: 14%; inline-size: 6rem; block-size: 6rem; border-radius: 50%;
  background: radial-gradient(circle, #fff3c4, #ff9b3d 45%, #ff4d2d 65%, transparent 70%); animation: cf-pulse 3.2s ease-in-out infinite; }
.cf-art__city { position: absolute; inset-inline: 0; inset-block-end: 0; block-size: 45%; display: flex; align-items: flex-end; gap: 4%; padding-inline: 4%; }
.cf-art__city i { flex: 1; block-size: var(--h); background: linear-gradient(#2f3a52, #1b2234); border-radius: 0.2rem 0.2rem 0 0;
  box-shadow: inset 0 0 0 2px rgb(255 255 255 / 0.04); }
.cf-art__jet { position: absolute; inset-block-start: 22%; font-size: 1.6rem; animation: cf-fly 6s linear infinite; }
.cf-art__flag { position: absolute; inset-block-end: 47%; inline-size: 1.4rem; block-size: 1rem; animation: cf-wave 1.6s ease-in-out infinite alternate; }
.cf-art__flag--red { inset-inline-start: 8%; background: var(--cf-red); }
.cf-art__flag--blue { inset-inline-end: 8%; background: var(--cf-blue); }
@keyframes cf-pulse { 0%, 100% { transform: scale(0.9); opacity: 0.85; } 50% { transform: scale(1.1); opacity: 1; } }
@keyframes cf-fly { from { transform: translateX(-3rem); } to { transform: translateX(40rem); } }
@keyframes cf-wave { from { transform: skewY(-6deg); } to { transform: skewY(6deg); } }

.cf-error { color: var(--sfs-danger-text, #ff6b6b); margin: 0; }
.cf-muted { color: var(--sfs-text-muted, #a8b0c4); margin: 0.2rem 0 0.6rem; font-size: 0.9rem; }
.cf-block { display: grid; gap: 0.5rem; min-inline-size: 0; }
.cf-h { margin: 0; font-size: 1.2rem; font-weight: 800; color: var(--sfs-text, #f0f0f8); }
.cf-head { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; justify-content: space-between; }
.cf-filters { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.cf-input { min-block-size: max(2.4rem, 38px); padding: 0.35rem 0.6rem; border-radius: 0.55rem; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.2);
  background: rgb(var(--sfs-sink-rgb, 0 0 0) / 0.25); color: var(--sfs-text, #f0f0f8); min-inline-size: min(100%, 14rem); }
.cf-grid { display: grid; gap: 0.8rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr)); }
.cf-grid--worlds { grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr)); }
.cf-card { padding: 0.9rem; border-radius: 0.9rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06); border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.12);
  min-inline-size: 0; overflow-wrap: anywhere; color: var(--sfs-text, #f0f0f8); }
.cf-card h4 { margin: 0.3rem 0; font-size: 1.02rem; }
.cf-card p { margin: 0.2rem 0; }
.cf-mode__top, .cf-world__top { display: flex; align-items: center; gap: 0.6rem; justify-content: space-between; }
.cf-world__top { justify-content: flex-start; }
.cf-mode__icon, .cf-world__icon { font-size: 1.8rem; }
.cf-pill { display: inline-block; padding: 0.1rem 0.55rem; border-radius: 999px; font-size: 0.75rem; font-weight: 700; }
.cf-pill--team { background: rgb(30 136 229 / 0.25); }
.cf-pill--solo { background: rgb(255 122 26 / 0.25); }
.cf-pill--good { background: rgb(var(--sfs-success-rgb, 76 199 120) / 0.25); }
.cf-pill--nuke { background: rgb(255 64 64 / 0.28); }
.cf-chips { list-style: none; padding: 0; margin: 0.4rem 0; display: flex; flex-wrap: wrap; gap: 0.3rem; }
.cf-chips li { padding: 0.1rem 0.5rem; border-radius: 999px; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.1); font-size: 0.78rem; }
.cf-world { display: flex; flex-direction: column; }
.cf-world__foot { margin-block-start: auto; display: flex; gap: 0.5rem; align-items: center; justify-content: space-between; flex-wrap: wrap; padding-block-start: 0.5rem; }
.cf-shop { display: grid; gap: 0.8rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 24rem), 1fr)); }
.cf-shop__cat { text-transform: uppercase; letter-spacing: 0.08em; }
.cf-shop__cat[data-cat='Light'] { color: #4cc778; }
.cf-shop__cat[data-cat='Explosives'] { color: var(--cf-accent); }
.cf-shop__cat[data-cat='Heavy'] { color: #5aa8ff; }
.cf-shop__cat[data-cat='Strategic'] { color: #ff5a5a; }
.cf-table { inline-size: 100%; border-collapse: collapse; font-size: 0.88rem; }
.cf-table th, .cf-table td { padding: 0.35rem 0.4rem; border-block-end: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.08); text-align: start; vertical-align: top; }
.cf-table code, .cf-config code { direction: ltr; unicode-bidi: isolate; font-size: 0.8rem; }
.cf-num { text-align: end; font-variant-numeric: tabular-nums; }

.cf-tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.cf-tab { padding: 0.45rem 0.8rem; border-radius: 999px; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.2); background: transparent;
  color: var(--sfs-text, #f0f0f8); cursor: pointer; font-weight: 600; min-block-size: max(2.3rem, 38px); }
.cf-tab.is-on { background: var(--cf-accent); color: #1a0e04; border-color: var(--cf-accent); }
.cf-tutor { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr); gap: 1rem; }
.cf-screen { border-radius: 0.7rem; overflow: hidden; background: #0e1424; border: 1px solid #2a3550; min-block-size: 14rem; display: flex; flex-direction: column; }
.cf-screen__bar { display: flex; gap: 0.35rem; align-items: center; padding: 0.4rem 0.6rem; background: #1a2238; color: #b8c2d6; font-size: 0.78rem; }
.cf-screen__bar i { inline-size: 0.6rem; block-size: 0.6rem; border-radius: 50%; background: #3a4766; }
.cf-screen__body { position: relative; flex: 1; display: grid; place-items: center; direction: ltr; }
.cf-screen__big { font-size: 3.6rem; animation: cf-pop 0.6s ease-out; }
.cf-screen__cursor { position: absolute; inline-size: 1rem; block-size: 1rem; border-radius: 50%; background: #fff; box-shadow: 0 0 0 0.35rem rgb(255 122 26 / 0.45);
  animation: cf-cursor 2.6s ease-in-out infinite; }
.cf-screen__panel { position: absolute; inset-block-end: 0.6rem; inset-inline-end: 0.6rem; padding: 0.2rem 0.6rem; border-radius: 0.4rem;
  background: var(--cf-accent); color: #1a0e04; font-weight: 800; font-size: 0.8rem; animation: cf-pop 0.5s ease-out; }
@keyframes cf-pop { from { transform: scale(0.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
@keyframes cf-cursor { 0% { transform: translate(-4rem, 3rem); } 45% { transform: translate(2.5rem, -1rem); } 55% { transform: translate(2.5rem, -1rem) scale(0.8); }
  100% { transform: translate(-4rem, 3rem); } }
.cf-progress { block-size: 0.4rem; border-radius: 999px; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.12); overflow: hidden; }
.cf-progress i { display: block; block-size: 100%; background: var(--cf-accent); transition: inline-size 0.4s ease; }
.cf-step { font-size: 1rem; line-height: 1.5; min-block-size: 4.5rem; }
.cf-tutor__ctl { display: flex; gap: 0.4rem; flex-wrap: wrap; }
.cf-steps { margin: 0.7rem 0 0; padding-inline-start: 1.2rem; display: grid; gap: 0.25rem; max-block-size: 16rem; overflow-y: auto; }
.cf-steps button { all: unset; cursor: pointer; color: var(--sfs-text-muted, #a8b0c4); font-size: 0.86rem; }
.cf-steps li.is-on button { color: var(--sfs-text, #f0f0f8); font-weight: 700; }
.cf-config { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.3rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr)); }
.cf-config li { display: flex; justify-content: space-between; gap: 0.5rem; padding: 0.3rem 0.5rem; border-radius: 0.4rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.05); font-size: 0.85rem; }
@media (max-width: 820px) {
  .cf-hero, .cf-tutor { grid-template-columns: minmax(0, 1fr); }
  .cf-hero__art { min-block-size: 10rem; }
}
@media (prefers-reduced-motion: reduce) {
  .cf-art__nuke, .cf-art__jet, .cf-art__flag, .cf-screen__cursor, .cf-screen__big, .cf-screen__panel { animation: none; }
}
</style>
