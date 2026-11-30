<template>
  <div class="rk-page rk-guides" role="region" :aria-label="$t('Publish & Sell')">
    <aside class="rk-side">
      <section class="rk-card">
        <h3 class="rk-h">{{ $t('Guides') }}</h3>
        <div class="rk-seg" role="tablist">
          <button v-for="f in filters" :key="f.id" type="button" role="tab" :aria-selected="filter === f.id" :class="{ 'is-on': filter === f.id }" @click="filter = f.id">{{ $t(f.label) }}</button>
        </div>
        <ul class="rk-guidelist">
          <li v-for="g in list" :key="g.id">
            <button type="button" :class="{ 'is-on': guide.id === g.id }" @click="select(g.id)">
              <span class="rk-guidelist__i">{{ g.icon }}</span>
              <span><b>{{ $t(g.title) }}</b><small>{{ $t(g.summary) }}</small></span>
            </button>
          </li>
        </ul>
      </section>
      <section v-if="design" class="rk-card">
        <h3 class="rk-h">{{ $t('Your creation') }}</h3>
        <p><b>{{ design.name }}</b> · {{ design.meta?.kind === 'map' ? $t('Map') : $t('Item') }}<template v-if="design.meta?.rarity"> · {{ $t(design.meta.rarity) }}</template></p>
        <p class="rk-muted">{{ design.description }}</p>
      </section>
    </aside>

    <main class="rk-main">
      <section class="rk-card">
        <div class="rk-stagecard__head">
          <div>
            <h2 class="rk-title">{{ guide.icon }} {{ $t(guide.title) }}</h2>
            <p class="rk-muted">{{ $t(guide.summary) }}</p>
          </div>
        </div>
        <GuidePlayer :guide="guide" :start="jump" :model-name="design?.name" @step="current = $event" />
      </section>

      <section class="rk-card">
        <h3 class="rk-h">{{ $t('Written steps') }}</h3>
        <ol class="rk-steps">
          <li v-for="(s, i) in guide.steps" :key="i" :class="{ 'is-now': i === current }">
            <button type="button" class="rk-steps__go" @click="jump = i; current = i">{{ i + 1 }}</button>
            <div>
              <b>{{ $t(s.title) }}</b>
              <p>{{ $t(s.text) }}</p>
              <p v-if="s.key" class="rk-muted">{{ $t('Shortcut:') }} <kbd>{{ s.key }}</kbd></p>
              <div v-if="s.code" class="rk-code">
                <button type="button" class="rk-btn rk-btn--sm" @click="copy(s.code)">{{ copied ? $t('Copied') : $t('Copy') }}</button>
                <pre dir="ltr"><code>{{ s.code }}</code></pre>
              </div>
            </div>
          </li>
        </ol>
        <p class="rk-hint">{{ $t('Roblox updates Studio and the Creator Hub over time. If a button moved, the same option is usually one menu away - and fees, price floors and seller eligibility are always shown on the Creator Hub.') }}</p>
      </section>

      <section class="rk-card">
        <h3 class="rk-h">🤖 {{ $t('AI listing and launch plan') }}</h3>
        <p v-if="!design" class="rk-muted">{{ $t('Create an item or a map first, then open its guide - the AI writes the listing for that creation.') }}</p>
        <template v-else>
          <div class="rk-row">
            <label class="rk-field rk-field--inline">{{ $t('Where will you sell it?') }}
              <select v-model="channel" class="rk-input">
                <option value="creator_store">{{ $t('Creator Store (model)') }}</option>
                <option value="game_pass">{{ $t('Game Pass in my game') }}</option>
                <option value="developer_product">{{ $t('Developer Product') }}</option>
                <option value="ugc">{{ $t('Avatar item (UGC)') }}</option>
                <option value="experience">{{ $t('My own game (experience)') }}</option>
              </select>
            </label>
            <button type="button" class="rk-btn rk-btn--primary" :disabled="advBusy" @click="advise">✨ {{ advBusy ? $t('Writing…') : $t('Write my listing') }}</button>
          </div>
          <p v-if="advError" class="rk-error">{{ advError }}</p>
          <div v-if="advice" class="rk-advice">
            <div class="rk-advice__row"><span>{{ $t('Title') }}</span><b>{{ advice.title }}</b><button type="button" class="rk-btn rk-btn--sm" @click="copy(advice.title)">{{ $t('Copy') }}</button></div>
            <div class="rk-advice__row rk-advice__row--top"><span>{{ $t('Description') }}</span><p>{{ advice.description }}</p><button type="button" class="rk-btn rk-btn--sm" @click="copy(advice.description)">{{ $t('Copy') }}</button></div>
            <div class="rk-advice__row"><span>{{ $t('Tags') }}</span><p><span v-for="tg in advice.tags" :key="tg" class="rk-pill">{{ tg }}</span></p></div>
            <div class="rk-advice__row"><span>{{ $t('Price') }}</span><b>{{ advice.price.low }} – {{ advice.price.high }} {{ advice.price.currency }}</b></div>
            <div class="rk-grid3">
              <div><h4 class="rk-subh">{{ $t('Selling points') }}</h4><ul><li v-for="x in advice.selling_points" :key="x">{{ x }}</li></ul></div>
              <div><h4 class="rk-subh">{{ $t('Thumbnail') }}</h4><ul><li v-for="x in advice.thumbnail" :key="x">{{ x }}</li></ul></div>
              <div><h4 class="rk-subh">{{ $t('Launch plan') }}</h4><ol><li v-for="x in advice.launch" :key="x">{{ x }}</li></ol></div>
            </div>
            <p class="rk-hint">{{ advice.notes }} <span class="rk-pill">{{ advSource === 'ai' ? $t('written by AI') : $t('fixed template (AI unavailable)') }}</span></p>
          </div>
        </template>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import GuidePlayer from './GuidePlayer.vue';
