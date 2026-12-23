<template>
  <div class="roblox-tool">
    <!-- ═══ Header ═══ -->
    <header class="roblox-header rk-header">
      <div class="header-content">
        <div class="header-left">
          <div class="header-icon rk-logo" aria-hidden="true">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor"><path d="M5.2 2 2 18.8 18.8 22 22 5.2 5.2 2Zm8.3 13.9-5.4-1 1-5.4 5.4 1-1 5.4Z"/></svg>
          </div>
          <div>
            <h1>{{ $t('Roblox Creator Studio') }}</h1>
            <p class="header-subtitle">{{ $t('Create items and maps with AI, build in Studio, publish and sell on Roblox') }}</p>
          </div>
        </div>
      </div>
      <nav class="rk-nav" role="tablist" :aria-label="$t('Roblox tools')">
        <button v-for="tb in tabs" :key="tb.id" type="button" role="tab" :aria-selected="activeTool===tb.id"
                :class="['rk-nav__tab',{ 'is-on': activeTool===tb.id }]" @click="switchTool(tb.id)">
          <span class="rk-nav__i" aria-hidden="true">{{ tb.icon }}</span><span>{{ $t(tb.label) }}</span>
        </button>
      </nav>
    </header>

    <!-- ═══ HOME / STUDIO / CREATE / MAPS / GUIDES (lazy, kept alive once opened) ═══ -->
    <div v-if="opened.has('home')" v-show="activeTool==='home'" class="rk-tabpanel"><RobloxHome @go="switchTool($event)" /></div>
    <div v-if="opened.has('studio')" v-show="activeTool==='studio'" class="rk-tabpanel"><RobloxStudio :initial="studioDesign" @guide="openGuide" /></div>
    <div v-if="opened.has('library')" v-show="activeTool==='library'" class="rk-tabpanel"><RobloxLibrary @studio="openStudio" @guide="openGuide" /></div>
    <div v-if="opened.has('create')" v-show="activeTool==='create'" class="rk-tabpanel"><RobloxCreateItem @studio="openStudio" @guide="openGuide" /></div>
    <div v-if="opened.has('maps')" v-show="activeTool==='maps'" class="rk-tabpanel"><RobloxMapBuilder @studio="openStudio" @guide="openGuide" /></div>
    <div v-if="opened.has('world')" v-show="activeTool==='world'" class="rk-tabpanel"><RobloxWorldBuilder @studio="openStudio" @guide="openGuide" /></div>
    <div v-if="opened.has('guides')" v-show="activeTool==='guides'" class="rk-tabpanel"><RobloxGuides :design="guideDesign" :guide-id="guideId" /></div>

    <div v-if="opened.has('fx')" v-show="activeTool==='fx'" class="rk-tabpanel"><RobloxFxLibrary @guide="switchTool('guides')" /></div>
    <div v-if="opened.has('plugins')" v-show="activeTool==='plugins'" class="rk-tabpanel"><RobloxPlugins /></div>
    <div v-if="opened.has('games')" v-show="activeTool==='games'" class="rk-tabpanel"><RobloxGames /></div>
    <div v-if="opened.has('conflict')" v-show="activeTool==='conflict'" class="rk-tabpanel"><RobloxConflict /></div>

    <transition name="toast"><div v-if="toastMsg" class="toast" :class="toastType">{{ toastMsg }}</div></transition>
  </div>
</template>

<script setup lang="ts">
// The Roblox Creator Studio: a host for its tools, each its own chunk fetched the first time
// its tab is opened. The old "Animations" (one generic motion for any part) and "Part
// Designer" tabs were retired on 2026-12-08: Parts & Animations replaces both, with effects
// designed for what they are (selfstudy_roblox/robloxfx.py), and Plugins puts every tool in Studio.
import { ref, reactive, shallowRef, watch, nextTick, onMounted, defineAsyncComponent, computed } from 'vue';
import { useAuthStore } from '@/store/auth';
import { useRoute, useRouter } from 'vue-router';
import type { KitDesign } from '@/services/robloxKit.service';

