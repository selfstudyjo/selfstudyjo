<template>
  <div class="gp" :class="{ 'gp--rm': reduced }">
    <div ref="stageEl" class="gp-stage" dir="ltr" aria-hidden="true">
      <!-- ═══ Roblox Studio ═══ -->
      <div v-if="scene === 'studio'" class="gp-studio">
        <div class="gp-titlebar">
          <span class="gp-menu" data-g="menu.file">File</span>
          <span class="gp-tabs">
            <span v-for="tb in ribbons" :key="tb" class="gp-tab" :class="{ on: ribbon === tb }" :data-g="'tab.' + tb.toLowerCase()">{{ tb }}</span>
          </span>
          <span class="gp-title">Roblox Studio — {{ placeName }}</span>
        </div>
        <div class="gp-ribbon">
          <template v-for="b in ribbonButtons" :key="b.id">
            <span class="gp-rb" :data-g="b.id"><span class="gp-rb__i">{{ b.icon }}</span>{{ b.label }}</span>
          </template>
        </div>
        <div class="gp-body">
          <div class="gp-view" data-g="viewport">
            <div class="gp-sky" />
            <div class="gp-plate" />
            <div class="gp-model" :class="{ shown: modelShown }">
              <span class="gp-box b1" /><span class="gp-box b2" /><span class="gp-box b3" />
            </div>
            <div v-if="playing3d" class="gp-playing">▶ Playing</div>
          </div>
          <div class="gp-side">
            <div class="gp-panel">
              <div class="gp-panel__h">Explorer</div>
              <ul class="gp-tree">
                <li data-g="exp.workspace"><span class="gp-ico">🌐</span>Workspace</li>
                <li class="ind"><span class="gp-ico">🎥</span>Camera</li>
                <li class="ind"><span class="gp-ico">▭</span>Baseplate</li>
                <li v-if="modelShown" class="ind sel" data-g="exp.model"><span class="gp-ico">📦</span>{{ modelName }}</li>
                <li v-else class="ind" data-g="exp.model"><span class="gp-ico">📦</span>{{ modelName }}</li>
                <li><span class="gp-ico">👥</span>Players</li>
                <li data-g="exp.lighting"><span class="gp-ico">💡</span>Lighting</li>
                <li><span class="gp-ico">📁</span>ReplicatedStorage</li>
                <li data-g="exp.sss"><span class="gp-ico">⚙️</span>ServerScriptService</li>
                <li><span class="gp-ico">🗄</span>ServerStorage</li>
                <li data-g="exp.starterpack"><span class="gp-ico">🎒</span>StarterPack</li>
                <li><span class="gp-ico">🧍</span>StarterPlayer</li>
              </ul>
            </div>
            <div class="gp-panel">
              <div class="gp-panel__h">Properties</div>
              <div class="gp-prop"><span>Name</span><b data-g="prop.name">{{ modelName }}</b></div>
              <div class="gp-prop"><span>Anchored</span><b data-g="prop.anchored">☑</b></div>
              <div class="gp-prop"><span>Material</span><b>SmoothPlastic</b></div>
            </div>
          </div>
        </div>
        <div class="gp-output" data-g="output">
          <div class="gp-panel__h">Output</div>
          <div v-for="(l, i) in outputLines" :key="i" class="gp-out">{{ l }}</div>
        </div>
      </div>

      <!-- ═══ Creator Hub ═══ -->
      <div v-else-if="scene === 'hub'" class="gp-hub">
        <div class="gp-hub__top"><b>Creator Hub</b><span>create.roblox.com</span></div>
        <div class="gp-hub__body">
          <nav class="gp-hub__nav">
            <span data-g="hub.creations" :class="{ on: hubPage === 'creations' || hubPage === 'experience' || hubPage === 'passes' || hubPage === 'pass' }">Creations</span>
            <span data-g="hub.avataritems" :class="{ on: hubPage === 'avatar' }">Avatar Items</span>
            <span data-g="hub.devitems" :class="{ on: hubPage === 'store' }">Development Items</span>
            <span>Analytics</span>
            <span>Payouts</span>
          </nav>
          <div class="gp-hub__main">
            <template v-if="hubPage === 'creations'">
              <h5>Experiences</h5>
              <div class="gp-cards">
                <div class="gp-card" data-g="hub.experience"><div class="gp-thumb t1" /><b>{{ placeName }}</b><small>Public · 0 visits</small></div>
                <div class="gp-card"><div class="gp-thumb t2" /><b>Old Test Place</b><small>Private</small></div>
              </div>
            </template>
            <template v-else-if="hubPage === 'experience' || hubPage === 'passes' || hubPage === 'pass'">
              <div class="gp-split">
                <nav class="gp-sub">
                  <span>Overview</span>
                  <span data-g="hub.configure">Configure</span>
                  <span class="grp">Monetization</span>
                  <span data-g="hub.passes" :class="{ on: hubPage !== 'experience' }">Passes</span>
                  <span>Developer Products</span>
                </nav>
                <div class="gp-pane">
                  <template v-if="hubPage === 'experience'"><h5>{{ placeName }}</h5><div class="gp-thumb wide t1" /><p>Visits 0 · Favorites 0</p></template>
                  <template v-else-if="hubPage === 'passes'"><h5>Passes</h5><span class="gp-btn" data-g="hub.createpass">+ Create a Pass</span><p class="gp-dim">No passes yet.</p></template>
                  <template v-else>
                    <h5>{{ modelName }} Pass</h5>
                    <div class="gp-field"><label>Item for Sale</label><span class="gp-toggle" :class="{ on: toggles['hub.forsale'] }" data-g="hub.forsale"><i /></span></div>
                    <div class="gp-field"><label>Price (Robux)</label><span class="gp-input" data-g="hub.price">{{ typed['hub.price'] || '0' }}</span></div>
                    <span class="gp-btn" data-g="hub.save">Save Changes</span>
                  </template>
                </div>
              </div>
            </template>
            <template v-else-if="hubPage === 'avatar'">
              <h5>Avatar Items</h5>
              <span class="gp-btn" data-g="hub.upload">Upload Asset</span>
              <div class="gp-cards"><div class="gp-card"><div class="gp-thumb t3" /><b>{{ modelName }}</b><small>Validated</small><span class="gp-btn sm" data-g="hub.publishitem">Publish to Marketplace</span></div></div>
            </template>
            <template v-else>
              <h5>Development Items · Models</h5>
              <div class="gp-row"><div class="gp-thumb sq t3" /><b>{{ modelName }}</b><span class="gp-btn sm" data-g="hub.configure">Configure</span></div>
            </template>
          </div>
        </div>
      </div>

      <!-- ═══ This kit ═══ -->
      <div v-else class="gp-kit">
        <div class="gp-kit__l">
          <b>Describe it</b>
          <span class="gp-input big" data-g="kit.prompt">{{ typed['kit.prompt'] || 'Describe your creation…' }}</span>
          <span class="gp-btn" data-g="kit.generate">✨ Generate</span>
          <span class="gp-btn ghost" data-g="kit.seed">🎲 Variation</span>
        </div>
        <div class="gp-kit__m">
          <div class="gp-view mini"><div class="gp-sky" /><div class="gp-plate" /><div class="gp-model shown"><span class="gp-box b1" /><span class="gp-box b2" /><span class="gp-box b3" /></div></div>
          <div class="gp-kit__row">
            <div class="gp-score" data-g="kit.report">96 · Ready for Roblox</div>
            <span class="gp-btn" data-g="kit.export">⬇ Export .rbxmx</span>
            <span class="gp-btn ghost" data-g="kit.mesh">🧊 Export GLB</span>
          </div>
        </div>
      </div>

      <!-- ═══ dialogs ═══ -->
      <div v-if="dialog" class="gp-dlg-wrap">
        <div class="gp-dlg">
          <div class="gp-dlg__h">{{ dialogTitle }}</div>
          <template v-if="dialog === 'filepicker'">
            <div class="gp-files">
              <div class="gp-file" data-g="dlg.file">📄 {{ fileName }}</div>
              <div class="gp-file dim">📄 Old_Model.rbxmx</div>
            </div>
            <div class="gp-dlg__f"><span class="gp-btn" data-g="dlg.open">Open</span></div>
          </template>
          <template v-else-if="dialog === 'importer'">
            <div class="gp-thumb wide t3" />
            <div class="gp-field"><label>Anchored</label><span class="gp-toggle on"><i /></span></div>
            <div class="gp-dlg__f"><span class="gp-btn" data-g="dlg.importbtn">Import</span></div>
          </template>
          <template v-else-if="dialog === 'gamesettings'">
            <div class="gp-gs"><span>Basic Info</span><span>Communication</span><span class="on">Permissions</span></div>
            <div class="gp-field"><label>Playability</label><span class="gp-radio" :class="{ on: toggles['gs.public'] }" data-g="gs.public">◉ Public</span><span class="gp-radio dim">○ Private</span></div>
            <div class="gp-dlg__f"><span class="gp-btn" data-g="gs.save">Save</span></div>
          </template>
          <template v-else>
            <div class="gp-field col"><label>{{ dialog === 'publish' ? 'Name' : 'Title' }}</label><span class="gp-input" data-g="dlg.name">{{ typed['dlg.name'] || '' }}</span></div>
            <div class="gp-field col"><label>Description</label><span class="gp-input tall" data-g="dlg.desc">{{ typed['dlg.desc'] || '' }}</span></div>
            <template v-if="dialog === 'assetconfig'">
              <div class="gp-field"><label>Distribute on Creator Store</label><span class="gp-toggle" :class="{ on: toggles['dlg.store'] }" data-g="dlg.store"><i /></span></div>
              <div class="gp-field"><label>Price (USD)</label><span class="gp-input" data-g="dlg.price">{{ typed['dlg.price'] || 'Free' }}</span></div>
              <div class="gp-dlg__f"><span class="gp-btn" data-g="dlg.submit">Submit</span></div>
            </template>
            <template v-else>
              <div class="gp-field"><label>Genre</label><span class="gp-input">Obby &amp; platformer</span></div>
              <div class="gp-dlg__f"><span class="gp-btn" data-g="dlg.create">Create</span></div>
            </template>
          </template>
        </div>
      </div>

      <!-- ═══ context / file menu ═══ -->
      <ul v-if="menu" class="gp-ctx" :style="{ left: menu.x + 'px', top: menu.y + 'px' }">
        <li v-for="it in menu.items" :key="it" :data-g="'menu:' + it" :class="{ hot: menu.hot === it }">{{ it }}</li>
      </ul>

      <div v-if="hl" class="gp-hl" :style="{ left: hl.x + 'px', top: hl.y + 'px', width: hl.w + 'px', height: hl.h + 'px' }" />
      <span v-for="r in ripples" :key="r.id" class="gp-ripple" :class="{ right: r.right }" :style="{ left: r.x + 'px', top: r.y + 'px' }" />
      <span v-if="keyChip" class="gp-key" :style="{ left: cursor.x + 18 + 'px', top: cursor.y + 22 + 'px' }">{{ keyChip }}</span>
      <svg class="gp-cursor" :style="{ transform: `translate(${cursor.x}px, ${cursor.y}px)`, transitionDuration: moveMs + 'ms' }" width="22" height="26" viewBox="0 0 22 26">
        <path d="M2 1 L2 21 L7.5 16.2 L11 24.5 L14.3 23 L10.9 14.9 L18.5 14.6 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round" />
      </svg>
    </div>

    <div class="gp-ctrl">
      <button type="button" class="rk-btn" :disabled="index === 0" @click="go(index - 1)">◀ {{ $t('Back') }}</button>
      <button type="button" class="rk-btn rk-btn--primary" @click="toggle">{{ auto ? '⏸ ' + $t('Pause') : '▶ ' + $t('Play') }}</button>
      <button type="button" class="rk-btn" :disabled="index >= guide.steps.length - 1" @click="go(index + 1)">{{ $t('Next') }} ▶</button>
      <label class="rk-check">{{ $t('Speed') }}
        <select v-model.number="speed"><option :value="0.6">0.6×</option><option :value="1">1×</option><option :value="1.6">1.6×</option></select>
      </label>
      <span class="rk-muted">{{ $t('Step {v0} of {v1}', { v0: index + 1, v1: guide.steps.length }) }}</span>
    </div>
    <div class="gp-caption" aria-live="polite">
      <b>{{ index + 1 }}. {{ $t(step.title) }}</b>
      <span>{{ $t(step.text) }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import type { Guide } from '@/utils/robloxGuides';

const props = defineProps<{ guide: Guide; start?: number; modelName?: string }>();
const emit = defineEmits<{ (e: 'step', i: number): void }>();

const ribbons = ['HOME', 'MODEL', 'AVATAR', 'TEST', 'VIEW'] as const;
const BUTTONS: Record<string, Array<{ id: string; icon: string; label: string }>> = {
  HOME: [{ id: 'rib.select', icon: '⬚', label: 'Select' }, { id: 'rib.move', icon: '✥', label: 'Move' }, { id: 'rib.scale', icon: '⤡', label: 'Scale' },
    { id: 'rib.rotate', icon: '⟲', label: 'Rotate' }, { id: 'rib.part', icon: '▣', label: 'Part' }, { id: 'rib.toolbox', icon: '🧰', label: 'Toolbox' },
    { id: 'rib.import3d', icon: '🧊', label: 'Import 3D' }, { id: 'rib.gamesettings', icon: '⚙', label: 'Game Settings' }],
  MODEL: [{ id: 'rib.select', icon: '⬚', label: 'Select' }, { id: 'rib.move', icon: '✥', label: 'Move' }, { id: 'rib.part', icon: '▣', label: 'Part' },
    { id: 'rib.group', icon: '⧉', label: 'Group' }, { id: 'rib.anchor', icon: '⚓', label: 'Anchor' }],
  AVATAR: [{ id: 'rib.fitting', icon: '🎩', label: 'Accessory Fitting Tool' }, { id: 'rib.validate', icon: '✔', label: 'Validate' }, { id: 'rib.import3d', icon: '🧊', label: 'Import 3D' }],
  TEST: [{ id: 'rib.play', icon: '▶', label: 'Play' }, { id: 'rib.playhere', icon: '⏵', label: 'Play Here' }, { id: 'rib.stop', icon: '■', label: 'Stop' }],
  VIEW: [{ id: 'rib.explorer', icon: '🗂', label: 'Explorer' }, { id: 'rib.properties', icon: '☰', label: 'Properties' }, { id: 'rib.output', icon: '⌨', label: 'Output' }],
};

const stageEl = ref<HTMLElement | null>(null);
const index = ref(Math.max(0, props.start || 0));
const auto = ref(true);
const speed = ref(1);
const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const cursor = reactive({ x: 40, y: 40 });
const moveMs = ref(0);
const typed = reactive<Record<string, string>>({});
const toggles = reactive<Record<string, boolean>>({});
const ripples = ref<Array<{ id: number; x: number; y: number; right: boolean }>>([]);
const menu = ref<{ x: number; y: number; items: string[]; hot: string } | null>(null);
const hl = ref<{ x: number; y: number; w: number; h: number } | null>(null);
const keyChip = ref('');
const ribbon = ref<string>('HOME');
const dialog = ref<string | null>(null);
const hubPage = ref('creations');
const modelShown = ref(false);
const playing3d = ref(false);
const outputLines = ref<string[]>(['Studio ready.']);

const step = computed(() => props.guide.steps[index.value]);
const scene = computed(() => step.value.scene);
const modelName = computed(() => props.modelName || 'MyCreation');
const placeName = computed(() => (props.modelName ? props.modelName + ' Place' : 'My Place'));
const fileName = computed(() => modelName.value.replace(/[^A-Za-z0-9_-]+/g, '_') + '.rbxmx');
const ribbonButtons = computed(() => BUTTONS[ribbon.value] || BUTTONS.HOME);
const dialogTitle = computed(() => ({ filepicker: 'Open', importer: '3D Importer', assetconfig: 'Asset Configuration', publish: 'Publish Game', gamesettings: 'Game Settings' } as Record<string, string>)[dialog.value || ''] || '');

let run = 0;
let rid = 0;
const wait = (ms: number, token: number) => new Promise<boolean>((res) => setTimeout(() => res(token === run), reduced ? Math.min(ms, 150) : ms / speed.value));

function rectOf(sel: string) {
  const root = stageEl.value;
  const el = root?.querySelector(`[data-g="${CSS.escape(sel)}"]`) as HTMLElement | null;
  if (!root || !el) return null;
  const a = root.getBoundingClientRect(), b = el.getBoundingClientRect();
  return { x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height };
}

async function moveTo(sel: string, token: number) {
  await nextTick();
  const r = rectOf(sel) || (stageEl.value ? { x: stageEl.value.clientWidth / 2 - 10, y: stageEl.value.clientHeight / 2 - 10, w: 20, h: 20 } : null);
  if (!r) return false;
  const tx = r.x + Math.min(r.w * 0.5, r.w - 6), ty = r.y + r.h * 0.55;
  const dist = Math.hypot(tx - cursor.x, ty - cursor.y);
  moveMs.value = reduced ? 0 : Math.round(Math.min(1100, 300 + dist * 1.3) / speed.value);
  cursor.x = tx; cursor.y = ty;
  hl.value = { x: r.x - 4, y: r.y - 3, w: r.w + 8, h: r.h + 6 };
  return wait(moveMs.value * speed.value + 120, token);
}

function ripple(right = false) {
  const id = ++rid;
  ripples.value.push({ id, x: cursor.x, y: cursor.y, right });
  setTimeout(() => { ripples.value = ripples.value.filter((r) => r.id !== id); }, 700);
}

/** Put the mock in the state this step starts from (so Back/jumping works). */
function prepare(i: number) {
  const s = props.guide.steps[i];
  menu.value = null; keyChip.value = ''; hl.value = null;
  dialog.value = s.dialog || null;
  if (s.ribbon) ribbon.value = s.ribbon;
  if (s.hubPage) hubPage.value = s.hubPage;
  const before = props.guide.steps.slice(0, i);
  modelShown.value = before.some((b) => b.dialog === 'filepicker' || b.target === 'exp.model') || s.target === 'exp.model' || props.guide.id.startsWith('sell');
  playing3d.value = false;
  for (const k of Object.keys(typed)) delete typed[k];
  for (const k of Object.keys(toggles)) delete toggles[k];
  for (const b of before) if (b.action === 'type' && b.target && b.typeText && b.dialog === s.dialog) typed[b.target] = b.typeText;
}

async function perform(i: number, token: number) {
  const s = props.guide.steps[i];
  prepare(i);
  if (s.ribbon && s.target?.startsWith('rib.')) {
    if (!(await moveTo('tab.' + s.ribbon.toLowerCase(), token))) return;
    ripple();
    if (!(await wait(250, token))) return;
  }
  if (!(await moveTo(s.target || 'viewport', token))) return;
  const act = s.action || 'look';
  if (act === 'click' || act === 'dblclick') {
    ripple();
    if (act === 'dblclick') { await wait(160, token); ripple(); }
    if (s.target && /toggle|forsale|store|public/.test(s.target)) toggles[s.target] = true;
    if (s.target === 'rib.play') { playing3d.value = true; outputLines.value = [...outputLines.value, '▶ Play started · 0 errors']; }
    if (s.target === 'rib.stop') { playing3d.value = false; outputLines.value = [...outputLines.value, '■ Stopped']; }
    if (s.target === 'dlg.file' || s.target === 'dlg.importbtn') { await wait(300, token); dialog.value = null; modelShown.value = true; outputLines.value = [...outputLines.value, `Inserted ${modelName.value}`]; }
    if (s.target === 'dlg.submit' || s.target === 'dlg.create' || s.target === 'gs.public') outputLines.value = [...outputLines.value, 'Saved to Roblox ✓'];
  } else if (act === 'rightclick') {
    ripple(true);
    if (s.menu) {
      const r = rectOf(s.menu.at);
      await nextTick();
      menu.value = { x: Math.min((r?.x || 0) + 30, (stageEl.value?.clientWidth || 600) - 200), y: (r?.y || 0) + (r?.h || 0), items: s.menu.items, hot: '' };
      if (!(await wait(400, token))) return;
      if (!(await moveTo('menu:' + s.menu.pick, token))) return;
      menu.value = menu.value && { ...menu.value, hot: s.menu.pick };
      ripple();
      if (!(await wait(450, token))) return;
      menu.value = null;
    }
  } else if (act === 'type' && s.target) {
    ripple();
    // a real creation's name beats the example title
    const text = (s.target === 'dlg.name' && props.modelName) ? props.modelName : (s.typeText || '');
    for (let k = 1; k <= text.length; k++) {
      typed[s.target] = text.slice(0, k);
      if (!(await wait(reduced ? 0 : 45, token))) return;
    }
  } else if (act === 'key' || s.key) {
    keyChip.value = s.key || '';
  }
  if (s.key) keyChip.value = s.key;
  if (s.menu && act === 'click') {
    const r = rectOf(s.menu.at);
    menu.value = { x: r?.x || 0, y: (r?.y || 0) + (r?.h || 0), items: s.menu.items, hot: '' };
    if (!(await wait(400, token))) return;
    if (!(await moveTo('menu:' + s.menu.pick, token))) return;
    menu.value = menu.value && { ...menu.value, hot: s.menu.pick };
    ripple();
    if (!(await wait(450, token))) return;
    menu.value = null;
    if (s.menu.pick.startsWith('Publish')) dialog.value = 'publish';
  }
  if (!(await wait(2400 + (s.text.length * 12), token))) return;
  if (auto.value && token === run && index.value < props.guide.steps.length - 1) go(index.value + 1, true);
}

function go(i: number, keepAuto = false) {
  if (i < 0 || i >= props.guide.steps.length) return;
  if (!keepAuto) auto.value = auto.value && i > index.value;
  index.value = i;
  emit('step', i);
  const token = ++run;
  perform(i, token);
}
function toggle() { auto.value = !auto.value; if (auto.value) go(index.value, true); }

watch(() => props.guide.id, () => { index.value = 0; auto.value = true; go(0, true); });
watch(() => props.start, (v) => { if (typeof v === 'number' && v !== index.value) { auto.value = false; go(v); } });
onMounted(() => { cursor.x = 30; cursor.y = 30; go(index.value, true); });
onBeforeUnmount(() => { run++; });
defineExpose({ go });
</script>

<style scoped>
/* The guide's mock UI is a product replica, so it keeps the product's own
   palette (dark Studio, light Creator Hub) on its root, like the lab portals. */
.gp { --st-bg: #2e2e2e; --st-panel: #252526; --st-line: #3c3c3c; --st-ink: #e6e6e6; --st-dim: #9a9a9a; --st-blue: #3d8bfd;
  --hub-bg: #f7f7f8; --hub-ink: #1d1d20; --hub-line: #dedee3; --hub-blue: #335fff;
  display: grid; gap: 0.75rem; min-width: 0; }
.gp-stage { position: relative; overflow: hidden; border-radius: 14px; aspect-ratio: 16 / 10; min-height: 300px; max-height: 70vh;
  background: var(--st-bg); color: var(--st-ink); font: 12px/1.35 'Segoe UI', system-ui, sans-serif; user-select: none;
  box-shadow: 0 10px 40px rgb(0 0 0 / 0.35); container-type: inline-size; }
.gp-studio { position: absolute; inset: 0; display: grid; grid-template-rows: auto auto minmax(0, 1fr) 64px; }
.gp-titlebar { display: flex; align-items: center; gap: 0.75rem; padding: 0.3rem 0.6rem; background: #1f1f1f; border-bottom: 1px solid var(--st-line); white-space: nowrap; overflow: hidden; }
.gp-menu { padding: 0.15rem 0.5rem; border-radius: 4px; background: var(--st-blue); color: #fff; font-weight: 600; }
.gp-tabs { display: flex; gap: 0.15rem; }
.gp-tab { padding: 0.15rem 0.5rem; border-radius: 4px; color: var(--st-dim); font-weight: 600; letter-spacing: 0.02em; }
.gp-tab.on { color: #fff; background: #3a3a3a; box-shadow: inset 0 -2px 0 var(--st-blue); }
.gp-title { margin-inline-start: auto; color: var(--st-dim); overflow: hidden; text-overflow: ellipsis; }
.gp-ribbon { display: flex; flex-wrap: wrap; gap: 0.25rem; padding: 0.35rem 0.5rem; background: #2b2b2b; border-bottom: 1px solid var(--st-line); }
.gp-rb { display: inline-flex; flex-direction: column; align-items: center; gap: 0.1rem; min-width: 3.6rem; padding: 0.25rem 0.35rem; border-radius: 5px; color: var(--st-ink); font-size: 11px; }
.gp-rb__i { font-size: 15px; }
.gp-body { display: grid; grid-template-columns: minmax(0, 1fr) clamp(140px, 30%, 240px); min-height: 0; }
.gp-view { position: relative; overflow: hidden; min-height: 0; }
.gp-view.mini { height: 100%; min-height: 120px; border-radius: 10px; }
.gp-sky { position: absolute; inset: 0; background: linear-gradient(#5ca8ff, #cfe6ff 70%); }
.gp-plate { position: absolute; left: -10%; right: -10%; bottom: -30%; height: 65%; background: repeating-linear-gradient(90deg, #6b6f75 0 38px, #70747a 38px 40px), #6b6f75; transform: perspective(500px) rotateX(62deg); }
.gp-model { position: absolute; left: 50%; bottom: 22%; width: 26%; height: 34%; transform: translateX(-50%) scale(0.2); opacity: 0; transition: transform 0.5s cubic-bezier(.2,1.4,.4,1), opacity 0.3s; }
.gp-model.shown { transform: translateX(-50%) scale(1); opacity: 1; }
.gp-box { position: absolute; border-radius: 3px; box-shadow: inset -8px -8px 0 rgb(0 0 0 / 0.18); }
.gp-box.b1 { left: 10%; right: 10%; bottom: 0; height: 40%; background: #c0392b; }
.gp-box.b2 { left: 28%; right: 28%; bottom: 40%; height: 35%; background: #e67e22; }
.gp-box.b3 { left: 42%; right: 42%; bottom: 75%; height: 25%; background: #f1c40f; }
.gp-playing { position: absolute; top: 8px; left: 50%; transform: translateX(-50%); background: #1b5e20; color: #fff; padding: 0.15rem 0.6rem; border-radius: 99px; font-weight: 700; }
.gp-side { display: grid; grid-template-rows: minmax(0, 1.5fr) minmax(0, 1fr); border-inline-start: 1px solid var(--st-line); min-width: 0; }
.gp-panel { background: var(--st-panel); overflow: hidden; border-bottom: 1px solid var(--st-line); min-height: 0; }
.gp-panel__h { padding: 0.25rem 0.5rem; background: #2d2d30; font-weight: 600; color: var(--st-dim); font-size: 11px; }
.gp-tree { list-style: none; margin: 0; padding: 0.2rem 0; }
.gp-tree li { padding: 0.12rem 0.5rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gp-tree li.ind { padding-inline-start: 1.4rem; }
.gp-tree li.sel { background: #094771; }
.gp-ico { display: inline-block; width: 1.3em; }
.gp-prop { display: flex; justify-content: space-between; gap: 0.5rem; padding: 0.15rem 0.5rem; border-bottom: 1px solid #2f2f2f; }
.gp-prop span { color: var(--st-dim); }
.gp-output { background: #1e1e1e; border-top: 1px solid var(--st-line); overflow: hidden; font-family: Consolas, monospace; }
.gp-out { padding: 0 0.5rem; color: #b5cea8; }
/* hub */
.gp-hub { position: absolute; inset: 0; display: grid; grid-template-rows: auto minmax(0, 1fr); background: var(--hub-bg); color: var(--hub-ink); }
.gp-hub__top { display: flex; gap: 1rem; align-items: center; padding: 0.55rem 0.9rem; background: #fff; border-bottom: 1px solid var(--hub-line); }
.gp-hub__top span { color: #6b6b75; }
.gp-hub__body { display: grid; grid-template-columns: clamp(110px, 22%, 180px) minmax(0, 1fr); min-height: 0; }
.gp-hub__nav, .gp-sub { display: flex; flex-direction: column; gap: 0.15rem; padding: 0.6rem; background: #fff; border-inline-end: 1px solid var(--hub-line); }
.gp-hub__nav span, .gp-sub span { padding: 0.3rem 0.55rem; border-radius: 6px; }
.gp-hub__nav span.on, .gp-sub span.on { background: #e8edff; color: var(--hub-blue); font-weight: 600; }
.gp-sub .grp { color: #888; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; padding-top: 0.6rem; }
.gp-hub__main { padding: 0.9rem; overflow: hidden; min-width: 0; }
.gp-hub h5 { margin: 0 0 0.6rem; font-size: 15px; }
.gp-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 130px), 1fr)); gap: 0.6rem; }
.gp-card { display: grid; gap: 0.25rem; padding: 0.5rem; background: #fff; border: 1px solid var(--hub-line); border-radius: 10px; }
.gp-card small, .gp-dim { color: #777; }
.gp-thumb { height: 64px; border-radius: 8px; background: linear-gradient(135deg, #ff7a59, #ffcd4f); }
.gp-thumb.t2 { background: linear-gradient(135deg, #6c63ff, #43c6ac); }
.gp-thumb.t3 { background: linear-gradient(135deg, #00c6ff, #0072ff); }
.gp-thumb.wide { height: 90px; margin-bottom: 0.5rem; }
.gp-thumb.sq { width: 48px; height: 48px; }
.gp-split { display: grid; grid-template-columns: clamp(100px, 30%, 160px) minmax(0, 1fr); gap: 0.75rem; height: 100%; }
.gp-split .gp-sub { border: 1px solid var(--hub-line); border-radius: 10px; }
.gp-pane { min-width: 0; }
.gp-row { display: flex; align-items: center; gap: 0.6rem; padding: 0.5rem; background: #fff; border: 1px solid var(--hub-line); border-radius: 10px; }
.gp-row b { flex: 1; }
.gp-btn { display: inline-block; padding: 0.35rem 0.8rem; border-radius: 8px; background: var(--hub-blue); color: #fff; font-weight: 600; margin: 0.3rem 0.3rem 0.3rem 0; }
.gp-btn.sm { padding: 0.2rem 0.55rem; font-size: 11px; }
.gp-btn.ghost { background: transparent; color: inherit; box-shadow: inset 0 0 0 1px currentColor; }
.gp-field { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; margin: 0.45rem 0; }
.gp-field.col { flex-direction: column; align-items: stretch; }
.gp-input { display: block; min-height: 1.7em; padding: 0.25rem 0.5rem; border-radius: 6px; border: 1px solid #c9c9d0; background: #fff; color: #111; min-width: 8rem; white-space: nowrap; overflow: hidden; }
.gp-input.tall { min-height: 3em; white-space: normal; }
.gp-input.big { min-height: 4em; white-space: normal; }
.gp-toggle { width: 34px; height: 18px; border-radius: 99px; background: #bbb; position: relative; transition: background 0.2s; }
.gp-toggle i { position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; transition: left 0.2s; }
.gp-toggle.on { background: #2ecc71; }
.gp-toggle.on i { left: 18px; }
.gp-radio.on { color: var(--hub-blue); font-weight: 700; }
.gp-radio.dim { color: #999; }
/* kit mock */
.gp-kit { position: absolute; inset: 0; display: grid; grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.6fr); gap: 0.8rem; padding: 0.9rem;
  background: linear-gradient(135deg, #1d2140, #2b1f4a); color: #eef; }
.gp-kit__l { display: flex; flex-direction: column; gap: 0.4rem; }
.gp-kit__m { display: grid; grid-template-rows: minmax(0, 1fr) auto; gap: 0.5rem; min-height: 0; }
.gp-kit__row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem; }
.gp-kit .gp-btn { background: #7c5cff; }
.gp-score { padding: 0.3rem 0.7rem; border-radius: 99px; background: #1b5e20; color: #c8f7c5; font-weight: 700; }
/* dialogs */
.gp-dlg-wrap { position: absolute; inset: 0; display: grid; place-items: center; background: rgb(0 0 0 / 0.35); }
.gp-dlg { width: min(92%, 380px); background: #fff; color: #111; border-radius: 12px; padding: 0.8rem 1rem; box-shadow: 0 20px 50px rgb(0 0 0 / 0.4); animation: gp-pop 0.25s ease; }
.gp-dlg__h { font-weight: 700; font-size: 14px; margin-bottom: 0.4rem; }
.gp-dlg__f { display: flex; justify-content: flex-end; }
.gp-files { border: 1px solid #ddd; border-radius: 8px; overflow: hidden; }
.gp-file { padding: 0.35rem 0.6rem; border-bottom: 1px solid #eee; }
.gp-file.dim { color: #999; }
.gp-gs { display: flex; gap: 0.5rem; border-bottom: 1px solid #eee; padding-bottom: 0.3rem; }
.gp-gs .on { color: var(--hub-blue); font-weight: 700; }
.gp-ctx { position: absolute; z-index: 4; margin: 0; padding: 0.25rem 0; list-style: none; background: #2d2d30; color: #eee; border: 1px solid #454545; border-radius: 6px; min-width: 170px; box-shadow: 0 10px 30px rgb(0 0 0 / 0.5); animation: gp-pop 0.18s ease; }
.gp-ctx li { padding: 0.25rem 0.8rem; }
.gp-ctx li.hot { background: var(--st-blue); color: #fff; }
.gp-hl { position: absolute; z-index: 3; border-radius: 7px; box-shadow: 0 0 0 2px #ffd54f, 0 0 0 6px rgb(255 213 79 / 0.3); pointer-events: none; transition: all 0.35s ease; animation: gp-pulse 1.4s ease-in-out infinite; }
.gp-ripple { position: absolute; z-index: 6; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%; border: 3px solid #ffd54f; pointer-events: none; animation: gp-ripple 0.65s ease-out forwards; }
.gp-ripple.right { border-color: #ff7043; }
.gp-key { position: absolute; z-index: 7; padding: 0.15rem 0.45rem; border-radius: 6px; background: #111; color: #fff; font: 700 12px/1.4 Consolas, monospace; border: 1px solid #555; }
.gp-cursor { position: absolute; z-index: 8; left: 0; top: 0; margin: -2px 0 0 -2px; pointer-events: none; transition-property: transform; transition-timing-function: cubic-bezier(.45,.05,.25,1); filter: drop-shadow(0 2px 3px rgb(0 0 0 / 0.5)); }
.gp--rm .gp-cursor, .gp--rm .gp-hl { transition: none; animation: none; }
.gp-ctrl { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.gp-ctrl select { margin-inline-start: 0.3rem; }
.gp-caption { display: grid; gap: 0.2rem; padding: 0.75rem 0.9rem; border-radius: 12px; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08); border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14); }
@keyframes gp-ripple { from { transform: scale(0.3); opacity: 1; } to { transform: scale(1.6); opacity: 0; } }
@keyframes gp-pulse { 50% { box-shadow: 0 0 0 2px #ffd54f, 0 0 0 10px rgb(255 213 79 / 0.12); } }
@keyframes gp-pop { from { transform: scale(0.94); opacity: 0; } to { transform: none; opacity: 1; } }
@container (max-width: 520px) {
  .gp-body { grid-template-columns: minmax(0, 1fr) 42%; }
  .gp-rb { min-width: 2.6rem; font-size: 9px; }
  .gp-kit { grid-template-columns: 1fr; }
  .gp-hub__body { grid-template-columns: 1fr; } .gp-hub__nav { display: none; }
}
@media (prefers-reduced-motion: reduce) { .gp-ripple, .gp-dlg, .gp-ctx, .gp-model { animation: none; transition: none; } }
</style>