import { GUIDES, guidesFor } from '@/utils/robloxGuides';
import { robloxKit, type KitDesign, type KitAdvice, type SellChannel } from '@/services/robloxKit.service';
import { useI18n } from '@/i18n/runtime';

const props = defineProps<{ design?: KitDesign | null; guideId?: string | null }>();
const { t } = useI18n();
const filters = [{ id: 'all', label: 'All' }, { id: 'item', label: 'Items' }, { id: 'map', label: 'Maps' }] as const;
const filter = ref<'all' | 'item' | 'map'>(props.design?.meta?.kind === 'map' ? 'map' : props.design ? 'item' : 'all');
const list = computed(() => (filter.value === 'all' ? GUIDES : guidesFor(filter.value)));
const guide = ref(GUIDES.find((g) => g.id === props.guideId) || list.value[0]);
const jump = ref(0);
const current = ref(0);
const channel = ref<SellChannel>(props.design?.meta?.kind === 'map' ? 'experience' : props.design?.className === 'Tool' ? 'game_pass' : 'creator_store');
const advice = ref<KitAdvice | null>(null);
const advSource = ref('');
const advBusy = ref(false);
const advError = ref('');
const copied = ref(false);

function select(id: string) { guide.value = GUIDES.find((g) => g.id === id) || guide.value; jump.value = 0; current.value = 0; }
watch(() => props.guideId, (id) => { if (id) select(id); });
watch(() => props.design, () => { advice.value = null; });

async function advise() {
  if (!props.design) return;
  advBusy.value = true; advError.value = '';
  try {
    const r = await robloxKit.advise(props.design, channel.value);
    advice.value = r.advice; advSource.value = r.source;
  } catch (e: any) { advError.value = t('Could not write the listing:') + ' ' + (e?.message || e); }
  finally { advBusy.value = false; }
}
async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); copied.value = true; setTimeout(() => { copied.value = false; }, 1500); } catch { /* clipboard refused */ }
}
</script>