const RobloxHome = defineAsyncComponent(() => import('@/components/roblox/RobloxHome.vue'));
const RobloxStudio = defineAsyncComponent(() => import('@/components/roblox/RobloxStudio.vue'));
const RobloxCreateItem = defineAsyncComponent(() => import('@/components/roblox/RobloxCreateItem.vue'));
const RobloxLibrary = defineAsyncComponent(() => import('@/components/roblox/RobloxLibrary.vue'));
const RobloxMapBuilder = defineAsyncComponent(() => import('@/components/roblox/RobloxMapBuilder.vue'));
const RobloxWorldBuilder = defineAsyncComponent(() => import('@/components/roblox/RobloxWorldBuilder.vue'));
const RobloxGuides = defineAsyncComponent(() => import('@/components/roblox/RobloxGuides.vue'));
const RobloxFxLibrary = defineAsyncComponent(() => import('@/components/roblox/RobloxFxLibrary.vue'));
const RobloxPlugins = defineAsyncComponent(() => import('@/components/roblox/RobloxPlugins.vue'));
const RobloxGames = defineAsyncComponent(() => import('@/components/roblox/RobloxGames.vue'));
const RobloxConflict = defineAsyncComponent(() => import('@/components/roblox/RobloxConflict.vue'));
type ToolId = 'home'|'studio'|'library'|'create'|'maps'|'world'|'games'|'conflict'|'guides'|'fx'|'plugins';
const allTabs: Array<{ id: ToolId; icon: string; label: string; admin?: boolean }> = [
  { id: 'home', icon: '🏠', label: 'Home' }, { id: 'studio', icon: '🛠', label: 'Studio' },
  { id: 'library', icon: '📚', label: 'Asset Library' }, { id: 'create', icon: '✨', label: 'Create Item' }, { id: 'maps', icon: '🗺️', label: 'Map Builder' },
  { id: 'world', icon: '🌍', label: 'World Builder' }, { id: 'games', icon: '🎮', label: 'Games' }, { id: 'fx', icon: '🌪️', label: 'Parts & Animations' },
  { id: 'plugins', icon: '🧩', label: 'Plugins' }, { id: 'guides', icon: '💰', label: 'Publish & Sell' },
  { id: 'conflict', icon: '⚔️', label: 'The Conflict', admin: true },
];
const authStore = useAuthStore();
const tabs = computed(() => allTabs.filter((t) => !t.admin || !!authStore.user?.is_admin));
// old links (?tab=animations / ?tab=design) land on the tab that replaced them
const RENAMED: Record<string, ToolId> = { animations: 'fx', design: 'fx' };
const route = useRoute();
const router = useRouter();
const opened = reactive(new Set<ToolId>());
const activeTool = ref<ToolId>('home');
const toastMsg = ref(''); const toastType = ref('success');
const studioDesign = shallowRef<KitDesign | null>(null);
const guideDesign = shallowRef<KitDesign | null>(null);
const guideId = ref<string | null>(null);
function openStudio(d: KitDesign) { studioDesign.value = JSON.parse(JSON.stringify(d)); switchTool('studio'); }
function openGuide(d: KitDesign) {
  guideDesign.value = d;
  guideId.value = d.meta?.kind === 'map' ? 'publish-map' : d.className === 'Tool' ? 'sell-gamepass' : 'sell-store';
  switchTool('guides');
}

async function switchTool(raw: string) {
  let t = (RENAMED[raw] || raw) as ToolId;
  if (!tabs.value.some((x) => x.id === t)) t = 'home';
  activeTool.value = t; opened.add(t);
  if (route.query.tab !== t) router.replace({ query: { ...route.query, tab: t } }).catch(() => {});
  await nextTick();
}
watch(() => route.query.tab, (q) => { if (typeof q === 'string' && q !== activeTool.value) switchTool(q); });
onMounted(() => { switchTool((route.query.tab as string) || 'home'); });
</script>

<style src="@/assets/css/roblox-tool.css"></style>
<style src="@/assets/css/roblox-kit.css"></style>
